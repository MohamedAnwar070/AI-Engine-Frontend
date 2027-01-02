import { useCallback, useEffect, useRef, useState } from "react";

import {
  publicApi,
  PublicApiError,
  type PublicChatState,
  type PublicLinkInfo,
  type PublicMessage,
} from "@/lib/publicApi";

import { readSession, saveSession, takeUserToken } from "./visitorSession";

export const MAX_MESSAGE_LENGTH = 2000;

const POLL_MS = 5000;
/** The API holds a turn for at most this long, so an answer can still arrive until then. */
const MAX_TURN_MS = 240_000;
const EMPTY: PublicChatState = { status: "idle", messages: [] };

export type ChatPhase =
  | { kind: "loading" | "unavailable" | "sign-in" | "open" }
  | { kind: "failed"; message: string };

/** Why an open chat can no longer be used. What was said stays on screen. */
export type ClosedReason = "ended" | "unavailable";

const asError = (error: unknown) =>
  error instanceof PublicApiError
    ? error
    : new PublicApiError("Something went wrong. Try again in a moment.", "request_failed");

const lastUserMessage = (state: PublicChatState): PublicMessage | undefined =>
  [...state.messages].reverse().find((message) => message.role === "user");

const lastAnswerKey = (state: PublicChatState) => {
  const last = state.messages[state.messages.length - 1];
  return last?.role === "assistant" ? `${last.timestamp} ${last.content}` : "";
};

