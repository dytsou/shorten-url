import { describe, expect, it } from "vitest";
import {
  createFrontendConfig,
  loadSettings,
  nextWorkspaceTab,
  normalizePath,
  settingsApiUrl,
  shortenUrl,
  updateShorteningFlag,
  workerUrl,
} from "../frontend/src/api.js";

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

function documentWithMeta(values) {
  return {
    querySelector(selector) {
      const name = selector.match(/meta\[name="([^"]+)"\]/)?.[1];
      const content = values[name];
      return content === undefined ? null : { getAttribute: () => content };
    },
  };
}

describe("frontend API configuration", () => {
  it("normalizes repeated trailing slashes in configured paths", () => {
    expect(normalizePath("/shorten///")).toBe("/shorten");
    expect(normalizePath("////")).toBe("/");
  });

  it("keeps the shortening API rooted when the production page is mounted at /shorten", () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: "https://short.example", pathname: "/shorten" },
      },
      documentRef: documentWithMeta({
        "shorten-url-settings-path": "/settings",
        "shorten-url-shorten-path": "/",
      }),
    });

    expect(config.workerOrigin).toBe("https://short.example");
    expect(config.isLocalDevelopment).toBe(false);
    expect(config.homePath).toBe("/shorten");
    expect(config.settingsPath).toBe("/settings");
    expect(config.shortenApiPath).toBe("/");
    expect(workerUrl(config.shortenApiPath, config)).toBe("https://short.example/");
  });

  it("uses the configured Worker origin without confusing a GitHub Pages path for a route", () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: "https://pages.example", pathname: "/shorten-url/" },
      },
      documentRef: documentWithMeta({
        "shorten-url-worker-origin": "https://worker.example",
        "shorten-url-settings-path": "/settings",
      }),
    });

    expect(config.workerOrigin).toBe("https://worker.example");
    expect(config.isLocalDevelopment).toBe(false);
    expect(config.homePath).toBe("/");
    expect(workerUrl("/shorten", config)).toBe("https://worker.example/shorten");
    expect(settingsApiUrl("/csrf", config)).toBe("https://worker.example/settings/api/csrf");
  });

  it("keeps frontend and settings API paths rooted at /", () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: "http://localhost:8787", pathname: "/" },
      },
      documentRef: documentWithMeta({}),
    });

    expect(config.homePath).toBe("/");
    expect(config.isLocalDevelopment).toBe(true);
    expect(config.settingsPath).toBe("/settings");
    expect(config.shortenApiPath).toBe("/");
    expect(settingsApiUrl("/flags", config)).toBe("http://localhost:8787/settings/api/flags");
  });

  it("falls back to the current origin when the public origin is invalid", () => {
    const config = createFrontendConfig({
      windowRef: { location: { origin: "https://pages.example", pathname: "/" } },
      env: { VITE_WORKER_ORIGIN: "javascript:alert(1)" },
    });

    expect(config.workerOrigin).toBe("https://pages.example");
    expect(config.workerOriginConfigured).toBe(true);
    expect(config.isLocalDevelopment).toBe(false);
  });
});

describe("frontend workspace tabs", () => {
  it.each([
    ["shorten", "ArrowRight", "settings"],
    ["settings", "ArrowRight", "shorten"],
    ["settings", "ArrowLeft", "shorten"],
    ["shorten", "ArrowLeft", "settings"],
    ["settings", "Home", "shorten"],
    ["shorten", "End", "settings"],
  ])("moves from %s with %s to %s", (activeTab, key, expected) => {
    expect(nextWorkspaceTab(activeTab, key)).toBe(expected);
  });

  it("ignores unrelated keys", () => {
    expect(nextWorkspaceTab("shorten", "Enter")).toBeNull();
  });
});

describe("frontend API calls", () => {
  it("posts the shortener payload with the access token as a Bearer header", async () => {
    const config = { workerOrigin: "https://worker.example", shortenApiPath: "/" };
    const calls = [];
    const shortUrl = await shortenUrl(
      { url: " https://example.com/path ", customSlug: " launch " },
      config,
      "pat.token",
      async (url, options) => {
        calls.push({ url, options });
        return response({ short_url: "https://worker.example/launch" }, 201);
      }
    );

    expect(shortUrl).toBe("https://worker.example/launch");
    expect(calls[0].url).toBe("https://worker.example/");
    expect(calls[0].options.credentials).toBeUndefined();
    expect(calls[0].options.headers.Authorization).toBe("Bearer pat.token");
    expect(JSON.parse(calls[0].options.body)).toEqual({
      url: "https://example.com/path",
      custom_slug: "launch",
    });
  });

  it("loads the shortening flag with the access token", async () => {
    const config = { workerOrigin: "https://worker.example", settingsPath: "/settings" };
    const requested = [];
    const settings = await loadSettings(config, "pat.token", async (url, options) => {
      requested.push({ url, authorization: options.headers.Authorization });
      return response({
        flags: [
          {
            key: "other-flag",
          },
          {
            key: "shorten-routing",
            updatedAt: "v1",
            defaultVariant: "control",
          },
        ],
      });
    });

    expect(requested).toEqual([
      { url: "https://worker.example/settings/api/flags", authorization: "Bearer pat.token" },
    ]);
    expect(settings.flag.updatedAt).toBe("v1");
  });

  it("sends the optimistic-concurrency version when saving a flag", async () => {
    const config = { workerOrigin: "https://worker.example", settingsPath: "/settings" };
    const calls = [];
    await updateShorteningFlag(
      {
        key: "shorten-routing",
        enabled: true,
        defaultVariant: "control",
        variants: [{ key: "control", value: { url: "https://example.com" } }],
        rules: [],
      },
      "2026-09-05T00:00:00Z",
      config,
      "pat.token",
      async (url, options) => {
        calls.push({ url, options });
        return response({ flag: { key: "shorten-routing" } });
      }
    );

    expect(calls[0].url).toBe("https://worker.example/settings/api/flag/shorten-routing");
    expect(calls[0].options.headers.Authorization).toBe("Bearer pat.token");
    expect(JSON.parse(calls[0].options.body).expectedUpdatedAt).toBe("2026-09-05T00:00:00Z");
  });
});
