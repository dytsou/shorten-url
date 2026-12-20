import type { JSX } from "hono/jsx/jsx-runtime";
import { fallbackWeight, parseLinkValue } from "../../../shared/link/index.ts";
import { muted } from "./styles/status.ts";

export const lineBreak: JSX.Element = <br />;

// A tag is shown above the destinations only for links that are not single.
export function describeLink(value: string): {
  tag: string | null;
  details: JSX.Element[];
  enabled: boolean;
} {
  const link = parseLinkValue(value);
  let tag: string | null = null;
  let lines: JSX.Element[];
  if (link.type === "single") {
    lines = [<>{link.url}</>];
  } else if (link.type === "split") {
    tag = "A/B split";
    const rest = fallbackWeight(link.variants);
    lines = link.variants.map((variant) =>
      variant.enabled ? (
        <>
          {variant.url} <span class={muted}>{variant.weight}%</span>
        </>
      ) : (
        <span class={muted}>
          {variant.url} {variant.weight}% off
        </span>
      )
    );
    const restLabel = rest > 0 ? `${rest}% rest` : "unused";
    lines.push(
      <>
        {link.fallback} <span class={muted}>{restLabel}</span>
      </>
    );
  } else {
    tag = "IP rules";
    lines = link.rules.map((rule) =>
      rule.enabled ? (
        <>
          {rule.cidr} → {rule.url}
        </>
      ) : (
        <span class={muted}>
          {rule.cidr} → {rule.url} off
        </span>
      )
    );
    lines.push(
      <>
        <span class={muted}>everyone else →</span> {link.fallback}
      </>
    );
  }
  return {
    tag,
    details: lines.flatMap((line, index) => (index ? [lineBreak, line] : [line])),
    enabled: link.enabled,
  };
}
