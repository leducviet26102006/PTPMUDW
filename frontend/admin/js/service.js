
const API = "/api/admin/services";

const PAGE_SIZE = 10;

let servicePage = 1;
let registrationPage = 1;

let serviceData = [];
let registrationData = [];

let serviceTotalPages = 1;
let registrationTotalPages = 1;

let searchTimer = null;

const $ = (id) => document.getElementById(id);


// =====================================================
// FORMAT
// =====================================================
const formatMoney = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
};

const formatDate = (value) => {
    if (!value) return "--";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "--";

    return date.toLocaleDateString("vi-VN");
};

const escapeHTML = (value) => {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
};

const SERVICE_TYPE_LABELS = {
    SINH_HOAT: "Sinh hoạt",
    TIEN_ICH: "Tiện ích",
    GUI_XE: "Gửi xe",
    VE_SINH: "Vệ sinh",
    SUA_CHUA: "Sửa chữa",
    KHAC: "Khác"
};

const SERVICE_STATUS_LABELS = {
    HOAT_DONG: "Đang hoạt động",
    NGUNG: "Tạm ngừng"
};

const REGISTRATION_STATUS_LABELS = {
    CHO_DUYET: "Chờ xác nhận",
    DA_DUYET: "Đã xác nhận",
    TU_CHOI: "Đã từ chối",
    DANG_SU_DUNG: "Đang sử dụng",
    DA_HUY: "Đã hủy",
    HOAN_THANH: "Hoàn thành"
};


// =====================================================
// TOAST
// =====================================================
function showToast(message, type = "success") {
    const toast = $("toast");

    if (!toast) return;

    const icon = toast.querySelector("i");
    const messageElement = $("toastMessage");

    messageElement.textContent = message;

    toast.classList.remove("hidden");
    toast.classList.add("flex");

    toast.classList.toggle("bg-red-600", type === "error");
    toast.classList.toggle("bg-slate-900", type !== "error");

    if (icon) {
        icon.setAttribute(
            "data-lucide",
            type === "error" ? "alert-circle" : "check-circle"
        );

        icon.className = type === "error"
            ? "w-4 h-4 text-white"
            : "w-4 h-4 text-emerald-400";
    }

    if (window.lucide) {
        lucide.createIcons();
    }

    clearTimeout(window.serviceToastTimer);

    window.serviceToastTimer = setTimeout(() => {
        toast.classList.add("hidden");
        toast.classList.remove("flex");
    }, 3000);
}


// =====================================================
// API HELPER - JWT TOKEN
// =====================================================

async function apiRequest(url, options = {}) {
    const token = sessionStorage.getItem("qltn_access_token");

    if (!token) {
        sessionStorage.removeItem("qltn_user");
        window.location.href = "/login.html";
        throw new Error("Bạn chưa đăng nhập hoặc Access Token không tồn tại!");
    }

    const headers = {
        ...options.headers,
        Authorization: `Bearer ${token}`,
    };

    // Tự động khai báo JSON khi request có body
    if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
        ...options,
        headers,
    });

    if (response.status === 401) {
        sessionStorage.removeItem("qltn_access_token");
        sessionStorage.removeItem("qltn_user");
        window.location.href = "/login.html";
        throw new Error("Phiên đăng nhập hết hạn!");
    }

    if (response.status === 403) {
        throw new Error("Bạn không có quyền thực hiện thao tác này!");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Có lỗi xảy ra khi gọi API!");
    }

    return data;
}


// =====================================================
// LOADING
// =====================================================
function setTableLoading(tableId, colspan, message = "Đang tải dữ liệu...") {
    $(tableId).innerHTML = `
        <tr>
            <td colspan="${colspan}"
                class="px-5 py-12 text-center text-slate-400">
                <i data-lucide="loader-circle"
                   class="w-7 h-7 mx-auto mb-3 animate-spin"></i>
                ${message}
            </td>
        </tr>
    `;

    if (window.lucide) lucide.createIcons();
}


