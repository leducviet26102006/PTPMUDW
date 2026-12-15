/* =====================================================
   QLTN - QUẢN LÝ DOANH NGHIỆP
   API: /api/admin/companies
===================================================== */

// =====================================
// 1. CẤU HÌNH API
// =====================================
const COMPANY_API = {
  list: "/api/admin/companies",
  create: "/api/admin/companies",
  update: (id) => `/api/admin/companies/${id}`,
  delete: (id) => `/api/admin/companies/${id}`,
};
const STORAGE_KEY = "qltn_admin_settings";
const DEFAULT_PAGE_SIZE = 20;

// Lấy số bản ghi mỗi trang từ cài đặt
function getPageSize() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return DEFAULT_PAGE_SIZE;

    const settings = JSON.parse(saved);
    const pageSize = Number(settings.pageSize);

    return Number.isInteger(pageSize) && pageSize > 0
      ? pageSize
      : DEFAULT_PAGE_SIZE;
  } catch (error) {
    console.error("Lỗi đọc cài đặt phân trang:", error);
    return DEFAULT_PAGE_SIZE;
  }
}
const PAGE_SIZE = getPageSize();

// =====================================
// 2. STATE
// =====================================

let companies = [];
let filteredCompanies = [];

let currentPage = 1;
let editingCompanyId = null;
let isSubmitting = false;

// =====================================
// 3. DOM ELEMENTS
// =====================================

const $ = (id) => document.getElementById(id);

const dom = {
  // Thống kê
  totalCompanies: $("totalCompanies"),
  activeCompanies: $("activeCompanies"),
  expiringCompanies: $("expiringCompanies"),
  expiredCompanies: $("expiredCompanies"),

  // Danh sách
  tableBody: $("companyTableBody"),
  search: $("searchCompany"),
  statusFilter: $("statusFilter"),
  floorFilter: $("floorFilter"),

  // Phân trang
  paginationInfo: $("companyPaginationInfo"),
  currentPageInfo: $("currentPageInfo"),
  prevPageBtn: $("prevPageBtn"),
  nextPageBtn: $("nextPageBtn"),

  // Button
  addBtn: $("addCompanyBtn"),
  refreshBtn: $("refreshCompaniesBtn"),

  // Modal thêm/sửa
  modal: $("companyModal"),
  modalTitle: $("companyModalTitle"),
  form: $("companyForm"),
  submitBtn: $("submitCompanyBtn"),
  closeModalBtn: $("closeCompanyModalBtn"),
  cancelBtn: $("cancelCompanyBtn"),

  // Chi tiết
  detailModal: $("companyDetailModal"),
  detailContent: $("companyDetailContent"),
  closeDetailBtn: $("closeDetailModalBtn"),
  closeDetailBottomBtn: $("closeDetailBottomBtn"),

  // Toast
  toast: $("toast"),
  toastMessage: $("toastMessage"),
};

// =====================================
// 4. HÀM TIỆN ÍCH
// =====================================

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

function formatDate(value) {
  if (!value) return "--";

  // Hỗ trợ định dạng YYYY-MM-DD hoặc ISO
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "--";

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatNumber(value) {
  return new Intl.NumberFormat("vi-VN").format(Number(value) || 0);
}

function showToast(message, type = "success") {
  if (!dom.toast || !dom.toastMessage) return;

  dom.toastMessage.textContent = message;

  const icon = dom.toast.querySelector("i");

  if (icon) {
    icon.setAttribute(
      "data-lucide",
      type === "error" ? "alert-circle" : "check-circle",
    );

    icon.className =
      type === "error" ? "w-4 h-4 text-red-400" : "w-4 h-4 text-emerald-400";
  }

  dom.toast.classList.remove("hidden");
  dom.toast.classList.add("flex");

  if (window.lucide) lucide.createIcons();

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    dom.toast.classList.add("hidden");
    dom.toast.classList.remove("flex");
  }, 3000);
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

// =====================================
// 5. GỌI API
// =====================================

// =====================================
// 5. GỌI API BẰNG JWT ACCESS TOKEN
// =====================================

