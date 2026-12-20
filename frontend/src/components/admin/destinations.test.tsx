// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { encodeRulesValue, encodeSplitValue } from "../../../../src/shared/link/index.ts";
import { describeLink } from "../../lib/links-view.ts";
import { renderElement } from "../../test/dom.ts";
import { DestinationLines } from "./destinations.tsx";

describe("DestinationLines", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows a single destination without a tag", () => {
    const view = renderElement(<DestinationLines view={describeLink("https://a.example/")} />);
    expect(view.container.querySelector("span")).toBeNull();
    expect(view.container.textContent).toBe("https://a.example/");
    view.unmount();
  });

  it("shows an A/B split with its weights, an off destination, and the fallback share", () => {
    const value = encodeSplitValue(
      [
        { url: "https://a.example/", weight: 60, enabled: true },
        { url: "https://b.example/", weight: 20, enabled: false },
      ],
      true,
      "https://c.example/"
    );
    const view = renderElement(<DestinationLines view={describeLink(value)} />);
    expect(view.container.querySelector("span")?.textContent).toBe("A/B split");
    expect(view.container.textContent).toContain("https://a.example/ 60%");
    expect(view.container.textContent).toContain("https://b.example/ 20% off");
    expect(view.container.textContent).toContain("https://c.example/ 40% rest");
    view.unmount();
  });

  it("shows IP rules with the default destination", () => {
    const value = encodeRulesValue(
      [{ cidr: "203.0.113.0/24", url: "https://vip.example/", enabled: true }],
      "https://default.example/",
      true
    );
    const view = renderElement(<DestinationLines view={describeLink(value)} />);
    expect(view.container.querySelector("span")?.textContent).toBe("IP rules");
    expect(view.container.textContent).toContain("203.0.113.0/24 → https://vip.example/");
    expect(view.container.textContent).toContain("everyone else → https://default.example/");
    view.unmount();
  });
});
