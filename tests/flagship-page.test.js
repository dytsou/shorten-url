import { describe, expect, it, vi } from "vitest";
import { handleFlagshipPage } from "../src/lib/flagship-page.js";
import { FlagshipManagementError } from "../src/lib/flagship.js";
import { createAuthEnv, mintToken } from "./mocks/pattern-tokens.js";

const ORIGIN = "https://short.example";

function adapter(overrides = {}) {
  return {
    listFlags: vi.fn().mockResolvedValue([]),
    upsertProviderFlag: vi.fn().mockResolvedValue({}),
    ...overrides,
  };
}

async function session() {
  const env = createAuthEnv();
  const token = await mintToken(env, "member");
  return { env, cookie: `shorten_url_pat=${token}` };
}

function switchRequest(cookie, fields, origin = ORIGIN) {
  return new Request(`${ORIGIN}/shorten/flagship/switch`, {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
}

describe("routing switch page", () => {
  it("sends a visitor without a session to the token page", async () => {
    const { env } = await session();
    const response = await handleFlagshipPage(new Request(`${ORIGIN}/shorten/flagship`), env, {
      adapter: adapter(),
      homePath: "/shorten",
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/auth?next=%2Fshorten%2Fflagship");
  });

  it("shows both switches on and no JSON editor when no switch flags exist", async () => {
    const { env, cookie } = await session();
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship`, { headers: { cookie } }),
      env,
      { adapter: adapter(), homePath: "/shorten" }
    );
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("A/B test links");
    expect(html).toContain("IP routing links");
    expect(html.match(/On\. Links route as configured\./g)).toHaveLength(2);
    expect(html).toContain("Switch off");
    expect(html).not.toContain("textarea");
    expect(html).not.toContain("Definition (JSON)");
  });

  it("shows a switch as off when its Flagship flag is enabled", async () => {
    const { env, cookie } = await session();
    const flagship = adapter({
      listFlags: vi.fn().mockResolvedValue([{ key: "shorten-ab-fallback", enabled: true }]),
    });
    const html = await (
      await handleFlagshipPage(
        new Request(`${ORIGIN}/shorten/flagship`, { headers: { cookie } }),
        env,
        { adapter: flagship, homePath: "/shorten" }
      )
    ).text();
    expect(html).toContain("Off. Every link of this type sends visitors to its fallback.");
    expect(html).toContain("Switch on");
  });

  it("switches A/B test links off by enabling their fallback flag", async () => {
    const { env, cookie } = await session();
    const flagship = adapter();
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: "ab", forceFallback: "true" }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(303);
    expect(decodeURIComponent(response.headers.get("location"))).toContain("switched off");
    expect(flagship.upsertProviderFlag).toHaveBeenCalledWith(
      "shorten-ab-fallback",
      expect.objectContaining({ key: "shorten-ab-fallback", enabled: true })
    );
  });

  it("switches IP routing links back on by disabling their fallback flag", async () => {
    const { env, cookie } = await session();
    const flagship = adapter();
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: "ip", forceFallback: "false" }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(303);
    expect(decodeURIComponent(response.headers.get("location"))).toContain("switched on");
    expect(flagship.upsertProviderFlag).toHaveBeenCalledWith(
      "shorten-ip-fallback",
      expect.objectContaining({ key: "shorten-ip-fallback", enabled: false })
    );
  });

  it("rejects an unknown switch without touching Flagship", async () => {
    const { env, cookie } = await session();
    const flagship = adapter();
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: "geo", forceFallback: "true" }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(400);
    expect(flagship.upsertProviderFlag).not.toHaveBeenCalled();
  });

  it("refuses a cross-origin switch even with a valid session", async () => {
    const { env, cookie } = await session();
    const flagship = adapter();
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: "ab", forceFallback: "true" }, "https://attacker.example"),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(403);
    expect(flagship.upsertProviderFlag).not.toHaveBeenCalled();
  });

  it("disables the switches and shows the error when Flagship cannot be reached", async () => {
    const { env, cookie } = await session();
    const flagship = adapter({
      listFlags: vi.fn().mockRejectedValue(new FlagshipManagementError("Flagship is down", 502)),
    });
    const html = await (
      await handleFlagshipPage(
        new Request(`${ORIGIN}/shorten/flagship`, { headers: { cookie } }),
        env,
        { adapter: flagship, homePath: "/shorten" }
      )
    ).text();
    expect(html).toContain("Flagship is down");
    expect(html).toContain("disabled");
    expect(html).not.toContain("Off. Every link");
  });
});
