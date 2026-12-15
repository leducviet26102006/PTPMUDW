/* Layout và hàm dùng chung cho cổng công ty. Mỗi trang: <body data-active="..."> <div id="page"></div> */
const REQUIRE_LOGIN = false; // bật true khi nối với trang đăng nhập (đổi key "user", "TenVaiTro" cho khớp)
if (REQUIRE_LOGIN) {
  const u = JSON.parse(localStorage.getItem("user") || "null");
  if (!u || u.TenVaiTro !== "CONGTY") location.href = "../../index.html";
}
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => new Intl.NumberFormat("vi-VN").format(n) + " đ";
const date = (d, t) => { if (!d) return "—"; const x = new Date(d); return x.toLocaleDateString("vi-VN") + (t ? " " + x.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : ""); };
const month = (d) => d.slice(5, 7) + "/" + d.slice(0, 4);
const ready = (f) => document.addEventListener("DOMContentLoaded", () => { f(); window.lucide && lucide.createIcons(); });
const INP = "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-500";
const BTN = "rounded-xl bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700";
const G = "bg-green-100 text-green-700", Y = "bg-yellow-100 text-yellow-700", R = "bg-red-100 text-red-600", S = "bg-slate-200 text-slate-600", B = "bg-blue-100 text-blue-700", O = "bg-orange-100 text-orange-700";
const L = {
  contract: { HIEU_LUC: { t: "Có hiệu lực", c: G }, CHO_HIEU_LUC: { t: "Chờ hiệu lực", c: Y }, HET_HAN: { t: "Hết hạn", c: S }, DA_HUY: { t: "Đã hủy", c: R } },
  invoice: { CHUA_THANH_TOAN: { t: "Chưa thanh toán", c: O }, THANH_TOAN_MOT_PHAN: { t: "Thanh toán một phần", c: Y }, DA_THANH_TOAN: { t: "Đã thanh toán", c: G }, QUA_HAN: { t: "Quá hạn", c: R }, DA_HUY: { t: "Đã hủy", c: S } },
  svc: { HOAT_DONG: { t: "Đang hoạt động", c: G }, NGUNG: { t: "Ngừng hoạt động", c: R } },
  reg: { CHO_DUYET: { t: "Chờ duyệt", c: Y }, DA_DUYET: { t: "Đã duyệt", c: B }, TU_CHOI: { t: "Từ chối", c: R }, DANG_SU_DUNG: { t: "Đang sử dụng", c: G }, DA_HUY: { t: "Đã hủy", c: S }, HOAN_THANH: { t: "Hoàn thành", c: G } },
  req: { CHO_TIEP_NHAN: { t: "Chờ tiếp nhận", c: Y }, DA_TIEP_NHAN: { t: "Đã tiếp nhận", c: B }, DANG_XU_LY: { t: "Đang xử lý", c: "bg-indigo-100 text-indigo-700" }, HOAN_THANH: { t: "Hoàn thành", c: G }, TU_CHOI: { t: "Từ chối", c: R } },
  prio: { THAP: { t: "Thấp", c: S }, BINH_THUONG: { t: "Bình thường", c: B }, CAO: { t: "Cao", c: O }, KHAN_CAP: { t: "Khẩn cấp", c: R } },
  type: { GUI_XE: "Gửi xe", VE_SINH: "Vệ sinh", SUA_CHUA: "Sửa chữa", TIEN_ICH: "Tiện ích" },
  noti: { CHUNG: { t: "Thông báo chung", i: "megaphone" }, BAO_TRI: { t: "Bảo trì", i: "wrench" }, HOA_DON: { t: "Hóa đơn", i: "wallet" }, HOP_DONG: { t: "Hợp đồng", i: "file-text" } },
  method: { CHUYEN_KHOAN: "Chuyển khoản", TIEN_MAT: "Tiền mặt" },
  incident: ["Điện", "Nước", "Điều hòa", "Thang máy", "Mạng/Internet", "Cửa và khóa", "Khác"],
};
const badge = (m, k) => { const v = m[k] || { t: k, c: S }; return `<span class="rounded-full px-2.5 py-1 text-xs font-semibold ${v.c}">${esc(v.t)}</span>`; };
const dl = (p) => `<dl class="space-y-3 text-sm">${p.map(([k, v]) => `<div class="flex justify-between gap-4 border-b border-slate-100 pb-3 last:border-0"><dt class="text-slate-500">${k}</dt><dd class="text-right font-medium">${v && v.h !== undefined ? v.h : esc(v ?? "—")}</dd></div>`).join("")}</dl>`;

