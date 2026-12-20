import type { JSX } from "hono/jsx/jsx-runtime";
import { typeTag } from "../styles/status.ts";

export function LinkDestinations({
  tag,
  body,
}: {
  tag: string | null;
  body: JSX.Element;
}): JSX.Element {
  return (
    <>
      {tag ? (
        <>
          <span class={typeTag}>{tag}</span>
          <br />
        </>
      ) : null}
      {body}
    </>
  );
}
