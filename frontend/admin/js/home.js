
//////////////////////////////// HIGHLIGHT BUTTON ////////////////////////////////

const quickActions = document.getElementById("quickActions");

const actionRoutes = {
    "add-resident": "../pages/resident.html#addResidentBtn",
    "add-company": "../pages/company.html#addCompanyBtn",
    "create-contract": "../pages/contract.html#addContractBtn",
};

if (quickActions) {
    quickActions.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const targetUrl = actionRoutes[button.dataset.action];

        if (targetUrl) {
            window.location.href = targetUrl;
        }
    });
}

//////////////////////////////// POPUP ////////////////////////////////////////////

const historyModal = document.getElementById("historyModal");
const historyModalTitle = document.getElementById("historyModalTitle");
const historyModalList = document.getElementById("historyModalList");
const historyLoading = document.getElementById("historyLoading");
const historyEnd = document.getElementById("historyEnd");
const closeHistoryModal = document.getElementById("closeHistoryModal");

const PAGE_SIZE = 15;

let currentHistoryType = "";
let currentPage = 1;
let isLoadingHistory = false;
let hasMoreHistory = true;

let historyController = null;
let historyRequestId = 0;

const historyAPI = {
    tasks: "/api/admin/home/pending-tasks",
    activities: "/api/admin/home/recent-activities"
};

// Mở popup
async function openHistoryModal(type) {
    if (!historyModal || !historyModalList) return;
    if (!historyAPI[type]) return;

    // Hủy request cũ nếu vẫn đang tải
    if (historyController) {
        historyController.abort();
    }

    historyRequestId++;

    currentHistoryType = type;
    currentPage = 1;
    isLoadingHistory = false;
    hasMoreHistory = true;

    historyModalTitle.textContent =
        type === "tasks"
            ? "Công việc cần xử lý"
            : "Lịch sử hoạt động";

    historyModalList.innerHTML = "";

    historyEnd?.classList.add("hidden");
    historyLoading?.classList.add("hidden");

    historyModal.classList.remove("hidden");

    await loadHistory();
}

// Tải dữ liệu popup
async function loadHistory() {
    if (
        isLoadingHistory ||
        !hasMoreHistory ||
        !currentHistoryType
    ) {
        return;
    }

    isLoadingHistory = true;

    const requestId = historyRequestId;
    const type = currentHistoryType;

    historyController = new AbortController();

    historyLoading?.classList.remove("hidden");

    try {
        const url =
            `${historyAPI[type]}?page=${currentPage}&limit=${PAGE_SIZE}`;

        const response = await fetchAPI(url, {
            signal: historyController.signal
        });

        // Trường hợp API trả về mảng hoặc object chứa items
        const items = Array.isArray(response)
            ? response
            : Array.isArray(response.items)
                ? response.items
                : [];

        // Bỏ qua kết quả của request cũ
        if (requestId !== historyRequestId) return;

        console.log(`Dữ liệu popup (${type}):`, response);

        if (items.length === 0 && currentPage === 1) {
            historyModalList.innerHTML = `
                <div class="p-6 text-center text-slate-400">
                    Không có dữ liệu.
                </div>
            `;
        } else if (items.length > 0) {
            renderHistoryItems(items);
            currentPage++;
        }

        // Nếu backend có trả hasMore thì ưu tiên sử dụng
        if (typeof response?.hasMore === "boolean") {
            hasMoreHistory = response.hasMore;
        } else {
            hasMoreHistory = items.length === PAGE_SIZE;
        }

        if (!hasMoreHistory) {
            historyEnd?.classList.remove("hidden");
        }

    } catch (error) {
        if (error.name !== "AbortError") {
            console.error("Lỗi tải lịch sử:", error);

            if (requestId === historyRequestId) {
                historyModalList.insertAdjacentHTML(
                    "beforeend",
                    `
                    <div class="p-4 text-center text-red-500">
                        Không thể tải dữ liệu.
                    </div>
                    `
                );
            }
        }
    } finally {
        if (requestId === historyRequestId) {
            isLoadingHistory = false;
            historyLoading?.classList.add("hidden");
        }
    }
}