async function apiRequest(url, options = {}) {
    const token = sessionStorage.getItem("qltn_access_token");

    // Kiểm tra Access Token
    if (!token) {
        sessionStorage.removeItem("qltn_user");
        window.location.href = "/login.html";
        throw new Error("Bạn chưa đăng nhập hoặc Access Token không tồn tại!");
    }

    const headers = {
        ...options.headers,
        Authorization: `Bearer ${token}`,
    };

    // Chỉ thêm Content-Type khi gửi JSON
    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
        ...options,
        headers,
        credentials: "omit",
    });

    // Đọc dữ liệu trả về
    const contentType = response.headers.get("content-type") || "";

    let result = null;

    if (contentType.includes("application/json")) {
        result = await response.json();
    } else {
        result = await response.text();
    }

    // Xử lý Access Token hết hạn hoặc không hợp lệ
    if (response.status === 401) {
        sessionStorage.removeItem("qltn_access_token");
        sessionStorage.removeItem("qltn_user");

        window.location.href = "/login.html";

        throw new Error(
            result?.message || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!"
        );
    }

    // Xử lý lỗi API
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

// =====================================
// 6. CHUẨN HÓA DỮ LIỆU
// =====================================

function normalizeCompany(item) {
  return {
    id: item.MaCongTy ?? item.maCongTy ?? item.id,

    name: item.TenCongTy ?? item.tenCongTy ?? item.name ?? "",

    taxCode: item.MaSoThue ?? item.maSoThue ?? item.taxCode ?? "",

    representative:
      item.NguoiDaiDien ?? item.nguoiDaiDien ?? item.representative ?? "",

    phone: item.SDT ?? item.sdt ?? item.phone ?? "",

    email: item.Email ?? item.email ?? "",

    address: item.DiaChi ?? item.diaChi ?? item.address ?? "",

    registrationDate:
      item.NgayDangKy ?? item.ngayDangKy ?? item.registrationDate,

    floorId: item.MaMatBang ?? item.maMatBang ?? item.floorId ?? "",

    floorName:
      item.MaSo ??
      item.MaSoMatBang ??
      item.TenMatBang ??
      item.ViTri ??
      item.floorName ??
      "",
    area: item.DienTich ?? item.dienTich ?? item.area ?? "",

    status:
      item.TrangThaiCongTy ??
      item.TrangThai ??
      item.trangThai ??
      item.status ??
      "",

    startDate: item.NgayBatDau ?? item.ngayBatDau ?? item.startDate ?? "",

    endDate: item.NgayKetThuc ?? item.ngayKetThuc ?? item.endDate ?? "",

    note: item.GhiChu ?? item.ghiChu ?? item.note ?? "",

    status: item.TrangThai ?? item.trangThai ?? item.status ?? "",
  };
}

// =====================================
// 7. CHUẨN HÓA TRẠNG THÁI
// =====================================

function getCompanyStatus(company) {
  const rawStatus = String(company.status).toUpperCase();

  if (
    rawStatus === "NGUNG" ||
    rawStatus === "NGỪNG" ||
    rawStatus === "EXPIRED" ||
    rawStatus === "HET_HAN"
  ) {
    return "expired";
  }

  if (rawStatus === "CHO_XU_LY" || rawStatus === "PENDING") {
    return "pending";
  }

  if (rawStatus === "SAP_HET_HAN" || rawStatus === "EXPIRING") {
    return "expiring";
  }

  if (company.endDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const endDate = new Date(company.endDate);
    endDate.setHours(0, 0, 0, 0);

    const remainingDays = Math.ceil((endDate - today) / 86400000);

    if (remainingDays < 0) return "expired";
    if (remainingDays <= 30) return "expiring";
  }

  return "active";
}

function getStatusHTML(status) {
  const statuses = {
    active: {
      label: "Đang hoạt động",
      className: "status-active",
    },

    expiring: {
      label: "Sắp hết hạn",
      className: "status-expiring",
    },

    expired: {
      label: "Đã hết hạn",
      className: "status-expired",
    },

    pending: {
      label: "Chờ xử lý",
      className: "status-pending",
    },
  };

  const item = statuses[status] || statuses.pending;

  return `
        <span class="status-badge ${item.className}">
            ${item.label}
        </span>
    `;
}

// =====================================
// 8. API LẤY TÓM TẮT DOANH NGHIỆP
// =====================================

