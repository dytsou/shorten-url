import { renderDocument } from "../../../shared/render.tsx";
import { ListPage } from "./components/ListPage.tsx";
import type { ListState } from "./list-state.ts";

export interface PageInput {
  page: string;
  homePath: string;
  q: string;
  cursor: string;
  back: string[];
  rows: Array<{ key: string; value: string }>;
  nextCursor: string;
  notice: string;
  error: string;
}

// `back` holds the cursors of earlier pages, so "Previous" needs no server state.
export function listHref(page: string, state: ListState): string {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.cursor) params.set("cursor", state.cursor);
  for (const entry of state.back) params.append("back", entry);
  const query = params.toString();
  return query ? `${page}?${query}` : page;
}

export function pageHtml({
  page,
  homePath,
  q,
  cursor,
  back,
  rows,
  nextCursor,
  notice,
  error,
}: PageInput): Promise<string> {
  const previousHref = back.length
    ? listHref(page, {
        q,
        cursor: back[back.length - 1] ?? "",
        back: back.slice(0, -1),
      })
    : "";
  const nextHref = nextCursor
    ? listHref(page, { q, cursor: nextCursor, back: [...back, cursor] })
    : "";
  return renderDocument(
    <ListPage
      homePath={homePath}
      page={page}
      q={q}
      pageNumber={back.length + 1}
      previousHref={previousHref}
      nextHref={nextHref}
      rows={rows}
      state={{ q, cursor, back }}
      notice={notice}
      error={error}
    />
  );
}
