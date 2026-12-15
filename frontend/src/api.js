export const DEFAULT_SHORTEN_PATH = "/";
const FALLBACK_ORIGIN = "http://localhost";

function firstNonEmpty(...values) {
  return values.find((value) => typeof value === "string" && value.trim())?.trim() || "";
}

function readMeta(documentRef, name) {
  const element = documentRef?.querySelector?.(`meta[name="${name}"]`);
  return element?.getAttribute?.("content")?.trim() || "";
}

function readEnv(env, key) {
  return typeof env?.[key] === "string" ? env[key].trim() : "";
}

function normalizeOrigin(value, fallback) {
  if (!value) return fallback;

  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return fallback;
    }
    return url.origin;
  } catch {
    return fallback;
  }
}

function stripTrailingSlashes(pathname) {
  let end = pathname.length;
  while (end > 0 && pathname[end - 1] === "/") end -= 1;
  return pathname.slice(0, end) || "/";
}

export function normalizePath(value, fallback = "/") {
  const candidate = String(value || "").trim();
  if (!candidate?.startsWith("/")) return fallback;

  try {
    const url = new URL(candidate, "https://shorten-url.invalid");
    if (url.search || url.hash) return fallback;
    return stripTrailingSlashes(url.pathname);
  } catch {
    return fallback;
  }
}

function buildShortenPath() {
  return typeof __SHORTEN_API_PATH__ === "string" ? __SHORTEN_API_PATH__ : "";
}

export function createFrontendConfig({
  windowRef = typeof window === "undefined" ? undefined : window,
  documentRef = typeof document === "undefined" ? undefined : document,
  env = import.meta.env || {},
} = {}) {
  const currentOrigin = windowRef?.location?.origin || FALLBACK_ORIGIN;
  const configuredOrigin = firstNonEmpty(
    readEnv(env, "VITE_WORKER_ORIGIN"),
    readMeta(documentRef, "shorten-url-worker-origin")
  );
  const pathname = windowRef?.location?.pathname || "/";
  const currentPath = normalizePath(pathname, "/");
  const defaultHomePath = configuredOrigin ? "/" : currentPath;
  const homePath = normalizePath(
    firstNonEmpty(
      readEnv(env, "VITE_WORKER_HOME_PATH"),
      readMeta(documentRef, "shorten-url-home-path")
    ),
    defaultHomePath
  );
  const shortenApiPath = normalizePath(
    firstNonEmpty(
      readEnv(env, "VITE_WORKER_SHORTEN_PATH"),
      buildShortenPath(),
      readMeta(documentRef, "shorten-url-shorten-path")
    ),
    homePath
  );
  const workerOrigin = normalizeOrigin(configuredOrigin, currentOrigin);

  return {
    workerOrigin,
    workerOriginConfigured: Boolean(configuredOrigin),
    homePath,
    shortenApiPath,
  };
}

export function workerUrl(path, config) {
  const workerOrigin = config?.workerOrigin || FALLBACK_ORIGIN;
  const normalizedPath = normalizePath(path, "/");
  return new URL(normalizedPath, `${workerOrigin}/`).href;
}

export class WorkerApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = "WorkerApiError";
    this.status = status;
    this.body = body;
  }
}

export function errorMessage(body, status, fallback = "The request could not be completed") {
  let message = "";
  if (typeof body?.message === "string") {
    message = body.message.trim();
  } else if (typeof body?.error === "string") {
    message = body.error.trim();
  }
  if (message) return message;
  return status ? `${fallback} (${status})` : fallback;
}

async function readResponseBody(response) {
  if (typeof response?.text === "function") {
    const raw = await response.text();
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch {
      return { message: raw.slice(0, 240) };
    }
  }
  if (typeof response?.json === "function") return response.json();
  return {};
}

export async function requestJson(
  url,
  { fetchImpl = globalThis.fetch, method = "GET", body } = {}
) {
  if (typeof fetchImpl !== "function") throw new Error("Fetch is not available");

  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetchImpl(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = await readResponseBody(response);
  if (!response.ok) {
    throw new WorkerApiError(
      errorMessage(responseBody, response.status),
      response.status,
      responseBody
    );
  }
  return responseBody;
}

export async function shortenUrl({ url, customSlug }, config, fetchImpl = globalThis.fetch) {
  const payload = { url: url.trim() };
  if (customSlug?.trim()) payload.custom_slug = customSlug.trim();

  const result = await requestJson(workerUrl(config.shortenApiPath, config), {
    fetchImpl,
    method: "POST",
    body: payload,
  });
  if (typeof result?.short_url !== "string" || !result.short_url) {
    throw new WorkerApiError("The Worker returned an invalid short URL", 502, result);
  }
  return result.short_url;
}

export function linksPageHref(homePath = "/") {
  const base = String(homePath || "/").replace(/\/+$/, "");
  return `${base}/links`;
}

export function flagshipPageHref(homePath = "/") {
  const base = String(homePath || "/").replace(/\/+$/, "");
  return `${base}/flagship`;
}
