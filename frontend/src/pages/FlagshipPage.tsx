import { useCallback, useEffect, useState } from "react";
import type { SwitchesPage, SwitchRecord } from "../../../src/shared/api-contract.ts";
import { fetchSwitches, setSwitch } from "../api/admin.ts";
import { Popout, usePopout } from "../components/admin/popout.tsx";
import { messageOf } from "../lib/errors.ts";
import { pathUnder } from "../lib/route.ts";
import {
  adminButton,
  adminPage,
  muted,
  problemNotice,
  statusOff,
  statusOn,
  switchCard,
} from "../styles/admin.ts";
import { joinClasses } from "../styles/classes.ts";

// The text under a switch: why it cannot be read, or where its links go.
export function switchStateText(disabled: boolean, forceFallback: boolean): string {
  if (disabled) return "Status unavailable until Flagship responds.";
  if (forceFallback) return "Off. Every link of this type sends visitors to its fallback.";
  return "On. Links route as configured.";
}

function switchStateClass(disabled: boolean, forceFallback: boolean): string {
  if (disabled) return String(muted);
  return String(forceFallback ? statusOff : statusOn);
}

// The routing switches. Each switch flips one kind of short link between its
// destinations and its fallback.
export function FlagshipPage({ page, home }: Readonly<{ page: string; home: string }>) {
  const [state, setState] = useState<SwitchesPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const popout = usePopout();
  const { show, clear } = popout;

  const load = useCallback(
    () =>
      fetchSwitches(page)
        .then((next) => {
          setState(next);
          setLoadError("");
        })
        .catch((error: unknown) => setLoadError(messageOf(error))),
    [page]
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function flip(row: SwitchRecord) {
    try {
      const result = await setSwitch(page, row.kind, !row.forceFallback);
      show(result.notice, "ok");
      await load();
    } catch (error) {
      show(messageOf(error), "error");
    }
  }

  const unavailable = Boolean(state?.loadError);
  return (
    <section className={String(adminPage)} aria-labelledby="flagship-title">
      <p>
        <a href={home}>← Shorten URL</a> · <a href={pathUnder(home, "links")}>Short links</a>
      </p>
      <h1 id="flagship-title">Routing switches</h1>
      <p className={String(muted)}>
        A switch changes routing for one kind of short link at a time. Switched off, every link of
        that type sends visitors to its fallback. A link you disable on the Short links page still
        returns 404.
      </p>
      {loadError ? (
        <p role="alert" className={String(problemNotice)}>
          {loadError}
        </p>
      ) : null}
      {state?.loadError ? (
        <p role="alert" className={String(problemNotice)}>
          {state.loadError}
        </p>
      ) : null}
      {state?.switches.map((row) => (
        <SwitchCard key={row.kind} row={row} disabled={unavailable} onFlip={() => void flip(row)} />
      ))}
      <Popout message={popout.message} onDone={clear} />
    </section>
  );
}

function SwitchCard({
  row,
  disabled,
  onFlip,
}: Readonly<{
  row: SwitchRecord;
  disabled: boolean;
  onFlip: () => void;
}>) {
  return (
    <section className={String(switchCard)}>
      <div>
        <h2>{row.label}</h2>
        <p className={String(muted)}>{row.summary}</p>
        <p className={switchStateClass(disabled, row.forceFallback)}>
          {switchStateText(disabled, row.forceFallback)}
        </p>
      </div>
      <button
        type="button"
        disabled={disabled}
        className={joinClasses(adminButton)}
        onClick={onFlip}
      >
        {row.forceFallback ? "Switch on" : "Switch off"}
      </button>
    </section>
  );
}