// =====================================================
// EMPTY STATE
// =====================================================
function renderEmpty(tableId, colspan, message) {
    $(tableId).innerHTML = `
        <tr>
            <td colspan="${colspan}"
                class="px-5 py-12 text-center text-slate-400">
                <i data-lucide="inbox"
                   class="w-8 h-8 mx-auto mb-3 opacity-50"></i>
                <p>${escapeHTML(message)}</p>
            </td>
        </tr>
    `;

    if (window.lucide) lucide.createIcons();
}


// =====================================================
// STATISTICS
// =====================================================
async function loadServiceSummary() {
    try {
        const result = await apiRequest(`${API}/summary`);

        const data = result.data;

        $("totalServices").textContent =
            Number(data.TongDichVu || 0).toLocaleString("vi-VN");

        $("activeServices").textContent =
            Number(data.DichVuHoatDong || 0).toLocaleString("vi-VN");

        $("pausedServices").textContent =
            Number(data.DichVuNgung || 0).toLocaleString("vi-VN");

        $("totalRegistrations").textContent =
            Number(data.TongDangKy || 0).toLocaleString("vi-VN");

    } catch (error) {
        console.error(error);
        showToast(error.message, "error");
    }
}


// =====================================================
// LOAD SERVICES
// =====================================================
async function loadServices() {
    setTableLoading("serviceTableBody", 7);

    try {
        const params = new URLSearchParams({
            search: $("searchService").value.trim(),
            type: $("filterServiceType").value,
            status: $("filterServiceStatus").value,
            page: servicePage,
            limit: PAGE_SIZE
        });

        const result = await apiRequest(`${API}?${params}`);

        serviceData = result.data;
        serviceTotalPages = result.pagination.totalPages || 1;

        // Nếu dữ liệu vừa bị lọc khiến trang hiện tại không còn
        if (servicePage > serviceTotalPages) {
            servicePage = serviceTotalPages;
            return loadServices();
        }

        renderServices();
        renderServicePagination(result.pagination);

    } catch (error) {
        console.error(error);

        renderEmpty(
            "serviceTableBody",
            7,
            error.message
        );
    }
}


// =====================================================
// RENDER SERVICES
// =====================================================
function renderServices() {
    if (!serviceData.length) {
        renderEmpty(
            "serviceTableBody",
            7,
            "Không tìm thấy dịch vụ phù hợp"
        );
        return;
    }

    $("serviceTableBody").innerHTML = serviceData.map(item => {
        const active = item.TrangThai === "HOAT_DONG";

        return `
            <tr class="table-row hover:bg-slate-50 transition-colors">

                <td class="px-5 py-4">
                    <div class="font-semibold text-slate-800">
                        ${escapeHTML(item.TenDichVu)}
                    </div>

                    <div class="text-xs text-slate-400 mt-1">
                        Mã dịch vụ: DV${String(item.MaDichVu).padStart(3, "0")}
                    </div>
                </td>

                <td class="px-5 py-4 text-slate-600">
                    ${escapeHTML(
                        SERVICE_TYPE_LABELS[item.LoaiDichVu]
                        || item.LoaiDichVu
                    )}
                </td>

                <td class="px-5 py-4 font-semibold text-slate-800">
                    ${formatMoney(item.DonGia)}
                </td>

                <td class="px-5 py-4 text-slate-600">
                    ${escapeHTML(item.DonViTinh || "--")}
                </td>

                <td class="px-5 py-4">
                    <span class="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-600 text-xs font-semibold">
                        ${Number(item.SoDangKy || 0)}
                    </span>
                </td>

                <td class="px-5 py-4">
                    <span class="status-badge ${
                        active ? "status-active" : "status-paused"
                    }">
                        <i data-lucide="${
                            active ? "check-circle" : "pause-circle"
                        }" class="w-3 h-3"></i>

                        ${SERVICE_STATUS_LABELS[item.TrangThai]}
                    </span>
                </td>

                <td class="px-5 py-4">
                    <div class="flex items-center justify-center gap-1">

                        <button
                            type="button"
                            data-action="edit"
                            data-id="${item.MaDichVu}"
                            title="Chỉnh sửa"
                            class="p-2 rounded-lg text-blue-600 hover:bg-blue-50">
                            <i data-lucide="pencil" class="w-4 h-4"></i>
                        </button>

                        <button
                            type="button"
                            data-action="toggle"
                            data-id="${item.MaDichVu}"
                            title="${active ? "Tạm ngừng" : "Kích hoạt"}"
                            class="p-2 rounded-lg text-amber-600 hover:bg-amber-50">
                            <i data-lucide="${
                                active ? "pause" : "play"
                            }" class="w-4 h-4"></i>
                        </button>

                        <button
                            type="button"
                            data-action="delete"
                            data-id="${item.MaDichVu}"
                            title="Xóa dịch vụ"
                            class="p-2 rounded-lg text-red-600 hover:bg-red-50">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>

                    </div>
                </td>

            </tr>
        `;
    }).join("");

    if (window.lucide) lucide.createIcons();
}


