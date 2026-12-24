/* TẤT CẢ HÀM DÙNG CHUNG VÀ KHUNG GIAO DIỆN CỦA CỔNG CÔNG TY (một file, chia thành 4 phần):
     1. Tiện ích      định dạng tiền, ngày, chống XSS, nhãn trạng thái, thông báo nhỏ
     2. Nhãn          chữ và màu của các mã trạng thái lấy từ database
     3. Thành phần    hộp thoại và trang danh sách dùng chung
     4. Khung         sidebar và header
   Mỗi trang chỉ cần: <body data-active="khóa-menu"> <div id="page"></div> */


// ============================================================
// 1. TIỆN ÍCH
// ============================================================

// Rút gọn document.querySelector
const $ = (selector, root = document) => root.querySelector(selector);

// Các class Tailwind dùng lại nhiều lần
const INPUT_CLASS = "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-500";
const BUTTON_CLASS = "rounded-xl bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700";
const OUTLINE_BUTTON_CLASS = "rounded-xl border border-slate-200 px-5 py-2.5 font-medium hover:bg-slate-50";


// ---------- Định dạng dữ liệu hiển thị ----------

// Mã hóa ký tự đặc biệt để chữ người dùng nhập không bị hiểu thành mã HTML (chống XSS).
// Luôn dùng hàm này cho mọi chữ lấy từ server hoặc từ người dùng trước khi chèn vào HTML.
function escapeHtml(value) {
  const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => replacements[char]);
}

// 8000000 thành "8.000.000 đ"
function formatMoney(amount) {
  return new Intl.NumberFormat("vi-VN").format(amount) + " đ";
}

// Ngày theo kiểu Việt Nam, withTime = true thì kèm giờ phút. Không có giá trị thì hiện "—"
function formatDate(value, withTime = false) {
  if (!value) return "—";

  const date = new Date(value);
  const dayText = date.toLocaleDateString("vi-VN");
  if (!withTime) return dayText;

  return dayText + " " + date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// "2026-12-01..." thành "12/2026"
function formatMonth(dateText) {
  return dateText.slice(5, 7) + "/" + dateText.slice(0, 4);
}


// ---------- Thành phần HTML nhỏ ----------

// Nhãn trạng thái có màu. labels là một mục trong STATUS_LABELS (labels.js)
function statusBadge(labels, key) {
  const label = labels[key] || { text: key, color: "bg-slate-200 text-slate-600" };
  return `<span class="rounded-full px-2.5 py-1 text-xs font-semibold ${label.color}">${escapeHtml(label.text)}</span>`;
}

// Danh sách "nhãn: giá trị" trong hộp chi tiết.
// rows = [[nhãn, giá trị]]. Giá trị là chữ thường thì được escape; muốn chèn HTML thì truyền { html: "..." }
function detailList(rows) {
  const items = rows.map(([label, value]) => {
    const valueHtml = value && value.html !== undefined ? value.html : escapeHtml(value ?? "—");
    return `
      <div class="flex justify-between gap-4 border-b border-slate-100 pb-3 last:border-0">
        <dt class="text-slate-500">${label}</dt>
        <dd class="text-right font-medium">${valueHtml}</dd>
      </div>`;
  });
  return `<dl class="space-y-3 text-sm">${items.join("")}</dl>`;
}

// Thông báo nhỏ ở góc dưới bên phải, tự tắt sau gần 3 giây
function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "fixed bottom-6 right-6 z-[60] rounded-xl bg-[#102344] px-4 py-3 text-sm text-white shadow-lg";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2800);
}


// ---------- Khởi động trang ----------

// Chạy callback khi trang đã tải xong và khung giao diện (layout.js) đã dựng,
// sau đó vẽ lại các icon Lucide (icon chỉ hiện sau khi gọi createIcons)
function onPageReady(callback) {
  document.addEventListener("DOMContentLoaded", async () => {
    await callback();
    if (window.lucide) lucide.createIcons();
  });
}


// ============================================================
// 2. NHÃN TRẠNG THÁI
// ============================================================

// Màu nhãn (class Tailwind)
const BADGE_COLORS = {
  green: "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-700",
  red: "bg-red-100 text-red-600",
  gray: "bg-slate-200 text-slate-600",
  blue: "bg-blue-100 text-blue-700",
  orange: "bg-orange-100 text-orange-700",
  indigo: "bg-indigo-100 text-indigo-700",
};

const makeLabel = (text, colorName) => ({ text, color: BADGE_COLORS[colorName] });

