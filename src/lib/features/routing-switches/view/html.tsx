import { renderDocument } from "../../../shared/render.tsx";
import { FlagshipPage } from "./components/FlagshipPage.tsx";
import type { PageInput } from "./types.ts";

export function pageHtml(input: PageInput): Promise<string> {
  return renderDocument(<FlagshipPage {...input} />);
}
