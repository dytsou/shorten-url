import { APP_GRANT, authorizeRequest, decideToken, LOGIN_PATH, sessionCookie } from "./auth.js";

const PAGE_HEADERS = {
  "content-type": "text/html;charset=UTF-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
};
const SAFE_BASE = "https://shorten-url.invalid";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function safeNextPath(value, fallback) {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.includes("\\")) return fallback;
  try {
    const url = new URL(value, SAFE_BASE);
    if (url.origin !== SAFE_BASE || url.pathname === LOGIN_PATH) return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}

function loginPage({ next, failed }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Enter access token</title>
    <style>
      :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f6f4; color: #1c1c1a; }
      main { width: min(420px, calc(100vw - 32px)); }
      h1 { font-size: 1.5rem; margin: 0 0 0.5rem; }
      p { margin: 0 0 1rem; line-height: 1.5; }
      label { display: block; font-weight: 600; margin-bottom: 0.4rem; }
      input { box-sizing: border-box; width: 100%; padding: 0.6rem 0.7rem; font: inherit; border: 1px solid #8a8a84; border-radius: 6px; }
      button { margin-top: 0.8rem; padding: 0.6rem 1rem; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
      .error { color: #a4161a; }
      @media (prefers-color-scheme: dark) {
        body { background: #161614; color: #ecece8; }
        input { background: #1f1f1c; color: #ecece8; border-color: #6b6b65; }
        button { background: #ecece8; color: #161614; }
        .error { color: #ff8a8a; }
      }
    </style>
  </head>
  <body>
    <main>
      <h1>Enter your access token</h1>
      <p>This page needs a personal access token issued for Shorten URL.</p>
      ${failed ? '<p class="error" role="alert">That token cannot open this page.</p>' : ""}
      <form method="post" action="${LOGIN_PATH}">
        <label for="token">Access token</label>
        <input id="token" name="token" type="password" autocomplete="off" spellcheck="false" required />
        <input type="hidden" name="next" value="${escapeHtml(next)}" />
        <button type="submit">Continue</button>
      </form>
    </main>
  </body>
</html>
`;
}

function redirect(location, headers = {}) {
  return new Response(null, { status: 303, headers: { Location: location, ...headers } });
}

export async function handleLoginRequest(request, env, fallbackNext) {
  const url = new URL(request.url);

  if (request.method === "GET" || request.method === "HEAD") {
    const next = safeNextPath(url.searchParams.get("next"), fallbackNext);
    const current = await authorizeRequest(request, env, APP_GRANT);
    if (current.ok) return redirect(next);
    return new Response(
      request.method === "HEAD"
        ? null
        : loginPage({ next, failed: url.searchParams.get("error") === "1" }),
      { headers: PAGE_HEADERS }
    );
  }

  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (request.headers.get("origin") !== url.origin) {
    return new Response("Cross-origin login is not allowed", { status: 403 });
  }

  const form = await request.formData();
  const token = String(form.get("token") ?? "").trim();
  const next = safeNextPath(form.get("next"), fallbackNext);
  const decision = await decideToken(env, token, APP_GRANT);
  if (!decision.ok) {
    const retry = new URL(LOGIN_PATH, url.origin);
    retry.searchParams.set("next", next);
    retry.searchParams.set("error", "1");
    return redirect(`${retry.pathname}${retry.search}`);
  }
  return redirect(next, { "Set-Cookie": sessionCookie(token) });
}
