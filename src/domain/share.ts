import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type ShareLink, type ShareLinkPayload } from "@/lib/api";
import { parseServerTime } from "@/lib/time";

const shareLinkKey = (projectId?: string) => ["share-links", projectId] as const;

export const NEW_LINK: ShareLinkPayload = {
  name: "",
  greeting: "Hello! How can I help you?",
  access: "anyone",
  allow_uploads: false,
  enabled: true,
  expires_at: null,
  limits: {
    messages_per_minute: 6,
    messages_per_visitor_per_day: 50,
    messages_per_day: 300,
    files_per_visitor: 3,
  },
};

export const shareLinkAddress = (link: Pick<ShareLink, "slug">) => `${window.location.origin}/c/${link.slug}`;

export const hasEnded = (link: Pick<ShareLink, "expires_at">) =>
  !!link.expires_at && parseServerTime(link.expires_at).getTime() <= Date.now();

/** The API replaces the whole link, so every writable field goes back with each change. */
export const toLinkPayload = ({
  name,
  greeting,
  access,
  allow_uploads,
  enabled,
  expires_at,
  limits,
}: ShareLink): ShareLinkPayload => ({ name, greeting, access, allow_uploads, enabled, expires_at, limits });

export function useShareLinks(projectId: string) {
  return useQuery({
    queryKey: shareLinkKey(projectId),
    queryFn: () => api.getShareLinks(projectId),
  });
}

export function useShareLinkMutations(projectId: string) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: shareLinkKey(projectId) });

  const createLink = useMutation({
    mutationFn: (payload: ShareLinkPayload) => api.createShareLink(projectId, payload),
    onSuccess: refresh,
  });
  const updateLink = useMutation({
    mutationFn: ({ linkId, payload }: { linkId: string; payload: ShareLinkPayload }) =>
      api.updateShareLink(linkId, payload),
    onSuccess: refresh,
  });
  const deleteLink = useMutation({
    mutationFn: (linkId: string) => api.deleteShareLink(linkId),
    onSuccess: refresh,
  });
  const replaceSecret = useMutation({
    mutationFn: (linkId: string) => api.replaceShareLinkSecret(linkId),
    onSuccess: refresh,
  });

  return { createLink, updateLink, deleteLink, replaceSecret };
}

export const SECRET_VARIABLE = "PERFECT_ENGINE_LINK_SECRET";

export const nodeLinkExample = (address: string) => `// npm install jsonwebtoken
import jwt from "jsonwebtoken";

// Call this only after your website has checked who is signed in.
export function chatAddress(user) {
  const token = jwt.sign(
    {
      name: user.name,
      email: user.email,
      api_token: user.apiToken, // optional: this user's own token for your API
    },
    process.env.${SECRET_VARIABLE},
    { algorithm: "HS256", subject: String(user.id), expiresIn: "1h" },
  );
  return \`${address}#token=\${token}\`;
}

// Example with Express:
// app.get("/chat", requireSignIn, (req, res) => res.redirect(chatAddress(req.user)));`;

export const pythonLinkExample = (address: string) => `# pip install PyJWT
import os
import time

import jwt


# Call this only after your website has checked who is signed in.
def chat_address(user):
    token = jwt.encode(
        {
            "sub": str(user.id),
            "name": user.name,
            "email": user.email,
            "api_token": user.api_token,  # optional: this user's own token for your API
            "exp": int(time.time()) + 3600,
        },
        os.environ["${SECRET_VARIABLE}"],
        algorithm="HS256",
    )
    return f"${address}#token={token}"`;
