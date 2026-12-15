import { isValidUrl } from "./validate.js";

export const VISITOR_COOKIE = "shorten_url_visitor";
export const MAX_VARIANTS = 4;
export const MAX_WEIGHT = 100;
export const MAX_IP_RULES = 5;

export function parseLinkValue(value) {
  if (typeof value === "string" && value.startsWith("{")) {
    try {
      const parsed = JSON.parse(value);
      if (parsed?.kind === "split" && Array.isArray(parsed.variants)) {
        return { type: "split", variants: parsed.variants };
      }
      if (
        parsed?.kind === "rules" &&
        Array.isArray(parsed.rules) &&
        typeof parsed.fallback === "string"
      ) {
        return { type: "rules", rules: parsed.rules, fallback: parsed.fallback };
      }
    } catch {
      return { type: "single", url: value };
    }
  }
  return { type: "single", url: value };
}

export function encodeSplitValue(variants) {
  if (variants.length === 1) return variants[0].url;
  return JSON.stringify({
    kind: "split",
    variants: variants.map(({ url, weight }) => ({ url, weight })),
  });
}

export function encodeRulesValue(rules, fallback) {
  return JSON.stringify({ kind: "rules", rules, fallback });
}

export function validateVariants(rows) {
  const errors = [];
  const variants = [];
  for (const row of rows) {
    const url = String(row.url ?? "").trim();
    const weightText = String(row.weight ?? "").trim();
    if (!url && !weightText) continue;
    if (!url) {
      errors.push("Each destination needs a URL.");
      continue;
    }
    if (!isValidUrl(url)) {
      errors.push(`Invalid destination URL: ${url}`);
      continue;
    }
    const weight = Number(weightText);
    if (!Number.isInteger(weight) || weight < 1 || weight > MAX_WEIGHT) {
      errors.push(`Weights must be whole numbers from 1 to ${MAX_WEIGHT}.`);
      continue;
    }
    variants.push({ url, weight });
  }
  if (variants.length === 0) errors.push("Add at least one destination URL.");
  if (variants.length > MAX_VARIANTS) errors.push(`Use at most ${MAX_VARIANTS} destinations.`);
  return errors.length ? { ok: false, errors } : { ok: true, variants };
}

export function validateIpRules(rows, fallbackUrl) {
  const errors = [];
  const rules = [];
  for (const row of rows) {
    const cidr = String(row.cidr ?? "").trim();
    const url = String(row.url ?? "").trim();
    if (!cidr && !url) continue;
    if (!cidr || !url) {
      errors.push("Each IP rule needs an address or range and a destination URL.");
      continue;
    }
    if (!parseCidr(cidr)) {
      errors.push(`Invalid IP address or range: ${cidr}`);
      continue;
    }
    if (!isValidUrl(url)) {
      errors.push(`Invalid destination URL: ${url}`);
      continue;
    }
    rules.push({ cidr, url });
  }
  const fallback = String(fallbackUrl ?? "").trim();
  if (!fallback) errors.push("Set a default destination for visitors who match no rule.");
  else if (!isValidUrl(fallback)) errors.push(`Invalid default destination URL: ${fallback}`);
  if (rules.length === 0) errors.push("Add at least one IP rule.");
  if (rules.length > MAX_IP_RULES) errors.push(`Use at most ${MAX_IP_RULES} IP rules.`);
  return errors.length ? { ok: false, errors } : { ok: true, rules, fallback };
}

function parseIpv4(text) {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(Number(part));
  }
  return value;
}

function parseIpv6(text) {
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const compressed = halves.length === 2;
  const missing = 8 - head.length - tail.length;
  if (compressed ? missing < 1 : missing !== 0) return null;
  const groups = [...head, ...Array(compressed ? missing : 0).fill("0"), ...tail];
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(parseInt(group, 16));
  }
  return value;
}

function parseAddress(text) {
  if (text.includes(":")) return { bits: 128, value: parseIpv6(text) };
  return { bits: 32, value: parseIpv4(text) };
}

export function parseCidr(text) {
  const [address, prefixText] = String(text).trim().split("/");
  const { bits, value } = parseAddress(address);
  if (value === null) return null;
  const prefix = prefixText === undefined ? bits : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > bits) return null;
  return { bits, prefix, prefixValue: value >> BigInt(bits - prefix) };
}

export function ipMatches(ip, cidrText) {
  const range = parseCidr(cidrText);
  const address = parseAddress(String(ip ?? ""));
  if (!range || address.value === null || address.bits !== range.bits) return false;
  return address.value >> BigInt(range.bits - range.prefix) === range.prefixValue;
}

export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "";
}

export async function pickVariant(variants, key, visitorId) {
  const total = variants.reduce((sum, variant) => sum + variant.weight, 0);
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${visitorId}:${key}`))
  );
  const point =
    (((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0) % total;
  let cumulative = 0;
  for (const variant of variants) {
    cumulative += variant.weight;
    if (point < cumulative) return variant.url;
  }
  return variants.at(-1).url;
}

export function matchIpRule(rules, fallback, ip) {
  const match = rules.find((rule) => ipMatches(ip, rule.cidr));
  return match ? match.url : fallback;
}

export function readCookie(request, name) {
  const cookies = request.headers.get("cookie") || "";
  for (const entry of cookies.split(";")) {
    const separator = entry.indexOf("=");
    if (separator < 0 || entry.slice(0, separator).trim() !== name) continue;
    return entry.slice(separator + 1).trim() || undefined;
  }
  return undefined;
}

export function visitorCookie(visitorId) {
  return `${VISITOR_COOKIE}=${visitorId}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
}
