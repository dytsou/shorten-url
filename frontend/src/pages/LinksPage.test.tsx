// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinksPage as LinksListing } from "../../../src/shared/api-contract.ts";
import {
  AdminApiError,
  deleteLink,
  fetchLinksPage,
  prefetchLinksPage,
  toggleLink,
} from "../api/admin.ts";
import { buttonWith, press, renderElement, rowFor, settle } from "../test/dom.ts";
import { emptyListText, LinksPage } from "./LinksPage.tsx";

vi.mock("../api/admin.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/admin.ts")>();
  return {
    ...actual,
    fetchLinksPage: vi.fn(),
    toggleLink: vi.fn(),
    deleteLink: vi.fn(),
    prefetchLinksPage: vi.fn(),
  };
});

const DISABLED = JSON.stringify({
  kind: "single",
  url: "https://www.gravatar.com/tsoudy",
  enabled: false,
});

function listing(overrides: Partial<LinksListing> = {}): LinksListing {
  return {
    rows: [
      { key: "promo", value: "https://a.example/" },
      { key: "about", value: DISABLED },
    ],
    pageNumber: 1,
    previousQuery: null,
    nextQuery: null,
    ...overrides,
  };
}

function popoutText(container: HTMLElement): string | null {
  return container.querySelector("[role='status'], [role='alert']")?.textContent ?? null;
}

function mount(): { container: HTMLDivElement; unmount: () => void } {
  return renderElement(<LinksPage page="/shorten/links" home="/shorten" />);
}

describe("LinksPage", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/shorten/links");
    vi.mocked(fetchLinksPage).mockResolvedValue(listing());
  });

  afterEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
  });

  it("lists each link with its state and the action it offers", async () => {
    const view = mount();
    await settle();
    expect(rowFor(view.container, "promo").textContent).toContain("Enabled");
    expect(buttonWith(rowFor(view.container, "promo"), "Disable")).toBeTruthy();
    expect(rowFor(view.container, "about").textContent).toContain("Disabled");
    expect(buttonWith(rowFor(view.container, "about"), "Enable")).toBeTruthy();
    view.unmount();
  });

  it("disables a link in place and says so", async () => {
    vi.mocked(toggleLink).mockResolvedValue({ key: "promo", enabled: false });
    const view = mount();
    await settle();
    press(buttonWith(rowFor(view.container, "promo"), "Disable"));
    await settle();
    expect(toggleLink).toHaveBeenCalledWith("/shorten/links", "promo", "");
    expect(rowFor(view.container, "promo").textContent).toContain("Disabled");
    expect(popoutText(view.container)).toBe("Disabled /promo.");
    view.unmount();
  });

  it("removes a deleted row at once and reports it", async () => {
    vi.mocked(deleteLink).mockResolvedValue({ key: "about", previousQuery: null });
    const view = mount();
    await settle();
    press(buttonWith(rowFor(view.container, "about"), "Delete"));
    expect(view.container.querySelectorAll("tbody tr")).toHaveLength(1);
    await settle();
    expect(popoutText(view.container)).toBe("Deleted /about.");
    view.unmount();
  });

  it("puts a row back when the server refuses the delete", async () => {
    vi.mocked(deleteLink).mockRejectedValue(new AdminApiError("Still in use.", 500));
    const view = mount();
    await settle();
    press(buttonWith(rowFor(view.container, "about"), "Delete"));
    await settle();
    expect(rowFor(view.container, "about")).toBeTruthy();
    expect(popoutText(view.container)).toBe("Still in use.");
    view.unmount();
  });

  it("moves to the page before when a delete empties the current one", async () => {
    vi.mocked(deleteLink).mockResolvedValue({ key: "about", previousQuery: "" });
    const push = vi.spyOn(window.history, "pushState");
    const view = mount();
    await settle();
    press(buttonWith(rowFor(view.container, "about"), "Delete"));
    await settle();
    expect(push).toHaveBeenCalledWith(null, "", "/shorten/links");
    push.mockRestore();
    view.unmount();
  });

  it("warms the next page in the background", async () => {
    vi.mocked(fetchLinksPage).mockResolvedValue(
      listing({ pageNumber: 1, nextQuery: "?cursor=20" })
    );
    const view = mount();
    await settle();
    expect(prefetchLinksPage).toHaveBeenCalledWith("/shorten/links", "?cursor=20");
    expect(view.container.textContent).toContain("Next →");
    view.unmount();
  });

  it("says the page is empty, and that a search matched nothing", async () => {
    vi.mocked(fetchLinksPage).mockResolvedValue(listing({ rows: [] }));
    const empty = mount();
    await settle();
    expect(empty.container.textContent).toContain("No links on this page.");
    empty.unmount();

    window.history.replaceState(null, "", "/shorten/links?q=zzz");
    vi.mocked(fetchLinksPage).mockResolvedValue(listing({ rows: [] }));
    const searched = mount();
    await settle();
    expect(searched.container.textContent).toContain("No links match this search.");
    searched.unmount();
  });

  it("shows why the list could not be loaded", async () => {
    vi.mocked(fetchLinksPage).mockRejectedValue(new Error("Links are down."));
    const view = mount();
    await settle();
    expect(view.container.querySelector("[role='alert']")?.textContent).toBe("Links are down.");
    view.unmount();
  });
});

describe("emptyListText", () => {
  it("chooses the text by search and by whether a page loaded", () => {
    expect(emptyListText("pro", true)).toBe("No links match this search.");
    expect(emptyListText("", true)).toBe("No links on this page.");
    expect(emptyListText("", false)).toBe("");
  });
});
