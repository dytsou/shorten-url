// Enable and disable run in the background: the row is updated in place and
// the page is not reloaded. Without JavaScript the forms still redirect.
export const toggleScript: string = `  (() => {
    const notice = document.getElementById("toggle-notice");
    const problem = document.getElementById("toggle-error");
    let timer = null;
    const report = (text, isError) => {
      clearTimeout(timer);
      notice.textContent = isError ? "" : text;
      notice.hidden = isError || !text;
      problem.textContent = isError ? text : "";
      problem.hidden = !isError || !text;
      if (text) {
        timer = setTimeout(() => {
          notice.hidden = true;
          problem.hidden = true;
        }, 4000);
      }
    };
    const body = document.querySelector("tbody");
    const showEmptyIfNeeded = () => {
      if (!body.querySelector("tr")) {
        body.insertAdjacentHTML("beforeend", '<tr data-empty><td colspan="3">No links left on this page.</td></tr>');
      }
    };
    document.addEventListener("submit", async (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const isToggle = form.hasAttribute("data-toggle");
      const isDelete = form.hasAttribute("data-delete");
      if (!isToggle && !isDelete) return;
      event.preventDefault();
      const row = form.closest("tr");
      const request = {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      };
      if (isDelete) {
        const parent = row.parentNode;
        const next = row.nextSibling;
        row.remove();
        body.querySelector("[data-empty]")?.remove();
        showEmptyIfNeeded();
        report("", false);
        try {
          const response = await fetch(form.action, request);
          const data = await response.json().catch(() => null);
          if (!response.ok || !data) {
            throw new Error((data && data.error) || "The link could not be deleted.");
          }
          if (data.previous) {
            window.location.assign(data.previous);
            return;
          }
          report("Deleted /" + data.key + ".", false);
        } catch (error) {
          body.querySelector("[data-empty]")?.remove();
          parent.insertBefore(row, next);
          report(error.message, true);
        }
        return;
      }
      const button = form.querySelector("button");
      button.disabled = true;
      report("", false);
      try {
        const response = await fetch(form.action, request);
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
          throw new Error((data && data.error) || "The link could not be changed.");
        }
        row.dataset.enabled = data.enabled ? "true" : "false";
        const status = row.querySelector("[data-status]");
        status.dataset.status = data.enabled ? "enabled" : "disabled";
        status.textContent = data.enabled ? "Enabled" : "Disabled";
        button.textContent = data.enabled ? "Disable" : "Enable";
        report((data.enabled ? "Enabled /" : "Disabled /") + data.key + ".", false);
      } catch (error) {
        report(error.message, true);
      } finally {
        button.disabled = false;
      }
    });
  })();
`