// =====================================
// 8. API LẤY DANH SÁCH + THỐNG KÊ DOANH NGHIỆP
// =====================================

async function loadCompanies() {
  if (!dom.tableBody) {
    console.error("Không tìm thấy companyTableBody");
    return;
  }

  dom.tableBody.innerHTML = `
        <tr>
            <td colspan="8" class="text-center py-12">
                Đang tải dữ liệu doanh nghiệp...
            </td>
        </tr>
    `;

  try {
    const result = await apiRequest(COMPANY_API.list);
    const data = result.data?.companies || [];
    const summary = result.summary || {};
    // Cập nhật thống kê
    if (dom.totalCompanies) {
      dom.totalCompanies.textContent = formatNumber(summary.totalCompanies);
    }

    if (dom.activeCompanies) {
      dom.activeCompanies.textContent = formatNumber(summary.activeCompanies);
    }

    if (dom.expiringCompanies) {
      dom.expiringCompanies.textContent = formatNumber(
        summary.expiringCompanies,
      );
    }

    if (dom.expiredCompanies) {
      dom.expiredCompanies.textContent = formatNumber(summary.expiredCompanies);
    }

    companies = data.map(normalizeCompany);

    populateFloorFilters();

    currentPage = 1;
    applyFilters();
  } catch (error) {
    console.error("Lỗi loadCompanies:", error);
  }
}
// =====================================
// 10. ĐỔ DỮ LIỆU LỌC MẶT BẰNG
// =====================================

function populateFloorFilters() {
  const currentValue = dom.floorFilter.value;

  const floors = [
    ...new Map(
      companies
        .filter((company) => company.floorId || company.floorName)
        .map((company) => [
          String(company.floorId || company.floorName),
          {
            id: company.floorId || company.floorName,
            name: company.floorName || company.floorId,
          },
        ]),
    ).values(),
  ];

  dom.floorFilter.innerHTML = `
        <option value="">Tất cả mặt bằng</option>
        ${floors
          .map(
            (floor) => `
            <option value="${escapeHTML(floor.id)}">
                ${escapeHTML(floor.name)}
            </option>
        `,
          )
          .join("")}
    `;

  if (floors.some((floor) => String(floor.id) === currentValue)) {
    dom.floorFilter.value = currentValue;
  }
}

// =====================================
// 11. TÌM KIẾM VÀ LỌC
// =====================================

function applyFilters() {
  const keyword = dom.search.value.trim().toLowerCase();

  const selectedStatus = dom.statusFilter.value;
  const selectedFloor = dom.floorFilter.value;

  filteredCompanies = companies.filter((company) => {
    const searchText = [
      company.id,
      company.name,
      company.taxCode,
      company.representative,
      company.phone,
      company.email,
    ]
      .join(" ")
      .toLowerCase();

    const matchesKeyword = !keyword || searchText.includes(keyword);

    const matchesStatus =
      !selectedStatus || getCompanyStatus(company) === selectedStatus;

    const matchesFloor =
      !selectedFloor ||
      String(company.floorId || company.floorName) === selectedFloor;

    return matchesKeyword && matchesStatus && matchesFloor;
  });

  currentPage = 1;

  renderCompanyTable();
}

// =====================================
// 12. HIỂN THỊ DANH SÁCH
// =====================================

