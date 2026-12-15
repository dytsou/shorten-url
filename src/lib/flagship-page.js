import { authorizeRequest, LOGIN_PATH } from "./auth.js";
import { createFlagshipAdapter } from "./flagship.js";
import { linksPagePath } from "./links-page.js";
import {
  ROUTING_SWITCHES,
  SWITCH_KINDS,
  switchIsForcedToFallback,
  switchProviderFlag,
} from "./routing-switches.js";

export function flagshipPagePath(homePath = "/") {
  const base = String(homePath || "/").replace(/\/+$/, "");
  return `${base}/flagship`;
}

const READ_GRANT = { method: "GET", path: "/settings/api/flags" };
const SWITCH_GRANT = { method: "POST", path: "/settings/api/routing-switch" };

const PAGE_HEADERS = {
  "content-type": "text/html;charset=UTF-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function messageFor(error) {
  return error instanceof Error && error.message ? error.message : "Flagship request failed";
}

function statusFor(error) {
  return Number.isInteger(error?.status) ? error.status : 502;
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

function pageHtml({ page, linksPage, homePath, switches, notice, error, loadError }) {
  const rows = switches
    .map(({ kind, label, summary, forceFallback }) => {
      const state = loadError
        ? "Status unavailable until Flagship responds."
        : forceFallback
          ? "Off. Every link of this type sends visitors to its fallback."
          : "On. Links route as configured.";
      const stateClass = loadError ? "" : forceFallback ? "off" : "on";
      return `<section class="switch">
        <div>
          <h2>${escapeHtml(label)}</h2>
          <p class="muted">${escapeHtml(summary)}</p>
          <p class="state ${stateClass}">${escapeHtml(state)}</p>
        </div>
        <form method="post" action="${escapeHtml(page)}/switch">
          <input type="hidden" name="kind" value="${escapeHtml(kind)}" />
          <input type="hidden" name="forceFallback" value="${forceFallback ? "false" : "true"}" />
          <button type="submit" ${loadError ? "disabled" : ""}>${forceFallback ? "Switch on" : "Switch off"}</button>
        </form>
      </section>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Routing switches</title>
    <style>
      :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
      body { margin: 0; background: #f6f6f4; color: #1c1c1a; }
      main { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
      a { color: inherit; }
      h1 { font-size: 1.5rem; margin: 0.5rem 0; }
      h2 { font-size: 1.1rem; margin: 0 0 4px; }
      p { line-height: 1.5; margin: 4px 0; }
      .muted { color: #6b6b65; }
      .notice { padding: 10px 12px; border-radius: 6px; background: #e4f1e6; }
      .error { padding: 10px 12px; border-radius: 6px; background: #f7dada; color: #7a1313; }
      .switch { display: flex; gap: 16px; justify-content: space-between; align-items: center; flex-wrap: wrap; background: #fff; border: 1px solid #d4d4ce; border-radius: 8px; padding: 16px; margin-top: 12px; }
      .switch form { margin: 0; }
      .state { font-weight: 600; }
      .on { color: #1d6b32; }
      .off { color: #8a1c1c; }
      button { padding: 8px 14px; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
      button[disabled] { opacity: 0.45; cursor: not-allowed; }
      @media (prefers-color-scheme: dark) {
        body { background: #161614; color: #ecece8; }
        .muted { color: #a4a49c; }
        .switch { background: #1f1f1c; border-color: #6b6b65; }
        .notice { background: #1f3a25; }
        .error { background: #4a1d1d; color: #ffd6d6; }
        .on { color: #7bd38f; }
        .off { color: #ff9a9a; }
        button { background: #ecece8; color: #161614; }
      }
    </style>
  </head>
  <body>
    <main>
      <p><a href="${escapeHtml(homePath)}">← Shorten URL</a> · <a href="${escapeHtml(linksPage)}">Short links</a></p>
      <h1>Routing switches</h1>
      <p class="muted">A switch changes routing for one kind of short link at a time. Switched off, every link of that type sends visitors to its fallback. A link you disable on the Short links page still returns 404.</p>
      ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ""}
      ${loadError ? `<p class="error" role="alert">${escapeHtml(loadError)}</p>` : ""}
      ${rows}
    </main>
  </body>
</html>
`;
}

async function renderPage(ctx, options = {}, status = 200) {
  let providerFlags = [];
  let loadError = "";
  try {
    const flags = await ctx.adapter.listFlags();
    providerFlags = Array.isArray(flags) ? flags : [];
  } catch (error) {
    loadError = messageFor(error);
  }
  const switches = SWITCH_KINDS.map((kind) => ({
    kind,
    label: ROUTING_SWITCHES[kind].label,
    summary: ROUTING_SWITCHES[kind].summary,
    forceFallback: switchIsForcedToFallback(providerFlags, kind),
  }));
  return new Response(
    pageHtml({
      page: ctx.page,
      linksPage: linksPagePath(ctx.homePath),
      homePath: ctx.homePath,
      switches,
      notice: options.notice ?? "",
      error: options.error ?? "",
      loadError,
    }),
    { status, headers: PAGE_HEADERS }
  );
}

export async function handleFlagshipPage(
  request,
  env,
  { adapter = createFlagshipAdapter(env), homePath = "/" } = {}
) {
  const url = new URL(request.url);
  const path = url.pathname;
  const page = flagshipPagePath(homePath);
  const ctx = { adapter, page, homePath };

  if (path === page && (request.method === "GET" || request.method === "HEAD")) {
    const auth = await authorizeRequest(request, env, READ_GRANT);
    if (!auth.ok) return redirect(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`);
    return renderPage(ctx, {
      notice: url.searchParams.get("notice") ?? "",
      error: url.searchParams.get("error") ?? "",
    });
  }

  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (path !== `${page}/switch`) return new Response("Not found", { status: 404 });

  const auth = await authorizeRequest(request, env, SWITCH_GRANT);
  if (!auth.ok) return new Response(auth.message, { status: auth.status });

  const form = await request.formData();
  const kind = String(form.get("kind") ?? "");
  if (!Object.hasOwn(ROUTING_SWITCHES, kind)) {
    return renderPage(ctx, { error: "Unknown routing switch." }, 400);
  }
  const forceFallback = String(form.get("forceFallback")) === "true";
  try {
    await adapter.upsertProviderFlag(
      ROUTING_SWITCHES[kind].key,
      switchProviderFlag(kind, forceFallback)
    );
  } catch (error) {
    return renderPage(ctx, { error: messageFor(error) }, statusFor(error));
  }
  const label = ROUTING_SWITCHES[kind].label;
  const notice = forceFallback
    ? `${label} switched off. Their links now send visitors to their fallback.`
    : `${label} switched on.`;
  return redirect(`${page}?notice=${encodeURIComponent(notice)}`);
}
