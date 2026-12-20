const API_RESIDENT = "/api/admin/residents";
const API_CONTRACT = "/api/admin/contracts";

// =====================================================
// 1. DOM ELEMENTS
// =====================================================

// Bảng cư dân
const tableBody = document.getElementById("residentTableBody");
const pagination = document.getElementById("residentPagination");

// Nút thao tác
const addBtn = document.getElementById("addResidentBtn");
const exportBtn = document.getElementById("exportResidentBtn");

// Popup cư dân
const formModal = document.getElementById("residentFormModal");
const form = document.getElementById("residentForm");

const closeFormBtn = document.getElementById("closeResidentFormBtn");
const cancelFormBtn = document.getElementById("cancelResidentFormBtn");

const formTitle = document.getElementById("residentFormTitle");

// Form cư dân
const residentId = document.getElementById("residentId");
const residentName = document.getElementById("residentName");
const residentPhone = document.getElementById("residentPhone");
const residentEmail = document.getElementById("residentEmail");
const residentApartment = document.getElementById("residentApartment");
const residentStatus = document.getElementById("residentStatus");
const residentRole = document.getElementById("residentRole");
const residentCCCD = document.getElementById("residentCCCD");
const residentDob = document.getElementById("residentDob");
const residentGender = document.getElementById("residentGender");

// Tìm kiếm và lọc
const residentSearch = document.getElementById("residentSearch");
const floorFilter = document.getElementById("floorFilter");
const statusFilter = document.getElementById("residentStatusFilter");

// Popup hợp đồng
const contractModal = document.getElementById("residentContractModal");
const contractForm = document.getElementById("residentContractForm");

const contractCustomerId = document.getElementById(
  "residentContractCustomerId",
);
const contractSpaceId = document.getElementById("residentContractSpaceId");

const contractCustomer = document.getElementById("residentContractCustomer");
const contractSpace = document.getElementById("residentContractSpace");

const contractRent = document.getElementById("residentContractRent");
const contractDeposit = document.getElementById("residentContractDeposit");

const contractStartDate = document.getElementById("residentContractStartDate");
const contractEndDate = document.getElementById("residentContractEndDate");

const contractStatus = document.getElementById("residentContractStatus");
const contractNote = document.getElementById("residentContractNote");

const closeContractBtn = document.getElementById("closeResidentContractBtn");
const cancelContractBtn = document.getElementById("cancelResidentContractBtn");

// =====================================================
// 2. DATA & STATE
// =====================================================

let residents = [];
let apartment = [];

let totalResidentFromBackEnd = 0;
let currentPage = 1;

// Dữ liệu cư dân đang chờ tạo hợp đồng
let pendingResidentData = null;

// Đánh dấu luồng tạo chủ hộ
let residentContractFlow = false;

// =====================================================
// 3. PAGINATION SETTINGS
// =====================================================

const allowedPageSizes = [5, 10, 20, 50, 100];

const STORAGE_KEY = "qltn_admin_settings";

let savedSettings = {};

try {
  savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
} catch {
  savedSettings = {};
}

const savedPageSize = Number(savedSettings.pageSize);

const pageSize = allowedPageSizes.includes(savedPageSize) ? savedPageSize : 20;



// =====================================================
// 5. LOAD RESIDENTS
// =====================================================
function getResponseData(response) {
    if (response && Object.hasOwn(response, "data")) {
        return response.data;
    }

    return response;
}

async function loadResidents() {
  try {
    const result = await apiRequest(`${API_RESIDENT}/resident`);

    const data = getResponseData(result);

    residents = Array.isArray(data) ? data : data?.residents || [];

    totalResidentFromBackEnd =
      result.totalResident ?? data?.totalResident ?? residents.length;

    const newResidents = document.getElementById("newResidents");
    const inactiveResidents = document.getElementById("inactiveResidents");

    if (newResidents) {
      newResidents.textContent = result.newResidents ?? data?.newResidents ?? 0;
    }

    if (inactiveResidents) {
      inactiveResidents.textContent =
        result.residentLeaves ?? data?.residentLeaves ?? 0;
    }

    renderResidents();
  } catch (error) {
    console.error("Lỗi lấy danh sách cư dân:", error);
    alert(error.message);
  }
}

