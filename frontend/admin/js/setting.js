
const STORAGE_KEY = "qltn_admin_settings";

// Cấu hình mặc định
const defaultSettings = {
    pageSize: "20",
    dateFormat: "dd/MM/yyyy",
    language: "vi",
    timezone: "Asia/Ha_Noi",

    notifyRepair: true,
    notifyContract: true,
    notifyPayment: true,
    notifyService: true,

    sessionTimeout: "30",

    theme: "light",
    primaryColor: "blue"
};

// Lấy phần tử HTML
const getElement = (id) => document.getElementById(id);

const elements = {
    pageSize: getElement("pageSize"),
    dateFormat: getElement("dateFormat"),
    language: getElement("language"),
    timezone: getElement("timezone"),

    notifyRepair: getElement("notifyRepair"),
    notifyContract: getElement("notifyContract"),
    notifyPayment: getElement("notifyPayment"),
    notifyService: getElement("notifyService"),

    sessionTimeout: getElement("sessionTimeout"),

    currentPassword: getElement("currentPassword"),
    newPassword: getElement("newPassword"),
    confirmPassword: getElement("confirmPassword")
};

const saveButtons = [
    getElement("saveSettingsBtn"),
    getElement("saveSettingsBottom")
];

const resetButton = getElement("resetSettingsBtn");


// =====================================
// 1. THÔNG BÁO
// =====================================

function showToast(message, type = "success") {
    const toast = getElement("toast");
    const toastMessage = getElement("toastMessage");

    if (!toast || !toastMessage) return;

    toastMessage.textContent = message;

    const icon = toast.querySelector("i");

    if (icon) {
        icon.setAttribute(
            "data-lucide",
            type === "error" ? "alert-circle" : "check-circle"
        );

        icon.className = type === "error"
            ? "w-4 h-4 text-red-400"
            : "w-4 h-4 text-emerald-400";
    }

    toast.classList.remove("hidden");
    toast.classList.add("flex");

    if (window.lucide) {
        lucide.createIcons();
    }

    clearTimeout(showToast.timeout);

    showToast.timeout = setTimeout(() => {
        toast.classList.add("hidden");
        toast.classList.remove("flex");
    }, 3000);
}


// =====================================
// 2. LẤY DỮ LIỆU TỪ FORM
// =====================================

function getSettingsFromForm() {
    return {
        pageSize: elements.pageSize.value,
        dateFormat: elements.dateFormat.value,
        language: elements.language.value,
        timezone: elements.timezone.value,

        notifyRepair: elements.notifyRepair.checked,
        notifyContract: elements.notifyContract.checked,
        notifyPayment: elements.notifyPayment.checked,
        notifyService: elements.notifyService.checked,

        sessionTimeout: elements.sessionTimeout.value,

        theme: document.querySelector(
            'input[name="theme"]:checked'
        )?.value || "light",

        primaryColor: document.querySelector(
            'input[name="primaryColor"]:checked'
        )?.value || "blue"
    };
}


// =====================================
// 3. ĐỔ DỮ LIỆU LÊN FORM
// =====================================

function setSettingsToForm(settings) {
    elements.pageSize.value = settings.pageSize;
    elements.dateFormat.value = settings.dateFormat;
    elements.language.value = settings.language;
    elements.timezone.value = settings.timezone;

    elements.notifyRepair.checked = settings.notifyRepair;
    elements.notifyContract.checked = settings.notifyContract;
    elements.notifyPayment.checked = settings.notifyPayment;
    elements.notifyService.checked = settings.notifyService;

    elements.sessionTimeout.value = settings.sessionTimeout;

    const theme = document.querySelector(
        `input[name="theme"][value="${settings.theme}"]`
    );

    const color = document.querySelector(
        `input[name="primaryColor"][value="${settings.primaryColor}"]`
    );

    if (theme) theme.checked = true;
    if (color) color.checked = true;
}


// =====================================
// 4. ÁP DỤNG GIAO DIỆN NGAY LẬP TỨC
// =====================================

function previewAppearance() {
    const theme = document.querySelector(
        'input[name="theme"]:checked'
    )?.value || "light";

    const color = document.querySelector(
        'input[name="primaryColor"]:checked'
    )?.value || "blue";

    // Thay đổi thuộc tính trên html
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.primaryColor = color;
}


// =====================================
// 5. TẢI CẤU HÌNH ĐÃ LƯU
// =====================================

function loadSettings() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        const settings = saved
            ? { ...defaultSettings, ...JSON.parse(saved) }
            : { ...defaultSettings };

        setSettingsToForm(settings);

        // Áp dụng cấu hình đã lưu
        previewAppearance();

    } catch (error) {
        console.error("Lỗi tải cài đặt:", error);

        setSettingsToForm(defaultSettings);
        previewAppearance();
    }
}


// =====================================
// 6. LƯU CẤU HÌNH
// =====================================

function saveSettings() {
    try {
        const settings = getSettingsFromForm();

        // Chỉ lưu cấu hình khi người dùng bấm nút
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(settings)
        );

        showToast("Đã lưu cấu hình thành công!");

    } catch (error) {
        console.error("Lỗi lưu cài đặt:", error);

        showToast("Không thể lưu cấu hình!", "error");
    }
}


// =====================================
// 7. KHÔI PHỤC CẤU HÌNH
// =====================================

function resetSettings() {
    const confirmed = confirm(
        "Bạn có chắc chắn muốn khôi phục cài đặt mặc định?"
    );

    if (!confirmed) return;

    // Xóa cấu hình đã lưu
    localStorage.removeItem(STORAGE_KEY);

    // Đưa form về mặc định
    setSettingsToForm(defaultSettings);

    // Áp dụng giao diện mặc định ngay
    previewAppearance();
    showToast("Đã khôi phục cài đặt mặc định!");
}


// =====================================
// 10. KHỞI TẠO SỰ KIỆN
// =====================================

function initSettings() {

    // Tải cấu hình đã lưu
    loadSettings();

    // Chọn sáng / tối -> đổi ngay
    document.querySelectorAll(
        'input[name="theme"]'
    ).forEach(input => {
        input.addEventListener("change", previewAppearance);
    });

    // Chọn màu -> đổi ngay
    document.querySelectorAll(
        'input[name="primaryColor"]'
    ).forEach(input => {
        input.addEventListener("change", previewAppearance);
    });

    // Hai nút lưu
    saveButtons.forEach(button => {
        if (button) {
            button.addEventListener("click", saveSettings);
        }
    });

    // Nút khôi phục
    if (resetButton) {
        resetButton.addEventListener("click", resetSettings);
    }
}



// Khởi chạy
document.addEventListener("DOMContentLoaded", initSettings);
