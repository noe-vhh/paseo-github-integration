/**
 * Shared, so it lands in both bundles: the client uses it to decide whether an
 * image needs the daemon, and the server to refuse anything else. Like every
 * `shared/` module it must stay free of Node and React imports.
 */
/**
 * Parses a URL the daemon is about to fetch, or null when it is not one it
 * would ever send a request to: not https, or carrying credentials.
 *
 * Parsed, never matched. A regex over the raw string decides on different
 * text than `fetch` does: WHATWG ends the host at a backslash too, so
 * `https://evil.example\.githubusercontent.com/a.png` reads as the
 * attacker's host to `fetch` and as a GitHub subdomain to a pattern, which
 * is the daemon handing `gh auth token` to whoever wrote the comment.
 * Credentials in the URL are refused rather than parsed around: they carry
 * no meaning for a GitHub attachment and they are the other half of every
 * host-confusion trick.
 */
function parseFetchable(url: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username !== "" || parsed.password !== "") return null;
  return parsed;
}

/** A `github.com/user-attachments/` URL: the one `github.com` path this proxy exists to serve. */
function isUserAttachment(url: URL): boolean {
  return url.hostname.toLowerCase() === "github.com" && url.pathname.startsWith("/user-attachments/");
}

/**
 * Hosts whose images the server fetches on the client's behalf. An attachment
 * on a private repository answers 404 without the `gh` token, and the token
 * lives on the daemon — the app never sees it. Anything else the app loads
 * itself: sending the daemon after an arbitrary URL from a comment anyone
 * could have written is a fetch nobody asked for.
 *
 * `github.com` is narrowed to the `/user-attachments/` prefix this proxy
 * exists to serve, so a comment's author cannot pick any `github.com` path.
 * `*.githubusercontent.com` is where every other GitHub-hosted image lives;
 * whether a request there carries the token is `carriesGitHubToken`'s call,
 * not this one's.
 */
export function isGitHubImageHost(url: string): boolean {
  const parsed = parseFetchable(url);
  if (parsed === null) return false;
  return parsed.hostname.toLowerCase().endsWith(".githubusercontent.com") || isUserAttachment(parsed);
}

/**
 * Whether a request to `url` may carry the account's GitHub token: only the
 * two hosts that answer 404 without it. A `user-attachments` URL on a private
 * repository does, and `raw.githubusercontent.com` does for private content.
 * Every other `*.githubusercontent.com` host serves public or pre-signed URLs
 * (the redirect a `user-attachments` URL resolves to is signed), so the token
 * is held back from them and from anything that is not GitHub at all, such as
 * the storage URL a redirect may end on. A credential goes to the fewest
 * hosts that need it.
 */
export function carriesGitHubToken(url: string): boolean {
  const parsed = parseFetchable(url);
  if (parsed === null) return false;
  return parsed.hostname.toLowerCase() === "raw.githubusercontent.com" || isUserAttachment(parsed);
}
