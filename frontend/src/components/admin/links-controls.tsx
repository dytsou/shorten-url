import { type FormEvent, useState } from "react";
import { adminButton, pager, secondaryButton } from "../../styles/admin.ts";
import { joinClasses } from "../../styles/classes.ts";

// The search query as the page URL carries it: an empty query means no search.
export function searchQuery(draft: string): string {
  const params = new URLSearchParams();
  const value = draft.trim();
  if (value) params.set("q", value);
  const query = params.toString();
  return query ? `?${query}` : "";
}

// The search form. It submits the key prefix into the page URL.
export function SearchForm({
  q,
  onSearch,
}: Readonly<{
  q: string;
  onSearch: (query: string) => void;
}>) {
  const [draft, setDraft] = useState(q);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(searchQuery(draft));
  }

  return (
    <search>
      <form onSubmit={submit}>
        <label htmlFor="q">Search by key</label>
        <input
          id="q"
          name="q"
          type="search"
          value={draft}
          placeholder="promo"
          maxLength={50}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className={joinClasses(adminButton, secondaryButton)}>
          Search
        </button>
        {q ? (
          <button type="button" onClick={() => onSearch("")}>
            Clear
          </button>
        ) : null}
      </form>
    </search>
  );
}

// Previous, next, and the current page number. Each neighbour is a query
// string the server computed, so the trail stays in the URL.
export function Pager({
  page,
  pageNumber,
  previousQuery,
  nextQuery,
  onGo,
}: Readonly<{
  page: string;
  pageNumber: number;
  previousQuery: string | null;
  nextQuery: string | null;
  onGo: (query: string) => void;
}>) {
  function link(query: string, label: string) {
    return (
      <a
        href={`${page}${query}`}
        onClick={(event) => {
          event.preventDefault();
          onGo(query);
        }}
      >
        {label}
      </a>
    );
  }

  return (
    <nav aria-label="Pagination" className={String(pager)}>
      {previousQuery !== null ? link(previousQuery, "← Previous") : null}
      <span>Page {pageNumber}</span>
      {nextQuery !== null ? link(nextQuery, "Next →") : null}
    </nav>
  );
}
