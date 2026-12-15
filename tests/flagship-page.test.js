import { describe, expect, it, vi } from "vitest";
import { handleFlagshipPage } from "../src/lib/flagship-page.js";
import { FlagshipManagementError } from "../src/lib/flagship.js";
import { createAuthEnv, mintToken } from "./mocks/pattern-tokens.js";

const ORIGIN = "https://short.example";
const providerFlag = {
  key: "shorten-routing",
  type: "json",
  default_variation: "control",
  variations: { control: { url: "https://short.example/control" } },
  rules: [],
  updated_at: "2026-12-01T00:00:00.000Z",
};
const definition = {
  key: "shorten-routing",
  enabled: true,
  defaultVariant: "control",
  variants: [{ key: "control", value: { url: "https://short.example/control" } }],
  rules: [],
};

function adapter(overrides = {}) {
  return {
    listFlags: vi.fn().mockResolvedValue([providerFlag]),
    getFlag: vi.fn().mockResolvedValue(providerFlag),
    saveFlag: vi.fn().mockResolvedValue(providerFlag),
    createFlag: vi.fn().mockResolvedValue(providerFlag),
    publishFlag: vi.fn().mockResolvedValue(providerFlag),
    ...overrides,
  };
}

function sessionHeaders(token, extra = {}) {
  return { cookie: `shorten_url_pat=${token}`, origin: ORIGIN, ...extra };
}

function post(path, token, fields, origin = ORIGIN) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: sessionHeaders(token, { origin, "content-type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams(fields).toString(),
  });
}

describe("server-rendered Flagship page", () => {
  it("sends a visitor without a session to the token page", async () => {
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship`),
      createAuthEnv(),
      {
        adapter: adapter(),
        homePath: "/shorten",
      }
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/auth?next=%2Fshorten%2Fflagship");
  });

  it("renders the live definition and its version for a member session", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship`, { headers: sessionHeaders(token) }),
      env,
      { adapter: adapter(), homePath: "/shorten" }
    );
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain('action="/shorten/flagship/save"');
    expect(html).toContain('action="/shorten/flagship/publish"');
    expect(html).toContain('name="expectedUpdatedAt" value="2026-12-01T00:00:00.000Z"');
    expect(html).toContain("https://short.example/control");
  });

  it("rejects a draft that is not valid JSON without calling Flagship", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    const response = await handleFlagshipPage(
      post("/shorten/flagship/save", token, {
        expectedUpdatedAt: providerFlag.updated_at,
        definition: "{nope",
      }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("not valid JSON");
    expect(flagship.saveFlag).not.toHaveBeenCalled();
  });

  it("saves a valid draft with the version it was loaded from", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    const response = await handleFlagshipPage(
      post("/shorten/flagship/save", token, {
        expectedUpdatedAt: providerFlag.updated_at,
        definition: JSON.stringify(definition),
      }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toMatch(/^\/shorten\/flagship\?notice=/);
    expect(flagship.saveFlag).toHaveBeenCalledWith(
      expect.objectContaining({ key: "shorten-routing" }),
      {
        expectedUpdatedAt: providerFlag.updated_at,
      }
    );
  });

  it("creates the flag when none exists yet", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    await handleFlagshipPage(
      post("/shorten/flagship/save", token, {
        expectedUpdatedAt: "",
        definition: JSON.stringify(definition),
      }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(flagship.createFlag).toHaveBeenCalledTimes(1);
    expect(flagship.saveFlag).not.toHaveBeenCalled();
  });

  it("shows a conflict from Flagship without losing the draft", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter({
      saveFlag: vi
        .fn()
        .mockRejectedValue(
          new FlagshipManagementError("Flag definition changed; reload before saving", 409)
        ),
    });
    const response = await handleFlagshipPage(
      post("/shorten/flagship/save", token, {
        expectedUpdatedAt: "old",
        definition: JSON.stringify(definition),
      }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    const html = await response.text();
    expect(response.status).toBe(409);
    expect(html).toContain("Flag definition changed; reload before saving");
    expect(html).toContain("shorten-routing");
  });

  it("refuses publish without a loaded version", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    const response = await handleFlagshipPage(
      post("/shorten/flagship/publish", token, { expectedUpdatedAt: "" }),
      env,
      {
        adapter: flagship,
        homePath: "/shorten",
      }
    );
    expect(response.status).toBe(400);
    expect(flagship.publishFlag).not.toHaveBeenCalled();
  });

  it("publishes the saved definition against the loaded version", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    const response = await handleFlagshipPage(
      post("/shorten/flagship/publish", token, { expectedUpdatedAt: providerFlag.updated_at }),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(303);
    expect(flagship.publishFlag).toHaveBeenCalledWith(
      expect.objectContaining({ key: "shorten-routing" }),
      providerFlag.updated_at
    );
  });

  it("refuses a cross-origin save even with a valid session", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const flagship = adapter();
    const response = await handleFlagshipPage(
      post(
        "/shorten/flagship/save",
        token,
        { expectedUpdatedAt: providerFlag.updated_at, definition: JSON.stringify(definition) },
        "https://attacker.example"
      ),
      env,
      { adapter: flagship, homePath: "/shorten" }
    );
    expect(response.status).toBe(403);
    expect(flagship.saveFlag).not.toHaveBeenCalled();
  });
  it("serves the page at /flagship when the app is at the root", async () => {
    const env = createAuthEnv();
    const token = await mintToken(env, "member");
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/flagship`, { headers: sessionHeaders(token) }),
      env,
      { adapter: adapter(), homePath: "/" }
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('action="/flagship/save"');
  });
});
