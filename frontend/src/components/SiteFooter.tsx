import { flagshipPageHref, linksPageHref } from "../api/index.ts";
import { appFooter } from "../styles/footer.ts";

export function SiteFooter({ homePath }: Readonly<{ homePath: string }>) {
  return (
    <footer className={String(appFooter)}>
      <nav aria-label="Project links">
        <a href="https://github.com/dytsou/shorten-url" target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href="/about">Docs</a>
        <a href="/api/">API</a>
        <a href={linksPageHref(homePath)}>Links</a>
        <a href={flagshipPageHref(homePath)}>Flagship</a>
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
  );
}
