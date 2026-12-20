import type { JSX } from "hono/jsx/jsx-runtime";
import { fallbackWeight, type LinkRule, type LinkVariant } from "../../../../shared/link/index.ts";
import { muted } from "../styles/status.ts";

// Stacks lines with a line break between them.
function Lines({ items }: { items: JSX.Element[] }): JSX.Element {
  return <>{items.flatMap((item, index) => (index ? [<br />, item] : [item]))}</>;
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
  return (
    <Lines
      items={[
        ...variants.map((variant) => <VariantLine variant={variant} />),
        <>
          {fallback} <span class={muted}>{restLabel}</span>
        </>,
      ]}
    />
  );
}

export function RulesDetails({
  rules,
  fallback,
}: {
  rules: LinkRule[];
  fallback: string;
}): JSX.Element {
  return (
    <Lines
      items={[
        ...rules.map((rule) => <RuleLine rule={rule} />),
        <>
          <span class={muted}>everyone else →</span> {fallback}
        </>,
      ]}
    />
  );
}
