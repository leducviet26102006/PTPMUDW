
const tableBody = document.getElementById("residentTableBody");
const addBtn = document.getElementById("addResidentBtn");
const formModal = document.getElementById("residentFormModal");
const form = document.getElementById("residentForm");

const closeFormBtn = document.getElementById("closeResidentFormBtn");
const cancelFormBtn = document.getElementById("cancelResidentFormBtn");

const formTitle = document.getElementById("residentFormTitle");

const residentId = document.getElementById("residentId");
const residentName = document.getElementById("residentName");
const residentPhone = document.getElementById("residentPhone");
const residentEmail = document.getElementById("residentEmail");
const residentApartment = document.getElementById("residentApartment");
const residentStatus = document.getElementById("residentStatus");
const residentRole = document.getElementById("residentRole");
const residentCCCD = document.getElementById("residentCCCD");

const residentSearch = document.getElementById("residentSearch");
const floorFilter = document.getElementById("floorFilter");
const statusFilter = document.getElementById("residentStatusFilter");

const residentDob = document.getElementById("residentDob");
const residentGender = document.getElementById("residentGender");

// ===============================
// 1. DỮ LIỆU
// ===============================

let residents = [];
let apartment = [];
let totalResidentFromBackEnd = 0 ;
// ===============================
// 2. PHÂN TRANG
// ===============================
const pagination = document.getElementById("residentPagination");

const allowedPageSizes = [5, 10, 20, 50, 100];

const STORAGE_KEY = "qltn_admin_settings";

let savedSettings = {};

try {
    savedSettings = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
    );
} catch {
    savedSettings = {};
}

const savedPageSize = Number(savedSettings.pageSize);

const pageSize = allowedPageSizes.includes(savedPageSize)
    ? savedPageSize
    : 20;

let currentPage = 1;
// ===============================
// 3. GỌI API
// ===============================

async function fetchAPI(url, options = {}) {
    const token = sessionStorage.getItem("qltn_access_token");

    const response = await fetch(url, {
        ...options,
        headers: {
            ...options.headers,
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
        },
        credentials: "omit"
    });


    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(result.message || "Có lỗi xảy ra");
    }

    return result;
}

// ===============================
// 4. LẤY DỮ LIỆU CƯ DÂN
// ===============================

async function loadResidents() {
    try {
        const result = await fetchAPI("/api/admin/residents/resident");

        residents = Array.isArray(result)
            ? result
            : result.data || result.residents || [];

        totalResidentFromBackEnd = result.totalResident
        document.getElementById("newResidents").textContent =
            result.newResidents ?? 0;

        document.getElementById("inactiveResidents").textContent =
            result.residentLeaves ?? 0;

        renderResidents();

    } catch (error) {
        console.error("Lỗi lấy cư dân:", error);
        alert(error.message);
    }
}

// ===============================
// 5. LẤY DỮ LIỆU MẶT BẰNG
// ===============================

async function loadApartments() {
    try {
        const result = await fetchAPI("/api/admin/residents/apartment");

        apartment = Array.isArray(result)
            ? result
            : result.data || result.apartments || [];

        residentApartment.innerHTML = `
            <option value="">Chọn căn hộ</option>

            ${apartment.map(item => `
                <option value="${escapeHTML(item.MaMatBang)}">
                    ${escapeHTML(
                        item.CanHo ?? item.MaSo ?? item.TenCanHo
                    )}
                    ${item.SoTang != null
                        ? ` - Tầng ${escapeHTML(item.SoTang)}`
                        : ""}
                </option>
            `).join("")}
        `;

    } catch (error) {
        console.error("Lỗi lấy danh sách căn hộ:", error);
        alert(error.message);
    }
}

// ===============================
// 6. HÀM HỖ TRỢ
// ===============================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function getResidentId(resident) {
    return resident.MaCuDan ?? resident.maCuDan;
}

function getStatusText(status) {
    const value = String(status ?? "").toUpperCase();

    if ([
        "ACTIVE",
        "HOAT_DONG",
        "DANG_HOAT_DONG"
    ].includes(value)) {
        return "Đang hoạt động";
    }

    return "Ngừng hoạt động";
}

function getStatusClass(status) {
    return getStatusText(status) === "Đang hoạt động"
        ? "bg-green-50 text-green-700"
        : "bg-red-50 text-red-700";
}

function getStatusValue(status) {
    return getStatusText(status) === "Đang hoạt động"
        ? "active"
        : "inactive";
}

// ===============================
// 7. LỌC DỮ LIỆU CƯ DÂN
// ===============================

function filterResidents() {
    const keyword = residentSearch.value.trim().toLowerCase();

    const selectedFloor = floorFilter.value;
    const selectedStatus = statusFilter.value;

    return residents.filter(resident => {
        const name = String(resident.HoTen ?? "").toLowerCase();

        const id = String(
            getResidentId(resident) ?? ""
        ).toLowerCase();

        const apartmentName = String(
            resident.CanHo ?? ""
        ).toLowerCase();

        const matchesSearch =
            name.includes(keyword) ||
            id.includes(keyword) ||
            apartmentName.includes(keyword);

        const matchesStatus =
            !selectedStatus ||
            getStatusValue(resident.TrangThai) === selectedStatus;

        const floor = resident.SoTang ?? resident.Tang;

        const matchesFloor =
            selectedFloor === "all" ||
            String(floor) === selectedFloor.replace("floor_", "");

        return matchesSearch && matchesStatus && matchesFloor;
    });
}

