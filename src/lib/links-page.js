import { css, Style } from "hono/css";
import { html } from "hono/html";
import { HtmlEscapedCallbackPhase, resolveCallback } from "hono/utils/html";
import { authorizeRequest, LOGIN_PATH } from "./auth.js";
import { randomString, sha512 } from "./crypto.js";
import {
  encodeLinkValue,
  encodeRulesValue,
  encodeSplitValue,
  fallbackWeight,
  MAX_WEIGHT,
  parseLinkValue,
  singleLink,
  validateIpRules,
  validateSplit,
} from "./split-links.js";
import { isValidCustomSlug, isValidUrl } from "./validate.js";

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

const pageStyles = css`
  :-hono-global {
    :root {
      color-scheme: light dark;
      font-family: system-ui, sans-serif;
    }
    body {
      margin: 0;
      background: #f6f6f4;
      color: #1c1c1a;
    }
    main {
      max-width: 1000px;
      margin: 0 auto;
      padding: 24px 16px 48px;
    }
    a {
      color: inherit;
    }
    h1 {
      font-size: 1.5rem;
      margin: 0.5rem 0;
    }
    h2 {
      font-size: 1.1rem;
      margin: 1.5rem 0 0.5rem;
    }
    input,
    select {
      box-sizing: border-box;
      padding: 8px;
      font: inherit;
      border: 1px solid #8a8a84;
      border-radius: 6px;
      background: #fff;
      color: inherit;
    }
    label {
      display: block;
      font-weight: 600;
      margin: 10px 0 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
      border-radius: 8px;
    }
    th,
    td {
      text-align: left;
      vertical-align: top;
      padding: 8px;
      border-bottom: 1px solid #e4e4de;
      font-size: 14px;
    }
    button {
      padding: 8px 14px;
      font: inherit;
      font-weight: 600;
      border: 0;
      border-radius: 6px;
      background: #1c1c1a;
      color: #f6f6f4;
      cursor: pointer;
    }
    @media (prefers-color-scheme: dark) {
      body {
        background: #161614;
        color: #ecece8;
      }
      table,
      input,
      select {
        background: #1f1f1c;
        border-color: #6b6b65;
      }
      th,
      td {
        border-color: #33332f;
      }
      button {
        background: #ecece8;
        color: #161614;
      }
    }
  }
`;

const card = css`
  background: #fff;
  border: 1px solid #d4d4ce;
  border-radius: 8px;
  padding: 16px;
  margin-top: 12px;
  @media (prefers-color-scheme: dark) {
    background: #1f1f1c;
    border-color: #6b6b65;
  }
`;

const columns = css`
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
`;

const columnHead = css`
  display: flex;
  gap: 8px;
  font-size: 0.85rem;
  color: #6b6b65;
  margin-bottom: 4px;
  @media (prefers-color-scheme: dark) {
    color: #a4a49c;
  }
`;

const grow = css`
  flex: 1;
  min-width: 0;
`;

const weightCol = css`
  flex: 0 0 7rem;
  width: 7rem;
`;

const readonlyWeight = css`
  box-sizing: border-box;
  flex: 0 0 7rem;
  width: 7rem;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding: 8px;
  border: 1px solid #8a8a84;
  border-radius: 6px;
  background: #ecece8;
  color: #6b6b65;
  user-select: none;
  @media (prefers-color-scheme: dark) {
    background: #2a2a27;
    border-color: #6b6b65;
    color: #a4a49c;
  }
`;

const switchHead = css`
  flex: 0 0 72px;
  width: 72px;
`;