// =====================================================
// 6. LOAD APARTMENTS
// =====================================================

async function loadApartments() {
  try {
    const result = await apiRequest(`${API_RESIDENT}/apartment`);

    const data = getResponseData(result);

    apartment = Array.isArray(data) ? data : data?.apartments || [];

    residentApartment.innerHTML = `
            <option value="">Chọn căn hộ</option>

            ${apartment
              .map(
                (item) => `
                <option value="${escapeHTML(item.MaMatBang)}">
                    ${escapeHTML(
                      item.CanHo ??
                        item.MaSo ??
                        item.TenCanHo ??
                        item.MaMatBang,
                    )}

                    ${
                      item.SoTang != null
                        ? ` - Tầng ${escapeHTML(item.SoTang)}`
                        : ""
                    }
                </option>
            `,
              )
              .join("")}
        `;
  } catch (error) {
    console.error("Lỗi lấy danh sách mặt bằng:", error);
    alert(error.message);
  }
}

// =====================================================
// 7. HELPER FUNCTIONS
// =====================================================

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function getResidentId(resident) {
  return resident?.MaCuDan ?? resident?.maCuDan;
}

function getStatusText(status) {
  const value = String(status ?? "").toUpperCase();

  if (value === "HOAT_DONG") {
    return "Đang hoạt động";
  }

  if (value === "TAM_KHOA") {
    return "Tạm khóa";
  }

  if (value === "NGUNG") {
    return "Ngừng hoạt động";
  }

  return "Không xác định";
}

function getStatusClass(status) {
  const value = String(status ?? "").toUpperCase();

  if (value === "HOAT_DONG") {
    return "bg-green-50 text-green-700";
  }

  if (value === "TAM_KHOA") {
    return "bg-yellow-50 text-yellow-700";
  }

  return "bg-red-50 text-red-700";
}

function getStatusValue(status) {
  const value = String(status ?? "").toUpperCase();

  if (value === "HOAT_DONG") return "active";
  if (value === "TAM_KHOA") return "locked";

  return "inactive";
}

function getStatusClass(status) {
  return getStatusText(status) === "Đang hoạt động"
    ? "bg-green-50 text-green-700"
    : "bg-red-50 text-red-700";
}

function getStatusValue(status) {
  return getStatusText(status) === "Đang hoạt động" ? "active" : "inactive";
}

function formatDateForInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getTodayString() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// =====================================================
// 8. GET RESIDENT FORM DATA
// =====================================================

function getResidentFormData() {
  return {
    HoTen: residentName.value.trim(),

    NgaySinh: residentDob.value || null,

    GioiTinh: residentGender.value || null,

    CCCD: residentCCCD.value.trim() || null,

    SDT: residentPhone.value.trim(),

    Email: residentEmail.value.trim() || null,

    MaMatBang: Number(residentApartment.value),

    TrangThai: residentStatus.value === "active" ? "HOAT_DONG" : "TAM_KHOA",

    VaiTro: residentRole.value,
  };
}

// =====================================================
// 9. FILTER RESIDENTS
// =====================================================

function filterResidents() {
  const keyword = residentSearch.value.trim().toLowerCase();

  const selectedFloor = floorFilter.value;
  const selectedStatus = statusFilter.value;

  return residents.filter((resident) => {
    const name = String(resident.HoTen ?? "").toLowerCase();

    const id = String(getResidentId(resident) ?? "").toLowerCase();

    const apartmentName = String(resident.CanHo ?? "").toLowerCase();

    const matchesSearch =
      name.includes(keyword) ||
      id.includes(keyword) ||
      apartmentName.includes(keyword);

    const matchesStatus =
      !selectedStatus || getStatusValue(resident.TrangThai) === selectedStatus;

    const floor = resident.SoTang ?? resident.Tang;

    const matchesFloor =
      selectedFloor === "all" ||
      String(floor) === selectedFloor.replace("floor_", "");

    return matchesSearch && matchesStatus && matchesFloor;
  });
}