// =====================================================
// SERVICE PAGINATION
// =====================================================
function renderServicePagination(pagination) {
    $("servicePaginationInfo").textContent =
        `Hiển thị ${serviceData.length} / ${pagination.total} dịch vụ`;

    renderPagination(
        "servicePagination",
        servicePage,
        serviceTotalPages,
        "service"
    );
}


// =====================================================
// COMMON PAGINATION
// =====================================================
function renderPagination(containerId, currentPage, totalPages, type) {
    const container = $(containerId);

    if (totalPages <= 1) {
        container.innerHTML = "";
        return;
    }

    const button = (page, label, disabled = false, active = false) => `
        <button
            type="button"
            data-page-type="${type}"
            data-page="${page}"
            ${disabled ? "disabled" : ""}
            class="min-w-9 h-9 px-3 rounded-lg border text-sm ${
                active
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
            } ${disabled ? "opacity-40 cursor-not-allowed" : ""}">
            ${label}
        </button>
    `;

    let html = "";

    html += button(
        currentPage - 1,
        '<i data-lucide="chevron-left" class="w-4 h-4"></i>',
        currentPage === 1
    );

    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);

    if (start > 1) {
        html += button(1, "1");
        if (start > 2) html += `<span class="text-slate-400">...</span>`;
    }

    for (let page = start; page <= end; page++) {
        html += button(page, page, false, page === currentPage);
    }

    if (end < totalPages) {
        if (end < totalPages - 1) {
            html += `<span class="text-slate-400">...</span>`;
        }

        html += button(totalPages, totalPages);
    }

    html += button(
        currentPage + 1,
        '<i data-lucide="chevron-right" class="w-4 h-4"></i>',
        currentPage === totalPages
    );

    container.innerHTML = html;

    if (window.lucide) lucide.createIcons();
}


// =====================================================
// LOAD REGISTRATIONS
// =====================================================
async function loadRegistrations() {
    setTableLoading("registrationTableBody", 6);

    try {
        const params = new URLSearchParams({
            search: $("searchRegistration").value.trim(),
            status: $("filterRegistrationStatus").value,
            page: registrationPage,
            limit: PAGE_SIZE
        });

        const result = await apiRequest(
            `${API}/registrations?${params}`
        );

        registrationData = result.data;
        registrationTotalPages = result.pagination.totalPages || 1;

        if (registrationPage > registrationTotalPages) {
            registrationPage = registrationTotalPages;
            return loadRegistrations();
        }

        renderRegistrations(result.pagination);

    } catch (error) {
        console.error(error);

        renderEmpty(
            "registrationTableBody",
            6,
            error.message
        );
    }
}


