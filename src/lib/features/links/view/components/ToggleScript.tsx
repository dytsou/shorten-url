import type { JSX } from "hono/jsx/jsx-runtime";
import { raw } from "hono/utils/html";
import { toggleScript } from "../scripts/toggle.ts";

export function ToggleScript(): JSX.Element {
  return <script>{raw(toggleScript)}</script>;
}
