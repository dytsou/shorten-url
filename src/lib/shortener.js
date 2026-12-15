import { createKvStore } from "./kv.js";
import { log, logError, traceSpan } from "./observability.js";
import { createResponses } from "./responses.js";
import { isUrlSafe } from "./safety.js";
import {
  clientIp,
  encodeLinkValue,
  encodeRulesValue,
  encodeSplitValue,
  matchIpRule,
  parseLinkValue,
  pickVariant,
  readCookie,
  singleLink,
  splitBuckets,
  VISITOR_COOKIE,
  validateFallback,
  validateIpRules,
  validateSplit,
  visitorCookie,
} from "./split-links.js";
import { isValidCustomSlug, isValidUrl } from "./validate.js";

function redirectResponse(destination, setCookie) {
  const headers = { Location: new URL(destination).href };
  if (setCookie) headers["Set-Cookie"] = setCookie;
  return new Response(null, { status: 302, headers });
}

export function createShortener({
  worker,
  endpoints,
  kv,
  routingSwitches = { isOn: async () => true },
}) {
  const responses = createResponses({ worker, endpoints });
  const kvStore = createKvStore({ worker, kv });
  const reservedSlugSet = new Set(worker.reserved_slugs.map((s) => s.toLowerCase()));
  const { jsonResponse, fetchInterstitial, errorResponse, notFound } = responses;
  const { resolveShortKey, saveUrl } = kvStore;

  function respondToSaveError(errorCode, request) {
    if (errorCode === "CUSTOM_SLUG_EXISTS") {
      return errorResponse("Custom slug already exists", 400, request);
    }
    if (errorCode === "KV_ERROR") {
      return errorResponse("Database error occurred", 500, request);
    }
    return errorResponse("Error: Reach the KV write limitation", 500, request);
  }

  async function validateCustomSlug(customSlug, request) {
    if (!customSlug) return { customSlug: null };
    if (!worker.custom_link) {
      return { error: await errorResponse("Custom URLs are disabled", 400, request) };
    }
    if (!isValidCustomSlug(customSlug, worker, reservedSlugSet)) {
      return { error: await errorResponse("Invalid custom slug format", 400, request) };
    }
    return { customSlug };
  }

  async function validateShortenPayload(body, request) {
    const mode = body.mode ?? "single";
    const enabled = body.enabled !== false;

    if (mode === "ab") {
      const slug = await validateCustomSlug(body.custom_slug || null, request);
      if (slug.error) return slug;
      const checked = validateSplit(
        Array.isArray(body.variants) ? body.variants : [],
        body.fallback
      );
      if (!checked.ok)
        return { error: await errorResponse(checked.errors.join(" "), 400, request) };
      return {
        customSlug: slug.customSlug,
        routedValue: encodeSplitValue(checked.variants, enabled, checked.fallback),
      };
    }

    if (mode === "ip") {
      const slug = await validateCustomSlug(body.custom_slug || null, request);
      if (slug.error) return slug;
      const fallbackCheck = validateFallback(body.fallback);
      if (!fallbackCheck.ok) {
        return { error: await errorResponse(fallbackCheck.errors.join(" "), 400, request) };
      }
      const checked = validateIpRules(
        Array.isArray(body.rules) ? body.rules : [],
        fallbackCheck.fallback ?? body.url
      );
      if (!checked.ok)
        return { error: await errorResponse(checked.errors.join(" "), 400, request) };
      return {
        customSlug: slug.customSlug,
        routedValue: encodeRulesValue(checked.rules, checked.fallback, enabled),
      };
    }

    if (mode !== "single") {
      return { error: await errorResponse("Unknown mode. Use single, ab, or ip.", 400, request) };
    }
    if (body.fallback) {
      return {
        error: await errorResponse(
          "Single destinations have no fallback. A disabled link returns 404.",
          400,
          request
        ),
      };
    }

    const longUrl = body.url;
    if (!longUrl) return { error: await errorResponse("URL is required", 400, request) };
    if (!isValidUrl(longUrl)) {
      return { error: await errorResponse("Invalid URL format", 400, request) };
    }

    const slug = await validateCustomSlug(body.custom_slug || null, request);
    if (slug.error) return slug;
    if (!enabled) {
      return {
        customSlug: slug.customSlug,
        routedValue: encodeLinkValue(singleLink(longUrl, false)),
      };
    }
    return { longUrl, customSlug: slug.customSlug };
  }

  async function handleShorten(
    request,
    requestURL,
    { apiPath = "/", allowedApiPaths = ["/"] } = {}
  ) {
    return traceSpan("shorten", async (span) => {
      if (span.isTraced) span.setAttribute("api.path", apiPath);

      const allowedPaths =
        allowedApiPaths instanceof Set ? allowedApiPaths : new Set(allowedApiPaths);
      if (!allowedPaths.has(apiPath)) {
        return jsonResponse({ status: 404, message: "Invalid API path" }, 404);
      }

      let body;
      try {
        body = await request.json();
      } catch (error) {
        logError("shorten.invalid_json", error, { api: { path: apiPath } });
        return errorResponse("Invalid JSON format", 400, request);
      }

      const validated = await validateShortenPayload(body, request);
      if (validated.error) return validated.error;

      const [errorCode, key] = validated.routedValue
        ? await saveUrl(validated.routedValue, validated.customSlug)
        : await resolveShortKey(validated.longUrl, validated.customSlug);
      if (errorCode === undefined) {
        log("info", "shorten.created", {
          key,
          custom_slug: Boolean(validated.customSlug),
        });
        return jsonResponse({ short_url: `${requestURL.origin}/${key}` }, 201);
      }
      log("warn", "shorten.save_failed", { error_code: errorCode });
      return respondToSaveError(errorCode, request);
    });
  }

  async function handleShortUrlRedirect(request, path, params, suffix = null) {
    return traceSpan("redirect", async (span) => {
      const key = suffix ? `${path}/${suffix}` : path;
      if (span.isTraced) span.setAttribute("shortlink.key", key || "");

      if (!key) return notFound();

      const value = await kv.get(key);
      if (!value) {
        log("info", "redirect.not_found", { key });
        return notFound();
      }

      const link = parseLinkValue(value);
      if (!link.enabled) {
        log("info", "redirect.disabled", { key });
        return notFound();
      }
      let setCookie = null;
      let destination;
      if (link.type === "split") {
        if (!(await routingSwitches.isOn("ab"))) {
          log("info", "redirect.switch_off", { key, kind: "ab" });
          destination = link.fallback;
        } else {
          const buckets = splitBuckets(link.variants, link.fallback);
          if (buckets.length === 0) return notFound();
          const existingVisitor = readCookie(request, VISITOR_COOKIE);
          const visitorId = existingVisitor ?? crypto.randomUUID();
          if (!existingVisitor) setCookie = visitorCookie(visitorId);
          destination = await pickVariant(buckets, key, visitorId);
        }
      } else if (link.type === "rules") {
        if (!(await routingSwitches.isOn("ip"))) {
          log("info", "redirect.switch_off", { key, kind: "ip" });
          destination = link.fallback;
        } else {
          destination = matchIpRule(link.rules, link.fallback, clientIp(request));
        }
      } else {
        destination = link.url;
      }
      if (!destination) return notFound();
      destination = params ? destination + params : destination;

      if (worker.safe_browsing_api_key && !(await isUrlSafe(destination, worker, endpoints))) {
        log("warn", "redirect.unsafe_url", { key });
        return fetchInterstitial(endpoints.safeBrowsingWarning, destination);
      }
      if (worker.no_ref === "on") {
        return fetchInterstitial(endpoints.noRefPage, destination);
      }
      log("info", "redirect.success", { key, kind: link.type });
      return redirectResponse(destination, setCookie);
    });
  }

  return {
    ...responses,
    handleShorten,
    handleShortUrlRedirect,
  };
}
