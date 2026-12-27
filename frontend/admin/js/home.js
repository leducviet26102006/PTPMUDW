
(() => {
    "use strict";

    // =====================================================
    // HOME DASHBOARD - QLTN
    // =====================================================

    document.addEventListener("DOMContentLoaded", initDashboard);

    // =====================================================
    // 1. CONFIG & STATE
    // =====================================================

    const PAGE_SIZE = 15;
    const DASHBOARD_LIMIT = 5;

    const API = {
        overview: "/api/admin/home/overview",
        tasks: "/api/admin/home/pending-tasks",
        activities: "/api/admin/home/recent-activities"
    };

    const historyAPI = {
        tasks: API.tasks,
        activities: API.activities
    };

    const actionRoutes = {
        "add-resident": "../pages/resident.html#addResidentBtn",
        "add-company": "../pages/company.html#addCompanyBtn"
    };

    const historyState = {
        type: "",
        currentPage: 1,
        isLoading: false,
        hasMore: true,
        requestId: 0
    };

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

    const quickActions = document.getElementById("quickActions");

    const historyModal = document.getElementById("historyModal");
    const historyModalTitle = document.getElementById("historyModalTitle");
    const historyModalList = document.getElementById("historyModalList");
    const historyLoading = document.getElementById("historyLoading");
    const historyEnd = document.getElementById("historyEnd");
    const closeHistoryModal = document.getElementById("closeHistoryModal");

    let dashboardInitialized = false;

    // =====================================================
    // 2. HELPERS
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
        if (count == null || count === "") {
            return "";
        }

        return `
            <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold
                ${getStatusClass(count)}">
                ${escapeHTML(count)}
            </span>
        `;
    }

    function checkApiRequest() {
        if (typeof apiRequest !== "function") {
            console.error(
                "[HOME] Không tìm thấy apiRequest()."
            );

            return false;
        }

        return true;
    }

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

    function extractHasMore(response, data, items) {
        if (typeof response?.hasMore === "boolean") {
            return response.hasMore;
        }

        if (typeof data?.hasMore === "boolean") {
            return data.hasMore;
        }

        if (typeof response?.pagination?.hasMore === "boolean") {
            return response.pagination.hasMore;
        }

        return items.length === PAGE_SIZE;
    }

    // =====================================================
    // 3. CẤU HÌNH CHIỀU CAO VÀ SCROLL
    // =====================================================

    function setupListScroll(container) {
        if (!container) return;

        container.style.maxHeight = "none";
        container.style.overflowY = "visible";

        // Mỗi danh sách cao bằng 5 thẻ.
        // Dùng chiều cao của thẻ thực tế để tính chính xác.
        requestAnimationFrame(() => {
            const firstCard = container.firstElementChild;

            if (!firstCard) return;

            const cardHeight = firstCard.getBoundingClientRect().height;

            if (!cardHeight) return;

            const styles = window.getComputedStyle(container);

            const gap = parseFloat(styles.rowGap) ||
                parseFloat(styles.gap) || 0;

            const maxHeight =
                cardHeight * DASHBOARD_LIMIT +
                gap * (DASHBOARD_LIMIT - 1);

            container.style.maxHeight = `${maxHeight}px`;
            container.style.overflowY = "auto";
            container.style.overflowX = "hidden";

            container.style.scrollBehavior = "smooth";
            container.style.scrollbarWidth = "thin";
        });
    }

   
    // =====================================================
    // 4. ĐIỀU HƯỚNG THẺ DASHBOARD
    // =====================================================

    const dashboardRoutes = {
        maintenance: "../pages/repairRequest.html",
        service: "../pages/service.html",
        invoice: "../pages/finance.html",
        payment: "../pages/finance.html",
        contract: "../pages/contract.html",
        announcement: "../pages/notifications.html"
    };

    function getItemUrl(item, type) {
        if (!item || typeof item !== "object") {
            return null;
        }

        // Ưu tiên URL trực tiếp từ API nếu có.
        const directUrl =
            item.url ||
            item.link ||
            item.route ||
            item.path;

        if (typeof directUrl === "string" && directUrl.trim()) {
            return directUrl.trim();
        }

        // Xác định loại nghiệp vụ.
        const itemType = String(
            item.type ||
            item.targetType ||
            item.entityType ||
            ""
        ).trim().toLowerCase();

        // Lấy ID bản ghi.
        const id = item.id || item.targetId || item.referenceId;

        if (!id) {
            console.warn("[HOME] Bản ghi không có ID:", item);
            return null;
        }

        // Tìm trang HTML tương ứng.
        const route = dashboardRoutes[itemType];

        if (!route) {
            console.warn(
                "[HOME] Không tìm thấy trang cho type:",
                itemType,
                item
            );

            return null;
        }

        // Đính kèm ID và loại nghiệp vụ.
        const params = new URLSearchParams({
            id: String(id),
            type: itemType
        });

        return `${route}?${params.toString()}`;
    }

    function navigateToItem(item, type) {
        const url = getItemUrl(item, type);

        if (!url) {
            console.error(
                "[HOME] Không thể điều hướng đến bản ghi:",
                item
            );

            return;
        }

        console.log("[HOME] Điều hướng:", url);

        window.location.href = url;
    }

    // =====================================================
    // 5. QUICK ACTIONS
    // =====================================================

    function bindQuickActions() {
        if (!quickActions) return;

        quickActions.addEventListener("click", event => {
            const button = event.target.closest(
                "button[data-action]"
            );

            if (!button) return;

            const targetUrl = actionRoutes[button.dataset.action];

            if (targetUrl) {
                window.location.href = targetUrl;
            }
        });
    }

    // =====================================================
    // 6. CẬP NHẬT OVERVIEW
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
                element.textContent =
                    `Tổng yêu cầu sửa chữa: ${textValue}`;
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
                } else {
                    element.textContent = textValue;
                }
            }

            else {
                element.textContent = textValue;
            }
        });
    }

    function renderOverview(data) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            console.warn("[HOME] Overview không hợp lệ:", data);
            return;
        }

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
    // 7. RENDER DANH SÁCH DASHBOARD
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

            container.style.maxHeight = "";
            container.style.overflowY = "";

            return;
        }

        const fallbackIcon = type === "task"
            ? "alert-circle"
            : "activity";

        container.innerHTML = items.map((item, index) => {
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
                <div
                    class="dashboard-item flex items-center gap-3 p-4
                           rounded-xl border border-transparent
                           hover:border-blue-200 hover:bg-blue-50
                           dark:hover:bg-white/5
                           transition-all duration-200
                           cursor-pointer group"
                    data-list-type="${type}"
                    data-item-index="${index}"
                    tabindex="0"
                    role="link"
                    aria-label="${title}"
                >

                    <div class="rounded-xl bg-slate-100 p-2.5
                                text-blue-600 shrink-0
                                group-hover:bg-blue-100
                                transition-colors">

                        <i data-lucide="${icon}" class="w-5 h-5"></i>

                    </div>

                    <div class="min-w-0 flex-1">

                        <div class="text-sm font-semibold text-slate-800
                                    dark:text-slate-100 truncate">
                            ${title}
                        </div>

                        <div class="text-sm text-slate-500 mt-1 truncate">
                            ${subtitle}
                        </div>

                    </div>

                    ${count}
                    ${time}

                    <i data-lucide="chevron-right"
                       class="w-4 h-4 text-slate-300
                              group-hover:text-blue-500
                              shrink-0 transition-colors"></i>

                </div>
            `;
        }).join("");

        // Lưu dữ liệu gốc để phục vụ điều hướng.
        container._dashboardItems = items;
        container._dashboardType = type;

        setupListScroll(container);

        createIcons();
    }

    // =====================================================
    // 8. SỰ KIỆN CLICK VÀO TỪNG THẺ
    // =====================================================

    function bindDashboardListEvents() {
        ["taskList", "activityList"].forEach(containerId => {
            const container = $(containerId);

            if (!container || container.dataset.bound === "true") {
                return;
            }

            container.dataset.bound = "true";

            function handleCardInteraction(event) {
                const card = event.target.closest(
                    ".dashboard-item[data-item-index]"
                );

                if (!card || !container.contains(card)) {
                    return;
                }

                const index = Number(card.dataset.itemIndex);

                const items = container._dashboardItems || [];

                const item = items[index];

                if (!item) return;

                navigateToItem(
                    item,
                    container._dashboardType
                );
            }

            container.addEventListener("click", handleCardInteraction);

            container.addEventListener("keydown", event => {
                if (
                    event.key === "Enter" ||
                    event.key === " "
                ) {
                    const card = event.target.closest(
                        ".dashboard-item"
                    );

                    if (!card) return;

                    event.preventDefault();

                    handleCardInteraction(event);
                }
            });
        });
    }

    // =====================================================
    // 9. DASHBOARD MẶC ĐỊNH
    // =====================================================

    function renderDashboard() {
        Object.entries(dashboardSlots).forEach(([key, value]) => {
            setSlot(key, value);
        });

        renderList("taskList", [], "task");
        renderList("activityList", [], "activity");
    }

    // =====================================================
    // 10. LOAD DASHBOARD DATA
    // =====================================================

    async function loadDashboardData() {
        if (!checkApiRequest()) return;

        console.log("[HOME] Bắt đầu tải Dashboard...");

        const apiList = [
            {
                name: "overview",
                url: API.overview,

                render: data => {
                    renderOverview(data);
                }
            },

            {
                name: "pending-tasks",
                url: `${API.tasks}?limit=${DASHBOARD_LIMIT}`,

                render: data => {
                    renderList(
                        "taskList",
                        extractItems(data),
                        "task"
                    );
                }
            },

            {
                name: "recent-activities",
                url: `${API.activities}?limit=${DASHBOARD_LIMIT}`,

                render: data => {
                    renderList(
                        "activityList",
                        extractItems(data),
                        "activity"
                    );
                }
            }
        ];

        const results = await Promise.allSettled(
            apiList.map(async api => {
                try {
                    const response = await apiRequest(api.url);

                    const data = extractData(response);

                    console.log(
                        `[HOME] ${api.name}:`,
                        response
                    );

                    api.render(data);

                    return {
                        name: api.name,
                        success: true
                    };

                } catch (error) {
                    console.error(
                        `[HOME] API ${api.name} lỗi:`,
                        error
                    );

                    return {
                        name: api.name,
                        success: false,
                        error
                    };
                }
            })
        );

        console.log("[HOME] Hoàn tất Dashboard:", results);
    }

    // =====================================================
    // 11. MỞ POPUP LỊCH SỬ
    // =====================================================

    async function openHistoryModal(type) {
        if (!historyModal || !historyModalList) return;

        if (!historyAPI[type]) return;

        historyState.requestId++;

        historyState.type = type;
        historyState.currentPage = 1;
        historyState.isLoading = false;
        historyState.hasMore = true;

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
    // 12. LOAD POPUP LỊCH SỬ
    // =====================================================

    async function loadHistory() {
        if (!checkApiRequest()) return;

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

        historyLoading?.classList.remove("hidden");

        try {
            const url =
                `${historyAPI[type]}?page=${page}&limit=${PAGE_SIZE}`;

            const response = await apiRequest(url);

            if (requestId !== historyState.requestId) {
                return;
            }

            const data = extractData(response);
            const items = extractItems(data);

            console.log(
                `[HOME] Popup ${type}:`,
                response
            );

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

            historyState.hasMore = extractHasMore(
                response,
                data,
                items
            );

            if (!historyState.hasMore) {
                historyEnd?.classList.remove("hidden");
            }

        } catch (error) {
            if (requestId !== historyState.requestId) {
                return;
            }

            console.error("[HOME] Lỗi tải lịch sử:", error);

            historyModalList.insertAdjacentHTML(
                "beforeend",
                `
                    <div class="p-4 text-center text-red-500">
                        Không thể tải dữ liệu.
                    </div>
                `
            );

        } finally {
            if (requestId === historyState.requestId) {
                historyState.isLoading = false;

                historyLoading?.classList.add("hidden");
            }
        }
    }

    // =====================================================
    // 13. RENDER POPUP LỊCH SỬ
    // =====================================================

    function renderHistoryItems(items) {
        if (!historyModalList) return;

        const html = items.map(item => {
            const icon = sanitizeIconName(item.icon);

            return `
                <div class="flex items-center gap-4 px-5 py-4
                            hover:bg-slate-100/70
                            dark:hover:bg-white/5
                            transition-colors">

                    <div class="w-12 h-12 shrink-0 rounded-xl
                                bg-slate-100 dark:bg-slate-950
                                flex items-center justify-center
                                text-blue-500">

                        <i data-lucide="${icon}" class="w-6 h-6"></i>

                    </div>

                    <div class="flex-1 min-w-0">

                        <p class="font-semibold text-sm
                                  text-slate-800 dark:text-slate-100">
                            ${escapeHTML(item.title)}
                        </p>

                        <p class="text-sm text-slate-500
                                  dark:text-slate-400 mt-1">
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

        historyState.isLoading = false;
        historyState.type = "";
        historyState.hasMore = false;

        historyModal.classList.add("hidden");

        historyLoading?.classList.add("hidden");
        historyEnd?.classList.add("hidden");
    }

    // =====================================================
    // 15. SỰ KIỆN POPUP
    // =====================================================

    function bindHistoryEvents() {
        closeHistoryModal?.addEventListener(
            "click",
            closeHistory
        );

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

            if (
                scrollTop + clientHeight >= scrollHeight - 100
            ) {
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

            else if (action === "view-activity") {
                openHistoryModal("activities");
            }
        });
    }

    // =====================================================
    // 16. KHỞI TẠO DASHBOARD
    // =====================================================

    async function initDashboard() {
        if (dashboardInitialized) return;

        dashboardInitialized = true;

        console.log("[HOME] Khởi tạo Dashboard...");

        bindQuickActions();
        bindHistoryEvents();
        bindDashboardListEvents();

        createIcons();

        renderDashboard();

        await loadDashboardData();

        console.log("[HOME] Dashboard đã khởi tạo.");
    }

    // =====================================================
    // 17. BACK / FORWARD CACHE
    // =====================================================

    window.addEventListener("pageshow", event => {
        if (event.persisted) {
            loadDashboardData();
        }
    });

    // =====================================================
    // 18. RESPONSIVE SCROLL
    // =====================================================

    let resizeTimer;

    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(() => {
            setupListScroll($("taskList"));
            setupListScroll($("activityList"));
        }, 150);
    });

})();
