import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { mountStyles } from "./styles/runtime.ts";

mountStyles();
const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(<App />);
