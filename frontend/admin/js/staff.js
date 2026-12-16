
// =====================================================
// CONFIG
// =====================================================

const API = "/api/admin/staff";
const PAGE_SIZE = 10;

let staffPage = 1;
let staffData = [];
let staffTotalPages = 1;
let searchTimer = null;

let isEditing = false;

const $ = (id) => document.getElementById(id);

// =====================================================
// TOKEN
// =====================================================

function getAccessToken() {
    return (
        localStorage.getItem("accessToken") ||
        localStorage.getItem("access_token") ||
        localStorage.getItem("token") ||
        sessionStorage.getItem("accessToken") ||
        sessionStorage.getItem("access_token") ||
        sessionStorage.getItem("token")
    );
}

// =====================================================
// API REQUEST
// =====================================================


/* =====================================================
   STAFF - API REQUEST BẰNG JWT ACCESS TOKEN
===================================================== */

async function staffFetch(url, options = {}) {
    const token = sessionStorage.getItem("qltn_access_token");

    if (!token) {
        sessionStorage.removeItem("qltn_user");
        window.location.href = "/login.html";

        throw new Error(
            "Bạn chưa đăng nhập hoặc Access Token không tồn tại!"
        );
    }

    const headers = {
        ...options.headers,
        Authorization: `Bearer ${token}`
    };

    if (
        options.body &&
        !(options.body instanceof FormData)
    ) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
        ...options,
        headers,
        credentials: "omit"
    });

    const contentType =
        response.headers.get("content-type") || "";

    let result = null;

    if (contentType.includes("application/json")) {
        result = await response.json();
    } else {
        result = await response.text();
    }

    if (response.status === 401) {
        sessionStorage.removeItem("qltn_access_token");
        sessionStorage.removeItem("qltn_user");

        window.location.href = "/login.html";

        throw new Error(
            result?.message ||
            "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!"
        );
    }

    if (!response.ok) {
        const message =
            result?.message ||
            result?.error ||
            result?.detail ||
            (typeof result === "string" ? result : null) ||
            `Lỗi HTTP ${response.status}`;

        throw new Error(message);
    }

    return result;
}

// =====================================================
// FORMAT
// =====================================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getRoleName(role) {
    return role === "ADMIN"
        ? "Quản trị viên"
        : "Nhân viên kỹ thuật";
}

function getRoleClass(role) {
    return role === "ADMIN"
        ? "role-admin"
        : "role-technician";
}

function getStatusName(status) {
    return status === "ACTIVE"
        ? "Đang hoạt động"
        : "Ngừng hoạt động";
}

function getStatusClass(status) {
    return status === "ACTIVE"
        ? "status-active"
        : "status-inactive";
}

// =====================================================
// TOAST
// =====================================================

let toastTimer = null;

function showToast(message, type = "success") {
    const toast = $("toast");
    const messageElement = $("toastMessage");

    if (!toast || !messageElement) return;

    messageElement.textContent = message;

    const icon = toast.querySelector("i");

    if (icon) {
        icon.setAttribute(
            "data-lucide",
            type === "error" ? "alert-circle" : "check-circle"
        );

        icon.className = type === "error"
            ? "w-4 h-4 text-red-400"
            : "w-4 h-4 text-emerald-400";

        if (window.lucide) {
            lucide.createIcons();
        }
    }

    toast.classList.remove("hidden");
    toast.classList.add("flex");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.add("hidden");
        toast.classList.remove("flex");
    }, 3000);
}

// =====================================================
// LOADING
// =====================================================

function setTableLoading() {
    $("staffTableBody").innerHTML = `
        <tr>
            <td colspan="7" class="px-5 py-12 text-center text-slate-400">
                <i data-lucide="loader-circle"
                    class="w-7 h-7 mx-auto mb-2 animate-spin"></i>
                <p class="text-sm">Đang tải dữ liệu...</p>
            </td>
        </tr>
    `;

    if (window.lucide) lucide.createIcons();
}

// =====================================================
// LOAD SUMMARY
// =====================================================

