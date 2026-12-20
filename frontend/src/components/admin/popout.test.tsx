// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderElement } from "../../test/dom.ts";
import { Popout, type PopoutMessage } from "./popout.tsx";

const ok: PopoutMessage = { id: 1, tone: "ok", text: "Disabled /promo." };
const failed: PopoutMessage = { id: 2, tone: "error", text: "Nope." };

describe("Popout", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("renders nothing without a message", () => {
    const view = renderElement(<Popout message={null} onDone={() => undefined} />);
    expect(view.container.textContent).toBe("");
    view.unmount();
  });

  it("announces a success as a status and a failure as an alert", () => {
    const status = renderElement(<Popout message={ok} onDone={() => undefined} />);
    expect(status.container.querySelector("[role='status']")?.textContent).toBe("Disabled /promo.");
    status.unmount();

    const alert = renderElement(<Popout message={failed} onDone={() => undefined} />);
    expect(alert.container.querySelector("[role='alert']")?.textContent).toBe("Nope.");
    alert.unmount();
  });

  it("asks to be cleared after four seconds", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const view = renderElement(<Popout message={ok} onDone={onDone} />);
    vi.advanceTimersByTime(3999);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    view.unmount();
  });
});
