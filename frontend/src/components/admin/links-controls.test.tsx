// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonWith, renderElement, typeInto } from "../../test/dom.ts";
import { Pager, SearchForm, searchQuery } from "./links-controls.tsx";

describe("searchQuery", () => {
  it("turns a trimmed key prefix into the page query", () => {
    expect(searchQuery("  pro  ")).toBe("?q=pro");
    expect(searchQuery("   ")).toBe("");
    expect(searchQuery("")).toBe("");
  });
});

describe("SearchForm", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("submits the typed prefix as the page query", () => {
    const onSearch = vi.fn();
    const view = renderElement(<SearchForm q="" onSearch={onSearch} />);
    const input = view.container.querySelector("input") as HTMLInputElement;
    typeInto(input, " pro ");
    buttonWith(view.container, "Search").click();
    expect(onSearch).toHaveBeenCalledWith("?q=pro");
    view.unmount();
  });

  it("offers Clear only while a search is showing", () => {
    const onSearch = vi.fn();
    const idle = renderElement(<SearchForm q="" onSearch={onSearch} />);
    expect(idle.container.textContent).not.toContain("Clear");
    idle.unmount();

    const searching = renderElement(<SearchForm q="pro" onSearch={onSearch} />);
    buttonWith(searching.container, "Clear").click();
    expect(onSearch).toHaveBeenCalledWith("");
    searching.unmount();
  });
});

describe("Pager", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows the page number and only the neighbours that exist", () => {
    const view = renderElement(
      <Pager
        page="/shorten/links"
        pageNumber={2}
        previousQuery=""
        nextQuery={null}
        onGo={() => undefined}
      />
    );
    expect(view.container.textContent).toContain("Page 2");
    expect(view.container.textContent).toContain("← Previous");
    expect(view.container.textContent).not.toContain("Next →");
    view.unmount();
  });

  it("moves to a neighbour through the handler, not a page load", () => {
    const onGo = vi.fn();
    const view = renderElement(
      <Pager
        page="/shorten/links"
        pageNumber={1}
        previousQuery={null}
        nextQuery="?cursor=20"
        onGo={onGo}
      />
    );
    const next = [...view.container.querySelectorAll("a")].find(
      (anchor) => anchor.textContent === "Next →"
    ) as HTMLAnchorElement;
    expect(next.getAttribute("href")).toBe("/shorten/links?cursor=20");
    next.click();
    expect(onGo).toHaveBeenCalledWith("?cursor=20");
    view.unmount();
  });
});
