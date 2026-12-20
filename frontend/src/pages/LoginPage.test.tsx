// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderElement } from "../test/dom.ts";
import { LoginPage } from "./LoginPage.tsx";

describe("LoginPage", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  beforeEach(() => {
    window.history.replaceState(null, "", "/auth");
  });

  it("posts the token to /auth and returns the visitor to next", () => {
    window.history.replaceState(null, "", "/auth?next=/shorten/links");
    const view = renderElement(<LoginPage />);
    const form = view.container.querySelector("form") as HTMLFormElement;
    expect(form.getAttribute("action")).toBe("/auth");
    expect(form.getAttribute("method")).toBe("post");
    const next = form.querySelector("input[name='next']") as HTMLInputElement;
    expect(next.value).toBe("/shorten/links");
    expect(form.querySelector("input[name='token']")?.getAttribute("type")).toBe("password");
    expect(view.container.querySelector("[role='alert']")).toBeNull();
    view.unmount();
  });

  it("says the token was refused when the server sent the visitor back", () => {
    window.history.replaceState(null, "", "/auth?next=/shorten&error=1");
    const view = renderElement(<LoginPage />);
    expect(view.container.querySelector("[role='alert']")?.textContent).toBe(
      "That token cannot open this page."
    );
    view.unmount();
  });
});