async function loadStaffSummary() {
    const result = await staffFetch(`${API}/summary`);

    const data = result.data;

    $("totalStaff").textContent =
        Number(data.TongNhanVien || 0).toLocaleString("vi-VN");

    $("totalAdmin").textContent =
        Number(data.TongAdmin || 0).toLocaleString("vi-VN");

    $("totalTechnician").textContent =
        Number(data.TongKyThuat || 0).toLocaleString("vi-VN");

    $("activeStaff").textContent =
        Number(data.DangHoatDong || 0).toLocaleString("vi-VN");
}

// =====================================================
// LOAD STAFF LIST
// =====================================================

async function loadStaffList() {
    setTableLoading();

    const search = $("searchStaff").value.trim();
    const role = $("filterStaffRole").value;
    const status = $("filterStaffStatus").value;

    const params = new URLSearchParams({
        page: staffPage,
        limit: PAGE_SIZE,
        search,
        role,
        status
    });

    try {
        const result = await staffFetch(`${API}?${params}`);

        staffData = result.data || [];

        const pagination = result.pagination;

        staffTotalPages = Math.max(
            1,
            pagination?.totalPages || 1
        );

        // Nếu lọc khiến trang hiện tại không còn hợp lệ
        if (staffPage > staffTotalPages) {
            staffPage = staffTotalPages;
            return loadStaffList();
        }

        renderStaffTable();
        renderStaffPagination(pagination);

    } catch (error) {
        $("staffTableBody").innerHTML = `
            <tr>
                <td colspan="7"
                    class="px-5 py-12 text-center text-red-500">
                    ${escapeHTML(error.message)}
                </td>
            </tr>
        `;

        showToast(error.message, "error");
    }
}

// =====================================================
// RENDER STAFF TABLE
// =====================================================