// Mỗi mục: mã trong database -> { text: chữ hiển thị, color: class màu }
const STATUS_LABELS = {
  contract: {
    HIEU_LUC: makeLabel("Có hiệu lực", "green"),
    CHO_HIEU_LUC: makeLabel("Chờ hiệu lực", "yellow"),
    HET_HAN: makeLabel("Hết hạn", "gray"),
    DA_HUY: makeLabel("Đã hủy", "red"),
  },
  invoice: {
    CHUA_THANH_TOAN: makeLabel("Chưa thanh toán", "orange"),
    THANH_TOAN_MOT_PHAN: makeLabel("Thanh toán một phần", "yellow"),
    DA_THANH_TOAN: makeLabel("Đã thanh toán", "green"),
    QUA_HAN: makeLabel("Quá hạn", "red"),
    DA_HUY: makeLabel("Đã hủy", "gray"),
  },
  service: {
    HOAT_DONG: makeLabel("Đang hoạt động", "green"),
    NGUNG: makeLabel("Ngừng hoạt động", "red"),
  },
  registration: {
    CHO_DUYET: makeLabel("Chờ duyệt", "yellow"),
    DA_DUYET: makeLabel("Đã duyệt", "blue"),
    TU_CHOI: makeLabel("Từ chối", "red"),
    DANG_SU_DUNG: makeLabel("Đang sử dụng", "green"),
    DA_HUY: makeLabel("Đã hủy", "gray"),
    HOAN_THANH: makeLabel("Hoàn thành", "green"),
  },
  repairRequest: {
    CHO_TIEP_NHAN: makeLabel("Chờ tiếp nhận", "yellow"),
    DA_TIEP_NHAN: makeLabel("Đã tiếp nhận", "blue"),
    DANG_XU_LY: makeLabel("Đang xử lý", "indigo"),
    HOAN_THANH: makeLabel("Hoàn thành", "green"),
    TU_CHOI: makeLabel("Từ chối", "red"),
  },
  priority: {
    THAP: makeLabel("Thấp", "gray"),
    BINH_THUONG: makeLabel("Bình thường", "blue"),
    CAO: makeLabel("Cao", "orange"),
    KHAN_CAP: makeLabel("Khẩn cấp", "red"),
  },
};

const SERVICE_TYPE_LABELS = { GUI_XE: "Gửi xe", VE_SINH: "Vệ sinh", SUA_CHUA: "Sửa chữa", TIEN_ICH: "Tiện ích" };

const PAYMENT_METHOD_LABELS = { CHUYEN_KHOAN: "Chuyển khoản", TIEN_MAT: "Tiền mặt" };

// Loại thông báo: chữ hiển thị và tên icon Lucide
const NOTIFICATION_TYPES = {
  CHUNG: { text: "Thông báo chung", icon: "megaphone" },
  BAO_TRI: { text: "Bảo trì", icon: "wrench" },
  HOA_DON: { text: "Hóa đơn", icon: "wallet" },
  HOP_DONG: { text: "Hợp đồng", icon: "file-text" },
};


// ============================================================
// 3. THÀNH PHẦN DÙNG CHUNG (hộp thoại, trang danh sách)
// ============================================================

// =====================================================
// 3a. HỘP THOẠI
// =====================================================

function closeModal() {
  $("#modal")?.remove();
}

// title: tiêu đề. bodyHtml: nội dung (đã escape). onOpen(bodyElement): gắn sự kiện cho nội dung (không bắt buộc).
// Trong nội dung, nút nào có thuộc tính data-close sẽ đóng hộp thoại.
function openModal(title, bodyHtml, onOpen) {
  closeModal();

  const overlay = document.createElement("div");
  overlay.id = "modal";
  overlay.className = "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4";
  overlay.innerHTML = `
    <div class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6">
      <div class="mb-4 flex items-start justify-between gap-4">
        <h3 class="text-xl font-bold">${escapeHtml(title)}</h3>
        <button data-close class="rounded-lg px-2 text-2xl leading-none hover:bg-slate-100" aria-label="Đóng">×</button>
      </div>
      <div id="modalBody">${bodyHtml}</div>
    </div>`;

  overlay.onclick = (event) => {
    const clickedBackground = event.target === overlay;
    if (clickedBackground || event.target.hasAttribute("data-close")) closeModal();
  };

  document.body.appendChild(overlay);
  if (onOpen) onOpen($("#modalBody"));
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});


