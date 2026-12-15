import {
  APP_GRANT,
  LOGIN_PATH,
  authorizeRequest,
  handleAdminRequest,
  isAdminPath,
} from "./auth.js";
import { handleLoginRequest } from "./pat-login.js";
import { flagshipPagePath, handleFlagshipPage } from "./flagship-page.js";
import { handleLinksPage, linksPagePath } from "./links-page.js";
import { fetchFrontendAsset, isFrontendAssetPath } from "./assets.js";
import { createFlagRoutes } from "./flag-routes.js";
import { createFlagshipAdapter } from "./flagship.js";
import { createRoutingSwitches } from "./routing-switches.js";
import { endpointsFromFrontend } from "./endpoints.js";
import { createShortener } from "./shortener.js";
import { createRuntimeConfig } from "./runtime-config.js";

const API_DOC_PATHS = new Set(["/api/", "/api/index.html", "/api/openapi.yaml"]);
const ABOUT_DOC_PATHS = new Set(["/about", "/about.html"]);

async function handleEarlyRequest({
  request,
  requestURL,
  env,
  shortener,
  flagRoutes,
  authorize,
  homePath,
  shortenPath,
  worker,
}) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: shortener.htmlHeaders() });
  }

  if (isAdminPath(requestURL.pathname)) return handleAdminRequest(request, env);
  if (requestURL.pathname === LOGIN_PATH) return handleLoginRequest(request, env, homePath);
  const linksPage = linksPagePath(homePath);
  if (requestURL.pathname === linksPage || requestURL.pathname.startsWith(`${linksPage}/`)) {
    return handleLinksPage(request, env, { homePath, worker });
  }
  const flagshipPage = flagshipPagePath(homePath);
  if (requestURL.pathname === flagshipPage || requestURL.pathname.startsWith(`${flagshipPage}/`)) {
    return handleFlagshipPage(request, env, { homePath });
  }
  if (request.method === "POST") {
    const authorization = await authorize(request);
    if (!authorization.ok) {
      return shortener.jsonResponse(
        { status: authorization.status, message: authorization.message },
        authorization.status
      );
    }
  }

  const settingsResponse = flagRoutes.handleSettings(request, requestURL.pathname);
  if (settingsResponse) return settingsResponse;

  if (request.method === "POST") {
    return shortener.handleShorten(request, requestURL, {
      apiPath: requestURL.pathname,
      allowedApiPaths: [shortenPath],
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (requestURL.pathname === "/api") {
    return Response.redirect(new URL(`/api/${requestURL.search}`, requestURL), 308);
  }
  if (requestURL.pathname === "/about/") {
    return Response.redirect(new URL(`/about${requestURL.search}`, requestURL), 308);
  }
  if (ABOUT_DOC_PATHS.has(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, "/about");
  }
  if (API_DOC_PATHS.has(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, requestURL.pathname);
  }
  return null;
}

async function handlePageRequest({
  request,
  requestURL,
  env,
  shortener,
  flagRoutes,
  homePath,
  shortenPath,
}) {
  const reservedPaths = [homePath, shortenPath].filter(
    (path, index, all) => path !== "/" && all.indexOf(path) === index
  );
  if (requestURL.pathname === homePath && (request.method === "GET" || request.method === "HEAD")) {
    const authorization = await authorizeRequest(request, env, APP_GRANT);
    if (!authorization.ok) {
      const login = `${LOGIN_PATH}?next=${encodeURIComponent(homePath)}`;
      return Response.redirect(new URL(login, requestURL), 302);
    }
  }
  const path = requestURL.pathname.split("/")[1] || "";
  const variantResponse = await flagRoutes.evaluateShortening(request, requestURL.pathname, () =>
    fetchFrontendAsset(env, request, "/")
  );
  if (variantResponse) return variantResponse;
  if (requestURL.pathname === homePath) return fetchFrontendAsset(env, request, "/");
  if (requestURL.pathname === "/" && homePath !== "/") {
    return fetchFrontendAsset(env, request, "/docs/index.html");
  }
  if (requestURL.pathname === "/favicon.ico") {
    return Response.redirect(new URL("/favicon.svg", request.url), 302);
  }
  if (isFrontendAssetPath(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, requestURL.pathname);
  }
  if (
    requestURL.pathname === "/api" ||
    requestURL.pathname.startsWith("/api/") ||
    reservedPaths.some(
      (reserved) =>
        requestURL.pathname === reserved || requestURL.pathname.startsWith(`${reserved}/`)
    )
  ) {
    return shortener.jsonResponse({ status: 404, message: "API route not found" }, 404);
  }
  return shortener.handleShortUrlRedirect(request, path, requestURL.search);
}

/**
 * Compose the shared Worker request handler.
 *
 * Entrypoints provide only configuration overrides; route behavior lives here
 * so the production and example Workers cannot silently diverge.
 */
export function createWorkerHandler({
  config: fixedConfig,
  configOverrides = {},
  flagshipAdapter,
} = {}) {
  return async function workerHandler(request, env = {}) {
    const config = fixedConfig || createRuntimeConfig(env, configOverrides);
    const requestURL = new URL(request.url);
    const endpoints = endpointsFromFrontend(config.frontend);
    const homePath = config.frontend.homePath || "/";
    const shortenPath = config.frontend.shortenPath || homePath;
    const authorize = (authorizedRequest) =>
      authorizeRequest(
        authorizedRequest,
        env,
        new URL(authorizedRequest.url).pathname === shortenPath ? APP_GRANT : undefined
      );
    const shortener = createShortener({
      worker: {
        ...config.worker,
        safe_browsing_api_key: env.SAFE_BROWSING_API_KEY ?? config.worker.safe_browsing_api_key,
      },
      endpoints,
      kv: env.LINKS,
      routingSwitches: createRoutingSwitches({ env }),
    });
    const flagRoutes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: homePath,
      shortener,
      adapter: flagshipAdapter || createFlagshipAdapter(env),
      authorize,
    });

    const earlyResponse = await handleEarlyRequest({
      shortenPath,
      request,
      requestURL,
      env,
      shortener,
      flagRoutes,
      authorize,
      homePath,
      worker: config.worker,
    });
    if (earlyResponse) return earlyResponse;
    return handlePageRequest({
      shortenPath,
      request,
      requestURL,
      env,
      shortener,
      flagRoutes,
      homePath,
    });
  };
}