function renderStaffTable() {
    const tbody = $("staffTableBody");

    if (!staffData.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7"
                    class="px-5 py-12 text-center text-slate-400">
                    <i data-lucide="users"
                        class="w-8 h-8 mx-auto mb-2"></i>
                    <p class="text-sm">Không tìm thấy nhân viên</p>
                </td>
            </tr>
        `;

        if (window.lucide) lucide.createIcons();

        return;
    }

    tbody.innerHTML = staffData.map(staff => {
        const id = Number(staff.MaTaiKhoan);

        return `
            <tr class="hover:bg-slate-50 transition-colors">

                <!-- NAME -->
                <td class="px-5 py-4">
                    <div class="flex items-center gap-3">

                        <div class="w-10 h-10 rounded-full
                            ${staff.TenVaiTro === "ADMIN"
                                ? "bg-purple-100 text-purple-600"
                                : "bg-sky-100 text-sky-600"}
                            grid place-items-center shrink-0">

                            <i data-lucide="${
                                staff.TenVaiTro === "ADMIN"
                                    ? "shield-check"
                                    : "wrench"
                            }" class="w-5 h-5"></i>

                        </div>

                        <div class="min-w-0">
                            <p class="font-semibold text-sm text-slate-800">
                                ${escapeHTML(staff.HoTen || "Chưa cập nhật")}
                            </p>

                            <p class="text-xs text-slate-400">
                                ${escapeHTML(staff.Email || "Chưa có email")}
                            </p>
                        </div>

                    </div>
                </td>

                <!-- STAFF CODE -->
                <td class="px-5 py-4">
                    <span class="font-medium text-sm text-slate-600">
                        ${escapeHTML(staff.MaNhanVien)}
                    </span>
                </td>

                <!-- PHONE -->
                <td class="px-5 py-4 text-sm text-slate-600">
                    ${escapeHTML(staff.SDT || "--")}
                </td>

                <!-- USERNAME -->
                <td class="px-5 py-4 text-sm text-slate-600">
                    ${escapeHTML(staff.TenDangNhap)}
                </td>

                <!-- ROLE -->
                <td class="px-5 py-4">
                    <span class="px-2.5 py-1 rounded-full text-xs font-semibold
                        ${getRoleClass(staff.TenVaiTro)}">
                        ${getRoleName(staff.TenVaiTro)}
                    </span>
                </td>

                <!-- STATUS -->
                <td class="px-5 py-4">
                    <span class="px-2.5 py-1 rounded-full text-xs font-semibold
                        ${getStatusClass(staff.TrangThai)}">
                        ${getStatusName(staff.TrangThai)}
                    </span>
                </td>

                <!-- ACTIONS -->
                <td class="px-5 py-4">
                    <div class="flex justify-end items-center gap-1">

                        <button
                            type="button"
                            data-action="edit"
                            data-id="${id}"
                            title="Chỉnh sửa"
                            class="p-2 rounded-lg text-blue-600
                                hover:bg-blue-50">

                            <i data-lucide="pencil"
                                class="w-4 h-4"></i>
                        </button>

                        <button
                            type="button"
                            data-action="status"
                            data-id="${id}"
                            title="${staff.TrangThai === "ACTIVE"
                                ? "Khóa tài khoản"
                                : "Mở tài khoản"}"
                            class="p-2 rounded-lg
                                ${staff.TrangThai === "ACTIVE"
                                    ? "text-amber-600 hover:bg-amber-50"
                                    : "text-emerald-600 hover:bg-emerald-50"}">

                            <i data-lucide="${
                                staff.TrangThai === "ACTIVE"
                                    ? "user-x"
                                    : "user-check"
                            }" class="w-4 h-4"></i>

                        </button>

                    </div>
                </td>

            </tr>
        `;
    }).join("");

    if (window.lucide) lucide.createIcons();
}

// =====================================================
// PAGINATION
// =====================================================

function renderStaffPagination(pagination) {
    const container = $("staffPagination");

    const total = pagination?.total || 0;
    const page = pagination?.page || 1;
    const limit = pagination?.limit || PAGE_SIZE;

    const from = total === 0 ? 0 : (page - 1) * limit + 1;
    const to = Math.min(page * limit, total);

    $("staffPaginationInfo").textContent =
        `Hiển thị ${from} - ${to} trong ${total} nhân viên`;

    let html = `
        <button
            data-page="${page - 1}"
            ${page <= 1 ? "disabled" : ""}
            class="px-3 py-2 rounded-lg border text-sm
                ${page <= 1
                    ? "opacity-40 cursor-not-allowed"
                    : "hover:bg-slate-100"}">
            ‹
        </button>
    `;

    const start = Math.max(1, page - 2);
    const end = Math.min(staffTotalPages, page + 2);

    for (let i = start; i <= end; i++) {
        html += `
            <button
                data-page="${i}"
                class="px-3 py-2 rounded-lg border text-sm
                    ${i === page
                        ? "bg-blue-600 text-white border-blue-600"
                        : "hover:bg-slate-100"}">
                ${i}
            </button>
        `;
    }

    html += `
        <button
            data-page="${page + 1}"
            ${page >= staffTotalPages ? "disabled" : ""}
            class="px-3 py-2 rounded-lg border text-sm
                ${page >= staffTotalPages
                    ? "opacity-40 cursor-not-allowed"
                    : "hover:bg-slate-100"}">
            ›
        </button>
    `;

    container.innerHTML = html;
}

// =====================================================
// CHANGE PAGE
// =====================================================

$("staffPagination").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-page]");

    if (!button || button.disabled) return;

    const page = Number(button.dataset.page);

    if (
        !Number.isInteger(page) ||
        page < 1 ||
        page > staffTotalPages ||
        page === staffPage
    ) return;

    staffPage = page;
    loadStaffList();
});

// =====================================================
// FILTER / SEARCH
// =====================================================

$("searchStaff").addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
        staffPage = 1;
        loadStaffList();
    }, 350);
});

$("filterStaffRole").addEventListener("change", () => {
    staffPage = 1;
    loadStaffList();
});

$("filterStaffStatus").addEventListener("change", () => {
    staffPage = 1;
    loadStaffList();
});

// =====================================================
// OPEN MODAL
// =====================================================

function openStaffModal() {
    $("staffModal").classList.remove("hidden");
    $("staffModal").classList.add("flex");
}

function closeStaffModal() {
    $("staffModal").classList.add("hidden");
    $("staffModal").classList.remove("flex");

    $("staffForm").reset();
    $("staffId").value = "";

    isEditing = false;

    $("staffModalTitle").textContent = "Thêm nhân viên";

    $("staffPassword").required = true;
    $("staffPassword").value = "";

    $("passwordRequired").classList.remove("hidden");

    // Cho phép chọn chức vụ khi thêm
    $("staffRole").disabled = false;
}

// =====================================================
// ADD STAFF
// =====================================================

$("addStaffBtn").addEventListener("click", () => {
    closeStaffModal();
    openStaffModal();
});

$("closeStaffModal").addEventListener("click", closeStaffModal);
$("cancelStaffBtn").addEventListener("click", closeStaffModal);

// =====================================================
// EDIT STAFF
// =====================================================

async function editStaff(id) {
    try {
        const result = await staffFetch(`${API}/${id}`);

        const staff = result.data;

        isEditing = true;

        $("staffId").value = staff.MaTaiKhoan;

        $("staffName").value = staff.HoTen || "";
        $("staffPhone").value = staff.SDT || "";
        $("staffEmail").value = staff.Email || "";

        $("staffRole").value = staff.TenVaiTro;
        $("staffRole").disabled = false;

        $("staffUsername").value = staff.TenDangNhap || "";

        $("staffStatus").value = staff.TrangThai;

        $("staffPassword").value = "";
        $("staffPassword").required = false;

        $("passwordRequired").classList.add("hidden");

        $("staffModalTitle").textContent = "Chỉnh sửa nhân viên";

        openStaffModal();

    } catch (error) {
        showToast(error.message, "error");
    }
}

// =====================================================
// TABLE ACTIONS
// =====================================================

$("staffTableBody").addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = Number(button.dataset.id);

    if (!id) return;

    if (button.dataset.action === "edit") {
        await editStaff(id);
    }

    if (button.dataset.action === "status") {
        await toggleStaffStatus(id);
    }
});

// =====================================================
// ADD / UPDATE FORM
// =====================================================

$("staffForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const id = $("staffId").value;

    const data = {
        name: $("staffName").value.trim(),
        phone: $("staffPhone").value.trim(),
        email: $("staffEmail").value.trim(),
        role: $("staffRole").value,
        username: $("staffUsername").value.trim(),
        password: $("staffPassword").value,
        status: $("staffStatus").value
    };

    if (!isEditing && data.password.length < 6) {
        showToast("Mật khẩu phải có ít nhất 6 ký tự", "error");
        return;
    }

    const submitButton = $("staffForm").querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = "Đang lưu...";

    try {
        if (isEditing) {
            await staffFetch(`${API}/${id}`, {
                method: "PUT",
                body: JSON.stringify(data)
            });

            showToast("Cập nhật nhân viên thành công");

        } else {
            await staffFetch(API, {
                method: "POST",
                body: JSON.stringify(data)
            });

            showToast("Thêm nhân viên thành công");
        }

        closeStaffModal();

        staffPage = 1;

        await Promise.all([
            loadStaffSummary(),
            loadStaffList()
        ]);

    } catch (error) {
        showToast(error.message, "error");

    } finally {
        submitButton.disabled = false;

        submitButton.innerHTML = `
            <i data-lucide="save" class="w-4 h-4"></i>
            Lưu thông tin
        `;

        if (window.lucide) lucide.createIcons();
    }
});

// =====================================================
// TOGGLE STATUS
// =====================================================

async function toggleStaffStatus(id) {
    const staff = staffData.find(
        item => Number(item.MaTaiKhoan) === id
    );

    if (!staff) return;

    const isActive = staff.TrangThai === "ACTIVE";

    const confirmed = confirm(
        isActive
            ? `Bạn có chắc muốn khóa tài khoản ${staff.HoTen}?`
            : `Bạn có chắc muốn mở tài khoản ${staff.HoTen}?`
    );

    if (!confirmed) return;

    try {
        await staffFetch(`${API}/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({
                status: isActive ? "INACTIVE" : "ACTIVE"
            })
        });

        showToast(
            isActive
                ? "Đã khóa tài khoản nhân viên"
                : "Đã mở tài khoản nhân viên"
        );

        await Promise.all([
            loadStaffSummary(),
            loadStaffList()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    }
}

// =====================================================
// REFRESH
// =====================================================

$("refreshStaffBtn").addEventListener("click", async () => {
    try {
        await Promise.all([
            loadStaffSummary(),
            loadStaffList()
        ]);

        showToast("Đã làm mới dữ liệu");

    } catch (error) {
        showToast(error.message, "error");
    }
});

// =====================================================
// INITIALIZE
// =====================================================

document.addEventListener("DOMContentLoaded", async () => {
    try {
        await Promise.all([
            loadStaffSummary(),
            loadStaffList()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    }
});
