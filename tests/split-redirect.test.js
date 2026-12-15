import { describe, expect, it } from "vitest";
import { encodeRulesValue, encodeSplitValue } from "../src/lib/split-links.js";
import { createWorkerHandler } from "../src/lib/worker-handler.js";
import { createWorkerEnvironment } from "./mocks/cloudflare-workers.js";
import { createLinksKv } from "./mocks/links-kv.js";

const A = "https://a.example/";
const B = "https://b.example/";
const FALLBACK = "https://fallback.example/";

function setup(initial) {
  const links = createLinksKv(initial);
  const env = createWorkerEnvironment({ links });
  return { env, worker: createWorkerHandler({}) };
}

function get(path, headers = {}) {
  return new Request(`https://short.example${path}`, { headers });
}

describe("split and IP-rule redirects", () => {
  it("redirects a single link as before", async () => {
    const { env, worker } = setup({ promo: A });
    const response = await worker(get("/promo"), env);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(A);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("gives a new visitor a cookie and keeps them on the same destination", async () => {
    const { env, worker } = setup({
      campaign: encodeSplitValue([
        { url: A, weight: 50 },
        { url: B, weight: 50 },
      ]),
    });
    const first = await worker(get("/campaign"), env);
    const cookie = first.headers.get("set-cookie");
    expect(cookie).toMatch(/^shorten_url_visitor=/);
    const destination = first.headers.get("location");

    for (let index = 0; index < 5; index += 1) {
      const again = await worker(get("/campaign", { cookie: cookie.split(";")[0] }), env);
      expect(again.headers.get("location")).toBe(destination);
      expect(again.headers.get("set-cookie")).toBeNull();
    }
  });

  it("sends different visitors to both A/B destinations", async () => {
    const { env, worker } = setup({
      campaign: encodeSplitValue([
        { url: A, weight: 50 },
        { url: B, weight: 50 },
      ]),
    });
    const seen = new Set();
    for (let index = 0; index < 200; index += 1) {
      seen.add((await worker(get("/campaign"), env)).headers.get("location"));
    }
    expect(seen).toEqual(new Set([A, B]));
  });

  it("never sends visitors to a turned-off destination", async () => {
    const { env, worker } = setup({
      campaign: encodeSplitValue(
        [
          { url: A, weight: 50 },
          { url: B, weight: 50, enabled: false },
        ],
        true,
        FALLBACK
      ),
    });
    const seen = new Set();
    for (let index = 0; index < 200; index += 1) {
      seen.add((await worker(get("/campaign"), env)).headers.get("location"));
    }
    expect(seen).toEqual(new Set([A, FALLBACK]));
  });

  it("returns 404 for a disabled A/B link even with a fallback", async () => {
    const { env, worker } = setup({
      campaign: encodeSplitValue([{ url: A, weight: 50 }], false, FALLBACK),
    });
    expect((await worker(get("/campaign"), env)).status).toBe(404);
  });

  it("matches IP rules and falls back for everyone else", async () => {
    const value = encodeRulesValue([{ cidr: "203.0.113.0/24", url: "https://vip.example/" }], A);
    const { env, worker } = setup({ vip: value });
    const matched = await worker(get("/vip", { "cf-connecting-ip": "203.0.113.7" }), env);
    expect(matched.headers.get("location")).toBe("https://vip.example/");
    expect(matched.headers.get("set-cookie")).toBeNull();
    const other = await worker(get("/vip", { "cf-connecting-ip": "198.51.100.1" }), env);
    expect(other.headers.get("location")).toBe(A);
  });

  it("skips a turned-off IP rule", async () => {
    const value = encodeRulesValue(
      [{ cidr: "203.0.113.0/24", url: "https://vip.example/", enabled: false }],
      A
    );
    const { env, worker } = setup({ vip: value });
    const response = await worker(get("/vip", { "cf-connecting-ip": "203.0.113.7" }), env);
    expect(response.headers.get("location")).toBe(A);
  });
});
