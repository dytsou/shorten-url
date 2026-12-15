import { describe, expect, it } from "vitest";
import { createWorkerHandler } from "../src/lib/worker-handler.js";
import { createWorkerEnvironment } from "./mocks/cloudflare-workers.js";
import { createLinksKv } from "./mocks/links-kv.js";
import { bearerHeaders, createAuthEnv, mintToken } from "./mocks/pattern-tokens.js";

const A = "https://a.example/";
const B = "https://b.example/";
const FALLBACK = "https://fallback.example/";

async function setup() {
  const links = createLinksKv();
  const env = createWorkerEnvironment({ links, ...createAuthEnv() });
  const token = await mintToken(env, "member");
  return { env, worker: createWorkerHandler({}), headers: bearerHeaders(token) };
}

function create(headers, body) {
  return new Request("https://short.example/", {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function visit(path, headers = {}) {
  return new Request(`https://short.example${path}`, { headers });
}

describe("creating routed short links with POST /", () => {
  it("creates an A/B split with a fallback and redirects into one destination", async () => {
    const { env, worker, headers } = await setup();
    const created = await worker(
      create(headers, {
        mode: "ab",
        custom_slug: "campaign",
        variants: [
          { url: A, weight: 50 },
          { url: B, weight: 50 },
        ],
        fallback: FALLBACK,
      }),
      env
    );
    expect(created.status).toBe(201);
    expect((await created.json()).short_url).toBe("https://short.example/campaign");
    const visited = await worker(visit("/campaign"), env);
    expect([A, B]).toContain(visited.headers.get("location"));
  });

  it("redirects a disabled link to its fallback", async () => {
    const { env, worker, headers } = await setup();
    await worker(
      create(headers, {
        mode: "ab",
        custom_slug: "paused",
        variants: [{ url: A, weight: 100 }],
        enabled: false,
        fallback: FALLBACK,
      }),
      env
    );
    const visited = await worker(visit("/paused"), env);
    expect(visited.status).toBe(302);
    expect(visited.headers.get("location")).toBe(FALLBACK);
  });

  it("returns 404 for a disabled link with no fallback", async () => {
    const { env, worker, headers } = await setup();
    const created = await worker(
      create(headers, { mode: "single", custom_slug: "off", url: A, enabled: false }),
      env
    );
    expect(created.status).toBe(201);
    expect((await worker(visit("/off"), env)).status).toBe(404);
  });

  it("creates IP rules that match by address and fall back for everyone else", async () => {
    const { env, worker, headers } = await setup();
    const created = await worker(
      create(headers, {
        mode: "ip",
        custom_slug: "vip",
        rules: [{ cidr: "203.0.113.0/24", url: "https://vip.example/" }],
        url: FALLBACK,
      }),
      env
    );
    expect(created.status).toBe(201);
    const matched = await worker(visit("/vip", { "cf-connecting-ip": "203.0.113.9" }), env);
    expect(matched.headers.get("location")).toBe("https://vip.example/");
    const other = await worker(visit("/vip", { "cf-connecting-ip": "198.51.100.1" }), env);
    expect(other.headers.get("location")).toBe(FALLBACK);
  });

  it.each([
    ["weight out of range", { mode: "ab", variants: [{ url: A, weight: 0 }] }],
    ["unknown mode", { mode: "geo", url: A }],
    ["IP rule without a range", { mode: "ip", rules: [{ url: A }], url: FALLBACK }],
  ])("rejects %s with 400", async (_name, body) => {
    const { env, worker, headers } = await setup();
    const response = await worker(create(headers, body), env);
    expect(response.status).toBe(400);
  });
});

describe("no limit on destinations or IP rules", () => {
  it("accepts more than four weighted destinations and more than five IP rules", async () => {
    const { env, worker, headers } = await setup();
    const variants = Array.from({ length: 6 }, (_, index) => ({
      url: `https://v${index}.example/`,
      weight: 10,
    }));
    const split = await worker(create(headers, { mode: "ab", custom_slug: "many", variants }), env);
    expect(split.status).toBe(201);

    const rules = Array.from({ length: 8 }, (_, index) => ({
      cidr: `198.51.${index}.0/24`,
      url: `https://r${index}.example/`,
    }));
    const ranged = await worker(
      create(headers, { mode: "ip", custom_slug: "ranges", rules, url: A }),
      env
    );
    expect(ranged.status).toBe(201);
    const matched = await worker(visit("/ranges", { "cf-connecting-ip": "198.51.5.9" }), env);
    expect(matched.headers.get("location")).toBe("https://r5.example/");
  });
});
