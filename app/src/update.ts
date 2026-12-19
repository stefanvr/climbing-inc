// A new version of the app waits until the user presses "Reload" (scenarios/app-shell.md, A30-A33).
import { registerSW } from "virtual:pwa-register";

const CHECK_EVERY_MS = 60 * 60 * 1000;

// The status region is in the page from the start, so a screen reader announces the text that arrives later.
export function startUpdates(): void {
  const region = document.createElement("div");
  region.className = "update-bar";
  region.setAttribute("role", "status");
  region.setAttribute("data-update-bar", "");
  document.body.append(region);
  // While the bar shows, the page keeps room under its last element (style.css, .has-update-bar).
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--update-bar-h", `${region.offsetHeight}px`);
    document.body.classList.toggle("has-update-bar", region.childElementCount > 0);
  }).observe(region);

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      const text = document.createElement("p");
      text.textContent = "A new version is ready.";
      const button = document.createElement("button");
      button.textContent = "Reload";
      button.onclick = () => { void updateSW(true); }; // activates the waiting service worker, then reloads the page
      region.replaceChildren(text, button);
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => { registration.update().catch(() => { /* offline: the next check tries again */ }); };
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
      setInterval(check, CHECK_EVERY_MS);
    },
  });
}
