import type { FormEvent } from "react";
import { buttonPrimary, buttonWide } from "../styles/button.ts";
import { joinClasses } from "../styles/classes.ts";
import {
  fieldGroup,
  fieldHelp,
  formActions,
  labelNote,
  shortenCard,
  slugInput,
  slugPrefix,
} from "../styles/shorten-page.ts";
import { statusError } from "../styles/status.ts";

export interface ShortenFormProps {
  longUrl: string;
  customSlug: string;
  busy: boolean;
  error: string;
  hostLabel: string;
  onLongUrlChange(value: string): void;
  onCustomSlugChange(value: string): void;
  onSubmit(event: FormEvent<HTMLFormElement>): void;
}

export function ShortenForm({
  longUrl,
  customSlug,
  busy,
  error,
  hostLabel,
  onLongUrlChange,
  onCustomSlugChange,
  onSubmit,
}: Readonly<ShortenFormProps>) {
  return (
    <form className={String(shortenCard)} onSubmit={onSubmit}>
      <div className={String(fieldGroup)}>
        <label htmlFor="long-url">Destination URL</label>
        <input
          id="long-url"
          name="url"
          type="url"
          value={longUrl}
          onChange={(event) => onLongUrlChange(event.target.value)}
          placeholder="https://example.com/a/very/long/path"
          autoComplete="url"
          required
        />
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
              value={customSlug}
              onChange={(event) => onCustomSlugChange(event.target.value)}
              placeholder="campaign-name"
              maxLength={50}
              autoComplete="off"
            />
          </div>
          <p className={String(fieldHelp)}>Leave blank to generate a short key automatically.</p>
        </div>
        <button className={joinClasses(buttonPrimary, buttonWide)} type="submit" disabled={busy}>
          {busy ? "Creating link…" : "Shorten URL"}
        </button>
      </div>
      {error && (
        <p className={String(statusError)} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
