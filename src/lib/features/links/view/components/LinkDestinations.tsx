import type { JSX } from "hono/jsx/jsx-runtime";
import { typeTag } from "../styles/status.ts";

export function LinkDestinations({
  tag,
  details,
}: {
  tag: string | null;
  details: JSX.Element[];
}): JSX.Element {
  return (
    <>
      {tag ? (
        <>
          <span class={typeTag}>{tag}</span>
          <br />
        </>
      ) : null}
      {details}
    </>
  );
}
