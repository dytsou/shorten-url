import { useMemo } from "react";
import { createFrontendConfig } from "./api/index.ts";
import { ShortenerPage } from "./components/ShortenerPage.tsx";
import { SiteFooter } from "./components/SiteFooter.tsx";
import { homeBase, resolveRoute } from "./lib/route.ts";
import { FlagshipPage } from "./pages/FlagshipPage.tsx";
import { LinksPage } from "./pages/LinksPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { appShell, mainContent } from "./styles/shell.ts";

export default function App() {
  const config = useMemo(() => createFrontendConfig(), []);
  const { pathname } = window.location;
  const route = resolveRoute(pathname);
  const home = homeBase(pathname);

  return (
    <div className={String(appShell)}>
      <main className={String(mainContent)}>
        {route.name === "shorten" ? (
          <section id="shorten-page" aria-labelledby="shorten-page-title">
            <ShortenerPage config={config} />
          </section>
        ) : null}
        {route.name === "links" ? <LinksPage page={route.page} home={home} /> : null}
        {route.name === "flagship" ? <FlagshipPage page={route.page} home={home} /> : null}
        {route.name === "login" ? <LoginPage /> : null}
        <SiteFooter homePath={home} />
      </main>
    </div>
  );
}
