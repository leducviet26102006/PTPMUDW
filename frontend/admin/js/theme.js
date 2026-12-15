
const ADMIN_THEME_KEY = "qltn_admin_settings";

function applySavedTheme() {
    try {
        const savedSettings = localStorage.getItem(ADMIN_THEME_KEY);

        const settings = savedSettings
            ? JSON.parse(savedSettings)
            : {};

        const theme = settings.theme || "light";
        const primaryColor = settings.primaryColor || "blue";

        document.documentElement.dataset.theme = theme;
        document.documentElement.dataset.primaryColor = primaryColor;

    } catch (error) {
        console.error("Không thể tải giao diện:", error);

        document.documentElement.dataset.theme = "light";
        document.documentElement.dataset.primaryColor = "blue";
    }
}

// Áp dụng giao diện ngay khi file được tải
applySavedTheme();
window.addEventListener("storage", (event) => {
    if (event.key === ADMIN_THEME_KEY) {
        applySavedTheme();
    }
});
