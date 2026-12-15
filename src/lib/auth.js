import { createPattern, KvTokenStore } from "@dytsou/pattern";
import { adminRoles, patternAdmin } from "@dytsou/pattern/hono";
import { log, logError } from "./observability.js";

export const ADMIN_BASE_PATH = "/admin";

const ADMIN_GRANTS = [
  { method: "GET", path: "/admin/**" },
  { method: "POST", path: "/admin/**" },
];

const MEMBER_GRANTS = [
  { method: "POST", path: "/" },
  { method: "POST", path: "/shorten" },
  { method: "GET", path: "/settings/api/**" },
  { method: "POST", path: "/settings/api/**" },
  { method: "PUT", path: "/settings/api/**" },
];

const ROLE_OPTIONS = {
  basePath: ADMIN_BASE_PATH,
  owner: { grants: [...ADMIN_GRANTS, ...MEMBER_GRANTS], days: 90 },
  member: { grants: MEMBER_GRANTS, days: 30 },
};

const UNAUTHENTICATED_REASONS = new Set(["missing_token", "invalid_token", "expired", "revoked"]);

function tokenStore(kv) {
  return new KvTokenStore(kv, { requireRecord: true });
}

export function createAuthPattern(env) {
  return createPattern({
    secret: env.PATTERN_SECRET,
    store: tokenStore(env.TOKENS),
    roles: adminRoles(ROLE_OPTIONS),
  });
}

function isConfigured(env) {
  return Boolean(env?.PATTERN_SECRET && env?.TOKENS);
}

function bearerToken(request) {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
  return match?.[1];
}

function denied(status, reason) {
  const message =
    status === 401
      ? "A valid access token is required"
      : status === 403
        ? "This access token cannot use this endpoint"
        : "Authentication is not configured";
  return { ok: false, status, message, reason };
}

export async function authorizeRequest(request, env) {
  if (!isConfigured(env)) return denied(503, "auth_unconfigured");

  const path = new URL(request.url).pathname;
  let decision;
  try {
    const pattern = await createAuthPattern(env);
    decision = await pattern.decide(bearerToken(request), request.method, path);
  } catch (error) {
    logError("auth.unavailable", error);
    return denied(503, "auth_unavailable");
  }

  if (decision.allow) return { ok: true };
  const status = UNAUTHENTICATED_REASONS.has(decision.reason) ? 401 : 403;
  return denied(status, decision.reason);
}

const adminApp = patternAdmin({
  basePath: ADMIN_BASE_PATH,
  secret: (c) => c.env.PATTERN_SECRET,
  store: (c) => tokenStore(c.env.TOKENS),
  owner: ROLE_OPTIONS.owner,
  member: ROLE_OPTIONS.member,
});

export function isAdminPath(pathname) {
  return pathname === ADMIN_BASE_PATH || pathname.startsWith(`${ADMIN_BASE_PATH}/`);
}

export function handleAdminRequest(request, env) {
  if (!isConfigured(env)) {
    log("error", "auth.admin_unconfigured", {});
    return new Response(
      JSON.stringify({ status: 503, message: "Authentication is not configured" }),
      {
        status: 503,
        headers: { "content-type": "application/json;charset=UTF-8" },
      }
    );
  }
  return adminApp.fetch(request, env);
}