// ===============================
// 8. HIỂN THỊ BẢNG CƯ DÂN
// ===============================

function renderResidents() {
    const filteredResidents = filterResidents();

    const totalResidents = totalResidentFromBackEnd;

    // Tính tổng số trang
    const totalPages = Math.ceil(totalResidents / pageSize);

    // Đảm bảo trang hiện tại hợp lệ
    currentPage = Math.min(
        Math.max(currentPage, 1),
        Math.max(totalPages, 1)
    );

    // Xác định vị trí dữ liệu
    const startIndex = (currentPage - 1) * pageSize;

    const endIndex = Math.min(
        startIndex + pageSize,
        totalResidents
    );

    // Lấy dữ liệu trang hiện tại
    const paginatedResidents = filteredResidents.slice(
        startIndex,
        endIndex
    );

    // Hiển thị bảng
    if (paginatedResidents.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7"
                    class="px-5 py-10 text-center text-slate-400">
                    Không tìm thấy cư dân
                </td>
            </tr>
        `;
    } else {
        tableBody.innerHTML = paginatedResidents.map(resident => {
            const id = getResidentId(resident);

            return `
                <tr class="group transition-colors duration-150 hover:bg-blue-50/50">

                    <td class="px-5 py-4 font-medium text-slate-600">
                        ${escapeHTML(id)}
                    </td>

                    <td class="px-5 py-4 font-semibold text-slate-800">
                        ${escapeHTML(resident.HoTen)}
                    </td>

                    <td class="px-5 py-4">
                        ${escapeHTML(resident.CanHo ?? "—")}
                    </td>

                    <td class="px-5 py-4">
                        ${escapeHTML(resident.SDT ?? "—")}
                    </td>

                    <td class="px-5 py-4">
                        ${escapeHTML(resident.Email ?? "—")}
                    </td>

                    <td class="px-5 py-4">
                        <span class="rounded-full px-3 py-1 text-xs font-medium
                            ${getStatusClass(resident.TrangThai)}">
                            ${getStatusText(resident.TrangThai)}
                        </span>
                    </td>

                    <td class="px-5 py-4">
                        <div class="flex justify-center gap-2">

                            <button
                                type="button"
                                data-action="edit"
                                data-id="${escapeHTML(id)}"
                                class="rounded-lg bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"
                                title="Cập nhật">

                                <i data-lucide="pencil" class="h-4 w-4"></i>
                            </button>

                            <button
                                type="button"
                                data-action="delete"
                                data-id="${escapeHTML(id)}"
                                class="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                                title="Xóa">

                                <i data-lucide="trash-2" class="h-4 w-4"></i>
                            </button>

                        </div>
                    </td>

                </tr>
            `;
        }).join("");
    }

    // Cập nhật thống kê
    document.getElementById("totalResidents").textContent = totalResidentFromBackEnd;

    document.getElementById("residentTotal").textContent =
        totalResidents;

    document.getElementById("residentStart").textContent =
        totalResidents > 0 ? startIndex + 1 : 0;

    document.getElementById("residentEnd").textContent =
        endIndex;

    // Hiển thị phân trang
    renderPagination(totalPages);

    // Render icon
    lucide.createIcons();
}

// ===============================
// 9. HIỂN THỊ NÚT PHÂN TRANG
// ===============================

function renderPagination(totalPages) {
    if (totalPages <= 1) {
        pagination.innerHTML = "";
        return;
    }

    let html = `
        <button
            type="button"
            data-page="${currentPage - 1}"
            ${currentPage === 1 ? "disabled" : ""}
            class="px-3 py-2 rounded-lg border border-slate-200
                text-sm hover:bg-slate-100
                disabled:opacity-40 disabled:cursor-not-allowed">

            <i data-lucide="chevron-left" class="w-4 h-4"></i>
        </button>
    `;

    // Hiển thị số trang
    for (let page = 1; page <= totalPages; page++) {
        html += `
            <button
                type="button"
                data-page="${page}"
                class="px-3 py-2 rounded-lg text-sm
                    ${page === currentPage
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 hover:bg-slate-100"}">

                ${page}
            </button>
        `;
    }

    html += `
        <button
            type="button"
            data-page="${currentPage + 1}"
            ${currentPage === totalPages ? "disabled" : ""}
            class="px-3 py-2 rounded-lg border border-slate-200
                text-sm hover:bg-slate-100
                disabled:opacity-40 disabled:cursor-not-allowed">

            <i data-lucide="chevron-right" class="w-4 h-4"></i>
        </button>
    `;

    pagination.innerHTML = html;

    lucide.createIcons();
}

// ===============================
// 10. SỰ KIỆN PHÂN TRANG
// ===============================

pagination.addEventListener("click", event => {
    const button = event.target.closest("button[data-page]");

    if (!button || button.disabled) return;

    const page = Number(button.dataset.page);

    const totalPages = Math.ceil(
        filterResidents().length / pageSize
    );

    if (page < 1 || page > totalPages) return;

    currentPage = page;

    renderResidents();
});

// ===============================
// 11. MỞ POPUP THÊM CƯ DÂN
// ===============================

function openAddModal() {
    form.reset();

    residentId.value = "";
     console.log("ID khi mở popup thêm:", residentId.value);
    formTitle.textContent = "Thêm cư dân";

    residentStatus.value = "active";

    residentRole.value = "CHU_HO";

    formModal.classList.remove("hidden");
    formModal.classList.add("flex");
}

// ===============================
// 12. MỞ POPUP CẬP NHẬT
// ===============================

function openEditModal(id) {
    const resident = residents.find(
        item => String(getResidentId(item)) === String(id)
    );

    if (!resident) {
        alert("Không tìm thấy cư dân");
        return;
    }

    residentId.value = resident.MaCuDan;

    residentName.value = resident.HoTen ?? "";

    residentDob.value = resident.NgaySinh
        ? new Date(resident.NgaySinh).toISOString().slice(0, 10)
        : "";

    residentGender.value = resident.GioiTinh ?? "";

    residentCCCD.value = resident.CCCD ?? "";

    residentPhone.value = resident.SDT ?? "";

    residentEmail.value = resident.Email ?? "";

    residentApartment.value = resident.MaMatBang ?? "";

    residentStatus.value = getStatusValue(resident.TrangThai);

    residentRole.value = resident.VaiTro ?? "THANH_VIEN";

    formTitle.textContent = "Cập nhật cư dân";

    formModal.classList.remove("hidden");
    formModal.classList.add("flex");
}

// ===============================
// 13. ĐÓNG POPUP
// ===============================

function closeFormModal() {
    formModal.classList.add("hidden");
    formModal.classList.remove("flex");
}

addBtn.addEventListener("click", openAddModal);

closeFormBtn.addEventListener("click", closeFormModal);

cancelFormBtn.addEventListener("click", closeFormModal);

// ===============================
// 14. THÊM / CẬP NHẬT CƯ DÂN
// ===============================

form.addEventListener("submit", async event => {
    event.preventDefault();

    const id = residentId.value;
    
    const data = {
        HoTen: residentName.value.trim(),

        NgaySinh: residentDob.value || null,

        GioiTinh: residentGender.value || null,

        CCCD: residentCCCD.value.trim() || null,

        SDT: residentPhone.value.trim(),

        Email: residentEmail.value.trim() || null,

        MaMatBang: Number(residentApartment.value),

        TrangThai: residentStatus.value === "active"
            ? "HOAT_DONG"
            : "NGUNG",

        VaiTro: residentRole.value
    };

    try {
        if (id) {
            await fetchAPI(`/api/admin/residents/${id}`, {
                method: "PUT",
                body: JSON.stringify(data)
            });

            alert("Cập nhật cư dân thành công!");
        } else {
            await fetchAPI("/api/admin/residents/", {
                method: "POST",
                body: JSON.stringify(data)
            });

            alert("Thêm cư dân thành công!");
        }

        closeFormModal();

        currentPage = 1;

        await loadResidents();

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
});

// ===============================
// 15. XÓA CƯ DÂN
// ===============================

async function deleteResident(id) {
    const resident = residents.find(
        item => String(getResidentId(item)) === String(id)
    );

    if (!resident) return;

    const confirmed = confirm(
        `Bạn có chắc chắn muốn xóa cư dân "${resident.HoTen}" không?`
    );

    if (!confirmed) return;

    try {
        await fetchAPI(`/api/admin/residents/${id}`, {
            method: "DELETE"
        });

        alert("Xóa cư dân thành công!");

        await loadResidents();

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}

// ===============================
// 16. XỬ LÝ NÚT THAO TÁC TRONG BẢNG
// ===============================

tableBody.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === "edit") {
        openEditModal(id);
    }

    if (action === "delete") {
        deleteResident(id);
    }
});

// ===============================
// 17. TÌM KIẾM VÀ LỌC
// ===============================

residentSearch.addEventListener("input", () => {
    currentPage = 1;
    renderResidents();
});

floorFilter.addEventListener("change", () => {
    currentPage = 1;
    renderResidents();
});

statusFilter.addEventListener("change", () => {
    currentPage = 1;
    renderResidents();
});

// ===============================
// 18. XUẤT EXCEL
// ===============================

function exportExcel(data) {
    const worksheet = XLSX.utils.json_to_sheet(data);

    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "DanhSachCuDan"
    );

    XLSX.writeFile(workbook, "DanhSachCuDan.xlsx");
}

document.getElementById("exportResidentBtn").addEventListener("click", () => {
    exportExcel(residents);
});

// ===============================
// 19. KHỞI TẠO
// ===============================

async function initResidentPage() {
    await Promise.all([
        loadResidents(),
        loadApartments()
    ]);
}

initResidentPage();
