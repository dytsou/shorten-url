import { useMemo } from "react";
import { createFrontendConfig } from "./api/index.ts";
import { ShortenerPage } from "./components/ShortenerPage.tsx";
import { SiteFooter } from "./components/SiteFooter.tsx";
import { appShell, mainContent } from "./styles/shell.ts";

export default function App() {
  const config = useMemo(() => createFrontendConfig(), []);

  return (
    <div className={String(appShell)}>
      <main className={String(mainContent)}>
        <section id="shorten-page" aria-labelledby="shorten-page-title">
          <ShortenerPage config={config} />
        </section>
        <SiteFooter homePath={config.homePath} />
      </main>
    </div>
  );
}
