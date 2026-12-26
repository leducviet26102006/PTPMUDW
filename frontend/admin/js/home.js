
document.addEventListener("DOMContentLoaded", () => {
    initDashboard();
});

// =====================================================
// 1. CONFIG & STATE
// =====================================================

const quickActions = document.getElementById("quickActions");

const historyModal = document.getElementById("historyModal");
const historyModalTitle = document.getElementById("historyModalTitle");
const historyModalList = document.getElementById("historyModalList");
const historyLoading = document.getElementById("historyLoading");
const historyEnd = document.getElementById("historyEnd");
const closeHistoryModal = document.getElementById("closeHistoryModal");

const PAGE_SIZE = 15;

const actionRoutes = {
    "add-resident": "../pages/resident.html#addResidentBtn",
    "add-company": "../pages/company.html#addCompanyBtn",
};

const historyAPI = {
    tasks: "/api/admin/home/pending-tasks",
    activities: "/api/admin/home/recent-activities"
};

const historyState = {
    type: "",
    currentPage: 1,
    isLoading: false,
    hasMore: true,
    controller: null,
    requestId: 0
};

// =====================================================
// 2. DỮ LIỆU DASHBOARD MẶC ĐỊNH
// =====================================================

const dashboardSlots = {
    totalResidents: "0",
    residentTrend: "Chưa có dữ liệu",

    occupiedApartments: "0",
    occupancyRate: "Chưa có dữ liệu",

    activeContracts: "0",

    pendingRequests: "0",
    requestStatusSummary: "Chưa có dữ liệu",

    floorCount: "10",
    apartmentCount: "40",
    companyCount: "10",
    staffCount: "0",

    adminNameGreeting: "Admin",
    adminRole: "Quản trị viên"
};

// =====================================================
// 3. HELPERS
// =====================================================

function $(id) {
    return document.getElementById(id);
}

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

function sanitizeIconName(iconName, fallback = "activity") {
    const cleaned = String(iconName ?? "")
        .trim()
        .toLowerCase();

    return /^[a-z0-9-]+$/.test(cleaned)
        ? cleaned
        : fallback;
}

function createIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function getStatusClass(status) {
    const value = String(status ?? "").toLowerCase();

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

function renderCountBadge(count) {
    if (count == null || count === "") return "";

    return `
        <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold
            ${getStatusClass(count)}">
            ${escapeHTML(count)}
        </span>
    `;
}

// =====================================================
// 4. HIGHLIGHT BUTTON
// =====================================================

function bindQuickActions() {
    quickActions?.addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const targetUrl = actionRoutes[button.dataset.action];

        if (targetUrl) {
            window.location.href = targetUrl;
        }
    });
}

// =====================================================
// 5. CẬP NHẬT DỮ LIỆU VÀO HTML
// =====================================================

function setSlot(key, value) {
    const elements = document.querySelectorAll(
        `[data-bind="${CSS.escape(key)}"]`
    );

    const textValue = value == null ? "" : String(value);

    elements.forEach(element => {
        if (key === "occupancyRate") {
            element.textContent = `Tỷ lệ lấp đầy ${textValue}%`;
        }
        else if (key === "requestStatusSummary") {
            element.textContent = `Tổng yêu cầu sửa chữa: ${textValue}`;
        }
        else if (key === "residentTrend") {
            const trend = Number(value);

            if (!Number.isNaN(trend) && value !== "") {
                if (trend > 0) {
                    element.textContent =
                        `Tăng ${trend} so với tháng trước`;
                }
                else if (trend < 0) {
                    element.textContent =
                        `Giảm ${Math.abs(trend)} so với tháng trước`;
                }
                else {
                    element.textContent =
                        "Không thay đổi so với tháng trước";
                }
            }
            else {
                element.textContent = textValue;
            }
        }
        else {
            element.textContent = textValue;
        }
    });
}

// =====================================================
// 6. HIỂN THỊ DANH SÁCH DASHBOARD
// =====================================================

function renderList(containerId, items, type) {
    const container = $(containerId);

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

    createIcons();
}

// =====================================================
// 7. HIỂN THỊ THÔNG TIN TỔNG QUAN
// =====================================================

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

// =====================================================
// 8. HIỂN THỊ DASHBOARD MẶC ĐỊNH
// =====================================================

function renderDashboard() {
    Object.entries(dashboardSlots).forEach(([key, value]) => {
        setSlot(key, value);
    });

    renderList("taskList", [], "task");
    renderList("activityList", [], "activity");
}

// =====================================================
// 9. CHUẨN HÓA DỮ LIỆU API
// =====================================================

function extractData(response) {
    return response?.data ?? response;
}

function extractItems(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (Array.isArray(data?.items)) {
        return data.items;
    }

    if (Array.isArray(data?.data)) {
        return data.data;
    }

    return [];
}

// =====================================================
// 10. LOAD DASHBOARD
// =====================================================

