/* =========================================================
   QLTN - QUẢN LÝ MẶT BẰNG / SƠ ĐỒ TẦNG

   Phụ thuộc:
   - api.js: apiRequest()
   - theme.css / theme.js
   - lucide (không bắt buộc)

   API:
   GET  /api/admin/floorPlans/floor/:soTang
   GET  /api/admin/floorPlans/detail/:maMatBang
   POST /api/admin/floorPlans/remind-payment
========================================================= */

"use strict";

document.addEventListener("DOMContentLoaded", initFloorPlan);


// =========================================================
// 1. CONFIG & STATE
// =========================================================

const FLOOR_API = "/api/admin/floorPlans/floor";

const DETAIL_API = maMatBang =>
    `/api/admin/floorPlans/detail/${encodeURIComponent(maMatBang)}`;

const REMIND_API = "/api/admin/floorPlans/remind-payment";

const TOTAL_FLOORS = 10;

let currentFloor = 10;

let currentFloorApartments = [];
let currentFloorOffices = [];

let currentDetail = null;

let floorRequestId = 0;
let detailRequestId = 0;

let isSendingReminder = false;
let eventsInitialized = false;

// Không lấy DOM ngay lúc file được đọc.
// Chỉ lấy sau DOMContentLoaded.
let el = {};


// =========================================================
// 2. DOM ELEMENTS
// =========================================================

function initElements() {
    el = {
        floorButtons: $("floorButtons"),
        floorSelect: $("floorSelect"),
        floorTitle: $("floorTitle"),

        modal: $("roomModal"),
        modalTitle: $("modalTitle"),
        modalSubtitle: $("modalSubtitle"),
        modalBody: $("modalBody"),

        modalClose: $("modalClose"),
        modalDone: $("modalDone"),

        remindButton: $("remindPaymentBtn")
    };
}


function $(id) {
    return document.getElementById(id);
}


// =========================================================
// 3. HELPER FUNCTIONS
// =========================================================

function asArray(value) {
    if (Array.isArray(value)) return value;
    if (value == null) return [];
    return [value];
}


function firstDefined(...values) {
    return values.find(value =>
        value !== undefined && value !== null
    );
}


function pick(object, ...keys) {
    if (!object) return undefined;

    for (const key of keys) {
        if (
            object[key] !== undefined &&
            object[key] !== null
        ) {
            return object[key];
        }
    }

    return undefined;
}


function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}


function formatMoney(value) {
    const number = Number(value);

    return (
        (Number.isFinite(number) ? number : 0)
            .toLocaleString("vi-VN") + " đ"
    );
}


function formatNumber(value, digits = 0) {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number.toLocaleString("vi-VN", {
            maximumFractionDigits: digits
        })
        : "—";
}


function formatArea(value) {
    if (value === null || value === undefined || value === "") {
        return "—";
    }

    return `${formatNumber(value, 2)} m²`;
}


function formatDate(value) {
    if (!value) return "—";

    const raw = String(value);

    // Tránh lỗi lệch ngày do múi giờ với YYYY-MM-DD.
    const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (dateOnly) {
        return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? escapeHTML(value)
        : date.toLocaleDateString("vi-VN");
}


function normalizeStatus(status) {
    return String(status ?? "")
        .trim()
        .toUpperCase();
}


function getFloorNumber(value) {
    const floor = Number(value);

    return Number.isInteger(floor) &&
        floor >= 1 &&
        floor <= TOTAL_FLOORS
        ? floor
        : null;
}


function setText(id, value) {
    const node = $(id);

    if (!node) return;

    node.textContent =
        value === null || value === undefined || value === ""
            ? "—"
            : String(value);
}


// =========================================================
// 4. TRẠNG THÁI
// =========================================================

const STATUS_LABELS = {
    TRONG: "Trống",
    DANG_THUE: "Đang thuê",
    BAO_TRI: "Bảo trì",

    HIEU_LUC: "Có hiệu lực",
    CHO_HIEU_LUC: "Chờ hiệu lực",
    HET_HAN: "Hết hạn",
    DA_HUY: "Đã hủy",

    CHO_DUYET: "Chờ duyệt",
    DA_DUYET: "Đã duyệt",
    DANG_GUI: "Đang gửi",
    DA_KET_THUC: "Đã kết thúc",
    TU_CHOI: "Từ chối",

    HOAT_DONG: "Hoạt động",
    NGUNG: "Ngừng",

    THANH_CONG: "Thành công",
    THAT_BAI: "Thất bại",
    CHO_XAC_NHAN: "Chờ xác nhận",

    CHUA_THANH_TOAN: "Chưa thanh toán",
    THANH_TOAN_MOT_PHAN: "Thanh toán một phần",
    DA_THANH_TOAN: "Đã thanh toán",
    QUA_HAN: "Quá hạn"
};


function getStatusLabel(status) {
    const normalized = normalizeStatus(status);

    return STATUS_LABELS[normalized] ||
        (status ? String(status) : "Chưa xác định");
}


function getStatusClass(status) {
    const value = normalizeStatus(status);

    if ([
        "HIEU_LUC",
        "DA_DUYET",
        "DANG_GUI",
        "HOAT_DONG",
        "THANH_CONG",
        "DA_THANH_TOAN",
        "TRONG"
    ].includes(value)) {
        return "status-success";
    }

    if ([
        "CHO_DUYET",
        "CHO_HIEU_LUC",
        "CHO_XAC_NHAN",
        "THANH_TOAN_MOT_PHAN"
    ].includes(value)) {
        return "status-warning";
    }

    if ([
        "HET_HAN",
        "DA_HUY",
        "TU_CHOI",
        "NGUNG",
        "THAT_BAI",
        "BAO_TRI",
        "CHUA_THANH_TOAN",
        "QUA_HAN"
    ].includes(value)) {
        return "status-danger";
    }

    return "status-neutral";
}


function statusBadge(status) {
    return `
        <span class="status-badge ${getStatusClass(status)}">
            ${escapeHTML(getStatusLabel(status))}
        </span>
    `;
}


// =========================================================
// 5. GỌI API
// =========================================================

async function requestJSON(url, options = {}) {
    // Ưu tiên apiRequest của dự án để giữ cơ chế xác thực.
    if (typeof window.apiRequest === "function") {
        return await window.apiRequest(url, options);
    }

    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message || `Lỗi HTTP ${response.status}`
        );
    }

    return data;
}


