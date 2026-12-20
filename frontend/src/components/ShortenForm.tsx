import type { ShortenerController } from "../hooks/useShortener.ts";
import { buttonPrimary, buttonWide } from "../styles/button.ts";
import { joinClasses } from "../styles/classes.ts";
import {
  advancedRow,
  advancedToggle,
  fieldGroup,
  fieldHelp,
  formActions,
  labelNote,
  shortenCard,
  slugInput,
  slugPrefix,
} from "../styles/shorten-page.ts";
import { statusError } from "../styles/status.ts";
import { SplitFields } from "./SplitFields.tsx";

export interface ShortenFormProps {
  shorten: ShortenerController;
  hostLabel: string;
}

export function ShortenForm({ shorten, hostLabel }: Readonly<ShortenFormProps>) {
  return (
    <form className={String(shortenCard)} onSubmit={(event) => void shorten.submit(event)}>
      {shorten.advanced ? (
        <SplitFields shorten={shorten} />
      ) : (
        <div className={String(fieldGroup)}>
          <label htmlFor="long-url">Destination URL</label>
          <input
            id="long-url"
            name="url"
            type="url"
            value={shorten.longUrl}
            onChange={(event) => shorten.setLongUrl(event.target.value)}
            placeholder="https://example.com/a/very/long/path"
            autoComplete="url"
            required
          />
        </div>
      )}
      <div className={String(advancedRow)}>
        <label className={String(advancedToggle)}>
          <input
            type="checkbox"
            checked={shorten.advanced}
            onChange={(event) => shorten.setAdvanced(event.target.checked)}
          />
          <span data-track aria-hidden="true" />
          Advanced
        </label>
        <p className={String(fieldHelp)}>Split visitors across several destinations by weight.</p>
      </div>
      <div className={String(formActions)}>
        <div className={String(fieldGroup)}>
          <label htmlFor="custom-slug">
            Custom slug <span className={String(labelNote)}>optional</span>
          </label>
          <div className={String(slugInput)}>
            <span className={String(slugPrefix)}>{hostLabel}/</span>
            <input
              id="custom-slug"
              name="customSlug"
              type="text"
              value={shorten.customSlug}
              onChange={(event) => shorten.setCustomSlug(event.target.value)}
              placeholder="campaign-name"
              maxLength={50}
              autoComplete="off"
            />
          </div>
          <p className={String(fieldHelp)}>Leave blank to generate a short key automatically.</p>
        </div>
        <button
          className={joinClasses(buttonPrimary, buttonWide)}
          type="submit"
          disabled={shorten.busy}
        >
          {shorten.busy ? "Creating link…" : "Shorten URL"}
        </button>
      </div>
      {shorten.error && (
        <p className={String(statusError)} role="alert">
          {shorten.error}
        </p>
      )}
    </form>
  );
}
