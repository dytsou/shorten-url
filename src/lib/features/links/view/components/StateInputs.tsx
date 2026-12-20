import type { JSX } from "hono/jsx/jsx-runtime";
import type { ListState } from "../list-state.ts";

// Hidden fields that carry the search and page trail through each action.
export function StateInputs({ state }: { state: ListState }): JSX.Element {
  return (
    <>
      {state.q ? <input type="hidden" name="q" value={state.q} /> : null}
      {state.cursor ? <input type="hidden" name="cursor" value={state.cursor} /> : null}
      {state.back.map((entry) => (
        <input type="hidden" name="back" value={entry} />
      ))}
    </>
  );
}