const switchToggle = css`
  position: relative;
  display: inline-block;
  flex: 0 0 72px;
  width: 72px;
  height: 26px;
  margin: 0;
  font-weight: 400;
  & input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  & span {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: #6b6b65;
    pointer-events: none;
    transition: background 0.15s;
  }
  & span::before {
    content: "OFF";
    position: absolute;
    top: 0;
    right: 9px;
    line-height: 26px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #fff;
  }
  & span::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.15s;
  }
  & input:checked + span {
    background: #1d6b32;
  }
  & input:checked + span::before {
    content: "ON";
    left: 9px;
    right: auto;
  }
  & input:checked + span::after {
    transform: translateX(46px);
  }
  & input:disabled {
    cursor: default;
  }
  & input:focus-visible + span {
    outline: 2px solid #1d6b32;
    outline-offset: 2px;
  }
`;

const muted = css`
  color: #6b6b65;
  @media (prefers-color-scheme: dark) {
    color: #a4a49c;
  }
`;

const enabledText = css`
  color: #1d6b32;
  @media (prefers-color-scheme: dark) {
    color: #7bd38f;
  }
`;

const disabledText = css`
  color: #8a1c1c;
  @media (prefers-color-scheme: dark) {
    color: #ff9a9a;
  }
`;

const actions = css`
  white-space: nowrap;
  & form {
    display: inline;
    margin-left: 8px;
  }
`;

const buttons = css`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
`;

const secondary = css`
  background: #e4e4de;
  color: #1c1c1a;
  @media (prefers-color-scheme: dark) {
    background: #33332f;
    color: #ecece8;
  }
`;

const danger = css`
  background: #8a1c1c;
  color: #fff;
  @media (prefers-color-scheme: dark) {
    background: #b03a3a;
  }
`;

const noticeBox = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #e4f1e6;
  @media (prefers-color-scheme: dark) {
    background: #1f3a25;
  }
`;

const errorBox = css`
  padding: 10px 12px;
  border-radius: 6px;
  background: #f7dada;
  color: #7a1313;
  @media (prefers-color-scheme: dark) {
    background: #4a1d1d;
    color: #ffd6d6;
  }