// =====================================================
// 3b. TRANG DANH SÁCH
// Gồm: tiêu đề, các tab (nếu có), thẻ thống kê, ô tìm kiếm, lọc trạng thái, bảng, hộp chi tiết.
//
// config = {
//   title, subtitle,
//   action:       { label, onClick }                       nút ở góc phải (không bắt buộc)
//   tabs:         { items: [{ key, label }], current, onSelect(key) }   (không bắt buộc)
//   getRows():    trả về mảng dữ liệu của bảng
//   statusFilter: { labels, field }                        ô lọc theo trạng thái
//   getSearchText(row):                                    chữ dùng để tìm kiếm
//   stats:        [{ label, match(row) }]                  mỗi mục là một thẻ thống kê đếm các dòng khớp
//   columns:      [{ header, render(row) }]                render trả về HTML đã escape
//   showDetail(row): { title, html, onOpen }               nội dung hộp chi tiết khi bấm vào một dòng
//   emptyMessage
// }
// Hàm trả về redraw(), gọi khi dữ liệu thay đổi để vẽ lại bảng.
// =====================================================

function buildTabsHtml(tabs) {
  if (!tabs) return "";

  const buttons = tabs.items.map((tab) => {
    const style = tab.key === tabs.current
      ? "bg-[#102344] text-white"
      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50";
    return `<button data-tab="${tab.key}" class="rounded-full px-4 py-2 text-sm font-medium ${style}">${tab.label}</button>`;
  });
  return `<div class="mb-5 flex gap-2">${buttons.join("")}</div>`;
}

function buildListPageHtml(config) {
  const actionButton = config.action
    ? `<button id="actionButton" class="${BUTTON_CLASS}">${config.action.label}</button>`
    : "";

  const statusOptions = Object.entries(config.statusFilter.labels)
    .map(([code, label]) => `<option value="${code}">${label.text}</option>`)
    .join("");

  const headers = config.columns
    .map((column) => `<th class="px-5 py-3 font-medium">${column.header}</th>`)
    .join("");

  return `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold">${config.title}</h2>
        <p class="mt-1 text-slate-500">${config.subtitle}</p>
      </div>
      ${actionButton}
    </div>
    ${buildTabsHtml(config.tabs)}
    <div id="statCards" class="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-4"></div>
    <div class="mb-4 flex flex-wrap gap-3">
      <input id="searchInput" placeholder="Tìm kiếm..." class="${INPUT_CLASS} !w-64 !bg-white">
      <select id="statusSelect" class="${INPUT_CLASS} !w-auto !bg-white">
        <option value="">Tất cả trạng thái</option>${statusOptions}
      </select>
    </div>
    <div class="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table class="w-full min-w-[640px] text-left text-sm">
        <thead class="border-b border-slate-200 bg-slate-50 text-slate-500"><tr>${headers}</tr></thead>
        <tbody id="tableBody"></tbody>
      </table>
      <p id="emptyMessage" class="hidden px-5 py-10 text-center text-slate-500">${config.emptyMessage}</p>
    </div>`;
}

function buildStatCardsHtml(allRows, stats = []) {
  return stats.map((stat) => `
    <div class="rounded-2xl border border-slate-200 bg-white p-5">
      <p class="text-sm text-slate-500">${stat.label}</p>
      <p class="mt-2 text-3xl font-bold">${allRows.filter(stat.match).length}</p>
    </div>`).join("");
}

function buildTableRowsHtml(rows, columns) {
  return rows.map((row, index) => {
    const cells = columns.map((column) => `<td class="px-5 py-4">${column.render(row)}</td>`).join("");
    return `<tr data-index="${index}" class="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50">${cells}</tr>`;
  }).join("");
}

function renderListPage(config) {
  $("#page").innerHTML = buildListPageHtml(config);

  // Vẽ lại phần thay đổi theo dữ liệu: thẻ thống kê và các dòng của bảng
  const redraw = () => {
    const allRows = config.getRows();
    const searchText = $("#searchInput").value.trim().toLowerCase();
    const selectedStatus = $("#statusSelect").value;

    const visibleRows = allRows.filter((row) => {
      const matchesStatus = !selectedStatus || row[config.statusFilter.field] === selectedStatus;
      const matchesSearch = !searchText || config.getSearchText(row).toLowerCase().includes(searchText);
      return matchesStatus && matchesSearch;
    });

    $("#statCards").innerHTML = buildStatCardsHtml(allRows, config.stats);
    $("#tableBody").innerHTML = buildTableRowsHtml(visibleRows, config.columns);
    $("#emptyMessage").classList.toggle("hidden", visibleRows.length > 0);

    // Bấm vào một dòng thì mở hộp chi tiết của dòng đó
    $("#tableBody").onclick = (event) => {
      const rowElement = event.target.closest("tr");
      if (!rowElement) return;

      const detail = config.showDetail(visibleRows[Number(rowElement.dataset.index)]);
      openModal(detail.title, detail.html, detail.onOpen);
    };
  };

  $("#searchInput").oninput = redraw;
  $("#statusSelect").onchange = redraw;
  if (config.action) $("#actionButton").onclick = config.action.onClick;
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.onclick = () => config.tabs.onSelect(button.dataset.tab);
  });

  redraw();
  return redraw;
}


