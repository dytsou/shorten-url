import type { JSX } from "hono/jsx/jsx-runtime";
import type { ListState } from "../list-state.ts";
import { danger, secondary } from "../styles/status.ts";
import { StateInputs } from "./StateInputs.tsx";

export function LinkActions({
  entryKey,
  enabled,
  page,
  state,
}: {
  entryKey: string;
  enabled: boolean;
  page: string;
  state: ListState;
}): JSX.Element {
  return (
    <>
      <form method="post" action={`${page}/toggle`} data-toggle>
        <input type="hidden" name="key" value={entryKey} />
        <StateInputs state={state} />
        <button type="submit" class={secondary}>
          {enabled ? "Disable" : "Enable"}
        </button>
      </form>
      <form method="post" action={`${page}/delete`} data-delete>
        <input type="hidden" name="key" value={entryKey} />
        <StateInputs state={state} />
        <button type="submit" class={danger}>
          Delete
        </button>
      </form>
    </>
  );
}
