import { useMemo, useState } from "react";
import {
  createFrontendConfig,
  errorMessage,
  flagshipPageHref,
  linksPageHref,
  shortenUrl,
} from "./api.js";
import "./styles/app.css";

function originHost(origin) {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

async function copyText(value) {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    throw new Error("Copy is not available");
  }
  await navigator.clipboard.writeText(value);
}

function ShortenerPage({ config }) {
  const [longUrl, setLongUrl] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [shortUrl, setShortUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    if (!longUrl.trim()) {
      setError("Paste a destination URL first.");
      return;
    }

    setBusy(true);
    setCopied(false);
    setError("");
    setShortUrl("");
    try {
      const result = await shortenUrl({ url: longUrl, customSlug }, config);
      setShortUrl(result);
    } catch (requestError) {
      setError(errorMessage(requestError.body, requestError.status, requestError.message));
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    try {
      await copyText(shortUrl);
      setCopied(true);
    } catch (copyError) {
      setError(copyError.message || "Could not copy the short URL.");
    }
  }

  return (
    <div className="shorten-page">
      <div className="page-heading">
        <div>
          <h1 id="shorten-page-title">Shorten URL</h1>
          <p>Create a short link from a destination URL.</p>
        </div>
      </div>

      <form className="shorten-card" onSubmit={handleSubmit}>
        <div className="field-group">
          <label htmlFor="long-url">Destination URL</label>
          <input
            id="long-url"
            name="url"
            type="url"
            value={longUrl}
            onChange={(event) => setLongUrl(event.target.value)}
            placeholder="https://example.com/a/very/long/path"
            autoComplete="url"
            required
          />
        </div>
        <div className="shorten-form__actions">
          <div className="field-group">
            <label htmlFor="custom-slug">
              Custom slug <span className="label-note">optional</span>
            </label>
            <div className="slug-input">
              <span className="slug-prefix">{originHost(config.workerOrigin)}/</span>
              <input
                id="custom-slug"
                name="customSlug"
                type="text"
                value={customSlug}
                onChange={(event) => setCustomSlug(event.target.value)}
                placeholder="campaign-name"
                maxLength={50}
                autoComplete="off"
              />
            </div>
            <p className="field-help">Leave blank to generate a short key automatically.</p>
          </div>
          <button className="button button--primary button--wide" type="submit" disabled={busy}>
            {busy ? "Creating link…" : "Shorten URL"}
          </button>
        </div>
        {error && (
          <p className="status status--error" role="alert">
            {error}
          </p>
        )}
      </form>

      {shortUrl && (
        <section className="result-card" aria-live="polite">
          <div>
            <p className="eyebrow">LINK READY</p>
            <a className="result-url" href={shortUrl} target="_blank" rel="noreferrer">
              {shortUrl}
            </a>
          </div>
          <div className="result-actions">
            <button className="button button--quiet" type="button" onClick={handleCopy}>
              {copied ? "Copied" : "Copy link"}
            </button>
            <a className="button button--dark" href={shortUrl} target="_blank" rel="noreferrer">
              Visit <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
      )}
    </div>
  );
}

export default function App() {
  const config = useMemo(() => createFrontendConfig(), []);

  return (
    <div className="app-shell">
      <main className="main-content">
        <section id="shorten-page" aria-labelledby="shorten-page-title">
          <ShortenerPage config={config} />
        </section>
        <footer className="app-footer">
          <nav aria-label="Project links">
            <a href="https://github.com/dytsou/shorten-url" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="/about">Docs</a>
            <a href="/api/">API</a>
            <a href={linksPageHref(config.homePath)}>Links</a>
            <a href={flagshipPageHref(config.homePath)}>Flagship</a>
          </nav>
          <p>
            © 2026 dytsou. Licensed under{" "}
            <a
              href="https://github.com/dytsou/shorten-url/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
            >
              MIT License
            </a>
            {"."}
          </p>
        </footer>
      </main>
    </div>
  );
}
