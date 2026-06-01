import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";

const rootEl = document.getElementById("root")!;
rootEl.classList.add("app-fade-in");
createRoot(rootEl).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);

// Remove the splash once React has rendered the first frame.
requestAnimationFrame(() => {
  const splash = document.getElementById("initial-splash");
  if (!splash) return;
  splash.style.opacity = "0";
  window.setTimeout(() => splash.remove(), 260);
});
