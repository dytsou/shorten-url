import type { JSX } from "hono/jsx/jsx-runtime";
import { toggleScript } from "../scripts/toggle.ts";

export function ToggleScript(): JSX.Element {
  return <script dangerouslySetInnerHTML={{ __html: toggleScript }} />;
}
