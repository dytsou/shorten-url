import { randomString, sha512 } from "./crypto.js";
import { LOGIN_PATH, authorizeRequest } from "./auth.js";
import { isValidCustomSlug } from "./validate.js";
import {
  encodeLinkValue,
  encodeRulesValue,
  encodeSplitValue,
  parseLinkValue,
  singleLink,
  validateFallback,
  validateIpRules,
  validateVariants,
} from "./split-links.js";

export function linksPagePath(homePath = "/") {
  const base = String(homePath || "/").replace(/\/+$/, "");
  return `${base}/links`;
}

const READ_GRANT = { method: "GET", path: "/settings/api/links" };
const WRITE_GRANT = { method: "POST", path: "/settings/api/links" };
const DELETE_GRANT = { method: "POST", path: "/settings/api/links/delete" };
const PAGE_SIZE = 50;
const HASH_KEY = /^[0-9a-f]{128}$/;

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

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

function blankDraft() {
  return {
    mode: "ab",
    key: "",
    variants: [
      { url: "", weight: "50" },
      { url: "", weight: "50" },
    ],
    rules: [{ cidr: "", url: "" }],
    fallback: "",
  };
}

function draftFromLink(key, value) {
  const link = parseLinkValue(value);
  const draft = blankDraft();
  draft.key = key;
  if (link.type === "single") {
    draft.mode = "single";
    draft.variants = [{ url: link.url, weight: "100" }];
  } else if (link.type === "split") {
    draft.mode = "ab";
    draft.variants = link.variants.map((variant) => ({
      url: variant.url,
      weight: String(variant.weight),
    }));
  } else {
    draft.mode = "rules";
    draft.rules = link.rules.length
      ? link.rules.map((rule) => ({ cidr: rule.cidr, url: rule.url }))
      : [{ cidr: "", url: "" }];
    draft.fallback = link.fallback;
  }
  if (link.type !== "rules") draft.fallback = link.fallback ?? "";
  return draft;
}

function readDraft(form) {
  const urls = form.getAll("url").map((value) => String(value).trim());
  const weights = form.getAll("weight").map((value) => String(value).trim());
  const cidrs = form.getAll("cidr").map((value) => String(value).trim());
  const ruleUrls = form.getAll("rule_url").map((value) => String(value).trim());
  const variantCount = Math.max(urls.length, weights.length, 1);
  const ruleCount = Math.max(cidrs.length, ruleUrls.length, 1);
  return {
    mode: String(form.get("mode") ?? "ab"),
    key: String(form.get("key") ?? "").trim(),
    variants: Array.from({ length: variantCount }, (_, index) => ({
      url: urls[index] ?? "",
      weight: weights[index] ?? "",
    })),
    rules: Array.from({ length: ruleCount }, (_, index) => ({
      cidr: cidrs[index] ?? "",
      url: ruleUrls[index] ?? "",
    })),
    fallback: String(form.get("fallback") ?? "").trim(),
  };
}

function isShortLinkKey(name, worker) {
  return name.length <= worker.max_custom_slug_length && !HASH_KEY.test(name);
}

function describeLink(value) {
  const link = parseLinkValue(value);
  let label;
  let lines;
  if (link.type === "single") {
    label = "Single";
    lines = [escapeHtml(link.url)];
  } else if (link.type === "split") {
    label = "A/B split";
    const total = link.variants.reduce((sum, variant) => sum + variant.weight, 0);
    lines = link.variants.map(
      (variant) =>
        `${escapeHtml(variant.url)} <span class="muted">${((variant.weight / total) * 100).toFixed(1)}%</span>`
    );
  } else {
    label = "IP rules";
    lines = link.rules.map((rule) => `${escapeHtml(rule.cidr)} → ${escapeHtml(rule.url)}`);
    lines.push(`<span class="muted">everyone else →</span> ${escapeHtml(link.fallback)}`);
  }
  if (link.type !== "rules" && link.fallback) {
    lines.push(`<span class="muted">when disabled →</span> ${escapeHtml(link.fallback)}`);
  }
  return { label, details: lines.join("<br>"), enabled: link.enabled };
}