function toast(m) {
  const t = document.createElement("div");
  t.className = "fixed bottom-6 right-6 z-[60] rounded-xl bg-[#102344] px-4 py-3 text-sm text-white shadow-lg";
  t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2800);
}
function closeModal() { $("#modal")?.remove(); }
function openModal(title, html, mount) {
  closeModal();
  const m = document.createElement("div");
  m.id = "modal"; m.className = "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4";
  m.innerHTML = `<div class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6"><div class="mb-4 flex items-start justify-between gap-4"><h3 class="text-xl font-bold">${esc(title)}</h3><button data-x class="rounded-lg px-2 text-2xl leading-none hover:bg-slate-100" aria-label="Đóng">×</button></div><div id="mbody">${html}</div></div>`;
  m.onclick = (e) => { if (e.target === m || e.target.hasAttribute("data-x")) closeModal(); };
  document.body.appendChild(m); mount && mount($("#mbody"));
}
document.addEventListener("keydown", (e) => e.key === "Escape" && closeModal());

/* Trang danh sách dùng chung: tiêu đề, thống kê, tìm kiếm, lọc trạng thái, bảng, chi tiết.
   c = { title, sub, action:[nhãn, fn], tabs:{list:[[k,nhãn]], cur, set}, rows(), cols:[[nhãn, r=>html]], status:{map,key},
         search(r), stats:[[nhãn, r=>bool]], detail(r)=>[tiêu đề, html, mount], empty } */
function listPage(c) {
  const tabs = c.tabs ? `<div class="mb-5 flex gap-2">${c.tabs.list.map(([k, l]) => `<button data-tab="${k}" class="rounded-full px-4 py-2 text-sm font-medium ${k === c.tabs.cur ? "bg-[#102344] text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}">${l}</button>`).join("")}</div>` : "";
  $("#page").innerHTML = `<div class="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h2 class="text-2xl font-bold">${c.title}</h2><p class="mt-1 text-slate-500">${c.sub}</p></div>${c.action ? `<button id="act" class="${BTN}">${c.action[0]}</button>` : ""}</div>${tabs}
  <div id="stats" class="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-4"></div>
  <div class="mb-4 flex flex-wrap gap-3"><input id="q" placeholder="Tìm kiếm..." class="${INP} !w-64 !bg-white"><select id="f" class="${INP} !w-auto !bg-white"><option value="">Tất cả trạng thái</option>${Object.entries(c.status.map).map(([k, v]) => `<option value="${k}">${v.t}</option>`).join("")}</select></div>
  <div class="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table class="w-full min-w-[640px] text-left text-sm"><thead class="border-b border-slate-200 bg-slate-50 text-slate-500"><tr>${c.cols.map((x) => `<th class="px-5 py-3 font-medium">${x[0]}</th>`).join("")}</tr></thead><tbody id="rows"></tbody></table><p id="empty" class="hidden px-5 py-10 text-center text-slate-500">${c.empty}</p></div>`;
  const draw = () => {
    const all = c.rows(), q = $("#q").value.trim().toLowerCase(), f = $("#f").value;
    const rows = all.filter((r) => (!f || r[c.status.key] === f) && (!q || c.search(r).toLowerCase().includes(q)));
    $("#stats").innerHTML = (c.stats || []).map(([l, fn]) => `<div class="rounded-2xl border border-slate-200 bg-white p-5"><p class="text-sm text-slate-500">${l}</p><p class="mt-2 text-3xl font-bold">${all.filter(fn).length}</p></div>`).join("");
    $("#rows").innerHTML = rows.map((r, i) => `<tr data-i="${i}" class="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50">${c.cols.map((x) => `<td class="px-5 py-4">${x[1](r)}</td>`).join("")}</tr>`).join("");
    $("#empty").classList.toggle("hidden", rows.length > 0);
    $("#rows").onclick = (e) => { const tr = e.target.closest("tr"); if (tr) { const d = c.detail(rows[+tr.dataset.i]); openModal(d[0], d[1], d[2]); } };
  };
  $("#q").oninput = draw; $("#f").onchange = draw;
  if (c.action) $("#act").onclick = c.action[1];
  document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => c.tabs.set(b.dataset.tab)));
  draw(); return draw;
}

