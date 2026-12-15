import { createFlagshipAdapter } from "./flagship.js";
import { SHORTENING_FLAG_KEY, fromProviderFlag, validateFlagDefinition } from "./feature-toggle.js";
import { LOGIN_PATH, authorizeRequest } from "./auth.js";

export function flagshipPagePath(homePath = "/") {
  const base = String(homePath || "/").replace(/\/+$/, "");
  return `${base}/flagship`;
}

const READ_GRANT = { method: "GET", path: "/settings/api/flags" };
const CREATE_GRANT = { method: "POST", path: "/settings/api/flag" };
const SAVE_GRANT = { method: "PUT", path: "/settings/api/flag/shorten-routing" };
const PUBLISH_GRANT = { method: "POST", path: "/settings/api/flag/shorten-routing/publish" };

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

function emptyDefinition() {
  return {
    key: SHORTENING_FLAG_KEY,
    description: "",
    enabled: false,
    defaultVariant: "control",
    variants: [{ key: "control", value: { url: "" } }],
    rules: [],
  };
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

function pageHtml({ page, homePath, flag, draft, expectedUpdatedAt, notice, error, loadError }) {
  const status = flag
    ? `Live flag: ${flag.enabled ? "enabled" : "disabled"}. Last updated ${escapeHtml(flag.updatedAt || "unknown")}.`
    : "No shorten-routing flag yet. Save a definition to create it.";
  const canPublish = Boolean(flag && expectedUpdatedAt);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Flagship · shorten-routing</title>
    <style>
      :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
      body { margin: 0; background: #f6f6f4; color: #1c1c1a; }
      main { max-width: 900px; margin: 0 auto; padding: 24px 16px 48px; }
      a { color: inherit; }
      h1 { font-size: 1.5rem; margin: 0.5rem 0; }
      p { line-height: 1.5; }
      .notice { padding: 10px 12px; border-radius: 6px; background: #e4f1e6; }
      .error { padding: 10px 12px; border-radius: 6px; background: #f7dada; color: #7a1313; }
      textarea { box-sizing: border-box; width: 100%; font: 13px ui-monospace, monospace; padding: 10px; border: 1px solid #8a8a84; border-radius: 6px; background: #fff; color: inherit; }
      .actions { display: flex; gap: 12px; align-items: center; margin-top: 12px; flex-wrap: wrap; }
      button { padding: 8px 14px; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
      button[disabled] { opacity: 0.45; cursor: not-allowed; }
      form.publish { margin: 0; }
      @media (prefers-color-scheme: dark) {
        body { background: #161614; color: #ecece8; }
        textarea { background: #1f1f1c; border-color: #6b6b65; }
        .notice { background: #1f3a25; }
        .error { background: #4a1d1d; color: #ffd6d6; }
        button { background: #ecece8; color: #161614; }
      }
    </style>
  </head>
  <body>
    <main>
      <p><a href="${escapeHtml(homePath)}">← Shorten URL</a></p>
      <h1>Flagship · <code>shorten-routing</code></h1>
      ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ""}
      ${loadError ? `<p class="error" role="alert">${escapeHtml(loadError)}</p>` : `<p>${status}</p>`}
      ${
        loadError
          ? ""
          : `<form method="post" action="${escapeHtml(page)}/save">
        <input type="hidden" name="expectedUpdatedAt" value="${escapeHtml(expectedUpdatedAt ?? "")}" />
        <label for="definition"><strong>Definition (JSON)</strong></label>
        <textarea id="definition" name="definition" rows="26" spellcheck="false">${escapeHtml(draft)}</textarea>
        <div class="actions">
          <button type="submit">${flag ? "Save draft" : "Create flag"}</button>
        </div>
      </form>
      <form class="publish" method="post" action="${escapeHtml(page)}/publish">
        <input type="hidden" name="expectedUpdatedAt" value="${escapeHtml(expectedUpdatedAt ?? "")}" />
        <div class="actions">
          <button type="submit" ${canPublish ? "" : "disabled"}>Publish</button>
        </div>
      </form>`
      }
    </main>
  </body>
</html>
`;
}

async function renderPage(ctx, options = {}, status = 200) {
  let flag = null;
  let loadError = "";
  try {
    const flags = await ctx.adapter.listFlags();
    const providerFlag =
      (Array.isArray(flags) ? flags : [flags]).find((item) => item?.key === SHORTENING_FLAG_KEY) ??
      null;
    if (providerFlag) {
      const definition = fromProviderFlag(providerFlag);
      flag = {
        definition,
        enabled: Boolean(definition?.enabled),
        updatedAt: providerFlag.updated_at ?? "",
      };
    }
  } catch (error) {
    loadError = messageFor(error);
  }
  const draft =
    options.draft ??
    (flag ? JSON.stringify(flag.definition, null, 2) : JSON.stringify(emptyDefinition(), null, 2));
  const expectedUpdatedAt = options.expectedUpdatedAt ?? flag?.updatedAt ?? "";
  return new Response(
    pageHtml({
      page: ctx.page,
      homePath: ctx.homePath,
      flag,
      draft,
      expectedUpdatedAt,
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

  const form = await request.formData();
  const expectedUpdatedAt = String(form.get("expectedUpdatedAt") ?? "");

  if (path === `${page}/save`) {
    const auth = await authorizeRequest(
      request,
      env,
      expectedUpdatedAt ? SAVE_GRANT : CREATE_GRANT
    );
    if (!auth.ok) return new Response(auth.message, { status: auth.status });

    const draft = String(form.get("definition") ?? "");
    let parsed;
    try {
      parsed = JSON.parse(draft);
    } catch {
      return renderPage(
        ctx,
        { draft, expectedUpdatedAt, error: "The definition is not valid JSON." },
        400
      );
    }
    const validated = validateFlagDefinition(parsed);
    if (!validated.ok) {
      return renderPage(ctx, { draft, expectedUpdatedAt, error: validated.errors.join("; ") }, 400);
    }
    try {
      if (expectedUpdatedAt) await adapter.saveFlag(validated.value, { expectedUpdatedAt });
      else await adapter.createFlag(validated.value);
    } catch (error) {
      return renderPage(
        ctx,
        { draft, expectedUpdatedAt, error: messageFor(error) },
        statusFor(error)
      );
    }
    return redirect(`${page}?notice=${encodeURIComponent("Draft saved.")}`);
  }

  if (path === `${page}/publish`) {
    const auth = await authorizeRequest(request, env, PUBLISH_GRANT);
    if (!auth.ok) return new Response(auth.message, { status: auth.status });
    if (!expectedUpdatedAt) {
      return renderPage(ctx, { error: "Load the flag before publishing." }, 400);
    }
    try {
      const definition = fromProviderFlag(await adapter.getFlag(SHORTENING_FLAG_KEY));
      if (!definition) throw new Error("The saved Flagship definition is invalid");
      await adapter.publishFlag(definition, expectedUpdatedAt);
    } catch (error) {
      return renderPage(ctx, { expectedUpdatedAt, error: messageFor(error) }, statusFor(error));
    }
    return redirect(`${page}?notice=${encodeURIComponent("Published.")}`);
  }

  return new Response("Not found", { status: 404 });
}
