// Theme handling: auto/light/dark cycle synced across login & topbar controls.
import { t, onChange } from "./i18n.js";

const STORAGE_KEY = "opencode2api.ui.theme";
const MODES = ["auto", "light", "dark"];
const media = window.matchMedia("(prefers-color-scheme: dark)");

const stored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
};

let mode = MODES.includes(stored()) ? stored() : "auto";

const isDark = () => mode === "dark" || (mode === "auto" && media.matches);

function label() {
  if (mode === "light") return t("Light", "theme.light");
  if (mode === "dark") return t("Dark", "theme.dark");
  return t("System", "theme.auto");
}

function apply() {
  document.documentElement.setAttribute("data-theme", isDark() ? "dark" : "light");
  const text = label();
  const title = t("Switch theme", "theme.toggle");
  const buttons = document.querySelectorAll("[data-theme-toggle], #theme-toggle");
  buttons.forEach((button) => {
    button.dataset.themeMode = mode;
    button.title = title;
    button.setAttribute("aria-label", `${title}: ${text}`);
    const labelNode = button.querySelector(".btn-label");
    if (labelNode) labelNode.textContent = text;
    else button.textContent = text;
  });
}

export function init() {
  const buttons = document.querySelectorAll("[data-theme-toggle], #theme-toggle");
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
      try {
        localStorage.setItem(STORAGE_KEY, mode);
      } catch (_) {}
      apply();
    });
  });
  media.addEventListener("change", apply);
  onChange(apply);
  apply();
}