// =====================================================
// RENDER REGISTRATIONS
// =====================================================
function renderRegistrations(pagination) {
    if (!registrationData.length) {
        renderEmpty(
            "registrationTableBody",
            6,
            "Không tìm thấy đăng ký dịch vụ"
        );
    } else {
        $("registrationTableBody").innerHTML =
            registrationData.map(item => {

                const status = item.TrangThai;

                let badgeClass = "status-pending";

                if (status === "DA_DUYET" || status === "DANG_SU_DUNG") {
                    badgeClass = "status-active";
                }

                if (status === "TU_CHOI" || status === "DA_HUY") {
                    badgeClass = "status-paused";
                }

                return `
                    <tr class="table-row hover:bg-slate-50">

                        <td class="px-5 py-4">
                            <div class="font-semibold text-slate-800">
                                ${escapeHTML(item.TenNguoiDangKy)}
                            </div>

                            <div class="text-xs text-slate-400 mt-1">
                                Mã đăng ký: DK${String(item.MaDangKy).padStart(3, "0")}
                            </div>
                        </td>

                        <td class="px-5 py-4 text-slate-700">
                            ${escapeHTML(item.TenDichVu)}
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${escapeHTML(item.DoiTuong)}
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${formatDate(item.NgayDangKy)}
                        </td>

                        <td class="px-5 py-4">
                            <span class="status-badge ${badgeClass}">
                                ${REGISTRATION_STATUS_LABELS[status] || status}
                            </span>
                        </td>

                        <td class="px-5 py-4">
                            ${
                                status === "CHO_DUYET"
                                    ? `
                                        <div class="flex items-center justify-center gap-2">

                                            <button
                                                type="button"
                                                data-registration-action="approve"
                                                data-id="${item.MaDangKy}"
                                                title="Xác nhận"
                                                class="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50">
                                                <i data-lucide="check" class="w-4 h-4"></i>
                                            </button>

                                            <button
                                                type="button"
                                                data-registration-action="reject"
                                                data-id="${item.MaDangKy}"
                                                title="Từ chối"
                                                class="p-2 rounded-lg text-red-600 hover:bg-red-50">
                                                <i data-lucide="x" class="w-4 h-4"></i>
                                            </button>

                                        </div>
                                    `
                                    : `
                                        <span class="text-xs text-slate-400">
                                            Không có thao tác
                                        </span>
                                    `
                            }
                        </td>

                    </tr>
                `;
            }).join("");
    }

    $("registrationPaginationInfo").textContent =
        `Hiển thị ${registrationData.length} / ${pagination.total} đăng ký`;

    renderPagination(
        "registrationPagination",
        registrationPage,
        registrationTotalPages,
        "registration"
    );

    if (window.lucide) lucide.createIcons();
}


// =====================================================
// MODAL
// =====================================================
function createServiceModal() {
    if ($("serviceModal")) return;

    const modal = document.createElement("div");

    modal.id = "serviceModal";

    modal.className =
        "hidden fixed inset-0 z-[70] bg-slate-900/50 p-4 items-center justify-center";

    modal.innerHTML = `
        <div class="bg-white w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden">

            <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">

                <div>
                    <h2 id="serviceModalTitle"
                        class="font-bold text-lg text-slate-800">
                        Thêm dịch vụ
                    </h2>

                    <p class="text-xs text-slate-400 mt-1">
                        Nhập thông tin dịch vụ của tòa nhà
                    </p>
                </div>

                <button type="button"
                    id="closeServiceModal"
                    class="p-2 rounded-lg hover:bg-slate-100">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>

            </div>

            <form id="serviceForm" class="p-6 space-y-4">

                <input type="hidden" id="serviceId">

                <div>
                    <label class="block text-sm font-medium mb-2">
                        Tên dịch vụ <span class="text-red-500">*</span>
                    </label>

                    <input
                        id="serviceName"
                        maxlength="100"
                        required
                        class="filter-input"
                        placeholder="Nhập tên dịch vụ">
                </div>

                <div>
                    <label class="block text-sm font-medium mb-2">
                        Loại dịch vụ <span class="text-red-500">*</span>
                    </label>

                    <select id="serviceType" required class="filter-input">
                        <option value="">Chọn loại dịch vụ</option>
                        <option value="SINH_HOAT">Sinh hoạt</option>
                        <option value="TIEN_ICH">Tiện ích</option>
                        <option value="GUI_XE">Gửi xe</option>
                        <option value="VE_SINH">Vệ sinh</option>
                        <option value="SUA_CHUA">Sửa chữa</option>
                        <option value="KHAC">Khác</option>
                    </select>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">

                    <div>
                        <label class="block text-sm font-medium mb-2">
                            Đơn giá (VNĐ)
                        </label>

                        <input
                            id="servicePrice"
                            type="number"
                            min="0"
                            step="1000"
                            required
                            class="filter-input"
                            placeholder="0">
                    </div>

                    <div>
                        <label class="block text-sm font-medium mb-2">
                            Đơn vị tính
                        </label>

                        <input
                            id="serviceUnit"
                            maxlength="30"
                            class="filter-input"
                            placeholder="Ví dụ: Xe/Tháng">
                    </div>

                </div>

                <div>
                    <label class="block text-sm font-medium mb-2">
                        Mô tả
                    </label>

                    <textarea
                        id="serviceDescription"
                        maxlength="500"
                        rows="3"
                        class="filter-input resize-none"
                        placeholder="Mô tả dịch vụ..."></textarea>
                </div>

                <div class="flex justify-end gap-3 pt-3 border-t border-slate-100">

                    <button type="button"
                        id="cancelServiceModal"
                        class="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50">
                        Hủy
                    </button>

                    <button type="submit"
                        id="saveServiceBtn"
                        class="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700">
                        Lưu dịch vụ
                    </button>

                </div>

            </form>
        </div>
    `;

    document.body.appendChild(modal);

    if (window.lucide) lucide.createIcons();
}