// Render dữ liệu popup
function renderHistoryItems(items) {
    if (!historyModalList) return;

    const html = items.map(item => {
        const icon = sanitizeIconName(item.icon, "activity");

        return `
            <div class="flex items-center gap-4 px-5 py-4
                        hover:bg-slate-100/70 dark:hover:bg-white/5
                        transition-colors">

                <div class="w-12 h-12 shrink-0 rounded-xl
                            bg-slate-100 dark:bg-slate-950
                            flex items-center justify-center text-blue-500">
                    <i data-lucide="${icon}" class="w-6 h-6"></i>
                </div>

                <div class="flex-1 min-w-0">
                    <p class="font-semibold text-sm text-slate-800 dark:text-slate-100">
                        ${escapeHTML(item.title)}
                    </p>

                    <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        ${escapeHTML(item.subtitle)}
                    </p>
                </div>

                ${renderCountBadge(item.count)}

                <span class="text-xs text-slate-400 whitespace-nowrap">
                    ${escapeHTML(item.time)}
                </span>
            </div>
        `;
    }).join("");

    historyModalList.insertAdjacentHTML("beforeend", html);

    if (window.lucide) {
        lucide.createIcons();
    }
}

// Render badge trạng thái hoặc số lượng
function renderCountBadge(count) {
    if (count == null || count === "") return "";

    return `
        <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold
            ${getStatusClass(count)}">
            ${escapeHTML(count)}
        </span>
    `;
}

// Phân loại màu badge
function getStatusClass(status) {
    const value = String(status).toLowerCase();

    if (value.includes("quá hạn")) {
        return "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400";
    }

    if (value.includes("chờ")) {
        return "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400";
    }

    if (
        value.includes("hoàn thành") ||
        value.includes("đã thanh toán")
    ) {
        return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400";
    }

    return "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400";
}

// Cuộn gần cuối popup thì tải trang tiếp theo
if (historyModalList) {
    historyModalList.addEventListener("scroll", () => {
        const { scrollTop, scrollHeight, clientHeight } =
            historyModalList;

        if (scrollTop + clientHeight >= scrollHeight - 100) {
            loadHistory();
        }
    });
}

// Đóng popup
function closeHistory() {
    if (!historyModal) return;

    historyRequestId++;

    if (historyController) {
        historyController.abort();
    }

    isLoadingHistory = false;
    historyModal.classList.add("hidden");
}

closeHistoryModal?.addEventListener("click", closeHistory);

// Click bên ngoài popup để đóng
historyModal?.addEventListener("click", (event) => {
    if (event.target === historyModal) {
        closeHistory();
    }
});

// Nhấn ESC để đóng popup
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && historyModal &&
        !historyModal.classList.contains("hidden")) {
        closeHistory();
    }
});

// Nút xem tất cả công việc và lịch sử
document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "view-all-tasks") {
        openHistoryModal("tasks");
    }

    if (action === "view-activity") {
        openHistoryModal("activities");
    }
});


// =========================================================
// 1. DỮ LIỆU MẶC ĐỊNH
// =========================================================

const dashboardSlots = {
    totalResidents: "0",
    residentTrend: "Chưa có dữ liệu",

    occupiedApartments: "0",
    occupancyRate: "Chưa có dữ liệu",

    activeContracts: "0",

    pendingRequests: "0",
    requestStatusSummary: "Chưa có dữ liệu",

    floorCount: "11",
    apartmentCount: "40",
    companyCount: "10",
    staffCount: "0",

    adminNameGreeting: "Admin",
    adminRole: "Quản trị viên"
};


// =========================================================
// 2. LÀM SẠCH DỮ LIỆU
// =========================================================

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>'"]/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            "'": "&#39;",
            '"': "&quot;"
        })[character]
    );
}

function sanitizeIconName(iconName, fallback) {
    const cleaned = String(iconName ?? "")
        .trim()
        .toLowerCase();

    return /^[a-z0-9-]+$/.test(cleaned)
        ? cleaned
        : fallback;
}


// =========================================================
// 3. CẬP NHẬT DỮ LIỆU VÀO HTML
// =========================================================

function setSlot(key, value) {
    const elements = document.querySelectorAll(
        `[data-bind="${CSS.escape(key)}"]`
    );

    const textValue = value == null ? "" : String(value);

    elements.forEach(el => {
        if (key === "occupancyRate") {
            el.textContent = `Tỷ lệ lấp đầy ${textValue}%`;
        } 
        else if (key === "requestStatusSummary") {
            el.textContent = `Tổng yêu cầu sửa chữa: ${textValue}`;
        } 
        else if (key === "residentTrend") {
            if (value > 0) {
                el.textContent = `Tăng ${value} so với tháng trước`;
            } 
            else if (value < 0) {
                el.textContent = `Giảm ${Math.abs(value)} so với tháng trước`;
            } 
            else {
                el.textContent = "Không thay đổi so với tháng trước";
            }
        } 
        else {
            el.textContent = textValue;
        }
    });
}
// =========================================================
// 4. HIỂN THỊ BADGE
// =========================================================

function renderCountBadge(count) {
    if (count == null || count === "") return "";

    return `
        <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold
            ${getStatusClass(count)}">
            ${escapeHTML(count)}
        </span>
    `;
}


