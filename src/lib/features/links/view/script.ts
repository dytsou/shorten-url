import { html } from 'hono/html'
import type { Html } from './styles/types.ts'

export const fallbackScript: Html = html`<script>
  (() => {
    const form = document.getElementById("link-form");
    const remaining = document.getElementById("fallback-weight");
    const sync = () => {
      const mode = form.querySelector("#mode").value;
      let total = 0;
      for (const row of form.querySelectorAll("[data-variant], [data-rule]")) {
        const on = row.querySelector('input[type="checkbox"]').checked;
        const isVariant = row.hasAttribute("data-variant");
        const locked = !on && (isVariant ? mode === "ab" : mode === "rules");
        for (const field of row.querySelectorAll('input:not([type="checkbox"])')) {
          field.readOnly = locked;
        }
        if (isVariant && on) total += Number(row.querySelector('input[name="weight"]').value) || 0;
      }
      remaining.textContent = String(100 - total);
    };
    form.addEventListener("input", sync);
    form.addEventListener("change", sync);
    sync();
  })();
</script>`