function createIcons() {
    if (
        window.lucide &&
        typeof window.lucide.createIcons === "function"
    ) {
        window.lucide.createIcons();
    }
}


// =========================================================
// 6. TẠO NỘI DUNG MODAL
// =========================================================

function ensureModalLayout() {
    if (!el.modalBody) return;

    const requiredIds = [
        "infoMaMatBang",
        "infoLoaiMatBang",
        "infoDienTich",
        "infoTrangThai",
        "infoSoTang",

        "statResidents",
        "statVehicles",
        "statContracts",

        "residentTable",
        "contractList",
        "serviceTable",
        "vehicleTable",

        "electricOld",
        "electricNew",
        "electricUsage",

        "waterOld",
        "waterNew",
        "waterUsage",

        "totalDebt",
        "invoiceTable",
        "remindPaymentBtn"
    ];

    // Chỉ giữ HTML hiện tại nếu tất cả khu vực cần thiết tồn tại.
    const isComplete = requiredIds.every(id => $(id));

    if (isComplete) {
        el.remindButton = $("remindPaymentBtn");
        return;
    }

    el.modalBody.innerHTML = `
        <div class="space-y-5">

            <!-- THÔNG TIN MẶT BẰNG -->
            <section class="theme-panel rounded-xl border p-4">
                <div class="mb-3 flex items-center justify-between gap-3">
                    <h4 class="font-semibold">Thông tin mặt bằng</h4>
                    <span id="infoTrangThai">—</span>
                </div>

                <div class="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                    <div>
                        <p class="theme-muted">Mã mặt bằng</p>
                        <p id="infoMaMatBang" class="font-medium">—</p>
                    </div>

                    <div>
                        <p class="theme-muted">Loại mặt bằng</p>
                        <p id="infoLoaiMatBang" class="font-medium">—</p>
                    </div>

                    <div>
                        <p class="theme-muted">Diện tích</p>
                        <p id="infoDienTich" class="font-medium">—</p>
                    </div>

                    <div>
                        <p class="theme-muted">Số tầng</p>
                        <p id="infoSoTang" class="font-medium">—</p>
                    </div>
                </div>
            </section>


            <!-- THỐNG KÊ -->
            <section class="grid grid-cols-3 gap-3">
                <div class="theme-panel rounded-xl border p-3">
                    <p class="theme-muted text-xs">Cư dân</p>
                    <p id="statResidents" class="mt-1 text-xl font-bold">0</p>
                </div>

                <div class="theme-panel rounded-xl border p-3">
                    <p class="theme-muted text-xs">Phương tiện</p>
                    <p id="statVehicles" class="mt-1 text-xl font-bold">0</p>
                </div>

                <div class="theme-panel rounded-xl border p-3">
                    <p class="theme-muted text-xs">Hợp đồng</p>
                    <p id="statContracts" class="mt-1 text-xl font-bold">0</p>
                </div>
            </section>


            <!-- CƯ DÂN -->
            <section>
                <h4 class="mb-2 font-semibold">Cư dân trong mặt bằng</h4>

                <div class="theme-panel overflow-x-auto rounded-xl border">
                    <table class="min-w-full text-sm">
                        <thead class="theme-table-head">
                            <tr>
                                <th class="p-3 text-left">Họ tên</th>
                                <th class="p-3 text-left">Vai trò</th>
                                <th class="p-3 text-left">Số điện thoại</th>
                                <th class="p-3 text-left">Email</th>
                            </tr>
                        </thead>
                        <tbody id="residentTable"></tbody>
                    </table>
                </div>
            </section>


            <!-- HỢP ĐỒNG -->
            <section>
                <h4 class="mb-2 font-semibold">Hợp đồng</h4>
                <div id="contractList" class="space-y-3"></div>
            </section>


            <!-- DỊCH VỤ -->
            <section>
                <h4 class="mb-2 font-semibold">Dịch vụ đã đăng ký</h4>

                <div class="theme-panel overflow-x-auto rounded-xl border">
                    <table class="min-w-full text-sm">
                        <thead class="theme-table-head">
                            <tr>
                                <th class="p-3 text-left">Dịch vụ</th>
                                <th class="p-3 text-left">Ngày đăng ký</th>
                                <th class="p-3 text-right">Số lượng</th>
                                <th class="p-3 text-right">Đơn giá</th>
                                <th class="p-3 text-left">Trạng thái</th>
                            </tr>
                        </thead>
                        <tbody id="serviceTable"></tbody>
                    </table>
                </div>
            </section>


            <!-- PHƯƠNG TIỆN -->
            <section>
                <h4 class="mb-2 font-semibold">Phương tiện và chỗ đỗ</h4>

                <div class="theme-panel overflow-x-auto rounded-xl border">
                    <table class="min-w-full text-sm">
                        <thead class="theme-table-head">
                            <tr>
                                <th class="p-3 text-left">Biển số</th>
                                <th class="p-3 text-left">Loại xe</th>
                                <th class="p-3 text-left">Chủ sở hữu</th>
                                <th class="p-3 text-left">Khu vực</th>
                                <th class="p-3 text-left">Mã chỗ</th>
                                <th class="p-3 text-left">Trạng thái</th>
                            </tr>
                        </thead>
                        <tbody id="vehicleTable"></tbody>
                    </table>
                </div>
            </section>


            <!-- ĐIỆN NƯỚC -->
            <section>
                <h4 class="mb-2 font-semibold">Chỉ số điện nước gần nhất</h4>

                <div class="grid gap-3 md:grid-cols-2">
                    <div class="theme-panel rounded-xl border p-3">
                        <h5 class="mb-2 font-medium">Điện</h5>

                        <div class="grid grid-cols-3 gap-2 text-sm">
                            <div>
                                <p class="theme-muted">Chỉ số cũ</p>
                                <p id="electricOld">—</p>
                            </div>

                            <div>
                                <p class="theme-muted">Chỉ số mới</p>
                                <p id="electricNew">—</p>
                            </div>

                            <div>
                                <p class="theme-muted">Tiêu thụ</p>
                                <p id="electricUsage">—</p>
                            </div>
                        </div>
                    </div>

                    <div class="theme-panel rounded-xl border p-3">
                        <h5 class="mb-2 font-medium">Nước</h5>

                        <div class="grid grid-cols-3 gap-2 text-sm">
                            <div>
                                <p class="theme-muted">Chỉ số cũ</p>
                                <p id="waterOld">—</p>
                            </div>

                            <div>
                                <p class="theme-muted">Chỉ số mới</p>
                                <p id="waterNew">—</p>
                            </div>

                            <div>
                                <p class="theme-muted">Tiêu thụ</p>
                                <p id="waterUsage">—</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>


            <!-- HÓA ĐƠN -->
            <section>
                <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 class="font-semibold">Hóa đơn và thanh toán</h4>

                    <p class="text-sm">
                        Còn nợ:
                        <strong id="totalDebt">0 đ</strong>
                    </p>
                </div>

                <div class="theme-panel overflow-x-auto rounded-xl border">
                    <table class="min-w-full text-sm">
                        <thead class="theme-table-head">
                            <tr>
                                <th class="p-3 text-left">Mã hóa đơn</th>
                                <th class="p-3 text-left">Kỳ hóa đơn</th>
                                <th class="p-3 text-right">Tổng tiền</th>
                                <th class="p-3 text-right">Đã thanh toán</th>
                                <th class="p-3 text-right">Còn nợ</th>
                                <th class="p-3 text-left">Trạng thái</th>
                            </tr>
                        </thead>
                        <tbody id="invoiceTable"></tbody>
                    </table>
                </div>

                <button
                    id="remindPaymentBtn"
                    type="button"
                    class="primary-theme-button mt-3 rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Gửi nhắc nhở thanh toán
                </button>
            </section>

        </div>
    `;

    el.remindButton = $("remindPaymentBtn");
}