// =========================================================
// 5. HIỂN THỊ DANH SÁCH DASHBOARD
// =========================================================

function renderList(containerId, items, type) {
    const container = document.getElementById(containerId);

    if (!container) return;

    if (!Array.isArray(items) || items.length === 0) {
        container.innerHTML = `
            <div class="p-4 text-sm text-slate-400">
                Chưa có dữ liệu.
            </div>
        `;
        return;
    }

    const fallbackIcon = type === "task"
        ? "alert-circle"
        : "activity";

    container.innerHTML = items.map(item => {
        const title = escapeHTML(item.title);
        const subtitle = escapeHTML(item.subtitle);

        const count = renderCountBadge(item.count);

        const time = item.time == null
            ? ""
            : `
                <span class="text-xs text-slate-400 whitespace-nowrap">
                    ${escapeHTML(item.time)}
                </span>
            `;

        const icon = sanitizeIconName(
            item.icon,
            fallbackIcon
        );

        return `
            <div class="flex items-center gap-3 p-4">
                <div class="rounded-xl bg-slate-100 p-2.5 text-blue-600">
                    <i data-lucide="${icon}" class="w-5 h-5"></i>
                </div>

                <div class="min-w-0 flex-1">
                    <div class="text-sm font-semibold text-slate-800">
                        ${title}
                    </div>

                    <div class="text-sm text-slate-500 mt-1">
                        ${subtitle}
                    </div>
                </div>

                ${count}
                ${time}
            </div>
        `;
    }).join("");

    if (window.lucide) {
        lucide.createIcons();
    }
}


// =========================================================
// 6. HIỂN THỊ THÔNG TIN TỔNG QUAN
// =========================================================

function renderOverview(data) {
    if (!data || typeof data !== "object") return;

    Object.entries(data).forEach(([key, value]) => {
        if (
            Object.hasOwn(dashboardSlots, key) &&
            value !== undefined &&
            value !== null
        ) {
            setSlot(key, value);
        }
    });
}


// =========================================================
// 7. HIỂN THỊ DASHBOARD MẶC ĐỊNH
// =========================================================

function renderDashboard() {
    Object.entries(dashboardSlots).forEach(([key, value]) => {
        setSlot(key, value);
    });

    renderList("taskList", [], "task");
    renderList("activityList", [], "activity");
}


// =========================================================
// 8. HÀM GỌI API BẰNG JWT
// =========================================================


async function fetchAPI(url, options = {}) {
    const token = sessionStorage.getItem("qltn_access_token");

    // Kiểm tra token trước khi gọi API
    if (!token) {
        console.error("Không tìm thấy JWT trong sessionStorage");
        window.location.replace("/");
        throw new Error("Bạn chưa đăng nhập");
    }

    const headers = new Headers(options.headers || {});

    headers.set("Accept", "application/json");
    headers.set("Authorization", `Bearer ${token}`);

    const response = await fetch(url, {
        ...options,
        credentials: "omit",
        headers
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(
            `API trả về dữ liệu không hợp lệ: HTTP ${response.status}`
        );
    }

    if (response.status === 401) {
        sessionStorage.removeItem("qltn_access_token");
        sessionStorage.removeItem("qltn_user");

        window.location.replace("/");

        throw new Error("Token hết hạn hoặc không hợp lệ");
    }

    if (response.status === 403) {
        throw new Error("Bạn không có quyền truy cập chức năng này");
    }

    if (!response.ok || result.success === false) {
        throw new Error(result.message || `HTTP ${response.status}`);
    }

    return result.data ?? result;
}

// =========================================================
// 9. LẤY DỮ LIỆU DASHBOARD TỪ BACKEND
// =========================================================

async function loadDashboardData() {
    // Hiển thị dữ liệu mặc định trước
    renderDashboard();

    const apiList = [
        {
            name: "overview",
            url: "/api/admin/home/overview",
            render: data => renderOverview(data)
        },
        {
            name: "pending-tasks",
            url: "/api/admin/home/pending-tasks?limit=5",
            render: data => renderList(
                "taskList",
                data,
                "task"
            )
        },
        {
            name: "recent-activities",
            url: "/api/admin/home/recent-activities?limit=5",
            render: data => renderList(
                "activityList",
                data,
                "activity"
            )
        }
    ];

    await Promise.allSettled(
        apiList.map(async api => {
            try {
                const data = await fetchAPI(api.url);

                api.render(data);

            } catch (error) {
                console.error(
                    `API ${api.name} lỗi:`,
                    error.message
                );
            }
        })
    );
}


// =========================================================
// 10. KHỞI CHẠY
// =========================================================

window.addEventListener("pageshow", event => {
    if (event.persisted) {
        window.location.reload();
    }
});

loadDashboardData();
