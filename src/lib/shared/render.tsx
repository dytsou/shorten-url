import type { JSX } from "hono/jsx/jsx-runtime";
import { HtmlEscapedCallbackPhase, resolveCallback } from "hono/utils/html";

// Renders a page tree to HTML. The hono/css rules used in the tree are
// written into <head> by resolveCallback.
export async function renderDocument(page: JSX.Element): Promise<string> {
  const html = await resolveCallback(
    await page.toString(),
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {}
  );
  return `<!doctype html>\n${html}`;
}
