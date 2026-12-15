import { describe, expect, it, vi } from "vitest";
import { createFlagManagement } from "../src/lib/flag-management.js";
import { createFlagshipAdapter } from "../src/lib/flagship.js";

const env = {
  CLOUDFLARE_ACCOUNT_ID: "account",
  FLAGSHIP_APP_ID: "app",
  FLAGSHIP_API_TOKEN: "do-not-leak",
  FLAGSHIP_API_BASE_URL: "https://flagship.test/flags",
};
const definition = {
  key: "shorten-routing",
  description: "Country routing",
  enabled: false,
  defaultVariant: "control",
  variants: [
    { key: "control", value: { url: "https://short.example/control" } },
    { key: "sg", value: { url: "https://short.example/sg" } },
  ],
  rules: [{ priority: 1, countries: ["SG"], variant: "sg" }],
};
const allowed = { ok: true };
const denied = {
  ok: false,
  status: 401,
  message: "A valid access token is required",
  reason: "missing_token",
};

function responses() {
  return {
    jsonResponse(payload, status = 200) {
      return new Response(JSON.stringify(payload), {
        status,
        headers: { "content-type": "application/json" },
      });
    },
  };
}

describe("protected Flagship settings", () => {
  it("rejects requests without a valid PAT before reaching the adapter", async () => {
    const adapter = { listFlags: vi.fn() };
    const management = createFlagManagement({
      adapter,
      responses: responses(),
      authorize: vi.fn().mockResolvedValue(denied),
    });
    const result = await management.handle(new Request("https://short.example/api"), "flags");
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({
      status: 401,
      message: "A valid access token is required",
    });
    expect(adapter.listFlags).not.toHaveBeenCalled();
  });

  it("serves the shortening flag to an authorized caller", async () => {
    const providerFlag = {
      key: "shorten-routing",
      type: "json",
      variations: definition.variants.reduce(
        (all, { key, value }) => ({ ...all, [key]: value }),
        {}
      ),
      default_variation: "control",
      rules: [],
      updated_at: "2026-12-01T00:00:00.000Z",
    };
    const adapter = { listFlags: vi.fn().mockResolvedValue([providerFlag]) };
    const management = createFlagManagement({
      adapter,
      responses: responses(),
      authorize: vi.fn().mockResolvedValue(allowed),
    });
    const result = await management.handle(
      new Request("https://short.example/settings/api/flags"),
      "flags"
    );
    expect(result.status).toBe(200);
    expect((await result.json()).flags).toEqual([
      expect.objectContaining({ key: "shorten-routing" }),
    ]);
  });

  it("no longer exposes a CSRF token route", async () => {
    const management = createFlagManagement({
      adapter: {},
      responses: responses(),
      authorize: vi.fn().mockResolvedValue(allowed),
    });
    const result = await management.handle(
      new Request("https://short.example/settings/api/csrf"),
      "unknown"
    );
    expect(result.status).toBe(404);
  });

  it("rejects unknown fields before calling the management API", async () => {
    const adapter = { createFlag: vi.fn() };
    const management = createFlagManagement({
      adapter,
      responses: responses(),
      authorize: vi.fn().mockResolvedValue(allowed),
    });
    const request = new Request("https://short.example/settings/api/flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...definition, adminHtml: "<script>alert(1)</script>" }),
    });
    const result = await management.handle(request, "flag");
    expect(result.status).toBe(400);
    expect(adapter.createFlag).not.toHaveBeenCalled();
  });
});

describe("Flagship management adapter", () => {
  it("uses the documented envelope and never sends the token to the client", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true, result: [definition] }), { status: 200 })
      );
    const adapter = createFlagshipAdapter(env, { fetchImpl });
    const result = await adapter.listFlags();
    expect(result).toEqual([definition]);
    expect(fetchImpl.mock.calls[0][1].headers.authorization).toBe("Bearer do-not-leak");
  });

  it("rejects stale versions before updating", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, result: { updated_at: "new" } }), {
        status: 200,
      })
    );
    const adapter = createFlagshipAdapter(env, { fetchImpl });
    await expect(adapter.saveFlag(definition, { expectedUpdatedAt: "old" })).rejects.toMatchObject({
      status: 409,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