function openServiceModal(item = null) {
    createServiceModal();

    $("serviceForm").reset();

    $("serviceId").value = item?.MaDichVu || "";

    $("serviceModalTitle").textContent =
        item ? "Chỉnh sửa dịch vụ" : "Thêm dịch vụ";

    $("saveServiceBtn").textContent =
        item ? "Cập nhật dịch vụ" : "Lưu dịch vụ";

    if (item) {
        $("serviceName").value = item.TenDichVu;
        $("serviceType").value = item.LoaiDichVu;
        $("servicePrice").value = item.DonGia;
        $("serviceUnit").value = item.DonViTinh || "";
        $("serviceDescription").value = item.MoTa || "";
    }

    $("serviceModal").classList.remove("hidden");
    $("serviceModal").classList.add("flex");
}

function closeServiceModal() {
    if (!$("serviceModal")) return;

    $("serviceModal").classList.add("hidden");
    $("serviceModal").classList.remove("flex");
}


// =====================================================
// ADD / UPDATE SERVICE
// =====================================================
async function saveService(event) {
    event.preventDefault();

    const id = $("serviceId").value;

    const data = {
        tenDichVu: $("serviceName").value.trim(),
        loaiDichVu: $("serviceType").value,
        donGia: Number($("servicePrice").value),
        donViTinh: $("serviceUnit").value.trim(),
        moTa: $("serviceDescription").value.trim()
    };

    const button = $("saveServiceBtn");

    button.disabled = true;
    button.textContent = "Đang lưu...";

    try {
        const result = await apiRequest(
            id ? `${API}/${id}` : API,
            {
                method: id ? "PUT" : "POST",
                body: JSON.stringify(data)
            }
        );

        closeServiceModal();

        showToast(result.message);

        await Promise.all([
            loadServices(),
            loadServiceSummary()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    } finally {
        button.disabled = false;

        button.textContent = id
            ? "Cập nhật dịch vụ"
            : "Lưu dịch vụ";
    }
}


// =====================================================
// EDIT SERVICE
// =====================================================
async function editService(id) {
    const item = serviceData.find(
        service => service.MaDichVu === id
    );

    if (!item) return;

    openServiceModal(item);
}


// =====================================================
// TOGGLE SERVICE STATUS
// =====================================================
async function toggleService(id) {
    const item = serviceData.find(
        service => service.MaDichVu === id
    );

    if (!item) return;

    const nextStatus =
        item.TrangThai === "HOAT_DONG"
            ? "NGUNG"
            : "HOAT_DONG";

    const action =
        nextStatus === "NGUNG"
            ? "tạm ngừng"
            : "kích hoạt";

    if (!confirm(`Bạn có chắc chắn muốn ${action} dịch vụ này?`)) {
        return;
    }

    try {
        const result = await apiRequest(
            `${API}/${id}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    trangThai: nextStatus
                })
            }
        );

        showToast(result.message);

        await Promise.all([
            loadServices(),
            loadServiceSummary()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    }
}


// =====================================================
// SOFT DELETE
// =====================================================
async function deleteService(id) {
    const item = serviceData.find(
        service => service.MaDichVu === id
    );

    if (!item) return;

    const confirmed = confirm(
        `Bạn có chắc chắn muốn xóa dịch vụ "${item.TenDichVu}"?\n\n` +
        "Dịch vụ sẽ được ẩn khỏi danh sách quản lý. " +
        "Lịch sử đăng ký cũ vẫn được giữ nguyên."
    );

    if (!confirmed) return;

    try {
        const result = await apiRequest(
            `${API}/${id}`,
            {
                method: "DELETE"
            }
        );

        showToast(result.message);

        await Promise.all([
            loadServices(),
            loadServiceSummary()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    }
}


// =====================================================
// APPROVE / REJECT REGISTRATION
// =====================================================
async function processRegistration(id, action) {
    const status = action === "approve"
        ? "DA_DUYET"
        : "TU_CHOI";

    const message = action === "approve"
        ? "Bạn có chắc chắn muốn xác nhận đăng ký này?"
        : "Bạn có chắc chắn muốn từ chối đăng ký này?";

    if (!confirm(message)) return;

    try {
        const result = await apiRequest(
            `${API}/registrations/${id}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    trangThai: status
                })
            }
        );

        showToast(result.message);

        await Promise.all([
            loadRegistrations(),
            loadServiceSummary(),
            loadServices()
        ]);

    } catch (error) {
        showToast(error.message, "error");
    }
}


