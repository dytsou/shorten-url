import { useCallback, useEffect, useState } from "react";
import { notice, popout, problemNotice } from "../../styles/admin.ts";
import { joinClasses } from "../../styles/classes.ts";

export interface PopoutMessage {
  id: number;
  tone: "ok" | "error";
  text: string;
}

// A message that floats at the top of the window for a few seconds. A new one
// replaces the one showing.
export function usePopout(): {
  message: PopoutMessage | null;
  show: (text: string, tone: PopoutMessage["tone"]) => void;
  clear: () => void;
} {
  const [message, setMessage] = useState<PopoutMessage | null>(null);
  const show = useCallback((text: string, tone: PopoutMessage["tone"]) => {
    setMessage({ id: Date.now(), tone, text });
  }, []);
  const clear = useCallback(() => setMessage(null), []);
  return { message, show, clear };
}

export const POPOUT_SHOWN_MS = 4000;

export function Popout({
  message,
  onDone,
}: Readonly<{
  message: PopoutMessage | null;
  onDone: () => void;
}>) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDone, POPOUT_SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);

  if (!message) return null;
  const isError = message.tone === "error";
  return (
    <p
      role={isError ? "alert" : "status"}
      className={joinClasses(popout, isError ? problemNotice : notice)}
    >
      {message.text}
    </p>
  );
}
