import type { JSX } from "hono/jsx/jsx-runtime";
import { fallbackWeight, type LinkRule, type LinkVariant } from "../../../../shared/link/index.ts";
import { muted } from "../styles/status.ts";

// Puts a line break before every line but the first.
function withLineBreaks(items: JSX.Element[]): JSX.Element[] {
  const lines: JSX.Element[] = [];
  for (const [index, item] of items.entries()) {
    if (index > 0) lines.push(<br />);
    lines.push(item);
  }
  return lines;
}

function VariantLine({ variant }: { variant: LinkVariant }): JSX.Element {
  return variant.enabled ? (
    <>
      {variant.url} <span class={muted}>{variant.weight}%</span>
    </>
  ) : (
    <span class={muted}>
      {variant.url} {variant.weight}% off
    </span>
  );
}

function RuleLine({ rule }: { rule: LinkRule }): JSX.Element {
  return rule.enabled ? (
    <>
      {rule.cidr} → {rule.url}
    </>
  ) : (
    <span class={muted}>
      {rule.cidr} → {rule.url} off
    </span>
  );
}

export function SingleDetails({ url }: { url: string }): JSX.Element {
  return <>{url}</>;
}

export function SplitDetails({
  variants,
  fallback,
}: {
  variants: LinkVariant[];
  fallback: string | null;
}): JSX.Element {
  const rest = fallbackWeight(variants);
  const restLabel = rest > 0 ? `${rest}% rest` : "unused";
  const lines: JSX.Element[] = [];
  for (const variant of variants) lines.push(<VariantLine variant={variant} />);
  lines.push(
    <>
      {fallback} <span class={muted}>{restLabel}</span>
    </>
  );
  return <>{withLineBreaks(lines)}</>;
}

export function RulesDetails({
  rules,
  fallback,
}: {
  rules: LinkRule[];
  fallback: string;
}): JSX.Element {
  const lines: JSX.Element[] = [];
  for (const rule of rules) lines.push(<RuleLine rule={rule} />);
  lines.push(
    <>
      <span class={muted}>everyone else →</span> {fallback}
    </>
  );
  return <>{withLineBreaks(lines)}</>;
}
