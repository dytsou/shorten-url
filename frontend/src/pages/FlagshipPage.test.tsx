// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SwitchesPage } from "../../../src/shared/api-contract.ts";
import { fetchSwitches, setSwitch } from "../api/admin.ts";
import { buttonWith, press, renderElement, settle } from "../test/dom.ts";
import { FlagshipPage, switchStateText } from "./FlagshipPage.tsx";

vi.mock("../api/admin.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/admin.ts")>();
  return { ...actual, fetchSwitches: vi.fn(), setSwitch: vi.fn() };
});

function state(overrides: Partial<SwitchesPage> = {}): SwitchesPage {
  return {
    switches: [
      { kind: "ab", label: "A/B test links", summary: "Split links.", forceFallback: false },
      { kind: "ip", label: "IP routing links", summary: "IP links.", forceFallback: true },
    ],
    loadError: "",
    ...overrides,
  };
}

function card(container: HTMLElement, label: string): HTMLElement {
  const heading = [...container.querySelectorAll("h2")].find((h) => h.textContent === label);
  if (!heading) throw new Error(`No card "${label}"`);
  return heading.closest("section") as HTMLElement;
}

describe("switchStateText", () => {
  it("says why a switch cannot be read, or where its links go", () => {
    expect(switchStateText(true, false)).toBe("Status unavailable until Flagship responds.");
    expect(switchStateText(false, true)).toBe(
      "Off. Every link of this type sends visitors to its fallback."
    );
    expect(switchStateText(false, false)).toBe("On. Links route as configured.");
  });
});

describe("FlagshipPage", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/shorten/flagship");
    vi.mocked(fetchSwitches).mockResolvedValue(state());
  });

  afterEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
  });

  it("shows a card per switch with its state and the action it offers", async () => {
    const view = renderElement(<FlagshipPage page="/shorten/flagship" home="/shorten" />);
    await settle();
    expect(card(view.container, "A/B test links").textContent).toContain(
      "On. Links route as configured."
    );
    expect(buttonWith(card(view.container, "A/B test links"), "Switch off")).toBeTruthy();
    expect(card(view.container, "IP routing links").textContent).toContain(
      "Off. Every link of this type sends visitors to its fallback."
    );
    expect(buttonWith(card(view.container, "IP routing links"), "Switch on")).toBeTruthy();
    view.unmount();
  });

  it("flips a switch, says so, and reads the state again", async () => {
    vi.mocked(setSwitch).mockResolvedValue({
      notice: "A/B test links switched off. Their links now send visitors to their fallback.",
    });
    const view = renderElement(<FlagshipPage page="/shorten/flagship" home="/shorten" />);
    await settle();
    press(buttonWith(card(view.container, "A/B test links"), "Switch off"));
    await settle();
    expect(setSwitch).toHaveBeenCalledWith("/shorten/flagship", "ab", true);
    expect(view.container.querySelector("[role='status']")?.textContent).toContain("switched off");
    expect(fetchSwitches).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("disables the switches and explains why when Flagship cannot be read", async () => {
    vi.mocked(fetchSwitches).mockResolvedValue(state({ loadError: "Flagship is down" }));
    const view = renderElement(<FlagshipPage page="/shorten/flagship" home="/shorten" />);
    await settle();
    expect(view.container.querySelector("[role='alert']")?.textContent).toBe("Flagship is down");
    expect(buttonWith(card(view.container, "A/B test links"), "Switch off").disabled).toBe(true);
    expect(card(view.container, "A/B test links").textContent).toContain(
      "Status unavailable until Flagship responds."
    );
    view.unmount();
  });
});