`;

const linkForm = css`
  &:has(#mode option[value="single"]:checked) [data-modes]:not([data-modes~="single"]),
  &:has(#mode option[value="ab"]:checked) [data-modes]:not([data-modes~="ab"]),
  &:has(#mode option[value="rules"]:checked) [data-modes]:not([data-modes~="rules"]) {
    display: none;
  }
  &:has(#mode option[value="ab"]:checked)
    [data-variant]:has(input[type="checkbox"]:not(:checked))
    input:not([type="checkbox"]),
  &:has(#mode option[value="rules"]:checked)
    [data-rule]:has(input[type="checkbox"]:not(:checked))
    input:not([type="checkbox"]) {
    opacity: 0.5;
  }
`;

const lineBreak = html`<br />`;

const fallbackScript = html`<script>
  (() => {
    const form = document.getElementById("link-form");
    const remaining = document.getElementById("fallback-weight");
    const sync = () => {
      const mode = form.querySelector("#mode").value;
      let total = 0;
      for (const row of form.querySelectorAll("[data-variant], [data-rule]")) {
        const on = row.querySelector('input[type="checkbox"]').checked;
        const isVariant = row.hasAttribute("data-variant");
        const locked = !on && (isVariant ? mode === "ab" : mode === "rules");
        for (const field of row.querySelectorAll('input:not([type="checkbox"])')) {
          field.readOnly = locked;
        }
        if (isVariant && on) total += Number(row.querySelector('input[name="weight"]').value) || 0;
      }
      remaining.textContent = String(100 - total);
    };
    form.addEventListener("input", sync);
    form.addEventListener("change", sync);
    sync();
  })();
</script>`;

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

function blankDraft() {
  return {
    mode: "ab",
    key: "",
    variants: [{ url: "", weight: "50", enabled: true }],
    rules: [{ cidr: "", url: "", enabled: true }],
    fallback: "",
  };
}

function draftFromLink(key, value) {
  const link = parseLinkValue(value);
  const draft = blankDraft();
  draft.key = key;
  if (link.type === "single") {
    draft.mode = "single";
    draft.variants = [{ url: link.url, weight: "100", enabled: true }];
  } else if (link.type === "split") {
    draft.mode = "ab";
    draft.variants = link.variants.map((variant) => ({
      url: variant.url,
      weight: String(variant.weight),
      enabled: variant.enabled,
    }));
  } else {
    draft.mode = "rules";
    draft.rules = link.rules.length
      ? link.rules.map((rule) => ({ cidr: rule.cidr, url: rule.url, enabled: rule.enabled }))
      : [{ cidr: "", url: "", enabled: true }];
  }
  if (link.type !== "single") draft.fallback = link.fallback ?? "";
  return draft;
}

function readDraft(form) {
  const urls = form.getAll("url").map((value) => String(value).trim());
  const weights = form.getAll("weight").map((value) => String(value).trim());
  const cidrs = form.getAll("cidr").map((value) => String(value).trim());
  const ruleUrls = form.getAll("rule_url").map((value) => String(value).trim());
  const variantOn = new Set(form.getAll("variant_on").map(String));
  const ruleOn = new Set(form.getAll("rule_on").map(String));
  const variantCount = Math.max(urls.length, weights.length, 1);
  const ruleCount = Math.max(cidrs.length, ruleUrls.length, 1);
  return {
    mode: String(form.get("mode") ?? "ab"),
    key: String(form.get("key") ?? "").trim(),
    variants: Array.from({ length: variantCount }, (_, index) => ({
      url: urls[index] ?? "",
      weight: weights[index] ?? "",
      enabled: variantOn.has(String(index)),
    })),
    rules: Array.from({ length: ruleCount }, (_, index) => ({
      cidr: cidrs[index] ?? "",
      url: ruleUrls[index] ?? "",
      enabled: ruleOn.has(String(index)),
    })),
    fallback: String(
      form.get(String(form.get("mode")) === "rules" ? "ip_fallback" : "fallback") ?? ""
    ).trim(),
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
    lines = [link.url];
  } else if (link.type === "split") {
    label = "A/B split";
    const rest = fallbackWeight(link.variants);
    lines = link.variants.map((variant) =>
      variant.enabled
        ? html`${variant.url} <span class="${muted}">${variant.weight}%</span>`
        : html`<span class="${muted}">${variant.url} ${variant.weight}% off</span>`
    );
    lines.push(
      html`${link.fallback} <span class="${muted}">${rest > 0 ? `${rest}% rest` : "unused"}</span>`
    );
  } else {
    label = "IP rules";
    lines = link.rules.map((rule) =>
      rule.enabled
        ? html`${rule.cidr} → ${rule.url}`
        : html`<span class="${muted}">${rule.cidr} → ${rule.url} off</span>`
    );
    lines.push(html`<span class="${muted}">everyone else →</span> ${link.fallback}`);
  }
  return {
    label,
    details: lines.flatMap((line, index) => (index ? [lineBreak, line] : [line])),
    enabled: link.enabled,
  };
}

async function pageHtml({ page, homePath, draft, editing, rows, nextCursor, notice, error }) {
  const variantLocked = (variant) => (!variant.enabled && draft.mode === "ab" ? "readonly" : "");
  const ruleLocked = (rule) => (!rule.enabled && draft.mode === "rules" ? "readonly" : "");
  const variantRows = draft.variants.map(
    (variant, index) =>
      html`<div class="${columns}" data-variant data-modes="${index === 0 ? "single ab" : "ab"}">
        <input
          class="${grow}"
          name="url"
          type="url"
          placeholder="https://example.com/a"
          value="${variant.url}"
          ${variantLocked(variant)}
        />
        <input
          class="${weightCol}"
          name="weight"
          data-modes="ab"
          type="number"
          min="1"
          max="${MAX_WEIGHT}"
          placeholder="%"
          value="${variant.weight}"
          ${variantLocked(variant)}
        />
        <span class="${switchToggle}" data-modes="ab">
          <input
            type="checkbox"
            name="variant_on"
            value="${index}"
            aria-label="Destination ${index + 1} on"
            ${variant.enabled ? "checked" : ""}
          />
          <span></span>
        </span>
      </div>`
  );
  const ruleRows = draft.rules.map(
    (rule, index) =>
      html`<div class="${columns}" data-rule>
        <input
          class="${grow}"
          name="cidr"
          placeholder="203.0.113.0/24 or 2001:db8::/32"
          value="${rule.cidr}"
          ${ruleLocked(rule)}
        />
        <input
          class="${grow}"
          name="rule_url"
          type="url"
          placeholder="https://example.com/vip"
          value="${rule.url}"
          ${ruleLocked(rule)}
        />
        <span class="${switchToggle}">
          <input
            type="checkbox"
            name="rule_on"
            value="${index}"
            aria-label="IP rule ${index + 1} on"
            ${rule.enabled ? "checked" : ""}
          />
          <span></span>
        </span>
      </div>`
  );
  const remaining =
    MAX_WEIGHT -
    draft.variants
      .filter((variant) => variant.enabled)
      .reduce((sum, variant) => sum + (Number(variant.weight) || 0), 0);
  const tableRows = rows.map(({ key, value }) => {
    const described = describeLink(value);
    return html`<tr>
      <td><a href="/${key}">/${key}</a></td>
      <td>
        ${described.label}<br /><span class="${described.enabled ? enabledText : disabledText}"
          >${described.enabled ? "Enabled" : "Disabled"}</span
        >
      </td>
      <td>${described.details}</td>
      <td class="${actions}">
        <a href="${page}?edit=${encodeURIComponent(key)}">Edit</a>
        <form method="post" action="${page}/toggle">
          <input type="hidden" name="key" value="${key}" />
          <button type="submit" class="${secondary}">
            ${described.enabled ? "Disable" : "Enable"}
          </button>
        </form>
        <form method="post" action="${page}/delete">
          <input type="hidden" name="key" value="${key}" />
          <button type="submit" class="${danger}">Delete</button>
        </form>
      </td>
    </tr>`;
  });
  return resolveCallback(
    await html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>Short links</title>
          ${Style()} ${pageStyles}
        </head>
        <body>
          <main>
            <p><a href="${homePath}">← Shorten URL</a></p>
            <h1>Short links</h1>
            <p class="${muted}">Changes can take about a minute to reach every location.</p>
            ${notice ? html`<p class="${noticeBox}" role="status">${notice}</p>` : ""}
            ${error ? html`<p class="${errorBox}" role="alert">${error}</p>` : ""}
            <section class="${card}">
              <h2>${editing ? `Edit /${draft.key}` : "New short link"}</h2>
              <form
                id="link-form"
                class="${linkForm}"
                method="post"
                action="${page}/save"
                novalidate
              >
                <input type="hidden" name="intent" value="${editing ? "update" : "create"}" />
                <label for="key">Key</label>
                <input
                  id="key"
                  name="key"
                  value="${draft.key}"
                  ${editing ? "readonly" : ""}
                  placeholder="leave blank to generate"
                />
                <label for="mode">Type</label>
                <select id="mode" name="mode">
                  <option value="single" ${draft.mode === "single" ? "selected" : ""}>
                    Single destination
                  </option>
                  <option value="ab" ${draft.mode === "ab" ? "selected" : ""}>
                    A/B split by weight
                  </option>
                  <option value="rules" ${draft.mode === "rules" ? "selected" : ""}>
                    IP rules with default
                  </option>
                </select>

                <section data-modes="single ab">
                  <h2 data-modes="single">Destination</h2>
                  <h2 data-modes="ab">Destinations</h2>
                  <p class="${muted}" data-modes="single">
                    Disabling this link makes it return 404.
                  </p>
                  <p class="${muted}" data-modes="ab">
                    Weights are percentages of visitors. The fallback takes whatever the enabled
                    destinations do not. Turning a destination off gives its share to the fallback.
                    Switching the A/B test off on the Routing switches page sends every A/B link to
                    its fallback. Disabling the whole link returns 404.
                  </p>
                  <div class="${columnHead}">
                    <span class="${grow}">Destination URL</span>
                    <span class="${weightCol}" data-modes="ab">Weight (%)</span>
                    <span class="${switchHead}" data-modes="ab"></span>
                  </div>
                  ${variantRows}
                  <div class="${buttons}" data-modes="ab">
                    <button
                      type="submit"
                      class="${secondary}"
                      formaction="${page}/row"
                      name="add"
                      value="variant"
                    >
                      + Add destination
                    </button>
                  </div>
                  <div data-modes="ab">
                    <label for="fallback">Fallback</label>
                    <div class="${columns}">
                      <input
                        id="fallback"
                        class="${grow}"
                        name="fallback"
                        type="url"
                        placeholder="https://example.com/fallback"
                        value="${draft.fallback}"
                      />
                      <span
                        class="${readonlyWeight}"
                        title="Set by the other destinations; not editable"
                        ><output id="fallback-weight">${remaining}</output>%</span
                      >
                      <span class="${switchToggle}" title="The fallback is always on">
                        <input type="checkbox" checked disabled aria-label="Fallback always on" />
                        <span></span>
                      </span>
                    </div>
                  </div>
                </section>

                <section data-modes="rules">
                  <h2>IP rules</h2>
                  <p class="${muted}">
                    Checked top to bottom. The first enabled range that matches goes to its
                    destination. Disabling the whole link returns 404.
                  </p>
                  <div class="${columnHead}">
                    <span class="${grow}">IP address or range</span>
                    <span class="${grow}">Destination URL</span>
                    <span class="${switchHead}"></span>
                  </div>
                  ${ruleRows}
                  <div class="${buttons}">
                    <button
                      type="submit"
                      class="${secondary}"
                      formaction="${page}/row"
                      name="add"
                      value="rule"
                    >
                      + Add IP rule
                    </button>
                  </div>
                  <label for="ip_fallback">Everyone else</label>
                  <p class="${muted}">
                    Used when no enabled rule matches, and for every visitor while the IP routing
                    switch is off.
                  </p>
                  <input
                    id="ip_fallback"
                    class="${grow}"
                    name="ip_fallback"
                    type="url"
                    value="${draft.fallback}"
                  />
                </section>
                <div class="${buttons}"><button type="submit">Save link</button></div>
              </form>
            </section>
            <h2>Existing links</h2>
            <table>
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Type</th>
                  <th>Destinations</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  tableRows.length
                    ? tableRows
                    : html`<tr>
                        <td colspan="4" class="${muted}">No links yet.</td>
                      </tr>`
                }
              </tbody>
            </table>
            ${nextCursor ? html`<p><a href="${page}?cursor=${encodeURIComponent(nextCursor)}">Next page →</a></p>` : ""}
          </main>
          ${fallbackScript}
        </body>
      </html> `,
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {}
  );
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
    await pageHtml({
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
  if (String(form.get("add")) === "rule") draft.rules.push({ cidr: "", url: "", enabled: true });
  else draft.variants.push({ url: "", weight: "", enabled: true });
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

  let value;
  if (draft.mode === "single") {
    const url = draft.variants[0]?.url ?? "";
    if (!url) return fail("Add a destination URL.");
    if (!isValidUrl(url)) return fail(`Invalid destination URL: ${url}`);
    value = encodeLinkValue(singleLink(url, enabled));
  } else if (draft.mode === "ab") {
    const checked = validateSplit(draft.variants, draft.fallback);
    if (!checked.ok) return fail(checked.errors.join(" "));
    value = encodeSplitValue(checked.variants, enabled, checked.fallback);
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
