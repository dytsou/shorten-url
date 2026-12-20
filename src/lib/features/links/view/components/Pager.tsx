import type { JSX } from "hono/jsx/jsx-runtime";
import { muted } from "../styles/status.ts";

export function Pager({
  previousHref,
  nextHref,
  pageNumber,
}: {
  previousHref: string;
  nextHref: string;
  pageNumber: number;
}): JSX.Element {
  return (
    <nav aria-label="Pagination">
      {previousHref ? <a href={previousHref}>← Previous</a> : null}
      <span class={muted}>Page {pageNumber}</span>
      {nextHref ? <a href={nextHref}>Next →</a> : null}
    </nav>
  );
}