// =====================================================
// EVENT DELEGATION
// =====================================================
document.addEventListener("click", async (event) => {

    // Service actions
    const serviceButton = event.target.closest("[data-action]");

    if (serviceButton) {
        const id = Number(serviceButton.dataset.id);

        switch (serviceButton.dataset.action) {
            case "edit":
                editService(id);
                break;

            case "toggle":
                toggleService(id);
                break;

            case "delete":
                deleteService(id);
                break;
        }

        return;
    }

    // Registration actions
    const registrationButton =
        event.target.closest("[data-registration-action]");

    if (registrationButton) {
        const id = Number(registrationButton.dataset.id);

        processRegistration(
            id,
            registrationButton.dataset.registrationAction
        );

        return;
    }

    // Pagination
    const pageButton = event.target.closest("[data-page-type]");

    if (pageButton && !pageButton.disabled) {
        const page = Number(pageButton.dataset.page);

        if (!Number.isInteger(page) || page < 1) return;

        if (pageButton.dataset.pageType === "service") {
            servicePage = page;
            loadServices();
        } else {
            registrationPage = page;
            loadRegistrations();
        }
    }
});


// =====================================================
// EVENT LISTENERS
// =====================================================
$("addServiceBtn").addEventListener("click", () => {
    openServiceModal();
});

$("refreshServicesBtn").addEventListener("click", async () => {
    await Promise.all([
        loadServices(),
        loadRegistrations(),
        loadServiceSummary()
    ]);

    showToast("Đã làm mới dữ liệu");
});

$("searchService").addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
        servicePage = 1;
        loadServices();
    }, 350);
});

$("filterServiceType").addEventListener("change", () => {
    servicePage = 1;
    loadServices();
});

$("filterServiceStatus").addEventListener("change", () => {
    servicePage = 1;
    loadServices();
});

$("searchRegistration").addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
        registrationPage = 1;
        loadRegistrations();
    }, 350);
});

$("filterRegistrationStatus").addEventListener("change", () => {
    registrationPage = 1;
    loadRegistrations();
});


// Modal
document.addEventListener("click", (event) => {
    if (
        event.target.closest("#closeServiceModal") ||
        event.target.closest("#cancelServiceModal")
    ) {
        closeServiceModal();
    }

    if (
        event.target.id === "serviceModal"
    ) {
        closeServiceModal();
    }
});

document.addEventListener("submit", (event) => {
    if (event.target.id === "serviceForm") {
        saveService(event);
    }
});


// =====================================================
// INITIALIZATION
// =====================================================
async function initServicePage() {
    createServiceModal();

    await Promise.all([
        loadServiceSummary(),
        loadServices(),
        loadRegistrations()
    ]);
}

document.addEventListener("DOMContentLoaded", initServicePage);