async function loadDashboardData() {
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
                extractItems(data),
                "task"
            )
        },
        {
            name: "recent-activities",
            url: "/api/admin/home/recent-activities?limit=5",
            render: data => renderList(
                "activityList",
                extractItems(data),
                "activity"
            )
        }
    ];

    await Promise.allSettled(
        apiList.map(async api => {
            try {
                const response = await apiRequest(api.url);

                console.log(`API ${api.name}:`, response);

                const data = extractData(response);

                console.log(
                    `Dữ liệu ${api.name} sau chuẩn hóa:`,
                    data
                );

                api.render(data);

            } catch (error) {
                console.error(`API ${api.name} lỗi:`, error);
            }
        })
    );
}

// =====================================================
// 11. MỞ POPUP LỊCH SỬ
// =====================================================

async function openHistoryModal(type) {
    if (!historyModal || !historyModalList) return;
    if (!historyAPI[type]) return;

    // Hủy request cũ
    if (historyState.controller) {
        historyState.controller.abort();
    }

    historyState.requestId++;

    historyState.type = type;
    historyState.currentPage = 1;
    historyState.isLoading = false;
    historyState.hasMore = true;
    historyState.controller = null;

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

// =====================================================
// 12. LOAD DỮ LIỆU POPUP
// =====================================================

async function loadHistory() {
    if (
        historyState.isLoading ||
        !historyState.hasMore ||
        !historyState.type
    ) {
        return;
    }

    historyState.isLoading = true;

    const requestId = historyState.requestId;
    const type = historyState.type;
    const page = historyState.currentPage;

    const controller = new AbortController();

    historyState.controller = controller;

    historyLoading?.classList.remove("hidden");

    try {
        const url =
            `${historyAPI[type]}?page=${page}&limit=${PAGE_SIZE}`;

        const response = await apiRequest(url, {
            signal: controller.signal
        });

        if (requestId !== historyState.requestId) return;

        const data = extractData(response);
        const items = extractItems(data);

        console.log(`Dữ liệu popup (${type}):`, response);

        if (items.length === 0 && page === 1) {
            historyModalList.innerHTML = `
                <div class="p-6 text-center text-slate-400">
                    Không có dữ liệu.
                </div>
            `;
        }
        else if (items.length > 0) {
            renderHistoryItems(items);
            historyState.currentPage++;
        }

        if (typeof data?.hasMore === "boolean") {
            historyState.hasMore = data.hasMore;
        }
        else if (typeof response?.hasMore === "boolean") {
            historyState.hasMore = response.hasMore;
        }
        else {
            historyState.hasMore = items.length === PAGE_SIZE;
        }

        if (!historyState.hasMore) {
            historyEnd?.classList.remove("hidden");
        }

    } catch (error) {
        if (error.name !== "AbortError") {
            console.error("Lỗi tải lịch sử:", error);

            if (requestId === historyState.requestId) {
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
        if (requestId === historyState.requestId) {
            historyState.isLoading = false;
            historyState.controller = null;

            historyLoading?.classList.add("hidden");
        }
    }
}

// =====================================================
// 13. RENDER DỮ LIỆU POPUP
// =====================================================

function renderHistoryItems(items) {
    if (!historyModalList) return;

    const html = items.map(item => {
        const icon = sanitizeIconName(item.icon);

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

    createIcons();
}

// =====================================================
// 14. ĐÓNG POPUP
// =====================================================

function closeHistory() {
    if (!historyModal) return;

    historyState.requestId++;

    if (historyState.controller) {
        historyState.controller.abort();
    }

    historyState.controller = null;
    historyState.isLoading = false;
    historyState.type = "";

    historyModal.classList.add("hidden");
}

// =====================================================
// 15. SỰ KIỆN POPUP
// =====================================================

function bindHistoryEvents() {
    closeHistoryModal?.addEventListener("click", closeHistory);

    historyModal?.addEventListener("click", event => {
        if (event.target === historyModal) {
            closeHistory();
        }
    });

    historyModalList?.addEventListener("scroll", () => {
        const {
            scrollTop,
            scrollHeight,
            clientHeight
        } = historyModalList;

        if (scrollTop + clientHeight >= scrollHeight - 100) {
            loadHistory();
        }
    });

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape" &&
            historyModal &&
            !historyModal.classList.contains("hidden")
        ) {
            closeHistory();
        }
    });

    document.addEventListener("click", event => {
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
}

// =====================================================
// 16. KHỞI TẠO TRANG
// =====================================================

async function initDashboard() {
    bindQuickActions();
    bindHistoryEvents();

    createIcons();

    await loadDashboardData();
}

// =====================================================
// 17. XỬ LÝ BACK/FORWARD CACHE
// =====================================================

window.addEventListener("pageshow", event => {
    if (event.persisted) {
        window.location.reload();
    }
});
