import { Fragment } from "react";
import type { DestinationLine, LinkView } from "../../lib/links-view.ts";
import { muted, typeTag } from "../../styles/admin.ts";

function lineKey(line: DestinationLine): string {
  switch (line.kind) {
    case "variant":
      return `variant|${line.url}|${line.weight}`;
    case "rule":
      return `rule|${line.cidr}|${line.url}`;
    case "fallback":
      return `fallback|${line.url ?? ""}`;
    case "default":
      return `default|${line.url}`;
    case "url":
      return `url|${line.url}`;
  }
}

function Line({ line }: Readonly<{ line: DestinationLine }>) {
  switch (line.kind) {
    case "url":
      return <>{line.url}</>;
    case "variant":
      return line.enabled ? (
        <>
          {line.url} <span className={String(muted)}>{line.weight}%</span>
        </>
      ) : (
        <span className={String(muted)}>
          {line.url} {line.weight}% off
        </span>
      );
    case "fallback":
      return (
        <>
          {line.url ?? ""} <span className={String(muted)}>{line.rest}</span>
        </>
      );
    case "rule":
      return line.enabled ? (
        <>
          {line.cidr} → {line.url}
        </>
      ) : (
        <span className={String(muted)}>
          {line.cidr} → {line.url} off
        </span>
      );
    case "default":
      return (
        <>
          <span className={String(muted)}>everyone else →</span> {line.url}
        </>
      );
  }
}

// The destinations of one link, one per line, with the type tag above them.
export function DestinationLines({ view }: Readonly<{ view: LinkView }>) {
  return (
    <>
      {view.tag ? (
        <>
          <span className={String(typeTag)}>{view.tag}</span>
          <br />
        </>
      ) : null}
      {view.lines.map((line, index) => (
        <Fragment key={lineKey(line)}>
          {index > 0 ? <br /> : null}
          <Line line={line} />
        </Fragment>
      ))}
    </>
  );
}
