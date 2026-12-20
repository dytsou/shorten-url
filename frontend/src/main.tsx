import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { mountStyles } from "./styles/runtime.ts";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
try {
  await mountStyles();
} finally {
  createRoot(root).render(<App />);
}
