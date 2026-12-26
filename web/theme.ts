// Run before loading styles to avoid a light flash on a dark page.
const key = "cuevest.theme";
const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");

function renderTheme() {
  const preference = root.dataset.preference;
  root.dataset.theme =
    preference === "system" ? (system.matches ? "dark" : "light") : preference;
}

function applyPreference(value: string | null) {
  root.dataset.preference =
    value === "light" || value === "dark" ? value : "system";
  renderTheme();
  window.dispatchEvent(new Event("cuevest:theme"));
}

try {
  applyPreference(localStorage.getItem(key));
} catch {
  applyPreference(null);
}

system.addEventListener("change", renderTheme);
window.addEventListener("storage", (e) => {
  if (e.key === key || e.key === null) applyPreference(e.newValue);
});
window.addEventListener("cuevest:choose", (e) => {
  const value = (e as CustomEvent<string>).detail;
  applyPreference(value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked by browser privacy settings.
  }
});
export {};
