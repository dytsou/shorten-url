import { useCallback, useEffect, useState } from "react";
import type { LinkRecord, LinksPage as LinksListing } from "../../../src/shared/api-contract.ts";
import { AdminApiError, deleteLink, fetchLinksPage, toggleLink } from "../api/admin.ts";
import { DestinationLines } from "../components/admin/destinations.tsx";
import { Pager, SearchForm } from "../components/admin/links-controls.tsx";
import { Popout, usePopout } from "../components/admin/popout.tsx";
import { messageOf } from "../lib/errors.ts";
import { describeLink } from "../lib/links-view.ts";
import {
  actionCell,
  adminButton,
  adminPage,
  adminTable,
  dangerButton,
  disabledRow,
  muted,
  problemNotice,
  secondaryButton,
  statusOff,
  statusOn,
} from "../styles/admin.ts";
import { joinClasses } from "../styles/classes.ts";

// The links list. The search and page trail live in the page URL, so a
// reload or a shared link shows the same page.
export function LinksPage({ page, home }: { page: string; home: string }) {
  const [search, setSearch] = useState(() => window.location.search);
  const [listing, setListing] = useState<LinksListing | null>(null);
  const [rows, setRows] = useState<LinkRecord[]>([]);
  const [enabledNow, setEnabledNow] = useState<Record<string, boolean>>({});
  const [loadError, setLoadError] = useState("");
  const popout = usePopout();
  const { show, clear } = popout;

  useEffect(() => {
    const onPop = () => setSearch(window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    let active = true;
    fetchLinksPage(page, search)
      .then((data) => {
        if (!active) return;
        setListing(data);
        setRows(data.rows);
        setEnabledNow({});
        setLoadError("");
        if (data.nextQuery !== null) {
          // Fetch the next page in the background, so the browser can keep it.
          void fetch(`${page}/api${data.nextQuery}`, {
            headers: { Accept: "application/json" },
            credentials: "same-origin",
          }).catch(() => undefined);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AdminApiError && error.status === 401) {
          window.location.assign(`/auth?next=${encodeURIComponent(page + search)}`);
          return;
        }
        setLoadError(messageOf(error));
      });
    return () => {
      active = false;
    };
  }, [page, search]);

  const go = useCallback(
    (query: string) => {
      window.history.pushState(null, "", `${page}${query}`);
      setSearch(query);
    },
    [page]
  );

  async function flip(key: string) {
    try {
      const result = await toggleLink(page, key, search);
      setEnabledNow((current) => ({ ...current, [key]: result.enabled }));
      show(`${result.enabled ? "Enabled" : "Disabled"} /${key}.`, "ok");
    } catch (error) {
      show(messageOf(error), "error");
    }
  }

  async function remove(key: string) {
    const index = rows.findIndex((row) => row.key === key);
    const removed = rows[index];
    if (index < 0 || !removed) return;
    // Remove the row at once; put it back if the server refuses.
    setRows((current) => current.filter((row) => row.key !== key));
    try {
      const result = await deleteLink(page, key, search);
      if (result.previousQuery !== null) {
        // The page is empty now, so show the page before it.
        go(result.previousQuery);
        return;
      }
      show(`Deleted /${key}.`, "ok");
    } catch (error) {
      setRows((current) => {
        const restored = [...current];
        restored.splice(index, 0, removed);
        return restored;
      });
      show(messageOf(error), "error");
    }
  }

  const q = new URLSearchParams(search).get("q") ?? "";
  return (
    <section className={String(adminPage)} aria-labelledby="links-title">
      <p>
        <a href={home}>← Shorten URL</a>
      </p>
      <h1 id="links-title">Short links</h1>
      <p className={String(muted)}>
        View, enable, disable, or delete links. Search by key prefix. Create links on the Shorten
        URL page. Changes can take about a minute to reach every location.
      </p>
      <SearchForm key={search} q={q} onSearch={go} />
      {loadError ? (
        <p role="alert" className={String(problemNotice)}>
          {loadError}
        </p>
      ) : null}
      <h2>Existing links</h2>
      <table className={String(adminTable)}>
        <thead>
          <tr>
            <th>Key</th>
            <th>Destinations</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row) => (
              <LinkRow
                key={row.key}
                row={row}
                enabled={enabledNow[row.key] ?? describeLink(row.value).enabled}
                onToggle={flip}
                onDelete={remove}
              />
            ))
          ) : (
            <tr>
              <td colSpan={3} className={String(muted)}>
                {q ? "No links match this search." : listing ? "No links on this page." : ""}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {listing ? (
        <Pager
          page={page}
          pageNumber={listing.pageNumber}
          previousQuery={listing.previousQuery}
          nextQuery={listing.nextQuery}
          onGo={go}
        />
      ) : null}
      <Popout message={popout.message} onDone={clear} />
    </section>
  );
}

function LinkRow({
  row,
  enabled,
  onToggle,
  onDelete,
}: {
  row: LinkRecord;
  enabled: boolean;
  onToggle: (key: string) => void;
  onDelete: (key: string) => void;
}) {
  const view = describeLink(row.value);
  return (
    <tr className={enabled ? undefined : String(disabledRow)}>
      <td>
        <a href={`/${row.key}`}>/{row.key}</a>
        <br />
        <span className={String(enabled ? statusOn : statusOff)}>
          {enabled ? "Enabled" : "Disabled"}
        </span>
      </td>
      <td>
        <DestinationLines view={view} />
      </td>
      <td className={String(actionCell)}>
        <button
          type="button"
          className={joinClasses(adminButton, secondaryButton)}
          onClick={() => onToggle(row.key)}
        >
          {enabled ? "Disable" : "Enable"}
        </button>
        <button
          type="button"
          className={joinClasses(adminButton, dangerButton)}
          onClick={() => onDelete(row.key)}
        >
          Delete
        </button>
      </td>
    </tr>
  );
}
