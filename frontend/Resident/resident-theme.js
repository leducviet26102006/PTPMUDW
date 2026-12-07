/* QLTN Resident - persistent appearance preferences (browser localStorage only) */
(function () {
  "use strict";

  const STORAGE_KEY = "qltn_resident_appearance_v1";
  const ACCENTS = {
    purple: "#9b5cff",
    blue: "#3b82f6",
    green: "#10b981",
    orange: "#f59e0b",
    teal: "#0d9488"
  };
  const DEFAULTS = { theme: "dark", accent: "purple", customColor: "" };

  function validHex(value) {
    return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
  }

  function readSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const saved = JSON.parse(raw);
      const theme = saved.theme === "light" ? "light" : "dark";
      const accent = Object.prototype.hasOwnProperty.call(ACCENTS, saved.accent) ? saved.accent : "purple";
      const customColor = validHex(saved.customColor) ? saved.customColor : "";
      return { theme, accent, customColor };
    } catch (error) {
      console.warn("Không đọc được cài đặt giao diện Resident:", error);
      return { ...DEFAULTS };
    }
  }

  function applySettings(settings) {
    const safe = {
      theme: settings && settings.theme === "light" ? "light" : "dark",
      accent: settings && Object.prototype.hasOwnProperty.call(ACCENTS, settings.accent) ? settings.accent : "purple",
      customColor: settings && validHex(settings.customColor) ? settings.customColor : ""
    };
    const root = document.documentElement;
    const color = safe.customColor || ACCENTS[safe.accent];
    root.dataset.rtTheme = safe.theme;
    root.dataset.rtAccent = safe.accent;
    root.style.setProperty("--rt-accent", color);
    root.style.setProperty("--rt-accent-soft", color + "29");
    root.style.colorScheme = safe.theme;
    document.dispatchEvent(new CustomEvent("resident-theme-change", { detail: safe }));
    return safe;
  }

  function saveSettings(settings) {
    const safe = applySettings(settings);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
    } catch (error) {
      console.warn("Không lưu được cài đặt giao diện Resident:", error);
    }
    updateSettingsControls(safe);
  }

  function updateSettingsControls(settings) {
    document.querySelectorAll("[data-theme-mode]").forEach((button) => {
      const selected = button.dataset.themeMode === settings.theme;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    document.querySelectorAll("[data-accent]").forEach((button) => {
      const selected = button.dataset.accent === settings.accent && !settings.customColor;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    const customPicker = document.querySelector("[data-custom-accent]");
    if (customPicker) customPicker.value = settings.customColor || ACCENTS[settings.accent];

    const themeLabel = document.querySelector("[data-current-theme]");
    if (themeLabel) themeLabel.textContent = settings.theme === "dark" ? "Tối" : "Sáng";
    const accentLabel = document.querySelector("[data-current-accent]");
    if (accentLabel) accentLabel.textContent = settings.customColor ? "Màu tùy chỉnh" : (settings.accent.charAt(0).toUpperCase() + settings.accent.slice(1));
  }

  function initSettingsPage() {
    const current = readSettings();
    updateSettingsControls(current);

    document.querySelectorAll("[data-theme-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        saveSettings({ ...readSettings(), theme: button.dataset.themeMode });
      });
    });

    document.querySelectorAll("[data-accent]").forEach((button) => {
      button.addEventListener("click", () => {
        saveSettings({ ...readSettings(), accent: button.dataset.accent, customColor: "" });
      });
    });

    const customPicker = document.querySelector("[data-custom-accent]");
    if (customPicker) {
      customPicker.addEventListener("input", () => {
        if (validHex(customPicker.value)) {
          saveSettings({ ...readSettings(), customColor: customPicker.value });
        }
      });
    }

    const resetButton = document.querySelector("[data-reset-theme]");
    if (resetButton) {
      resetButton.addEventListener("click", () => saveSettings({ ...DEFAULTS }));
    }
  }

  // Apply before page content is displayed to reduce a flash of the default theme.
  applySettings(readSettings());
  window.ResidentTheme = {
    getSettings: readSettings,
    saveSettings,
    applySettings,
    accents: { ...ACCENTS },
    reset: function () { saveSettings({ ...DEFAULTS }); }
  };
  document.addEventListener("DOMContentLoaded", initSettingsPage);
})();
