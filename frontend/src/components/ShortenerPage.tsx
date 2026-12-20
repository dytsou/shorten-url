import type { FrontendConfig } from "../api/index.ts";
import { useShortener } from "../hooks/useShortener.ts";
import { originHost } from "../lib/format.ts";
import { pageHeading, shortenPage } from "../styles/shorten-page.ts";
import { ResultCard } from "./ResultCard.tsx";
import { ShortenForm } from "./ShortenForm.tsx";

export function ShortenerPage({ config }: Readonly<{ config: FrontendConfig }>) {
  const shorten = useShortener(config);

  return (
    <div className={String(shortenPage)}>
      <div className={String(pageHeading)}>
        <div>
          <h1 id="shorten-page-title">Shorten URL</h1>
          <p>Create a short link from a destination URL.</p>
        </div>
      </div>

      <ShortenForm
        longUrl={shorten.longUrl}
        customSlug={shorten.customSlug}
        busy={shorten.busy}
        error={shorten.error}
        hostLabel={originHost(config.workerOrigin)}
        onLongUrlChange={shorten.setLongUrl}
        onCustomSlugChange={shorten.setCustomSlug}
        onSubmit={(event) => void shorten.submit(event)}
      />

      {shorten.shortUrl && (
        <ResultCard
          shortUrl={shorten.shortUrl}
          copied={shorten.copied}
          onCopy={() => void shorten.copy()}
        />
      )}
    </div>
  );
}