function renderCompanyTable() {
  const total = filteredCompanies.length;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  currentPage = Math.min(currentPage, totalPages);

  const startIndex = (currentPage - 1) * PAGE_SIZE;

  const pageData = filteredCompanies.slice(startIndex, startIndex + PAGE_SIZE);

  if (pageData.length === 0) {
    dom.tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="text-center py-12 opacity-60">
                    <div class="flex flex-col items-center gap-2">
                        <i data-lucide="database" class="w-8 h-8"></i>
                        <span>Không tìm thấy doanh nghiệp nào.</span>
                    </div>
                </td>
            </tr>
        `;

    updatePagination(0);
    refreshIcons();
    return;
  }

  dom.tableBody.innerHTML = pageData
    .map((company) => {
      const status = getCompanyStatus(company);

      return `
            <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">

                <td class="px-5 py-4">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl bg-blue-500/10
                                    text-blue-500 grid place-items-center shrink-0">
                            <i data-lucide="building-2" class="w-5 h-5"></i>
                        </div>

                        <div>
                            <p class="font-semibold">
                                ${escapeHTML(company.name)}
                            </p>
                            <p class="text-xs opacity-60">
                                CT${escapeHTML(company.id)}
                            </p>
                        </div>
                    </div>
                </td>

                <td class="px-5 py-4">
                    ${escapeHTML(company.taxCode || "--")}
                </td>

                <td class="px-5 py-4">
                    ${escapeHTML(company.representative || "--")}
                </td>

                <td class="px-5 py-4">
                    <div>${escapeHTML(company.phone || "--")}</div>
                    <div class="text-xs opacity-60">
                        ${escapeHTML(company.email || "")}
                    </div>
                </td>

                <td class="px-5 py-4">
                    ${escapeHTML(company.floorName || company.floorId || "--")}
                </td>

                <td class="px-5 py-4">
                    ${formatDate(company.endDate)}
                </td>

                <td class="px-5 py-4">
                    ${getStatusHTML(status)}
                </td>

                <td class="px-5 py-4">
                    <div class="flex justify-center items-center gap-1">

                        <button type="button"
                            data-action="detail"
                            data-id="${escapeHTML(company.id)}"
                            title="Xem chi tiết"
                            class="p-2 rounded-lg text-blue-500 hover:bg-blue-50">
                            <i data-lucide="eye" class="w-4 h-4"></i>
                        </button>

                        <button type="button"
                            data-action="edit"
                            data-id="${escapeHTML(company.id)}"
                            title="Chỉnh sửa"
                            class="p-2 rounded-lg text-amber-500 hover:bg-amber-50">
                            <i data-lucide="pencil" class="w-4 h-4"></i>
                        </button>

                        <button type="button"
                            data-action="delete"
                            data-id="${escapeHTML(company.id)}"
                            title="Xóa doanh nghiệp"
                            class="p-2 rounded-lg text-red-500 hover:bg-red-50">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>

                    </div>
                </td>

            </tr>
        `;
    })
    .join("");

  updatePagination(total);
  refreshIcons();
}

// =====================================
// 13. PHÂN TRANG
// =====================================

function updatePagination(total) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const start = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;

  const end = Math.min(currentPage * PAGE_SIZE, total);

  dom.paginationInfo.textContent = `Hiển thị ${start} - ${end} trong ${total} doanh nghiệp`;

  dom.currentPageInfo.textContent = `${currentPage} / ${totalPages}`;

  dom.prevPageBtn.disabled = currentPage <= 1;
  dom.nextPageBtn.disabled = currentPage >= totalPages;
}

function changePage(direction) {
  const totalPages = Math.max(
    1,
    Math.ceil(filteredCompanies.length / PAGE_SIZE),
  );

  const nextPage = currentPage + direction;

  if (nextPage < 1 || nextPage > totalPages) return;

  currentPage = nextPage;

  renderCompanyTable();
}

// =====================================
// 14. MỞ / ĐÓNG MODAL
// =====================================

function openCompanyModal(company = null) {
  dom.form.reset();

  editingCompanyId = company ? company.id : null;

  dom.modalTitle.textContent = company
    ? "Chỉnh sửa doanh nghiệp"
    : "Thêm doanh nghiệp";

  if (company) {
    $("companyId").value = company.id ?? "";

    $("companyName").value = company.name;
    $("taxCode").value = company.taxCode;
    $("representative").value = company.representative;
    $("companyPhone").value = company.phone;
    $("companyEmail").value = company.email;
    $("companyAddress").value = company.address;

    $("companyFloor").value = company.floorId;
    $("companyArea").value = company.area;

    $("contractCode").value = company.contractCode;
    $("companyStatus").value = getCompanyStatus(company);

    $("startDate").value = normalizeDateInput(company.startDate);
    $("endDate").value = normalizeDateInput(company.endDate);

    $("companyNote").value = company.note;
  } else {
    $("companyId").value = "";

    $("companyStatus").value = "active";
  }

  dom.modal.classList.remove("hidden");
  dom.modal.classList.add("flex");

  refreshIcons();
}

function closeCompanyModal() {
  dom.modal.classList.add("hidden");
  dom.modal.classList.remove("flex");

  dom.form.reset();

  editingCompanyId = null;
  isSubmitting = false;

  dom.submitBtn.disabled = false;
}

function normalizeDateInput(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value.substring(0, 10);
  }

  return "";
}

// =====================================
// 15. LẤY DỮ LIỆU FORM
// =====================================

function getCompanyFormData() {
  const statusMap = {
    active: "HOAT_DONG",
    expired: "NGUNG",
    expiring: "HOAT_DONG",
    pending: "HOAT_DONG",
  };

  const selectedStatus = $("companyStatus").value;

  return {
    // Thuộc tính thuộc bảng CongTy
    tenCongTy: $("companyName").value.trim(),

    maSoThue: $("taxCode").value.trim(),

    nguoiDaiDien: $("representative").value.trim(),

    sdt: $("companyPhone").value.trim(),

    email: $("companyEmail").value.trim(),

    diaChi: $("companyAddress").value.trim(),

    trangThai: statusMap[selectedStatus] || "HOAT_DONG",

    // Thông tin liên quan hợp đồng / mặt bằng
    thueMatBang: {
      maMatBang: $("companyFloor").value || null,

      dienTich: $("companyArea").value ? Number($("companyArea").value) : null,

      maHopDong: $("contractCode").value.trim() || null,

      ngayBatDau: $("startDate").value || null,

      ngayKetThuc: $("endDate").value || null,

      ghiChu: $("companyNote").value.trim() || null,
    },
  };
}

// =====================================
// 16. API POST / PUT
// =====================================

async function saveCompany(event) {
  event.preventDefault();

  if (isSubmitting) return;

  if (!dom.form.reportValidity()) return;

  const companyData = getCompanyFormData();

  if (!companyData.tenCongTy) {
    showToast("Vui lòng nhập tên doanh nghiệp!", "error");
    return;
  }

  const isEdit = Boolean(editingCompanyId);

  const url = isEdit
    ? COMPANY_API.update(editingCompanyId)
    : COMPANY_API.create;

  const method = isEdit ? "PUT" : "POST";

  try {
    isSubmitting = true;
    dom.submitBtn.disabled = true;

    await apiRequest(url, {
      method,
      body: JSON.stringify(companyData),
    });

    closeCompanyModal();

    showToast(
      isEdit
        ? "Cập nhật doanh nghiệp thành công!"
        : "Thêm doanh nghiệp thành công!",
    );

    await loadCompanies();
  } catch (error) {
    console.error("Lỗi lưu doanh nghiệp:", error);

    showToast(error.message || "Không thể lưu doanh nghiệp!", "error");
  } finally {
    isSubmitting = false;
    dom.submitBtn.disabled = false;
  }
}

// =====================================
// 17. API DELETE
// =====================================

async function deleteCompany(id) {
  const company = companies.find((item) => String(item.id) === String(id));

  if (!company) return;

  const confirmed = confirm(
    `Bạn có chắc chắn muốn xóa doanh nghiệp "${company.name}"?\n\n` +
      "Nếu doanh nghiệp đang có hợp đồng hoặc dữ liệu liên quan, " +
      "máy chủ có thể từ chối thao tác xóa.",
  );

  if (!confirmed) return;

  try {
    await apiRequest(COMPANY_API.delete(id), {
      method: "DELETE",
    });

    showToast("Xóa doanh nghiệp thành công!");

    await loadCompanies();
  } catch (error) {
    console.error("Lỗi xóa doanh nghiệp:", error);

    showToast(error.message || "Không thể xóa doanh nghiệp!", "error");
  }
}

// =====================================
// 18. CHI TIẾT DOANH NGHIỆP
// =====================================

function showCompanyDetail(id) {
  const company = companies.find((item) => String(item.id) === String(id));

  if (!company) return;

  const status = getCompanyStatus(company);

  const detailItems = [
    ["Mã doanh nghiệp", `CT${company.id}`],
    ["Tên doanh nghiệp", company.name],
    ["Mã số thuế", company.taxCode],
    ["Người đại diện", company.representative],
    ["Số điện thoại", company.phone],
    ["Email", company.email],
    ["Địa chỉ", company.address],
    ["Mặt bằng", company.floorName || company.floorId],
    ["Diện tích", company.area ? `${company.area} m²` : ""],
    ["Mã hợp đồng", company.contractCode],
    ["Ngày bắt đầu", formatDate(company.startDate)],
    ["Ngày kết thúc", formatDate(company.endDate)],
    ["Ghi chú", company.note],
  ];

  dom.detailContent.innerHTML = `

        <div class="flex items-center gap-3 p-4 rounded-xl bg-blue-500/5">
            <div class="w-12 h-12 rounded-xl bg-blue-500/10
                        text-blue-500 grid place-items-center">
                <i data-lucide="building-2" class="w-6 h-6"></i>
            </div>

            <div class="min-w-0">
                <h3 class="font-bold text-base">
                    ${escapeHTML(company.name)}
                </h3>

                <p class="text-xs opacity-60">
                    CT${escapeHTML(company.id)}
                </p>

                <div class="mt-2">
                    ${getStatusHTML(status)}
                </div>
            </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">

            ${detailItems
              .map(
                ([label, value]) => `
                <div class="min-w-0">
                    <p class="text-xs opacity-60 mb-1">
                        ${escapeHTML(label)}
                    </p>

                    <p class="text-sm font-medium break-words">
                        ${escapeHTML(value || "--")}
                    </p>
                </div>
            `,
              )
              .join("")}

        </div>
    `;

  dom.detailModal.classList.remove("hidden");
  dom.detailModal.classList.add("flex");

  refreshIcons();
}

function closeDetailModal() {
  dom.detailModal.classList.add("hidden");
  dom.detailModal.classList.remove("flex");
}

// =====================================
// 19. XỬ LÝ SỰ KIỆN BẢNG
// =====================================

function handleTableAction(event) {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "detail") {
    showCompanyDetail(id);
  }

  if (action === "edit") {
    const company = companies.find((item) => String(item.id) === String(id));

    if (company) openCompanyModal(company);
  }

  if (action === "delete") {
    deleteCompany(id);
  }
}

// =====================================
// 20. LÀM MỚI TOÀN BỘ DỮ LIỆU
// =====================================

async function refreshCompanies() {
  if (dom.refreshBtn) {
    dom.refreshBtn.disabled = true;
  }

  try {
    await loadCompanies();
  } finally {
    if (dom.refreshBtn) {
      dom.refreshBtn.disabled = false;
    }
  }
}

// =====================================
// 21. KHỞI TẠO SỰ KIỆN
// =====================================

function initCompanyEvents() {
  // Thêm doanh nghiệp
  dom.addBtn?.addEventListener("click", () => {
    openCompanyModal();
  });

  // Đóng modal
  dom.closeModalBtn?.addEventListener("click", closeCompanyModal);
  dom.cancelBtn?.addEventListener("click", closeCompanyModal);

  // Click ngoài modal
  dom.modal?.addEventListener("click", (event) => {
    if (event.target === dom.modal) {
      closeCompanyModal();
    }
  });

  // Submit form
  dom.form?.addEventListener("submit", saveCompany);

  // Chi tiết
  dom.closeDetailBtn?.addEventListener("click", closeDetailModal);
  dom.closeDetailBottomBtn?.addEventListener("click", closeDetailModal);

  dom.detailModal?.addEventListener("click", (event) => {
    if (event.target === dom.detailModal) {
      closeDetailModal();
    }
  });

  // Tìm kiếm
  dom.search?.addEventListener("input", applyFilters);

  // Lọc
  dom.statusFilter?.addEventListener("change", applyFilters);
  dom.floorFilter?.addEventListener("change", applyFilters);

  // Phân trang
  dom.prevPageBtn?.addEventListener("click", () => {
    changePage(-1);
  });

  dom.nextPageBtn?.addEventListener("click", () => {
    changePage(1);
  });

  // Làm mới
  dom.refreshBtn?.addEventListener("click", refreshCompanies);

  // Thao tác bảng
  dom.tableBody?.addEventListener("click", handleTableAction);

  // ESC đóng modal
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeCompanyModal();
      closeDetailModal();
    }
  });
}

// =====================================
// 22. KHỞI CHẠY
// =====================================

async function initCompany() {
  initCompanyEvents();
  console.log("Trang quản lý doanh nghiệp đã tải");
  await loadCompanies();
}

initCompany();