// =========================================================
// 7. TẠO NÚT CHỌN TẦNG
// =========================================================

function renderFloorButtons() {
    if (!el.floorButtons) return;

    el.floorButtons.innerHTML = "";

    for (let floor = TOTAL_FLOORS; floor >= 1; floor--) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "floor-btn rounded-xl border px-3 py-3 text-sm font-medium";

        button.textContent = `Tầng ${floor}`;
        button.dataset.floor = String(floor);

        button.addEventListener("click", () => {
            selectFloor(floor);
        });

        el.floorButtons.appendChild(button);
    }
}


function updateFloorUI(floor) {
    currentFloor = floor;

    if (el.floorSelect) {
        el.floorSelect.value = String(floor);
    }

    if (el.floorTitle) {
        el.floorTitle.textContent = `Mặt bằng tầng ${floor}`;
    }

    document.querySelectorAll(".floor-btn").forEach(button => {
        const active = Number(button.dataset.floor) === floor;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}


// =========================================================
// 8. RESET & CHỌN TẦNG
// =========================================================

function resetFloorData() {
    currentFloorApartments = [];
    currentFloorOffices = [];

    document.querySelectorAll(
        ".apartment-room, .room[data-type='office'], .office-room"
    ).forEach(room => {
        room.dataset.room = "";
        room.dataset.maSo = "";
        room.dataset.maMatBang = "";

        room.classList.remove(
            "is-empty",
            "is-occupied",
            "is-maintenance"
        );

        const label = room.querySelector(".apt-label");

        if (label) {
            label.textContent = "Đang tải...";
        }
    });
}


async function selectFloor(value) {
    const floor = getFloorNumber(value);

    if (floor === null) return;

    updateFloorUI(floor);
    resetFloorData();

    await loadFloorData(floor);
}


// =========================================================
// 9. LẤY DỮ LIỆU TẦNG
// =========================================================

async function loadFloorData(floor) {
    const requestId = ++floorRequestId;

    try {
        const result = await requestJSON(
            `${FLOOR_API}/${floor}`
        );

        // Bỏ qua kết quả của request cũ.
        if (
            requestId !== floorRequestId ||
            floor !== currentFloor
        ) {
            return;
        }

        if (result?.success === false) {
            throw new Error(
                result.message || "Không thể tải dữ liệu tầng."
            );
        }

        const payload = result?.data ?? result;

        const apartments = asArray(
            firstDefined(
                payload.apartments,
                payload.canHo,
                payload.Apartments
            )
        );

        const offices = asArray(
            firstDefined(
                payload.offices,
                payload.vanPhong,
                payload.Offices
            )
        );

        renderFloorData(apartments, offices);

    } catch (error) {
        if (
            requestId !== floorRequestId ||
            floor !== currentFloor
        ) {
            return;
        }

        console.error("Lỗi tải dữ liệu tầng:", error);

        renderFloorData([], []);

        alert(
            error.message || "Không thể tải dữ liệu mặt bằng."
        );
    }
}


// =========================================================
// 10. RENDER SƠ ĐỒ
// =========================================================

function sortByMaSo(items) {
    return [...items].sort((a, b) => {
        const valueA = String(
            pick(a, "MaSo", "maSo") ?? ""
        );

        const valueB = String(
            pick(b, "MaSo", "maSo") ?? ""
        );

        return valueA.localeCompare(
            valueB,
            "vi",
            { numeric: true }
        );
    });
}


function renderFloorData(apartments, offices) {
    currentFloorApartments = sortByMaSo(apartments);
    currentFloorOffices = sortByMaSo(offices);

    renderApartments();
    renderOffices();
}



function updateRoomElement(room, item, type) {
    if (!room || !item) return;

    // Lấy dữ liệu không phân biệt chữ hoa, chữ thường
    const getValue = (...keys) => {
        for (const key of keys) {
            const foundKey = Object.keys(item).find(
                k => k.toLowerCase() === key.toLowerCase()
            );

            if (foundKey && item[foundKey] != null) {
                return item[foundKey];
            }
        }

        return null;
    };

    // 1. Lấy mã gốc từ database
    const maSoGoc = String(
        getValue("MaSo", "maSo") ?? ""
    ).trim();

    // 2. Thêm tiền tố A hoặc B chỉ để hiển thị
    const tienTo = type === "apartment" ? "A" : "B";

    const maSoHienThi = maSoGoc.toUpperCase().startsWith(tienTo)
        ? maSoGoc
        : `${tienTo}${maSoGoc}`;

    // 3. Lấy các thông tin khác
    const dienTich = Number(
        getValue("DienTich", "dienTich") || 0
    );

    const giaThue = Number(
        getValue("GiaThue", "giaThue") || 0
    );

    const trangThai =
        getValue("TrangThai", "trangThai") || "CHƯA CẬP NHẬT";

    const maMatBang = getValue(
        "MaMatBang",
        "maMatBang"
    ) || "";

    const formatMoney = value =>
        new Intl.NumberFormat("vi-VN").format(value) + " đ";

    // 4. Lưu mã gốc để tìm dữ liệu khi click
    room.dataset.room = maSoGoc;
    room.dataset.maSo = maSoGoc;
    room.dataset.maMatBang = maMatBang;

    // 5. Cập nhật nội dung SVG, không xóa cấu trúc room-data
    const texts = room.querySelectorAll(".room-data text");

    if (texts.length >= 4) {
        texts[0].textContent = maSoHienThi;
        texts[1].textContent = `Diện tích: ${dienTich} m²`;
        texts[2].textContent = `Giá thuê: ${formatMoney(giaThue)}`;
        texts[3].textContent = `Trạng thái: ${trangThai}`;
    }

    // 6. Đánh dấu trạng thái phòng
    room.classList.remove(
        "is-empty",
        "is-occupied",
        "is-maintenance"
    );

    const status = normalizeStatus(trangThai);

    if (status === "TRONG") {
        room.classList.add("is-empty");
    } else if (status === "DANG_THUE") {
        room.classList.add("is-occupied");
    } else if (status === "BAO_TRI") {
        room.classList.add("is-maintenance");
    }

    room.setAttribute(
        "aria-label",
        `${maSoHienThi}, diện tích ${dienTich} mét vuông, giá thuê ${formatMoney(giaThue)}, trạng thái ${trangThai}`
    );
}



function renderApartments() {
    const rooms = [
        ...document.querySelectorAll(".apartment-room")
    ];

    rooms.forEach((room, index) => {
        const item = currentFloorApartments[index];

        if (item) {
            updateRoomElement(room, item, "apartment");
            return;
        }

        room.dataset.room = "";
        room.dataset.maSo = "";
        room.dataset.maMatBang = "";

        const label = room.querySelector(".apt-label");

        if (label) {
            label.textContent = "—";
        }
    });
}


function renderOffices() {
    const rooms = [
        ...document.querySelectorAll(
            '.room[data-type="office"], .office-room'
        )
    ];

    // Loại bỏ phần tử trùng nếu một phần tử có cả hai class.
    const uniqueRooms = [...new Set(rooms)];

    uniqueRooms.forEach((room, index) => {
        const item = currentFloorOffices[index];

        if (item) {
            updateRoomElement(room, item, "office");
            return;
        }

        room.dataset.room = "";
        room.dataset.maSo = "";
        room.dataset.maMatBang = "";

        const label = room.querySelector(".apt-label");

        if (label) {
            label.textContent = "—";
        }
    });
}


// =========================================================
// 11. MODAL
// =========================================================

function openModal() {
    if (!el.modal) return;

    el.modal.classList.remove("hidden");
    el.modal.classList.add("flex");

    document.body.style.overflow = "hidden";
}


function closeModal() {
    if (!el.modal) return;

    el.modal.classList.add("hidden");
    el.modal.classList.remove("flex");

    document.body.style.overflow = "";

    currentDetail = null;
    detailRequestId++;
}


function bindModalEvents() {
    el.modalClose?.addEventListener("click", closeModal);
    el.modalDone?.addEventListener("click", closeModal);

    el.modal?.addEventListener("click", event => {
        if (event.target === el.modal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape" &&
            el.modal?.classList.contains("flex")
        ) {
            closeModal();
        }
    });

    // Gắn sau khi đã tạo layout.
    el.remindButton?.addEventListener(
        "click",
        remindPayment
    );
}


// =========================================================
// 12. CLICK CĂN HỘ / VĂN PHÒNG
// =========================================================

function bindRoomEvents() {
    // Event delegation: chỉ gắn một lần trên document.
    document.addEventListener("click", event => {
        const room = event.target.closest?.(
            ".room, .apartment-room, .office-room"
        );

        if (!room) return;

        const type =
            room.dataset.type === "office" ||
            room.classList.contains("office-room")
                ? "office"
                : "apartment";

        const maSo =
            room.dataset.room ||
            room.dataset.maSo;

        if (!maSo) return;

        const source = type === "office"
            ? currentFloorOffices
            : currentFloorApartments;

        const item = source.find(row => {
    const dbMaSo = String(
        pick(row, "MaSo", "maSo") ?? ""
    ).trim();

    return dbMaSo.toLowerCase() ===
        String(maSo).trim().toLowerCase();
});

        if (!item) {
            alert(
                "Không tìm thấy dữ liệu mặt bằng này. Hãy tải lại tầng."
            );
            return;
        }

        loadRoomDetail(item);
    });


    // Hỗ trợ Enter / Space trên SVG.
    document.addEventListener("keydown", event => {
        if (
            event.key !== "Enter" &&
            event.key !== " "
        ) {
            return;
        }

        const room = event.target.closest?.(
            ".room, .apartment-room, .office-room"
        );

        if (!room) return;

        event.preventDefault();

        room.dispatchEvent(
            new MouseEvent("click", {
                bubbles: true
            })
        );
    });
}


// =========================================================
// 13. RENDER BẢNG
// =========================================================

function renderEmptyRow(
    colspan,
    message = "Chưa có dữ liệu"
) {
    return `
        <tr>
            <td
                colspan="${colspan}"
                class="px-3 py-4 text-center theme-muted"
            >
                ${escapeHTML(message)}
            </td>
        </tr>
    `;
}


function renderTableRows(
    id,
    rows,
    colspan,
    renderRow,
    emptyMessage = "Chưa có dữ liệu"
) {
    const tbody = $(id);

    if (!tbody) return;

    const list = asArray(rows);

    tbody.innerHTML = list.length
        ? list.map(renderRow).join("")
        : renderEmptyRow(colspan, emptyMessage);
}


function renderLoadingState() {
    const tables = [
        ["residentTable", 4],
        ["serviceTable", 5],
        ["vehicleTable", 6],
        ["invoiceTable", 6]
    ];

    tables.forEach(([id, colspan]) => {
        const tbody = $(id);

        if (tbody) {
            tbody.innerHTML = renderEmptyRow(
                colspan,
                "Đang tải dữ liệu..."
            );
        }
    });

    const contractList = $("contractList");

    if (contractList) {
        contractList.innerHTML = `
            <p class="theme-muted text-sm">
                Đang tải hợp đồng...
            </p>
        `;
    }

    setText("totalDebt", "Đang tính...");
}


function showDetailLoading(roomName) {
    if (el.modalTitle) {
        el.modalTitle.textContent =
            `Chi tiết mặt bằng ${roomName}`;
    }

    if (el.modalSubtitle) {
        el.modalSubtitle.textContent =
            "Đang tải thông tin mặt bằng...";
    }

    renderLoadingState();

    if (el.remindButton) {
        el.remindButton.disabled = true;
        el.remindButton.dataset.debt = "0";
        el.remindButton.dataset.reminded = "false";
    }

    const oldError = el.modalBody?.querySelector(".detail-error");

    oldError?.remove();
}


// =========================================================
// 14. LẤY CÁC PHẦN DỮ LIỆU CHI TIẾT
// =========================================================

function getDetailSection(data, lowerKey, upperKey) {
    return firstDefined(
        data?.[lowerKey],
        data?.[upperKey]
    );
}


// =========================================================
// 15. THÔNG TIN MẶT BẰNG
// =========================================================

function renderBasicInfo(data) {
    const mb = firstDefined(
        data.matBang,
        data.MatBang,
        data
    );

    const maSo = pick(mb, "MaSo", "maSo") ?? "";

    const soTang = pick(
        mb,
        "SoTang",
        "soTang"
    ) ?? currentFloor;

    const rawType = pick(
        mb,
        "LoaiMatBang",
        "loaiMatBang"
    ) ?? "Mặt bằng";

    const type = rawType === "CAN_HO"
        ? "Căn hộ"
        : rawType === "VAN_PHONG"
            ? "Văn phòng"
            : rawType;

    if (el.modalTitle) {
        el.modalTitle.textContent =
            `Chi tiết mặt bằng ${maSo}`;
    }

    if (el.modalSubtitle) {
        el.modalSubtitle.textContent =
            `Tầng ${soTang} · ${type}`;
    }

    setText("infoMaMatBang", maSo);
    setText("infoLoaiMatBang", type);

    setText(
        "infoDienTich",
        formatArea(pick(mb, "DienTich", "dienTich"))
    );

    setText(
        "infoTrangThai",
        getStatusLabel(pick(mb, "TrangThai", "trangThai"))
    );

    setText("infoSoTang", soTang);

    const members = asArray(
        getDetailSection(data, "thanhVien", "ThanhVien")
    );

    const vehicles = asArray(
        getDetailSection(data, "phuongTien", "PhuongTien")
    );

    const contracts = asArray(
        getDetailSection(data, "hopDong", "HopDong")
    );

    setText("statResidents", members.length);
    setText("statVehicles", vehicles.length);
    setText("statContracts", contracts.length);
}


// =========================================================
// 16. CƯ DÂN
// =========================================================

function renderMembers(data) {
    const members = asArray(
        getDetailSection(data, "thanhVien", "ThanhVien")
    );

    renderTableRows(
        "residentTable",
        members,
        4,
        member => {
            const role = pick(member, "VaiTro", "vaiTro");

            const roleLabel = role === "CHU_HO"
                ? "Chủ hộ"
                : role === "THANH_VIEN"
                    ? "Thành viên"
                    : role ?? "—";

            return `
                <tr class="theme-table-row">
                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(member, "HoTen", "hoTen") ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(roleLabel)}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(
                                member,
                                "SDT",
                                "SoDienThoai",
                                "sdt"
                            ) ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(member, "Email", "email") ?? "—"
                        )}
                    </td>
                </tr>
            `;
        }
    );
}


// =========================================================
// 17. HỢP ĐỒNG
// =========================================================

function renderContracts(data) {
    const container = $("contractList");

    if (!container) return;

    const contracts = asArray(
        getDetailSection(data, "hopDong", "HopDong")
    );

    if (!contracts.length) {
        container.innerHTML = `
            <p class="theme-muted text-sm">
                Mặt bằng chưa có hợp đồng.
            </p>
        `;
        return;
    }

    container.innerHTML = contracts.map(contract => {
        const contractNo = pick(
            contract,
            "MaHopDong",
            "maHopDong"
        ) ?? "—";

        const party = pick(
            contract,
            "TenNguoiDaiDien",
            "NguoiDaiDien",
            "TenChuThe",
            "TenCuDan",
            "TenCongTy"
        ) ?? "Chưa có thông tin chủ thể";

        return `
            <article class="theme-panel rounded-xl border p-4">

                <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="font-semibold">
                        Hợp đồng #${escapeHTML(contractNo)}
                    </p>

                    ${statusBadge(
                        pick(contract, "TrangThai", "trangThai")
                    )}
                </div>

                <p class="mt-2 text-sm">
                    <span class="theme-muted">Chủ thể / đại diện:</span>
                    ${escapeHTML(party)}
                </p>

                <div class="mt-3 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">

                    <p>
                        <span class="theme-muted">Giá thuê:</span>
                        <br>
                        <strong>
                            ${formatMoney(
                                pick(contract, "GiaThue", "giaThue")
                            )}
                        </strong>
                    </p>

                    <p>
                        <span class="theme-muted">Tiền cọc:</span>
                        <br>
                        <strong>
                            ${formatMoney(
                                pick(contract, "TienCoc", "tienCoc")
                            )}
                        </strong>
                    </p>

                    <p>
                        <span class="theme-muted">Ngày bắt đầu:</span>
                        <br>
                        ${formatDate(
                            pick(contract, "NgayBatDau", "ngayBatDau")
                        )}
                    </p>

                    <p>
                        <span class="theme-muted">Ngày kết thúc:</span>
                        <br>
                        ${formatDate(
                            pick(contract, "NgayKetThuc", "ngayKetThuc")
                        )}
                    </p>

                </div>
            </article>
        `;
    }).join("");
}


// =========================================================
// 18. DỊCH VỤ
// =========================================================

function renderServices(data) {
    const services = asArray(
        getDetailSection(data, "dichVu", "DichVu")
    );

    renderTableRows(
        "serviceTable",
        services,
        5,
        service => `
            <tr class="theme-table-row">
                <td class="px-3 py-3">
                    ${escapeHTML(
                        pick(service, "TenDichVu", "tenDichVu") ?? "—"
                    )}
                </td>

                <td class="px-3 py-3">
                    ${formatDate(
                        pick(service, "NgayDangKy", "ngayDangKy")
                    )}
                </td>

                <td class="px-3 py-3 text-right">
                    ${formatNumber(
                        pick(service, "SoLuong", "soLuong")
                    )}
                </td>

                <td class="px-3 py-3 text-right">
                    ${formatMoney(
                        pick(service, "DonGia", "donGia")
                    )}
                </td>

                <td class="px-3 py-3">
                    ${statusBadge(
                        pick(service, "TrangThai", "trangThai")
                    )}
                </td>
            </tr>
        `
    );
}


// =========================================================
// 19. PHƯƠNG TIỆN & CHỖ ĐỖ XE
// =========================================================

function renderVehicles(data) {
    const vehicles = asArray(
        getDetailSection(data, "phuongTien", "PhuongTien")
    );

    renderTableRows(
        "vehicleTable",
        vehicles,
        6,
        vehicle => {
            const type = pick(
                vehicle,
                "LoaiPhuongTien",
                "LoaiXe",
                "loaiPhuongTien"
            );

            const typeLabel = type === "XE_MAY"
                ? "Xe máy"
                : type === "O_TO"
                    ? "Ô tô"
                    : type ?? "—";

            return `
                <tr class="theme-table-row">
                    <td class="px-3 py-3 font-medium">
                        ${escapeHTML(
                            pick(vehicle, "BienSo", "bienSo") ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(typeLabel)}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(
                                vehicle,
                                "ChuSoHuu",
                                "TenChuSoHuu",
                                "HoTen",
                                "TenCongTy"
                            ) ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(vehicle, "TenKhuVuc", "tenKhuVuc") ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(
                            pick(
                                vehicle,
                                "MaSoCho",
                                "MaChoDo",
                                "maSoCho"
                            ) ?? "Chưa phân chỗ"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${statusBadge(
                            pick(
                                vehicle,
                                "TrangThaiGuiXe",
                                "TrangThai",
                                "trangThai"
                            )
                        )}
                    </td>
                </tr>
            `;
        }
    );
}


// =========================================================
// 20. ĐIỆN NƯỚC
// =========================================================

function renderUtilities(data) {
    const utilities = firstDefined(
        getDetailSection(data, "dienNuoc", "DienNuoc"),
        {}
    );

    const electric = firstDefined(
        utilities.dien,
        utilities.Dien,
        utilities.electric,
        {}
    );

    const water = firstDefined(
        utilities.nuoc,
        utilities.Nuoc,
        utilities.water,
        {}
    );

    setText(
        "electricOld",
        formatNumber(
            pick(electric, "ChiSoCu", "chiSoCu"),
            3
        )
    );

    setText(
        "electricNew",
        formatNumber(
            pick(electric, "ChiSoMoi", "chiSoMoi"),
            3
        )
    );

    setText(
        "electricUsage",
        `${formatNumber(
            pick(
                electric,
                "SoTieuThu",
                "TieuThu",
                "soTieuThu"
            ),
            3
        )} kWh`
    );

    setText(
        "waterOld",
        formatNumber(
            pick(water, "ChiSoCu", "chiSoCu"),
            3
        )
    );

    setText(
        "waterNew",
        formatNumber(
            pick(water, "ChiSoMoi", "chiSoMoi"),
            3
        )
    );

    setText(
        "waterUsage",
        `${formatNumber(
            pick(
                water,
                "SoTieuThu",
                "TieuThu",
                "soTieuThu"
            ),
            3
        )} m³`
    );
}


// =========================================================
// 21. HÓA ĐƠN & THANH TOÁN
// =========================================================

function calculateInvoicePaid(invoice) {
    const paid = pick(
        invoice,
        "DaThanhToan",
        "daThanhToan",
        "TongDaThanhToan"
    );

    if (paid !== undefined) {
        return Math.max(0, Number(paid) || 0);
    }

    const payments = asArray(
        pick(invoice, "ThanhToan", "thanhToan")
    );

    return payments.reduce((sum, payment) => {
        const status = normalizeStatus(
            pick(payment, "TrangThai", "trangThai")
        );

        if (status !== "THANH_CONG") {
            return sum;
        }

        return sum + (
            Number(
                pick(payment, "SoTien", "soTien")
            ) || 0
        );
    }, 0);
}


function getInvoiceStatus(invoice, debt) {
    const explicitStatus = pick(
        invoice,
        "TrangThaiThanhToan",
        "TrangThai",
        "trangThai"
    );

    // Nếu backend có trạng thái thanh toán riêng thì dùng trạng thái đó.
    if (
        explicitStatus &&
        [
            "DA_THANH_TOAN",
            "CHUA_THANH_TOAN",
            "THANH_TOAN_MOT_PHAN",
            "QUA_HAN"
        ].includes(normalizeStatus(explicitStatus))
    ) {
        return explicitStatus;
    }

    if (debt <= 0) {
        return "DA_THANH_TOAN";
    }

    return calculateInvoicePaid(invoice) > 0
        ? "THANH_TOAN_MOT_PHAN"
        : "CHUA_THANH_TOAN";
}


function renderInvoices(data) {
    const invoices = asArray(
        getDetailSection(data, "hoaDon", "HoaDon")
    );

    let totalDebt = 0;

    renderTableRows(
        "invoiceTable",
        invoices,
        6,
        invoice => {
            const total = Number(
                pick(invoice, "TongTien", "tongTien") ?? 0
            ) || 0;

            const paid = calculateInvoicePaid(invoice);

            const debt = Math.max(0, total - paid);

            totalDebt += debt;

            // Database sử dụng ThangThanhToan.
            const period = pick(
                invoice,
                "KyHoaDon",
                "kyHoaDon",
                "ThangThanhToan",
                "thangThanhToan"
            );

            const periodLabel = period
                ? formatDate(period)
                : "—";

            return `
                <tr class="theme-table-row">
                    <td class="px-3 py-3 font-medium">
                        ${escapeHTML(
                            pick(invoice, "MaHoaDon", "maHoaDon") ?? "—"
                        )}
                    </td>

                    <td class="px-3 py-3">
                        ${escapeHTML(periodLabel)}
                    </td>

                    <td class="px-3 py-3 text-right">
                        ${formatMoney(total)}
                    </td>

                    <td class="px-3 py-3 text-right">
                        ${formatMoney(paid)}
                    </td>

                    <td class="px-3 py-3 text-right font-semibold">
                        ${formatMoney(debt)}
                    </td>

                    <td class="px-3 py-3">
                        ${statusBadge(
                            getInvoiceStatus(invoice, debt)
                        )}
                    </td>
                </tr>
            `;
        }
    );

    setText("totalDebt", formatMoney(totalDebt));

    if (el.remindButton) {
        el.remindButton.disabled = totalDebt <= 0;
        el.remindButton.dataset.debt = String(totalDebt);
        el.remindButton.dataset.reminded = "false";
    }
}


// =========================================================
// 22. RENDER TOÀN BỘ CHI TIẾT
// =========================================================

function renderRoomDetail(responseData) {
    const detail = firstDefined(
        responseData?.detail,
        responseData?.data,
        responseData
    );

    if (!detail || typeof detail !== "object") {
        throw new Error("Dữ liệu chi tiết mặt bằng không hợp lệ.");
    }

    currentDetail = detail;

    renderBasicInfo(detail);
    renderMembers(detail);
    renderContracts(detail);
    renderServices(detail);
    renderVehicles(detail);
    renderUtilities(detail);
    renderInvoices(detail);

    createIcons();
}


// =========================================================
// 23. TẢI CHI TIẾT MẶT BẰNG
// =========================================================

async function loadRoomDetail(room) {
    const maMatBang = pick(
        room,
        "MaMatBang",
        "maMatBang"
    );

    const maSo = pick(
        room,
        "MaSo",
        "maSo"
    ) ?? "";

    if (!maMatBang) {
        alert(
            `API danh sách tầng chưa trả về MaMatBang của mặt bằng ${maSo}. ` +
            "Cần bổ sung MaMatBang trong truy vấn backend."
        );
        return;
    }

    const requestId = ++detailRequestId;

    currentDetail = null;

    ensureModalLayout();

    // Cập nhật lại nút sau khi tạo modal.
    el.remindButton = $("remindPaymentBtn");

    showDetailLoading(maSo);
    openModal();

    try {
        const result = await requestJSON(
            DETAIL_API(maMatBang)
        );

        // Bỏ qua kết quả cũ nếu người dùng đã click mặt bằng khác.
        if (requestId !== detailRequestId) return;

        if (result?.success === false) {
            throw new Error(
                result.message || "Không thể tải chi tiết mặt bằng."
            );
        }

        renderRoomDetail(
            result?.data ?? result
        );

    } catch (error) {
        if (requestId !== detailRequestId) return;

        console.error("Lỗi tải chi tiết mặt bằng:", error);

        if (el.modalBody) {
            const errorBox = document.createElement("div");

            errorBox.className =
                "detail-error mb-4 rounded-lg border p-3 text-sm";

            errorBox.style.backgroundColor = "var(--bg-secondary)";
            errorBox.style.borderColor = "#dc2626";
            errorBox.style.color = "#dc2626";

            errorBox.textContent =
                error.message || "Không thể tải thông tin mặt bằng.";

            el.modalBody.prepend(errorBox);
        }

        if (el.modalSubtitle) {
            el.modalSubtitle.textContent = "Không thể tải dữ liệu.";
        }
    }
}


// =========================================================
// 24. GỬI NHẮC NHỞ THANH TOÁN
// =========================================================

async function remindPayment() {
    const button =
        el.remindButton || $("remindPaymentBtn");

    if (
        !button ||
        !currentDetail ||
        isSendingReminder
    ) {
        return;
    }

    const maMatBang = firstDefined(
        currentDetail.matBang?.MaMatBang,
        currentDetail.MatBang?.MaMatBang,
        currentDetail.MaMatBang,
        currentDetail.matBang?.maMatBang,
        currentDetail.maMatBang
    );

    const debt = Number(button.dataset.debt || 0);

    if (!maMatBang) {
        alert("Không xác định được mã mặt bằng để gửi nhắc nhở.");
        return;
    }

    if (debt <= 0) {
        alert("Mặt bằng này không còn công nợ.");
        return;
    }

    if (button.dataset.reminded === "true") {
        alert("Nhắc nhở cho mặt bằng này đã được gửi trong phiên hiện tại.");
        return;
    }

    const confirmed = confirm(
        `Mặt bằng này còn nợ ${formatMoney(debt)}.\n` +
        "Bạn có chắc muốn gửi nhắc nhở thanh toán?"
    );

    if (!confirmed) return;

    isSendingReminder = true;

    button.disabled = true;

    const oldText = button.textContent;

    button.textContent = "Đang gửi...";

    try {
        const result = await requestJSON(
            REMIND_API,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    MaMatBang: maMatBang
                })
            }
        );

        if (result?.success === false) {
            throw new Error(
                result.message || "Gửi nhắc nhở thất bại."
            );
        }

        button.dataset.reminded = "true";
        button.textContent = "Đã gửi nhắc nhở";

        alert(
            result.message || "Đã gửi nhắc nhở thanh toán."
        );

    } catch (error) {
        console.error("Lỗi gửi nhắc nhở thanh toán:", error);

        button.disabled = false;
        button.textContent = oldText;

        alert(
            error.message || "Không thể gửi nhắc nhở thanh toán."
        );

    } finally {
        isSendingReminder = false;

        if (button.dataset.reminded !== "true") {
            button.disabled =
                Number(button.dataset.debt || 0) <= 0;
        }
    }
}


// =========================================================
// 25. GẮN SỰ KIỆN
// =========================================================

function bindEvents() {
    if (eventsInitialized) return;

    eventsInitialized = true;

    el.floorSelect?.addEventListener("change", event => {
        selectFloor(event.target.value);
    });

    bindModalEvents();
    bindRoomEvents();
}


// =========================================================
// 26. KHỞI TẠO
// =========================================================

async function initFloorPlan() {
    // Lấy DOM sau khi HTML đã tải xong.
    initElements();

    if (!el.modal) {
        console.warn("Không tìm thấy #roomModal trong HTML.");
    }

    if (!el.modalBody) {
        console.warn("Không tìm thấy #modalBody trong HTML.");
    }

    // Tạo popup nếu HTML chưa có đủ các khu vực.
    ensureModalLayout();

    // Cập nhật lại nút sau khi có thể đã tạo popup.
    el.remindButton = $("remindPaymentBtn");

    renderFloorButtons();

    bindEvents();

    createIcons();

    // Mặc định hiển thị tầng 10.
    await selectFloor(currentFloor);
}