function pageHtml({ page, homePath, draft, editing, rows, nextCursor, notice, error }) {
  const variantRows = draft.variants
    .map(
      (variant) => `
        <div class="row">
          <input name="url" type="url" placeholder="https://example.com/a" value="${escapeHtml(variant.url)}" />
          <input name="weight" type="number" min="1" max="100" placeholder="%" value="${escapeHtml(variant.weight)}" />
        </div>`
    )
    .join("");
  const ruleRows = draft.rules
    .map(
      (rule) => `
        <div class="row">
          <input name="cidr" placeholder="203.0.113.0/24 or 2001:db8::/32" value="${escapeHtml(rule.cidr)}" />
          <input name="rule_url" type="url" placeholder="https://example.com/vip" value="${escapeHtml(rule.url)}" />
        </div>`
    )
    .join("");
  const tableRows = rows
    .map(({ key, value }) => {
      const described = describeLink(value);
      return `<tr>
        <td><a href="/${escapeHtml(key)}">/${escapeHtml(key)}</a></td>
        <td>${described.label}<br><span class="${described.enabled ? "on" : "off"}">${described.enabled ? "Enabled" : "Disabled"}</span></td>
        <td>${described.details}</td>
        <td class="actions">
          <a href="${escapeHtml(page)}?edit=${encodeURIComponent(key)}">Edit</a>
          <form method="post" action="${escapeHtml(page)}/toggle">
            <input type="hidden" name="key" value="${escapeHtml(key)}" />
            <button type="submit" class="secondary">${described.enabled ? "Disable" : "Enable"}</button>
          </form>
          <form method="post" action="${escapeHtml(page)}/delete">
            <input type="hidden" name="key" value="${escapeHtml(key)}" />
            <button type="submit" class="danger">Delete</button>
          </form>
        </td>
      </tr>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Short links</title>
    <style>
      :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
      body { margin: 0; background: #f6f6f4; color: #1c1c1a; }
      main { max-width: 1000px; margin: 0 auto; padding: 24px 16px 48px; }
      a { color: inherit; }
      h1 { font-size: 1.5rem; margin: 0.5rem 0; }
      h2 { font-size: 1.1rem; margin: 1.5rem 0 0.5rem; }
      .card { background: #fff; border: 1px solid #d4d4ce; border-radius: 8px; padding: 16px; margin-top: 12px; }
      .row { display: flex; gap: 8px; margin-bottom: 8px; }
      .row input { flex: 1; }
      input, select { box-sizing: border-box; padding: 8px; font: inherit; border: 1px solid #8a8a84; border-radius: 6px; background: #fff; color: inherit; }
      label { display: block; font-weight: 600; margin: 10px 0 4px; }
      table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; }
      th, td { text-align: left; vertical-align: top; padding: 8px; border-bottom: 1px solid #e4e4de; font-size: 14px; }
      .muted { color: #6b6b65; }
      .on { color: #1d6b32; }
      .off { color: #8a1c1c; }
      .actions { white-space: nowrap; }
      .actions form { display: inline; margin-left: 8px; }
      .buttons { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
      button { padding: 8px 14px; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
      button.secondary { background: #e4e4de; color: #1c1c1a; }
      button.danger { background: #8a1c1c; color: #fff; }
      .notice { padding: 10px 12px; border-radius: 6px; background: #e4f1e6; }
      .error { padding: 10px 12px; border-radius: 6px; background: #f7dada; color: #7a1313; }
      @media (prefers-color-scheme: dark) {
        body { background: #161614; color: #ecece8; }
        .card, table, input, select { background: #1f1f1c; border-color: #6b6b65; }
        th, td { border-color: #33332f; }
        .muted { color: #a4a49c; }
        .on { color: #7bd38f; }
        .off { color: #ff9a9a; }
        .notice { background: #1f3a25; }
        .error { background: #4a1d1d; color: #ffd6d6; }
        button { background: #ecece8; color: #161614; }
        button.secondary { background: #33332f; color: #ecece8; }
        button.danger { background: #b03a3a; color: #fff; }
      }
    </style>
  </head>
  <body>
    <main>
      <p><a href="${escapeHtml(homePath)}">← Shorten URL</a></p>
      <h1>Short links</h1>
      <p class="muted">Changes can take about a minute to reach every location.</p>
      ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ""}
      <section class="card">
        <h2>${editing ? `Edit /${escapeHtml(draft.key)}` : "New short link"}</h2>
        <form method="post" action="${escapeHtml(page)}/save">
          <input type="hidden" name="intent" value="${editing ? "update" : "create"}" />
          <label for="key">Key</label>
          <input id="key" name="key" value="${escapeHtml(draft.key)}" ${editing ? "readonly" : ""} placeholder="leave blank to generate" />
          <label for="mode">Type</label>
          <select id="mode" name="mode">
            <option value="single" ${draft.mode === "single" ? "selected" : ""}>Single destination</option>
            <option value="ab" ${draft.mode === "ab" ? "selected" : ""}>A/B split by weight</option>
            <option value="rules" ${draft.mode === "rules" ? "selected" : ""}>IP rules with default</option>
          </select>
          <h2>Destinations (single and A/B)</h2>
          ${variantRows}
          <div class="buttons">
            <button type="submit" class="secondary" formaction="${escapeHtml(page)}/row" name="add" value="variant">+ Add destination</button>
          </div>
          <h2>IP rules (first match wins)</h2>
          ${ruleRows}
          <div class="buttons">
            <button type="submit" class="secondary" formaction="${escapeHtml(page)}/row" name="add" value="rule">+ Add IP rule</button>
          </div>
          <label for="fallback">Fallback (used when this link is disabled; for IP rules, also the default)</label>
          <input id="fallback" name="fallback" type="url" value="${escapeHtml(draft.fallback)}" />
          <div class="buttons"><button type="submit">Save link</button></div>
        </form>
      </section>
      <h2>Existing links</h2>
      <table>
        <thead><tr><th>Key</th><th>Type</th><th>Destinations</th><th></th></tr></thead>
        <tbody>${tableRows || '<tr><td colspan="4" class="muted">No links yet.</td></tr>'}</tbody>
      </table>
      ${nextCursor ? `<p><a href="${escapeHtml(page)}?cursor=${encodeURIComponent(nextCursor)}">Next page →</a></p>` : ""}
    </main>
  </body>
</html>
`;
}

async function renderPage(ctx, options = {}, status = 200) {
  const { kv, worker, page, homePath } = ctx;
  const listed = await kv.list({ limit: PAGE_SIZE, cursor: options.cursor || undefined });
  const keys = listed.keys.map((item) => item.name).filter((name) => isShortLinkKey(name, worker));
  const rows = [];
  for (const key of keys) {
    const value = await kv.get(key);
    if (value !== null) rows.push({ key, value });
  }
  const nextCursor = listed.list_complete ? "" : listed.cursor;
  let draft = options.draft ?? blankDraft();
  let editing = Boolean(options.editing);
  if (!options.draft && options.editKey) {
    const current = await kv.get(options.editKey);
    if (current !== null) {
      draft = draftFromLink(options.editKey, current);
      editing = true;
    }
  }
  return new Response(
    pageHtml({
      page,
      homePath,
      draft,
      editing,
      rows,
      nextCursor,
      notice: options.notice ?? "",
      error: options.error ?? "",
    }),
    { status, headers: PAGE_HEADERS }
  );
}

async function releaseReverseIndex(kv, value, key) {
  const link = parseLinkValue(value);
  if (link.type !== "single") return;
  const hash = await sha512(link.url);
  if ((await kv.get(hash)) === key) await kv.delete(hash);
}

async function addRow(ctx, request, env, form) {
  const auth = await authorizeRequest(request, env, READ_GRANT);
  if (!auth.ok) return new Response(auth.message, { status: auth.status });
  const draft = readDraft(form);
  if (String(form.get("add")) === "rule") draft.rules.push({ cidr: "", url: "" });
  else draft.variants.push({ url: "", weight: "" });
  return renderPage(ctx, { draft, editing: String(form.get("intent") ?? "create") === "update" });
}

async function saveLink(ctx, request, env, form) {
  const { kv, worker, page } = ctx;
  const draft = readDraft(form);
  const editing = String(form.get("intent") ?? "create") === "update";

  const auth = await authorizeRequest(request, env, WRITE_GRANT);
  if (!auth.ok) return new Response(auth.message, { status: auth.status });

  const key = editing ? draft.key : draft.key || randomString(worker);
  const fail = (error, status = 400) =>
    renderPage(ctx, { draft: { ...draft, key }, editing, error }, status);
  if (!isValidCustomSlug(key, worker)) {
    return fail("Keys use 1 to 50 letters, numbers, hyphens, or underscores.");
  }
  const existing = await kv.get(key);
  if (editing && existing === null) return fail("That link no longer exists.", 404);
  if (!editing && existing !== null) return fail("That key already exists.", 409);

  const enabled = existing === null ? true : parseLinkValue(existing).enabled;
  const fallbackCheck = validateFallback(draft.fallback);
  if (!fallbackCheck.ok) return fail(fallbackCheck.errors.join(" "));

  let value;
  if (draft.mode === "single") {
    const checked = validateVariants([{ url: draft.variants[0].url, weight: "100" }]);
    if (!checked.ok) return fail(checked.errors.join(" "));
    value = encodeLinkValue(singleLink(checked.variants[0].url, enabled, fallbackCheck.fallback));
  } else if (draft.mode === "ab") {
    const checked = validateVariants(draft.variants);
    if (!checked.ok) return fail(checked.errors.join(" "));
    value = encodeSplitValue(checked.variants, enabled, fallbackCheck.fallback);
  } else {
    const checked = validateIpRules(draft.rules, draft.fallback);
    if (!checked.ok) return fail(checked.errors.join(" "));
    value = encodeRulesValue(checked.rules, checked.fallback, enabled);
  }

  if (existing !== null) await releaseReverseIndex(kv, existing, key);
  await kv.put(key, value);
  return redirect(`${page}?notice=${encodeURIComponent(`Saved /${key}.`)}`);
}

async function deleteLink(ctx, request, env, form) {
  const { kv, page } = ctx;
  const auth = await authorizeRequest(request, env, DELETE_GRANT);
  if (!auth.ok) return new Response(auth.message, { status: auth.status });
  const key = String(form.get("key") ?? "");
  const existing = await kv.get(key);
  if (existing === null)
    return redirect(`${page}?error=${encodeURIComponent("That link no longer exists.")}`);
  await releaseReverseIndex(kv, existing, key);
  await kv.delete(key);
  return redirect(`${page}?notice=${encodeURIComponent(`Deleted /${key}.`)}`);
}

async function toggleLink(ctx, request, env, form) {
  const { kv, page } = ctx;
  const auth = await authorizeRequest(request, env, WRITE_GRANT);
  if (!auth.ok) return new Response(auth.message, { status: auth.status });
  const key = String(form.get("key") ?? "");
  const existing = await kv.get(key);
  if (existing === null)
    return redirect(`${page}?error=${encodeURIComponent("That link no longer exists.")}`);
  const current = parseLinkValue(existing);
  const next = { ...current, enabled: !current.enabled };
  if (!next.enabled) await releaseReverseIndex(kv, existing, key);
  await kv.put(key, encodeLinkValue(next));
  return redirect(
    `${page}?notice=${encodeURIComponent(`${next.enabled ? "Enabled" : "Disabled"} /${key}.`)}`
  );
}

export async function handleLinksPage(
  request,
  env,
  { homePath = "/", worker, kv = env.LINKS } = {}
) {
  const url = new URL(request.url);
  const page = linksPagePath(homePath);
  const ctx = { kv, worker, page, homePath };

  if (url.pathname === page && (request.method === "GET" || request.method === "HEAD")) {
    const auth = await authorizeRequest(request, env, READ_GRANT);
    if (!auth.ok) return redirect(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`);
    return renderPage(ctx, {
      cursor: url.searchParams.get("cursor") ?? "",
      editKey: url.searchParams.get("edit") ?? "",
      notice: url.searchParams.get("notice") ?? "",
      error: url.searchParams.get("error") ?? "",
    });
  }

  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const form = await request.formData();
  if (url.pathname === `${page}/row`) return addRow(ctx, request, env, form);
  if (url.pathname === `${page}/save`) return saveLink(ctx, request, env, form);
  if (url.pathname === `${page}/delete`) return deleteLink(ctx, request, env, form);
  if (url.pathname === `${page}/toggle`) return toggleLink(ctx, request, env, form);
  return new Response("Not found", { status: 404 });
}
