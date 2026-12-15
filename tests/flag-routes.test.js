import { describe, expect, it, vi } from "vitest";
import { createFlagRoutes } from "../src/lib/flag-routes.js";

const allowAll = () => vi.fn().mockResolvedValue({ ok: true });

function shortener() {
  return {
    jsonResponse(payload, status = 200) {
      return new Response(JSON.stringify(payload), { status });
    },
    errorResponse: vi.fn(async (_message, status) => new Response("error", { status })),
  };
}

function accessRequest(url, extraHeaders = {}, cf = { country: "SG" }) {
  const request = new Request(`https://short.example${url}`, {
    headers: extraHeaders,
  });
  Object.defineProperty(request, "cf", { value: cf });
  return request;
}

describe("Flagship route adapters", () => {
  it("evaluates the shortening page once and redirects only on a match", async () => {
    const adapter = {
      evaluate: vi
        .fn()
        .mockResolvedValue({ outcome: "matched", destination: "https://variant.example" }),
    };
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      authorize: allowAll(),
    });

    const response = await routes.evaluateShortening(accessRequest("/"), "/");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://variant.example/");
    expect(response.headers.get("set-cookie")).toContain("shorten-url-targeting-key=");
    expect(adapter.evaluate).toHaveBeenCalledTimes(1);
  });

  it("persists a sticky targeting key even when the rollout falls through", async () => {
    const targetingKey = "visitor-key-1234567890";
    const adapter = { evaluate: vi.fn().mockResolvedValue({ outcome: "unmatched" }) };
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      createTargetingKey: () => targetingKey,
    });

    const first = await routes.evaluateShortening(
      accessRequest("/"),
      "/",
      () => new Response("landing page")
    );
    expect(await first.text()).toBe("landing page");
    expect(first.headers.get("set-cookie")).toContain(`${targetingKey};`);
    expect(first.headers.get("set-cookie")).toContain("HttpOnly; Secure; SameSite=Lax");
    expect(adapter.evaluate).toHaveBeenLastCalledWith("SG", { targetingKey });

    const repeated = await routes.evaluateShortening(
      accessRequest("/", { Cookie: `shorten-url-targeting-key=${targetingKey}` }),
      "/",
      () => new Response("landing page")
    );
    expect(repeated.headers.get("set-cookie")).toBeNull();
    expect(adapter.evaluate).toHaveBeenLastCalledWith("SG", { targetingKey });
  });

  it("passes bounded geo, language, and campaign context to evaluation", async () => {
    const adapter = { evaluate: vi.fn().mockResolvedValue({ outcome: "unmatched" }) };
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      createTargetingKey: () => "visitor-key-1234567890",
    });

    await routes.evaluateShortening(
      accessRequest(
        "/?utm_source=spring-launch&utm_medium=email&utm_campaign=may",
        { "Accept-Language": "en-US,en;q=0.9" },
        {
          country: "US",
          regionCode: "TX",
          continent: "NA",
          timezone: "America/Chicago",
          postalCode: "78701",
        }
      ),
      "/",
      () => new Response("landing page")
    );

    expect(adapter.evaluate).toHaveBeenCalledWith("US", {
      targetingKey: "visitor-key-1234567890",
      context: {
        regionCode: "TX",
        continent: "NA",
        timezone: "America/Chicago",
        language: "en-us",
        utmSource: "spring-launch",
        utmMedium: "email",
        utmCampaign: "may",
      },
    });
  });

  it("removes standalone settings pages without evaluating them", async () => {
    const adapter = { evaluate: vi.fn(), listFlags: vi.fn() };
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      authorize: allowAll(),
    });

    const response = await routes.handleSettings(accessRequest("/settings"), "/settings");
    expect(response.status).toBe(404);
    expect((await response.json()).message).toBe("Settings route not found");
    expect(adapter.evaluate).not.toHaveBeenCalled();

    const unauthenticated = await routes.handleSettings(
      new Request("https://short.example/settings"),
      "/settings"
    );
    expect(unauthenticated.status).toBe(404);
  });

  it("supports the example root convention without treating settings as a slug", async () => {
    const adapter = { evaluate: vi.fn().mockResolvedValue({ outcome: "unmatched" }) };
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      authorize: allowAll(),
    });
    expect(await routes.evaluateShortening(accessRequest("/"), "/")).toBeNull();
    expect(adapter.evaluate).toHaveBeenCalledTimes(1);
    const settingsPage = await routes.handleSettings(accessRequest("/settings"), "/settings");
    expect(settingsPage.status).toBe(404);
    expect((await settingsPage.json()).message).toBe("Settings route not found");
  });

  it("passes settings mutations to the management API once authorized", async () => {
    const adapter = { createFlag: vi.fn() };
    const authorize = allowAll();
    const routes = createFlagRoutes({
      prefix: "/settings",
      shorteningPath: "/",
      shortener: shortener(),
      adapter,
      authorize,
    });
    const request = new Request("https://short.example/settings/api/flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

    const response = await routes.handleSettings(request, "/settings/api/flag");
    expect(authorize).toHaveBeenCalledWith(request);
    expect(response.status).toBe(400);
  });
});