// =====================================================
// 10. RENDER RESIDENTS
// =====================================================

function renderResidents() {
  const filteredResidents = filterResidents();

  const totalResidents = filteredResidents.length;

  const totalPages = Math.ceil(totalResidents / pageSize);

  currentPage = Math.min(Math.max(currentPage, 1), Math.max(totalPages, 1));

  const startIndex = (currentPage - 1) * pageSize;

  const endIndex = Math.min(startIndex + pageSize, totalResidents);

  const paginatedResidents = filteredResidents.slice(startIndex, endIndex);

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
    tableBody.innerHTML = paginatedResidents
      .map((resident) => {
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

                            ${
                            String(resident.TrangThai).toUpperCase() !== "NGUNG"
                                ? `
                                    <button
                                        type="button"
                                        data-action="edit"
                                        data-id="${escapeHTML(id)}"
                                        class="rounded-lg bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"
                                        title="Cập nhật">

                                        <i data-lucide="pencil" class="h-4 w-4"></i>
                                    </button>
                                `
                                : ""
                            }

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
      })
      .join("");
  }

  document.getElementById("totalResidents").textContent =
    totalResidentFromBackEnd;

  document.getElementById("residentTotal").textContent = totalResidents;

  document.getElementById("residentStart").textContent =
    totalResidents > 0 ? startIndex + 1 : 0;

  document.getElementById("residentEnd").textContent = endIndex;

  renderPagination(totalPages);

  lucide.createIcons();
}

