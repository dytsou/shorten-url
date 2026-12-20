import { html } from 'hono/html'
import type { Html } from './styles/types.ts'

export const fallbackScript: Html = html`<script>
  (() => {
    const form = document.getElementById("link-form");
    const sync = () => {
      const mode = form.querySelector("#mode").value;
      for (const row of form.querySelectorAll("[data-rule]")) {
        const on = row.querySelector('input[type="checkbox"]').checked;
        const locked = !on && mode === "rules";
        for (const field of row.querySelectorAll('input:not([type="checkbox"])')) {
          field.readOnly = locked;
        }
      }
    };
    form.addEventListener("input", sync);
    form.addEventListener("change", sync);
    sync();
  })();
</script>`