export function usePublicChat(slug: string) {
  const [phase, setPhase] = useState<ChatPhase>({ kind: "loading" });
  const [info, setInfo] = useState<PublicLinkInfo | null>(null);
  const [chat, setChat] = useState<PublicChatState>(EMPTY);
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [closed, setClosed] = useState<ClosedReason | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [draft, setDraftState] = useState("");
  const [watchUntil, setWatchUntil] = useState(0);
  const [attempt, setAttempt] = useState(0);
  /** Changes when another session takes over, so its files are loaded again. */
  const [sessionId, setSessionId] = useState(0);

  const userToken = useRef<string | null>(null);
  const session = useRef<string | null>(null);
  const access = useRef<PublicLinkInfo["access"]>("anyone");
  const renewal = useRef<Promise<void> | null>(null);
  /** Raised on every start. Answers that belong to an earlier start are dropped. */
  const run = useRef(0);
  const draftRef = useRef("");
  /** The next message starts a new conversation. */
  const startNew = useRef(false);
  /** Time of the newest visitor message the server has shown us, to tell whether a new one arrived. */
  const newestSent = useRef("");
  /** A message that may have arrived although the reply did not. */
  const uncertain = useRef<string | null>(null);
  const shownAnswer = useRef("");

  const setDraft = useCallback((text: string) => {
    draftRef.current = text;
    setDraftState(text);
  }, []);

  const apply = useCallback((state: PublicChatState, announce = true) => {
    const answer = lastAnswerKey(state);
    if (announce && answer && answer !== shownAnswer.current) {
      setAnnouncement(`Assistant: ${state.messages[state.messages.length - 1].content}`);
    }
    shownAnswer.current = answer;
    newestSent.current = lastUserMessage(state)?.timestamp ?? newestSent.current;
    startNew.current = false;
    setChat(state);
  }, []);

  /** Runs a call with the session. Links open to anyone get a new session when the old one has ended. */
  const withSession = useCallback(
    async <T,>(call: (token: string, renewed: boolean) => Promise<T>): Promise<T> => {
      const started = run.current;
      const used = session.current ?? "";
      try {
        return await call(used, false);
      } catch (error) {
        const canRenew = asError(error).code === "session_ended" && access.current === "anyone";
        if (!canRenew || started !== run.current) throw error;
        if (session.current === used) {
          renewal.current ??= publicApi
            .startSession(slug, null)
            .then(({ token }) => {
              if (started !== run.current) return;
              session.current = token;
              saveSession(slug, token);
              newestSent.current = "";
              shownAnswer.current = "";
              setChat(EMPTY);
              setSessionId((id) => id + 1);
              setNotice("Your earlier chat had ended, so this is a new one.");
            })
            .finally(() => {
              renewal.current = null;
            });
          await renewal.current;
        }
        if (started !== run.current) throw error;
        return call(session.current ?? "", true);
      }
    },
    [slug],
  );

  /** Returns true when the error means this chat cannot go on. */
  const closeIfOver = useCallback(
    (error: PublicApiError) => {
      if (error.code === "session_ended") {
        saveSession(slug, null);
        setClosed("ended");
        return true;
      }
      if (error.code === "link_unavailable") {
        setClosed("unavailable");
        return true;
      }
      return false;
    },
    [slug],
  );

  useEffect(() => {
    const started = ++run.current;
    const isCurrent = () => started === run.current;

    const token = takeUserToken();
    if (token) {
      userToken.current = token;
      saveSession(slug, null);
    }
    session.current = readSession(slug);
    renewal.current = null;
    startNew.current = false;
    newestSent.current = "";
    shownAnswer.current = "";
    uncertain.current = null;
    setPhase({ kind: "loading" });
    setChat(EMPTY);
    setOutgoing(null);
    setIsBusy(false);
    setNotice(null);
    setClosed(null);
    setAnnouncement("");

    const open = async () => {
      try {
        const link = await publicApi.getLink(slug);
        if (!isCurrent()) return;
        access.current = link.access;
        setInfo(link);
        if (!session.current) {
          if (link.access === "signed" && !userToken.current) {
            setPhase({ kind: "sign-in" });
            return;
          }
          const created = await publicApi.startSession(slug, userToken.current);
          if (!isCurrent()) return;
          userToken.current = null;
          session.current = created.token;
          saveSession(slug, created.token);
        }
        const state = await withSession(publicApi.getChat);
        if (!isCurrent()) return;
        apply(state, false);
        setPhase({ kind: "open" });
      } catch (caught) {
        if (!isCurrent()) return;
        const error = asError(caught);
        if (error.code === "link_unavailable") setPhase({ kind: "unavailable" });
        else if (error.code === "session_ended" || error.code.startsWith("user_token_")) {
          userToken.current = null;
          saveSession(slug, null);
          setPhase({ kind: "sign-in" });
        } else setPhase({ kind: "failed", message: error.message });
      }
    };
    void open();
    return () => {
      run.current += 1;
    };
  }, [slug, attempt, apply, withSession]);

  const restart = useCallback(() => setAttempt((count) => count + 1), []);

  // The customer's site can open the same tab again with a new token, which does not reload the page.
  useEffect(() => {
    const onHashChange = () => {
      const token = takeUserToken();
      if (!token) return;
      userToken.current = token;
      saveSession(slug, null);
      setDraft("");
      restart();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [slug, restart, setDraft]);

  // Watch for an answer that arrives without a request of ours: after an approval, or a turn still running.
  const lastSentAt = Date.parse(lastUserMessage(chat)?.timestamp ?? "") || 0;
  const isAwaitingApproval = chat.status === "awaiting_approval";
  /** The server is still on it, for example after a page reload. */
  const isWorking = chat.status === "working";
  const mayStillAnswer =
    chat.status === "unfinished" && Date.now() < Math.max(lastSentAt + MAX_TURN_MS, watchUntil);
  const isWatching = phase.kind === "open" && !isBusy && !closed && (isAwaitingApproval || isWorking || mayStillAnswer);

  useEffect(() => {
    if (!isWatching) return;
    let active = true;
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        // Not renewed here: a new session would clear the chat while the visitor is reading it.
        const state = await publicApi.getChat(session.current ?? "");
        if (!active) return;
        apply(state);
        if (state.status === "idle") setNotice(null);
      } catch (caught) {
        const error = asError(caught);
        if (!active) return;
        if (error.code === "session_ended" && access.current === "anyone") {
          setChat((current) => ({ ...current, status: "idle" }));
          setNotice("This chat session has ended, so its answer can no longer appear here. Send a message to start again.");
        } else closeIfOver(error);
        // Anything else is temporary, and the next check tries again.
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(() => void check(), POLL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isWatching, apply, closeIfOver]);

  const send = async () => {
    const text = draftRef.current.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH || isBusy || closed || isAwaitingApproval || isWorking) return;
    const started = run.current;
    const isCurrent = () => started === run.current;
    const arrived = (state: PublicChatState) => {
      const newest = lastUserMessage(state);
      return !!newest && newest.timestamp !== newestSent.current && newest.content === text;
    };
    /** Puts the text back in the box, before anything typed meanwhile. */
    const giveBack = () => setDraft(draftRef.current.trim() ? `${text}\n\n${draftRef.current}` : text);

    setDraft("");
    setOutgoing(text);
    setIsBusy(true);
    setNotice(null);
    setAnnouncement("");
    try {
      if (uncertain.current === text) {
        const state = await withSession(publicApi.getChat);
        if (!isCurrent()) return;
        if (arrived(state)) {
          uncertain.current = null;
          apply(state);
          return;
        }
      }
      uncertain.current = null;
      const state = await withSession((token) => publicApi.sendMessage(token, text, startNew.current));
      if (!isCurrent()) return;
      const wasSent = arrived(state);
      apply(state);
      if (!wasSent) {
        // The API answers with the current chat when an earlier request is still waiting for approval.
        giveBack();
        setNotice("Your message was not sent, because an earlier request is still waiting. It is back in the message box.");
      }
    } catch (caught) {
      if (!isCurrent()) return;
      const error = asError(caught);
      if (closeIfOver(error) || error.code === "limit_reached") {
        giveBack();
        setNotice(error.code === "limit_reached" ? error.message : null);
        return;
      }
      if (error.code === "still_answering") setWatchUntil(Date.now() + MAX_TURN_MS);
      // The message may have been saved even though no answer came back.
      const state = await publicApi.getChat(session.current ?? "").catch(() => null);
      if (!isCurrent()) return;
      const wasSent = !!state && arrived(state);
      if (state && (wasSent || !startNew.current)) apply(state);
      if (wasSent) {
        setNotice(error.code === "unreachable" ? null : error.message);
        return;
      }
      if (!state) uncertain.current = text;
      giveBack();
      setNotice(`${error.message}${/[.!?]$/.test(error.message) ? "" : "."} Your message is back in the message box.`);
    } finally {
      if (isCurrent()) {
        setOutgoing(null);
        setIsBusy(false);
      }
    }
  };

  const retry = async () => {
    if (isBusy || closed) return;
    const started = run.current;
    const isCurrent = () => started === run.current;
    const text = lastUserMessage(chat)?.content ?? "";
    setIsBusy(true);
    setNotice(null);
    setAnnouncement("");
    try {
      const state = await withSession((token, renewed) =>
        // A new session has no conversation to finish, so the question is asked again.
        renewed && text ? publicApi.sendMessage(token, text, false) : publicApi.retry(token),
      );
      if (isCurrent()) apply(state);
    } catch (caught) {
      if (!isCurrent()) return;
      const error = asError(caught);
      if (closeIfOver(error)) return;
      if (error.code === "still_answering") setWatchUntil(Date.now() + MAX_TURN_MS);
      setNotice(error.message);
    } finally {
      if (isCurrent()) setIsBusy(false);
    }
  };

  /** The server starts the new conversation with the next message. */
  const newChat = () => {
    startNew.current = true;
    shownAnswer.current = "";
    setChat(EMPTY);
    setNotice(null);
    setAnnouncement("New chat");
  };

  return {
    phase,
    info,
    chat,
    outgoing,
    isBusy,
    notice,
    closed,
    announcement,
    draft,
    setDraft,
    isAwaitingApproval,
    isWorking,
    attempt,
    sessionId,
    restart,
    send,
    retry,
    newChat,
    withSession,
    closeIfOver,
  };
}