// =====================================================
// 11. RENDER PAGINATION
// =====================================================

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

  for (let page = 1; page <= totalPages; page++) {
    html += `
            <button
                type="button"
                data-page="${page}"
                class="px-3 py-2 rounded-lg text-sm
                    ${
                      page === currentPage
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 hover:bg-slate-100"
                    }">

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

// =====================================================
// 12. PAGINATION EVENTS
// =====================================================

pagination.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");

  if (!button || button.disabled) return;

  const page = Number(button.dataset.page);

  const totalPages = Math.ceil(filterResidents().length / pageSize);

  if (page < 1 || page > totalPages) return;

  currentPage = page;

  renderResidents();
});

// =====================================================
// 13. OPEN ADD RESIDENT MODAL
// =====================================================

function openAddModal() {
  form.reset();

  residentId.value = "";

  formTitle.textContent = "Thêm cư dân";

  residentStatus.value = "active";
  residentRole.value = "CHU_HO";

  pendingResidentData = null;
  residentContractFlow = false;

  formModal.classList.remove("resident-shift-left");
  formModal.classList.remove("hidden");
  formModal.classList.add("flex");

  lucide.createIcons();
}

// =====================================================
// 14. OPEN EDIT RESIDENT MODAL
// =====================================================

function openEditModal(id) {
  const resident = residents.find(
    (item) => String(getResidentId(item)) === String(id),
  );

  if (!resident) {
    alert("Không tìm thấy cư dân.");
    return;
  }

  // Không cho chỉnh sửa cư dân đã ngừng hoạt động
  if (String(resident.TrangThai).toUpperCase() === "NGUNG") {
    alert("Cư dân đã ngừng hoạt động, không thể chỉnh sửa.");
    return;
  }

  pendingResidentData = null;
  residentContractFlow = false;

  formModal.classList.remove("resident-shift-left");

  residentId.value = getResidentId(resident);

  residentName.value = resident.HoTen ?? "";

  residentDob.value = formatDateForInput(resident.NgaySinh);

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

  lucide.createIcons();
}

// =====================================================
// 15. CLOSE RESIDENT MODAL
// =====================================================

function closeFormModal() {
  formModal.classList.add("hidden");
  formModal.classList.remove("flex");
  formModal.classList.remove("resident-shift-left");

  contractModal.classList.add("hidden");
  contractModal.classList.remove("flex");

  pendingResidentData = null;
  residentContractFlow = false;
}

// =====================================================
// 16. OPEN CONTRACT MODAL
// =====================================================

function openResidentContractModal(spaceId, residentData) {
  const selectedApartment = apartment.find(
    (item) => String(item.MaMatBang) === String(spaceId),
  );

  if (!selectedApartment) {
    throw new Error("Không tìm thấy thông tin căn hộ vừa chọn.");
  }

  contractForm.reset();

  contractCustomerId.value = "";
  contractSpaceId.value = spaceId;

  contractCustomer.value = residentData.HoTen;

  contractSpace.value =
    selectedApartment.CanHo ??
    selectedApartment.MaSo ??
    selectedApartment.TenCanHo ??
    selectedApartment.MaMatBang;

  contractRent.value =
    selectedApartment.GiaThue ?? selectedApartment.giaThue ?? "";

  contractDeposit.value = 0;

  contractStartDate.value = getTodayString();

  contractEndDate.value = "";

  contractStatus.value = "HIEU_LUC";

  contractNote.value = "";

  contractModal.classList.remove("hidden");
  contractModal.classList.add("flex");

  lucide.createIcons();
}

// =====================================================
// 17. CLOSE CONTRACT MODAL
// =====================================================

function closeResidentContractModal() {
  // Đóng popup hợp đồng
  contractModal.classList.add("hidden");
  contractModal.classList.remove("flex");

  // Hủy dữ liệu cư dân đang chờ
  pendingResidentData = null;

  // Đóng popup cư dân vì chưa có dữ liệu nào được lưu
  formModal.classList.add("hidden");
  formModal.classList.remove("flex");

  // Đưa popup về vị trí ban đầu
  formModal.classList.remove("resident-shift-left");

  residentContractFlow = false;
}

// =====================================================
// 18. SUBMIT RESIDENT FORM
// =====================================================

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const id = residentId.value;

  const data = getResidentFormData();

  try {
    // =========================================
    // UPDATE RESIDENT
    // =========================================

    if (id) {
      await apiRequest(`${API_RESIDENT}/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });

      alert("Cập nhật cư dân thành công!");

      closeFormModal();

      currentPage = 1;

      await loadResidents();

      return;
    }

    // =========================================
    // CREATE HOUSEHOLDER
    // Chưa ghi database
    // =========================================

    if (data.VaiTro === "CHU_HO") {
      pendingResidentData = data;

      residentContractFlow = true;

      // Chuyển popup cư dân sang trái
      formModal.classList.add("resident-shift-left");

      // Mở popup hợp đồng
      openResidentContractModal(data.MaMatBang, data);

      return;
    }

    // =========================================
    // CREATE NORMAL RESIDENT
    // =========================================

    await apiRequest(`${API_RESIDENT}/`, {
      method: "POST",
      body: JSON.stringify(data),
    });

    alert("Thêm cư dân thành công!");

    closeFormModal();

    currentPage = 1;

    await loadResidents();
  } catch (error) {
    console.error("Lỗi thêm/cập nhật cư dân:", error);
    alert(error.message);
  }
});

// =====================================================
// 19. SUBMIT CONTRACT FORM
// =====================================================

contractForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!pendingResidentData) {
    alert("Không tìm thấy thông tin cư dân cần tạo.");
    return;
  }

  const spaceId = contractSpaceId.value;

  const rent = Number(contractRent.value);
  const deposit = Number(contractDeposit.value || 0);

  const startDate = contractStartDate.value;
  const endDate = contractEndDate.value;

  // =========================================
  // VALIDATE
  // =========================================

  if (!spaceId) {
    alert("Thiếu thông tin căn hộ.");
    return;
  }

  if (!Number.isFinite(rent) || rent <= 0) {
    alert("Giá thuê phải lớn hơn 0.");
    return;
  }

  if (!Number.isFinite(deposit) || deposit < 0) {
    alert("Tiền đặt cọc không hợp lệ.");
    return;
  }

  if (!startDate || !endDate) {
    alert("Vui lòng nhập đầy đủ thời hạn hợp đồng.");
    return;
  }

  if (endDate <= startDate) {
    alert("Ngày kết thúc phải sau ngày bắt đầu.");
    return;
  }

  // =========================================
  // CONTRACT DATA
  // =========================================

  const contractData = {
    MaMatBang: Number(spaceId),

    MaCongTy: null,

    NgayKy: getTodayString(),

    NgayBatDau: startDate,

    NgayKetThuc: endDate,

    GiaThue: rent,

    TienCoc: deposit,

    TrangThai: contractStatus.value,

    GhiChu: contractNote.value.trim(),
  };

  // =========================================
  // CREATE RESIDENT + CONTRACT
  // SAME TRANSACTION ON BACKEND
  // =========================================

  try {
    await apiRequest(`${API_RESIDENT}/resident-with-contract`, {
      method: "POST",

      body: JSON.stringify({
        resident: pendingResidentData,
        contract: contractData,
      }),
    });

    alert("Thêm cư dân và tạo hợp đồng thành công!");

    pendingResidentData = null;

    closeFormModal();

    currentPage = 1;

    await Promise.all([loadResidents(), loadApartments()]);
  } catch (error) {
    console.error("Lỗi tạo cư dân và hợp đồng:", error);
    alert(error.message);
  }
});

// =====================================================
// 20. DELETE RESIDENT
// =====================================================

async function deleteResident(id) {
  const resident = residents.find(
    (item) => String(getResidentId(item)) === String(id),
  );

  if (!resident) return;

  const confirmed = confirm(
    `Bạn có chắc chắn muốn xóa cư dân "${resident.HoTen}" không?`,
  );

  if (!confirmed) return;

  try {
    await apiRequest(`${API_RESIDENT}/${id}`, {
      method: "DELETE",
    });

    alert("Xóa cư dân thành công!");

    await loadResidents();
  } catch (error) {
    console.error("Lỗi xóa cư dân:", error);
    alert(error.message);
  }
}

// =====================================================
// 21. TABLE ACTION EVENTS
// =====================================================

tableBody.addEventListener("click", (event) => {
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

// =====================================================
// 22. SEARCH & FILTER EVENTS
// =====================================================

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

// =====================================================
// 23. EXPORT EXCEL
// =====================================================

function exportExcel(data) {
  if (!window.XLSX) {
    alert("Không tìm thấy thư viện xuất Excel.");
    return;
  }

  const exportData = data.map((item) => ({
    "Mã cư dân": getResidentId(item),
    "Họ và tên": item.HoTen,
    "Ngày sinh": item.NgaySinh,
    "Giới tính": item.GioiTinh,
    CCCD: item.CCCD,
    "Số điện thoại": item.SDT,
    Email: item.Email,
    "Căn hộ": item.CanHo,
    "Trạng thái": getStatusText(item.TrangThai),
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "DanhSachCuDan");

  XLSX.writeFile(workbook, "DanhSachCuDan.xlsx");
}

exportBtn.addEventListener("click", () => {
  exportExcel(residents);
});

// =====================================================
// 24. MODAL EVENTS
// =====================================================

// Popup cư dân
addBtn.addEventListener("click", openAddModal);

closeFormBtn.addEventListener("click", closeFormModal);

cancelFormBtn.addEventListener("click", closeFormModal);

// Popup hợp đồng
closeContractBtn.addEventListener("click", closeResidentContractModal);

cancelContractBtn.addEventListener("click", closeResidentContractModal);

// Click nền popup cư dân
formModal.addEventListener("click", (event) => {
  if (event.target === formModal && !residentContractFlow) {
    closeFormModal();
  }
});

// Click nền popup hợp đồng
contractModal.addEventListener("click", (event) => {
  if (event.target === contractModal) {
    closeResidentContractModal();
  }
});

// =====================================================
// 25. INIT
// =====================================================

async function initResidentPage() {
  statusFilter.value = "active";

  await Promise.all([loadResidents(), loadApartments()]);

  lucide.createIcons();
}

initResidentPage();