// ============================================================
// 4. KHUNG GIAO DIỆN (sidebar và header)
// ============================================================

// Các mục menu. key phải trùng với data-active của <body> trong từng trang.
const MENU_ITEMS = [
  { key: "home", label: "Tổng quan", icon: "layout-dashboard", href: "home.html" },
  { key: "company", label: "Thông tin công ty", icon: "building-2", href: "company-info.html" },
  { key: "contracts", label: "Hợp đồng", icon: "file-text", href: "contracts.html" },
  { key: "invoices", label: "Hóa đơn", icon: "wallet", href: "invoices.html" },
  { key: "services", label: "Dịch vụ", icon: "layers", href: "services.html" },
  { key: "maintenance", label: "Yêu cầu sửa chữa", icon: "wrench", href: "maintenance.html" },
  { key: "notifications", label: "Thông báo", icon: "bell", href: "notifications.html" },
];

function buildSidebarHtml(activeKey) {
  const menuLinks = MENU_ITEMS.map((item) => {
    const style = item.key === activeKey ? "bg-blue-600" : "hover:bg-slate-700";
    return `
      <a href="${item.href}" class="flex items-center gap-3 rounded-xl p-3 ${style}">
        <i data-lucide="${item.icon}"></i><span>${item.label}</span>
      </a>`;
  }).join("");

  return `
    <aside id="sidebar" class="hidden w-64 shrink-0 flex-col bg-[#102344] p-4 text-white md:flex">
      <div class="mb-5 px-3 py-4">
        <h1 class="text-2xl font-bold tracking-wide">QLTN</h1>
        <p class="mt-1 text-sm text-slate-400">Cổng thông tin công ty</p>
      </div>
      <nav class="flex-1 space-y-2">${menuLinks}</nav>
      <div class="mt-6 overflow-hidden rounded-xl">
        <img src="../../assets/Images/building.webp" alt="Tòa nhà" class="h-32 w-full object-cover">
        <p class="mt-3 text-xs text-slate-400">Hệ thống quản lý tòa nhà QLTN</p>
      </div>
    </aside>`;
}

// Tên công ty và chấm đỏ thông báo được điền sau khi gọi API (xem loadHeaderInfo)
function buildHeaderHtml() {
  return `
    <header class="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
      <button id="menuButton" class="text-slate-600" aria-label="Mở menu"><i data-lucide="menu" class="h-6 w-6"></i></button>
      <div class="flex items-center gap-5">
        <a href="notifications.html" class="relative" aria-label="Thông báo">
          <i data-lucide="bell" class="h-6 w-6"></i>
          <span id="bellDot" class="hidden absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500"></span>
        </a>
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600"><i data-lucide="building-2"></i></div>
          <div>
            <p id="companyName" class="text-sm font-semibold"></p>
            <p class="text-xs text-slate-500">Doanh nghiệp</p>
          </div>
        </div>
      </div>
    </header>`;
}

// Lấy tên công ty và số thông báo chưa đọc để hiện ở header. Lỗi thì bỏ qua, không ảnh hưởng nội dung trang.
async function loadHeaderInfo() {
  try {
    const company = await api("/me");
    Object.assign(DATA.company, company);
    $("#companyName").textContent = company.TenCongTy;
  } catch (error) { /* bỏ qua */ }

  try {
    const notifications = await api("/notifications");
    const hasUnread = notifications.some((notification) => !notification.NgayDoc);
    $("#bellDot").classList.toggle("hidden", !hasUnread);
  } catch (error) { /* bỏ qua */ }
}

// Máy tính: ẩn hoặc hiện sidebar. Điện thoại: mở hoặc đóng sidebar.
function toggleSidebar() {
  const className = window.innerWidth >= 768 ? "md:!hidden" : "!flex";
  $("#sidebar").classList.toggle(className);
}

document.addEventListener("DOMContentLoaded", () => {
  const pageContent = $("#page");

  const shell = document.createElement("div");
  shell.className = "flex min-h-screen";
  shell.innerHTML = `
    ${buildSidebarHtml(document.body.dataset.active)}
    <div class="min-w-0 flex-1">
      ${buildHeaderHtml()}
      <main id="content" class="p-6 lg:p-8"></main>
    </div>`;

  document.body.prepend(shell);
  $("#content").appendChild(pageContent);

  $("#menuButton").onclick = toggleSidebar;
  loadHeaderInfo();
});