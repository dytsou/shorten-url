import { buttonDark, buttonQuiet } from "../styles/button.ts";
import { eyebrow, resultActions, resultCard, resultUrl } from "../styles/result.ts";

export interface ResultCardProps {
  shortUrl: string;
  copied: boolean;
  onCopy(): void;
}

export function ResultCard({ shortUrl, copied, onCopy }: Readonly<ResultCardProps>) {
  return (
    <section className={String(resultCard)} aria-live="polite">
      <div>
        <p className={String(eyebrow)}>LINK READY</p>
        <a className={String(resultUrl)} href={shortUrl} target="_blank" rel="noreferrer">
          {shortUrl}
        </a>
      </div>
      <div className={String(resultActions)}>
        <button className={String(buttonQuiet)} type="button" onClick={onCopy}>
          {copied ? "Copied" : "Copy link"}
        </button>
        <a className={String(buttonDark)} href={shortUrl} target="_blank" rel="noreferrer">
          Visit <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  );
}