const MENU = [["home", "Tổng quan", "layout-dashboard", "home.html"], ["company", "Thông tin công ty", "building-2", "company-info.html"], ["contracts", "Hợp đồng", "file-text", "contracts.html"],
  ["invoices", "Hóa đơn", "wallet", "invoices.html"], ["services", "Dịch vụ", "layers", "services.html"], ["maintenance", "Yêu cầu sửa chữa", "wrench", "maintenance.html"], ["notifications", "Thông báo", "bell", "notifications.html"]];

document.addEventListener("DOMContentLoaded", () => {
  const page = $("#page"), active = document.body.dataset.active, un = DATA.notifications.filter((n) => !n.NgayDoc).length;
  const shell = document.createElement("div");
  shell.className = "flex min-h-screen";
  shell.innerHTML = `<aside id="sidebar" class="hidden w-64 shrink-0 flex-col bg-[#102344] p-4 text-white md:flex">
    <div class="mb-5 px-3 py-4"><h1 class="text-2xl font-bold tracking-wide">QLTN</h1><p class="mt-1 text-sm text-slate-400">Cổng thông tin công ty</p></div>
    <nav class="flex-1 space-y-2">${MENU.map(([k, l, i, h]) => `<a href="${h}" class="flex items-center gap-3 rounded-xl p-3 ${k === active ? "bg-blue-600" : "hover:bg-slate-700"}"><i data-lucide="${i}"></i><span>${l}</span></a>`).join("")}</nav>
    <div class="mt-6 overflow-hidden rounded-xl"><img src="../../assets/Images/building.webp" alt="Tòa nhà" class="h-32 w-full object-cover"><p class="mt-3 text-xs text-slate-400">Hệ thống quản lý tòa nhà QLTN</p></div></aside>
  <div class="min-w-0 flex-1"><header class="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
    <div class="flex items-center gap-3"><button id="menuBtn" class="text-slate-600" aria-label="Mở menu"><i data-lucide="menu" class="h-6 w-6"></i></button></div>
    <div class="flex items-center gap-5"><a href="notifications.html" class="relative" aria-label="Thông báo"><i data-lucide="bell" class="h-6 w-6"></i><span id="bellDot" class="${un ? "" : "hidden"} absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500"></span></a>
      <div class="flex items-center gap-3"><div class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600"><i data-lucide="building-2"></i></div><div><p class="text-sm font-semibold">${esc(DATA.company.TenCongTy)}</p><p class="text-xs text-slate-500">Doanh nghiệp</p></div></div></div></header>
    <main id="content" class="p-6 lg:p-8"><div class="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><strong>Dữ liệu minh họa:</strong> trang chưa kết nối Backend/Database, thao tác chỉ thay đổi giao diện và mất khi tải lại trang.</div></main></div>`;
  document.body.prepend(shell); $("#content").appendChild(page);
  $("#menuBtn").onclick = () => $("#sidebar").classList.toggle(innerWidth >= 768 ? "md:!hidden" : "!flex");
});
