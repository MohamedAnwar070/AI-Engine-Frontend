import type { ReactNode } from "react";

const ADDRESS = /https?:\/\/[^\s<>"'`]+/gi;

/** Leaves out punctuation that belongs to the sentence, such as a closing bracket or full stop. */
function trimAddress(text: string) {
  let address = text;
  for (;;) {
    const last = address.slice(-1);
    const opening = last === ")" ? "(" : last === "]" ? "[" : null;
    const isUnmatched = opening !== null && address.split(last).length > address.split(opening).length;
    if (!/[.,;:!?*_]/.test(last) && !isUnmatched) return address;
    address = address.slice(0, -1);
  }
}

function safeHref(address: string): string | null {
  try {
    const url = new URL(address);
    // "https://bank.example@evil.example" opens evil.example, so addresses with a user part stay text.
    const isSafe = (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
    return isSafe ? url.href : null;
  } catch {
    return null;
  }
}

/** Models often write Markdown. The simple marks become text, so no stray stars are shown. */
const withoutMarks = (text: string) =>
  text.replace(/^#{1,6} +/gm, "").replace(/^( *)[*-] +/gm, "$1\u2022 ");

const withBold = (text: string, key: number): ReactNode[] =>
  text
    .split(/\*\*([^*\n]+)\*\*/)
    .map((part, index) => (index % 2 ? <strong key={`${key}-${index}`}>{part}</strong> : part));

interface PlainTextProps {
  text: string;
  /** Set for the assistant's answers. What a person typed is shown exactly as typed. */
  isAnswer?: boolean;
}

/** Text with its line breaks and clickable web addresses. Never renders HTML. */
export function PlainText({ text: raw, isAnswer = false }: PlainTextProps) {
  const text = isAnswer ? withoutMarks(raw) : raw;
  const plain = (part: string, key: number) => (isAnswer ? withBold(part, key) : part);
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const address = trimAddress(match[0]);
    const href = safeHref(address);
    if (!href) continue;
    parts.push(
      plain(text.slice(end, match.index), end),
      <a
        key={match.index}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all underline underline-offset-4 hover:no-underline"
      >
        {address}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>,
    );
    end = match.index + address.length;
  }
  parts.push(plain(text.slice(end), end));
  return <div className="whitespace-pre-wrap break-words">{parts}</div>;
}
