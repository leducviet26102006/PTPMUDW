

document.addEventListener("DOMContentLoaded", () => {
    RepairRequest.init();
});

const RepairRequest = (() => {

    // =====================================================
    // 1. CONFIG
    // =====================================================

    const API = {
        queue: "/api/admin/repair-requests/queue",

        detail: id =>
            `/api/admin/repair-requests/${encodeURIComponent(id)}`,

        assignments:
            "/api/admin/repair-requests/repair-assignments",

        // API mới: thống kê tổng thể và số yêu cầu trong ngày.
        statistics:
            "/api/admin/repair-requests/statistics",

        // API mới: lịch sử hoạt động đã lưu trong Database.
        activityLogs:
            "/api/admin/repair-requests/activity-logs?limit=10"
    };

    const CONFIG = {
        MAX_ACTIVITIES: 10,
        ANIMATION_DURATION: 650,
        TECHNICIAN_INTERVAL: 4000
    };

    const PRIORITY = {
        KHAN_CAP: {
            label: "KHẨN CẤP",
            color: "#ef4444"
        },

        CAO: {
            label: "CAO",
            color: "#f59e0b"
        },

        BINH_THUONG: {
            label: "THƯỜNG",
            color: "#3b82f6"
        },

        THAP: {
            label: "THẤP",
            color: "#94a3b8"
        }
    };

    const REQUEST_STATUS = {
        CHO_TIEP_NHAN: "Chờ tiếp nhận",
        DANG_XU_LY: "Đang xử lý",
        HOAN_THANH: "Hoàn thành",
        TU_CHOI: "Đã từ chối"
    };

    const ASSIGNMENT_STATUS = {
        CHO_XAC_NHAN: "Chờ xác nhận",
        CHO_TIEP_NHAN: "Chờ xác nhận",
        PENDING: "Chờ xác nhận",

        DA_TIEP_NHAN: "Đã tiếp nhận",
        DA_XAC_NHAN: "Đã xác nhận",
        ACCEPTED: "Đã tiếp nhận",

        DANG_XU_LY: "Đang xử lý",
        IN_PROGRESS: "Đang xử lý",

        HOAN_THANH: "Hoàn thành",
        COMPLETED: "Hoàn thành",

        TU_CHOI: "Đã từ chối",
        REJECTED: "Đã từ chối",

        HET_HAN: "Đã hết hạn",
        EXPIRED: "Đã hết hạn",

        DA_THU_HOI: "Đã thu hồi"
    };

    // =====================================================
    // 2. STATE
    // =====================================================

    let initialized = false;
    let socket = null;

    let queueData = [];
    let assignmentData = [];
    let activityData = [];

    let selectedRequest = null;

    let currentTechnicianIndex = 0;
    let technicianTimer = null;

    let queueRequest = null;
    let queueRefreshRunning = false;
    let queueRefreshPending = false;
    let assignmentRequest = null;
    let statisticsRequest = null;
    let activityRequest = null;

    let currentWorkflowId = null;

    // Chống xử lý trùng thông báo Socket.
    const processedRequests = new Set();
    const animatedRequests = new Set();

    // =====================================================
    // 3. DOM
    // =====================================================

    const $ = id => document.getElementById(id);

    const DOM_IDS = [
        "incomingRequestNode",
        "incomingRequestCount",
        "residentSignal",
        "requestNodeStatus",

        "aiCoreNode",
        "aiMainStatus",

        "aiStepAnalysis",
        "aiStepPriority",
        "aiStepQueue",
        "aiStepAssignment",

        "analysisStatus",
        "priorityStatus",
        "queueStatus",
        "assignmentStatus",

        "priorityQueue",
        "queueTotal",

        "analysisTask",
        "analysisTaskStatus",

        "notificationTask",
        "notificationTaskStatus",

        "aiActiveJobs",
        "workflowActiveCount",
        "currentWorkflowId",
        "workflowOverallStatus",

        "activityFeed",

        "assignedStaffNode",
        "staffAvatar",
        "assignedStaffName",
        "assignedStaffDepartment",
        "staffNodeStatus",
        "staffNotificationStatus",
        "staffNotificationText",

        "requestDetailModal",
        "closeDetailModal",
        "closeDetailFooter",

        "detailTitle",
        "detailCode",
        "detailApartment",
        "detailDate",
        "detailDescription",
        "detailResident",
        "detailPhone",

        "waitingRequests",
        "processingRequests",
        "completedRequests",
        "totalRequests",

        "refreshRequestsBtn"
    ];

    const DOM = {};

    function cacheDOM() {
        DOM_IDS.forEach(id => {
            DOM[id] = $(id);
        });
    }

    // =====================================================
    // 4. COMMON UTILITIES
    // =====================================================

    function safeText(value, fallback = "--") {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return fallback;
        }

        return String(value);
    }

    function normalizeStatus(value) {
        return String(value ?? "")
            .trim()
            .toUpperCase();
    }

    function formatDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleString("vi-VN");
    }

    function formatTime(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });
    }

    function showToast(message) {
        if (typeof window.showToast === "function") {
            window.showToast(message);
            return;
        }

        console.log("[TOAST]", message);
    }

    function refreshIcons(container) {
        if (!window.lucide) return;

        window.lucide.createIcons({
            nodes: container ? [container] : undefined
        });
    }

    
    // =====================================================
    // 6. NORMALIZE API RESPONSE
    // =====================================================

    function unwrapData(result) {
        if (!result) return null;

        return result.data ?? result;
    }

    function normalizeArrayResponse(result, keys = []) {
        if (Array.isArray(result)) {
            return result;
        }

        const data = unwrapData(result);

        if (Array.isArray(data)) {
            return data;
        }

        for (const key of keys) {
            if (Array.isArray(data?.[key])) {
                return data[key];
            }

            if (Array.isArray(result?.[key])) {
                return result[key];
            }
        }

        return [];
    }

    function normalizeQueueResponse(result) {
        return normalizeArrayResponse(result, [
            "queue",
            "Queue"
        ]);
    }

    function normalizeAssignmentResponse(result) {
        return normalizeArrayResponse(result, [
            "assignments",
            "Assignments"
        ]);
    }

    function normalizeActivityResponse(result) {
        return normalizeArrayResponse(result, [
            "activities",
            "activityLogs",
            "logs",
            "Activities",
            "ActivityLogs"
        ]);
    }

    // =====================================================
    // 7. REQUEST INFORMATION
    // =====================================================

    function getRequestId(item) {
        return String(
            item?.MaYeuCau ??
            item?.maYeuCau ??
            item?.id ??
            ""
        );
    }

    function getRequestCode(item) {
        return safeText(
            item?.MaSo ??
            item?.maSo ??
            item?.MaYeuCau ??
            item?.maYeuCau ??
            item?.id,
            "N/A"
        );
    }

    function getRequestPriority(item) {
        return normalizeStatus(
            item?.MucDoUuTien ??
            item?.mucDoUuTien ??
            item?.MucDoUuTienAI ??
            item?.mucDoUuTienAI ??
            "THAP"
        );
    }

    function getRequestStatus(item) {
        return normalizeStatus(
            item?.TrangThai ??
            item?.trangThai
        );
    }

    function getPriorityColor(item) {
        const status = getRequestStatus(item);

        if (
            status === "DA_TIEP_NHAN" ||
            status === "DANG_XU_LY"
        ) {
            return "#22c55e";
        }

        const priority = getRequestPriority(item);

        return PRIORITY[priority]?.color || "#94a3b8";
    }

    // =====================================================
    // 8. ASSIGNMENT INFORMATION
    // =====================================================

    function getAssignmentStatus(item) {
        return normalizeStatus(
            item?.TrangThaiPhanCong ??
            item?.trangThaiPhanCong ??
            item?.TrangThaiXacNhan ??
            item?.trangThaiXacNhan ??
            item?.TrangThai ??
            item?.trangThai
        );
    }

    function getTechnicianName(item) {
        return safeText(
            item?.TenKyThuat ??
            item?.tenKyThuat ??
            item?.HoTenKyThuat ??
            item?.hoTenKyThuat ??
            item?.TenNhanVien ??
            item?.tenNhanVien ??
            item?.TenKyThuatVien ??
            item?.tenKyThuatVien,
            "Chưa có tên"
        );
    }

    function getTechnicianCode(item) {
        return safeText(
            item?.MaKyThuat ??
            item?.maKyThuat ??
            item?.MaKyThuatVien ??
            item?.maKyThuatVien,
            ""
        );
    }

    function getAssignmentRequestId(item) {
        return String(
            item?.MaYeuCau ??
            item?.maYeuCau ??
            item?.requestId ??
            ""
        );
    }

    function getAssignmentStatusLabel(item) {
        const status = getAssignmentStatus(item);

        return (
            ASSIGNMENT_STATUS[status] ||
            (status ? status : "Được đề xuất")
        );
    }

    // =====================================================
    // 9. AI PROCESS STEPS
    // =====================================================

    function setStep(stepId, statusId, state, message) {
        const step = $(stepId);
        const status = $(statusId);

        if (step) {
            step.className =
                `ai-process-step ${state || ""}`.trim();
        }

        if (status) {
            status.textContent = message;
        }
    }

    function resetSteps() {
        const steps = [
            ["aiStepAnalysis", "analysisStatus"],
            ["aiStepPriority", "priorityStatus"],
            ["aiStepQueue", "queueStatus"],
            ["aiStepAssignment", "assignmentStatus"]
        ];

        steps.forEach(([step, status]) => {
            setStep(
                step,
                status,
                "",
                "Chờ xử lý"
            );
        });
    }

    function updateAIStatus(message, active = false) {
        if (DOM.aiMainStatus) {
            DOM.aiMainStatus.textContent = message;
        }

        DOM.aiCoreNode?.classList.toggle(
            "processing",
            active
        );

        if (DOM.aiActiveJobs) {
            DOM.aiActiveJobs.textContent =
                active ? "Đang xử lý" : "0 tác vụ hoạt động";
        }

        if (DOM.workflowActiveCount) {
            DOM.workflowActiveCount.textContent =
                active ? "1" : "0";
        }

        if (DOM.workflowOverallStatus) {
            DOM.workflowOverallStatus.textContent =
                active ? "Processing" : "Standby";
        }
    }

    // =====================================================
    // 10. FLYING REQUEST ANIMATION
    // =====================================================

    function createFlyingChip() {
        const chip = document.createElement("div");

        chip.className = "flying-request";

        Object.assign(chip.style, {
            position: "fixed",
            zIndex: "100000",
            width: "42px",
            height: "42px",
            display: "grid",
            placeItems: "center",
            borderRadius: "13px",
            border: "1px solid var(--primary-border, #60a5fa)",
            color: "var(--primary-color, #2563eb)",
            background: "var(--bg-card, #ffffff)",
            boxShadow: "0 8px 28px rgba(15,23,42,.22)",
            pointerEvents: "none",
            animation: "none",
            margin: "0"
        });

        const icon = document.createElement("i");

        icon.setAttribute("data-lucide", "wrench");
        icon.style.width = "20px";
        icon.style.height = "20px";

        chip.appendChild(icon);
        document.body.appendChild(chip);

        refreshIcons(chip);

        return chip;
    }

    function animateBetweenElements(
        source,
        target,
        duration = 850
    ) {
        return new Promise(resolve => {
            if (
                !source ||
                !target ||
                !source.isConnected ||
                !target.isConnected
            ) {
                resolve(false);
                return;
            }

            const sourceRect = source.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();

            if (
                !sourceRect.width ||
                !sourceRect.height ||
                !targetRect.width ||
                !targetRect.height
            ) {
                resolve(false);
                return;
            }

            const startX = sourceRect.left + sourceRect.width / 2;
            const startY = sourceRect.top + sourceRect.height / 2;

            const endX = targetRect.left + targetRect.width / 2;
            const endY = targetRect.top + targetRect.height / 2;

            const chip = createFlyingChip();

            chip.style.left = `${startX - 21}px`;
            chip.style.top = `${startY - 21}px`;

            const animation = chip.animate([
                {
                    transform: "translate(0, 0) scale(.55) rotate(-12deg)",
                    opacity: 0
                },
                {
                    transform: "translate(0, 0) scale(1.05) rotate(0)",
                    opacity: 1,
                    offset: .16
                },
                {
                    transform:
                        `translate(${endX - startX}px, ${endY - startY}px) scale(.72) rotate(10deg)`,
                    opacity: 0.95
                }
            ], {
                duration,
                easing: "cubic-bezier(.22,.8,.25,1)",
                fill: "forwards"
            });

            animation.onfinish = () => {
                chip.remove();
                resolve(true);
            };

            animation.oncancel = () => {
                chip.remove();
                resolve(false);
            };
        });
    }

    async function flyToastToResident(toastElement) {
        const target = DOM.incomingRequestNode;

        const moved = await animateBetweenElements(
            toastElement,
            target,
            900
        );

        if (!moved || !target) return;

        target.classList.add("signal-active");
        DOM.residentSignal?.classList.add("receiving");

        if (DOM.residentSignal) {
            DOM.residentSignal.textContent =
                "Đã nhận thông báo từ Toast";
        }

        if (DOM.requestNodeStatus) {
            DOM.requestNodeStatus.textContent = "Received";
        }

        await new Promise(resolve => setTimeout(resolve, 350));

        target.classList.remove("signal-active");
        DOM.residentSignal?.classList.remove("receiving");

        await flyRequestToAI();
    }

    function flyRequestToAI() {
        const source = DOM.incomingRequestNode;
        const target = DOM.aiCoreNode;

        if (!source || !target) {
            return Promise.resolve(false);
        }

        source.classList.add("signal-active");
        DOM.residentSignal?.classList.add("receiving");

        if (DOM.residentSignal) {
            DOM.residentSignal.textContent =
                "Đang chuyển yêu cầu đến AI";
        }

        if (DOM.requestNodeStatus) {
            DOM.requestNodeStatus.textContent = "Sending";
        }

        return animateBetweenElements(
            source,
            target,
            950
        ).then(moved => {
            setTimeout(() => {
                source.classList.remove("signal-active");
                DOM.residentSignal?.classList.remove("receiving");

                if (DOM.requestNodeStatus) {
                    DOM.requestNodeStatus.textContent = "Listening";
                }

                if (DOM.residentSignal) {
                    DOM.residentSignal.textContent =
                        "Đang chờ tín hiệu mới";
                }
            }, 250);

            return moved;
        });
    }

    // =====================================================
    // 11. DAILY REQUEST COUNT
    // =====================================================

    function updateTodayRequestCount(stats) {
        if (!DOM.incomingRequestCount || !stats) return;

        const todayCount =
            stats.todayNewRequests ??
            stats.todayRequests ??
            stats.newRequestsToday ??
            stats.requestsToday ??
            stats.YeuCauHomNay ??
            stats.SoYeuCauHomNay ??
            stats.soYeuCauHomNay;

        if (todayCount === undefined || todayCount === null) {
            return;
        }

        DOM.incomingRequestCount.textContent = todayCount;
    }

    // =====================================================
    // 12. REQUEST EVENT
    // =====================================================

    function handleNewRequest(payload) {
        const requestId =
            payload?.MaYeuCau ??
            payload?.maYeuCau ??
            payload?.data?.MaYeuCau ??
            payload?.data?.maYeuCau ??
            payload?.id ??
            "";

        const notificationId =
            payload?.MaThongBao ??
            payload?.maThongBao ??
            payload?.notificationId ??
            payload?.id ??
            "";

        const id = String(requestId || notificationId);

        if (!id || processedRequests.has(id)) return;

        processedRequests.add(id);

        if (processedRequests.size > 200) {
            const oldest =
                processedRequests.values().next().value;

            processedRequests.delete(oldest);
        }

        currentWorkflowId = id;

        if (DOM.currentWorkflowId) {
            DOM.currentWorkflowId.textContent = id;
        }

        setStep(
            "aiStepAnalysis",
            "analysisStatus",
            "running",
            "Đang phân tích"
        );

        setStep(
            "aiStepPriority",
            "priorityStatus",
            "running",
            "Đang đánh giá"
        );

        setStep(
            "aiStepQueue",
            "queueStatus",
            "",
            "Chờ Backend"
        );

        setStep(
            "aiStepAssignment",
            "assignmentStatus",
            "",
            "Chờ điều phối"
        );

        updateAIStatus("Đang phân tích yêu cầu", true);

        DOM.analysisTask?.classList.add("active");

        if (DOM.analysisTaskStatus) {
            DOM.analysisTaskStatus.textContent =
                `Backend đang phân tích yêu cầu ${id}`;
        }

        DOM.notificationTask?.classList.remove("active");

        if (DOM.notificationTaskStatus) {
            DOM.notificationTaskStatus.textContent =
                "Đang chờ kết quả điều phối";
        }

        // Không tự tăng bộ đếm ở đây.
        // Bộ đếm phải được tải lại từ Database qua API statistics.

        // Đồng bộ số liệu và nhật ký sau khi Backend lưu sự kiện.
        refreshStatistics();
        refreshActivityLogs();

        console.log("[REQUEST] Yêu cầu mới:", id);
    }

    // =====================================================
    // 13. QUEUE NODE
    // =====================================================

    function createQueueNode(item) {
        const id = getRequestId(item);
        const priority = getRequestPriority(item);
        const status = getRequestStatus(item);

        const color = getPriorityColor(item);

        const node = document.createElement("button");

        node.type = "button";
        node.className = "queue-item";

        node.dataset.id = id;
        node.dataset.status = status;
        node.dataset.priority = priority;

        node.style.setProperty("--node-color", color);
        node.style.borderColor = color;

        node.style.background =
            `color-mix(in srgb, ${color} 12%, var(--bg-secondary))`;

        node.style.color = color;

        const code = document.createElement("span");

        code.className = "queue-item-code";
        code.textContent = getRequestCode(item);

        const priorityLabel = document.createElement("span");

        priorityLabel.className = "queue-priority";
        priorityLabel.textContent =
            PRIORITY[priority]?.label || priority;

        priorityLabel.style.color = color;

        priorityLabel.style.background =
            `color-mix(in srgb, ${color} 12%, var(--bg-card))`;

        const statusLabel = document.createElement("span");

        statusLabel.className = "queue-status";
        statusLabel.textContent =
            REQUEST_STATUS[status] || status || "Không xác định";

        node.append(
            code,
            priorityLabel,
            statusLabel
        );

        node.title =
            `${getRequestCode(item)} - ` +
            `${priorityLabel.textContent} - ` +
            `${statusLabel.textContent}`;

        node.addEventListener("click", () => {
            openRequestDetail(id);
        });

        return node;
    }

    // =====================================================
    // 14. QUEUE RENDERING + FLIP
    // =====================================================

    function renderQueue(items) {
        const container = DOM.priorityQueue;

        if (!container || !Array.isArray(items)) return;

        const oldPositions = new Map();

        container.querySelectorAll(".queue-item").forEach(node => {
            oldPositions.set(
                node.dataset.id,
                node.getBoundingClientRect()
            );
        });

        queueData = [...items];

        const fragment = document.createDocumentFragment();

        queueData.forEach(item => {
            fragment.appendChild(createQueueNode(item));
        });

        container.replaceChildren(fragment);

        if (queueData.length === 0) {
            const empty = document.createElement("div");

            empty.id = "priorityQueueEmpty";
            empty.className = "queue-empty";
            empty.textContent =
                "Chưa có yêu cầu trong hàng đợi";

            container.appendChild(empty);
        }

        if (DOM.queueTotal) {
            DOM.queueTotal.textContent = queueData.length;
        }

        const newNodes =
            container.querySelectorAll(".queue-item");

        newNodes.forEach(node => {
            const oldPosition =
                oldPositions.get(node.dataset.id);

            if (!oldPosition) {
                node.classList.add("entering");
                return;
            }

            const newPosition =
                node.getBoundingClientRect();

            const deltaX =
                oldPosition.left - newPosition.left;

            const deltaY =
                oldPosition.top - newPosition.top;

            if (!deltaX && !deltaY) return;

            node.style.transition = "none";

            node.style.transform =
                `translate(${deltaX}px, ${deltaY}px)`;

            node.style.zIndex = "5";
        });

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                newNodes.forEach(node => {
                    node.style.transition =
                        `transform ${CONFIG.ANIMATION_DURATION}ms cubic-bezier(.2,.8,.2,1), ` +
                        "background .35s ease, border-color .35s ease";

                    node.style.transform = "";
                    node.style.zIndex = "";
                });
            });
        });

        if (newNodes.length > 0) {
            container.scrollTo({
                left: 0,
                behavior: "smooth"
            });
        }
    }

    // =====================================================
    // 15. STATISTICS
    // =====================================================

    function updateStatistics(stats) {
        if (!stats) return;

        const waiting =
            stats.waiting ??
            stats.ChoXuLy ??
            stats.choXuLy;

        const processing =
            stats.processing ??
            stats.DangXuLy ??
            stats.dangXuLy;

        const completed =
            stats.completed ??
            stats.HoanThanh ??
            stats.hoanThanh;

        const total =
            stats.total ??
            stats.TongYeuCau ??
            stats.tongYeuCau;

        if (waiting !== undefined && DOM.waitingRequests) {
            DOM.waitingRequests.textContent = waiting;
        }

        if (processing !== undefined && DOM.processingRequests) {
            DOM.processingRequests.textContent = processing;
        }

        if (completed !== undefined && DOM.completedRequests) {
            DOM.completedRequests.textContent = completed;
        }

        if (total !== undefined && DOM.totalRequests) {
            DOM.totalRequests.textContent = total;
        }

        // Bộ đếm yêu cầu mới trong ngày.
        updateTodayRequestCount(stats);
    }

    async function fetchStatistics() {
        const result = await apiRequest(API.statistics);

        const stats = unwrapData(result);

        if (!stats || typeof stats !== "object") {
            throw new Error(
                "Backend không trả về dữ liệu thống kê hợp lệ"
            );
        }

        updateStatistics(stats);

        console.log("[STATISTICS]", stats);

        return stats;
    }

    function loadStatistics() {
        if (statisticsRequest) {
            return statisticsRequest;
        }

        statisticsRequest = fetchStatistics()
            .finally(() => {
                statisticsRequest = null;
            });

        return statisticsRequest;
    }

    function refreshStatistics() {
        return loadStatistics().catch(error => {
            console.error("[STATISTICS]", error);
            return null;
        });
    }

    // =====================================================
    // 16. LOAD QUEUE
    // =====================================================

    async function fetchQueue() {
        const result = await apiRequest(API.queue);

        const items = normalizeQueueResponse(result);

        renderQueue(items);

        console.log("[QUEUE] Đã tải:", items.length);

        return items;
    }

    function loadQueue() {
        if (queueRequest) {
            return queueRequest;
        }

        queueRequest = fetchQueue()
            .finally(() => {
                queueRequest = null;
            });

        return queueRequest;
    }

    // =====================================================
    // 17. ACTIVITY LOG - RENDER
    // =====================================================

    function getActivityTitle(item) {
        return safeText(
            item?.TieuDe ??
            item?.tieuDe ??
            item?.Title ??
            item?.title,
            "Hoạt động hệ thống"
        );
    }

    function getActivityDescription(item) {
        return safeText(
            item?.MoTa ??
            item?.moTa ??
            item?.Description ??
            item?.description,
            ""
        );
    }

    function getActivityTime(item) {
        return (
            item?.ThoiGian ??
            item?.thoiGian ??
            item?.CreatedAt ??
            item?.createdAt ??
            item?.NgayTao ??
            item?.ngayTao
        );
    }

    function getActivityIcon(item) {
        const type = normalizeStatus(
            item?.LoaiHoatDong ??
            item?.loaiHoatDong ??
            item?.Type ??
            item?.type
        );

        const icons = {
            REQUEST_CREATED: "inbox",
            QUEUE_UPDATED: "list-ordered",
            ASSIGNMENT_CREATED: "users",
            ASSIGNMENT_ACCEPTED: "user-check",
            ASSIGNMENT_REJECTED: "user-x",
            ASSIGNMENT_COMPLETED: "check-circle-2",
            REQUEST_STATUS_UPDATED: "refresh-cw"
        };

        return icons[type] || "activity";
    }

    function createActivityNode(item) {
        const wrapper = document.createElement("div");

        wrapper.className = "activity-item";

        const iconBox = document.createElement("div");

        iconBox.className = "activity-icon";

        const icon = document.createElement("i");

        icon.setAttribute(
            "data-lucide",
            getActivityIcon(item)
        );

        icon.className = "w-4 h-4";

        iconBox.appendChild(icon);

        const content = document.createElement("div");

        const heading = document.createElement("p");

        heading.className = "text-xs font-medium";
        heading.textContent = getActivityTitle(item);

        const description = document.createElement("p");

        description.className =
            "text-[10px] opacity-50 mt-1";

        description.textContent =
            getActivityDescription(item);

        const time = document.createElement("p");

        time.className =
            "text-[9px] opacity-40 mt-1";

        time.textContent =
            formatTime(getActivityTime(item));

        content.append(
            heading,
            description,
            time
        );

        wrapper.append(
            iconBox,
            content
        );

        return wrapper;
    }

    function renderActivityLogs(items) {
        const container = DOM.activityFeed;

        if (!container) return;

        if (!Array.isArray(items)) return;

        activityData = [...items].slice(
            0,
            CONFIG.MAX_ACTIVITIES
        );

        const fragment = document.createDocumentFragment();

        if (activityData.length === 0) {
            const empty = document.createElement("div");

            empty.className = "activity-item";

            const message = document.createElement("p");

            message.className = "text-xs opacity-50";
            message.textContent =
                "Chưa có hoạt động nào được ghi nhận.";

            empty.appendChild(message);
            fragment.appendChild(empty);
        } else {
            activityData.forEach(item => {
                fragment.appendChild(
                    createActivityNode(item)
                );
            });
        }

        container.replaceChildren(fragment);

        refreshIcons(container);
    }

    // =====================================================
    // 18. ACTIVITY LOG - API
    // =====================================================

    async function fetchActivityLogs() {
        const result = await apiRequest(API.activityLogs);

        const items = normalizeActivityResponse(result);

        renderActivityLogs(items);

        console.log(
            "[ACTIVITY] Đã tải:",
            items.length
        );

        return items;
    }

    function loadActivityLogs() {
        if (activityRequest) {
            return activityRequest;
        }

        activityRequest = fetchActivityLogs()
            .finally(() => {
                activityRequest = null;
            });

        return activityRequest;
    }

    function refreshActivityLogs() {
        return loadActivityLogs().catch(error => {
            console.error("[ACTIVITY]", error);

            // Không xóa nội dung đang hiển thị nếu API tạm thời lỗi.
            return null;
        });
    }

    // =====================================================
    // 19. TEAM - DISPLAY TECHNICIAN
    // =====================================================

    function displayTechnician(index) {
        const items = assignmentData;

        if (!items.length) {
            stopTechnicianRotation();

            if (DOM.assignedStaffName) {
                DOM.assignedStaffName.textContent =
                    "Đội ngũ kỹ thuật";
            }

            if (DOM.assignedStaffDepartment) {
                DOM.assignedStaffDepartment.textContent =
                    "Chưa có nhân viên được đề xuất";
            }

            if (DOM.staffNodeStatus) {
                DOM.staffNodeStatus.textContent = "Standby";
            }

            if (DOM.staffNotificationStatus) {
                DOM.staffNotificationStatus.textContent =
                    "Chưa có";
            }

            if (DOM.staffNotificationText) {
                DOM.staffNotificationText.textContent =
                    "Đang chờ Backend trả về danh sách phân công.";
            }

            DOM.staffAvatar?.classList.remove(
                "technician-active"
            );

            return;
        }

        const item = items[index];

        if (!item) return;

        const name = getTechnicianName(item);
        const code = getTechnicianCode(item);
        const requestId = getAssignmentRequestId(item);
        const status = getAssignmentStatusLabel(item);

        if (DOM.assignedStaffName) {
            DOM.assignedStaffName.textContent = name;
        }

        if (DOM.assignedStaffDepartment) {
            DOM.assignedStaffDepartment.textContent =
                code
                    ? `Mã kỹ thuật: ${code}`
                    : "Nhân viên kỹ thuật";
        }

        if (DOM.staffNodeStatus) {
            DOM.staffNodeStatus.textContent =
                `${index + 1}/${items.length}`;
        }

        if (DOM.staffNotificationStatus) {
            DOM.staffNotificationStatus.textContent = status;
        }

        if (DOM.staffNotificationText) {
            DOM.staffNotificationText.textContent =
                requestId
                    ? `Đề xuất kỹ thuật viên cho yêu cầu ${requestId}.`
                    : `Kỹ thuật viên ${name} được Backend trả về.`;
        }

        DOM.staffAvatar?.classList.add(
            "technician-active"
        );

        DOM.notificationTask?.classList.add("active");

        if (DOM.notificationTaskStatus) {
            DOM.notificationTaskStatus.textContent =
                `Đang hiển thị đề xuất ${index + 1}/${items.length}`;
        }
    }

    // =====================================================
    // 20. TEAM ROTATION
    // =====================================================

    function stopTechnicianRotation() {
        if (technicianTimer) {
            clearInterval(technicianTimer);
            technicianTimer = null;
        }
    }

    function startTechnicianRotation() {
        stopTechnicianRotation();

        currentTechnicianIndex = 0;

        if (assignmentData.length === 0) {
            displayTechnician(0);
            return;
        }

        displayTechnician(currentTechnicianIndex);

        if (assignmentData.length === 1) {
            return;
        }

        technicianTimer = setInterval(() => {
            currentTechnicianIndex++;

            if (
                currentTechnicianIndex >=
                assignmentData.length
            ) {
                stopTechnicianRotation();

                if (DOM.staffNodeStatus) {
                    DOM.staffNodeStatus.textContent =
                        "Completed";
                }

                if (DOM.notificationTaskStatus) {
                    DOM.notificationTaskStatus.textContent =
                        "Đã hiển thị hết danh sách đề xuất.";
                }

                return;
            }

            displayTechnician(currentTechnicianIndex);

        }, CONFIG.TECHNICIAN_INTERVAL);
    }

    // =====================================================
    // 21. LOAD ASSIGNMENTS
    // =====================================================

    async function fetchAssignments() {
        const result = await apiRequest(API.assignments);

        assignmentData =
            normalizeAssignmentResponse(result);

        startTechnicianRotation();

        console.log(
            "[ASSIGNMENTS] Đã tải:",
            assignmentData.length,
            assignmentData
        );

        return assignmentData;
    }

    function loadAssignments() {
        if (assignmentRequest) {
            return assignmentRequest;
        }

        assignmentRequest = fetchAssignments()
            .finally(() => {
                assignmentRequest = null;
            });

        return assignmentRequest;
    }

    // =====================================================
    // 22. REQUEST DETAIL
    // =====================================================

    async function getRequestDetail(id) {
        const result = await apiRequest(API.detail(id));

        const detail = unwrapData(result);

        if (!detail || typeof detail !== "object") {
            throw new Error(
                "Backend không trả về chi tiết yêu cầu hợp lệ"
            );
        }

        return detail;
    }

    async function openRequestDetail(id) {
        try {
            selectedRequest = await getRequestDetail(id);

// Đảm bảo đã có dữ liệu phân công
try {
    await loadAssignments();
} catch (error) {
    console.error("[DETAIL ASSIGNMENT]", error);
}

            const data = selectedRequest;

            const setText = (elementId, value) => {
                const element = $(elementId);

                if (element) {
                    element.textContent = safeText(value);
                }
            };

            setText(
                "detailTitle",
                data.TieuDe ??
                data.tieuDe ??
                "Chi tiết yêu cầu"
            );

            setText(
                "detailCode",
                data.MaSo ??
                data.maSo ??
                data.MaYeuCau ??
                id
            );

            setText(
                "detailApartment",
                data.MaCanHo ??
                data.maCanHo ??
                data.MaMatBang ??
                data.maMatBang
            );

            setText(
                "detailDate",
                formatDate(
                    data.NgayGui ??
                    data.ngayGui
                )
            );

            setText(
                "detailDescription",
                data.MoTa ??
                data.moTa
            );

            setText(
                "detailResident",
                data.TenCuDan ??
                data.tenCuDan
            );

            setText(
                "detailPhone",
                data.SoDienThoai ??
                data.soDienThoai
            );

            renderDetailAssignment(id);
            DOM.requestDetailModal?.classList.remove("hidden");
            DOM.requestDetailModal?.classList.add("flex");

        } catch (error) {
            console.error("[DETAIL]", error);

            showToast(
                "Không thể tải thông tin yêu cầu"
            );
        }
    }

    function closeDetailModal() {
        DOM.requestDetailModal?.classList.add("hidden");
        DOM.requestDetailModal?.classList.remove("flex");

        selectedRequest = null;
    }

    function renderDetailAssignment(requestId) {
    const container = $("detailAssignment");

    if (!container) return;

    const assignments = assignmentData.filter(item =>
        getAssignmentRequestId(item) === String(requestId)
    );

    // Chưa có phân công
    if (!assignments.length) {
        container.innerHTML = `
            <div class="flex items-center gap-2 text-sm opacity-50">
                <i data-lucide="user-round-x" class="w-5 h-5"></i>
                <span>Yêu cầu chưa được phân công kỹ thuật viên.</span>
            </div>
        `;

        refreshIcons(container);
        return;
    }

    // Lấy bản ghi phân công mới nhất
    const assignment = assignments
        .slice()
        .sort((a, b) =>
            new Date(b.NgayPhanCong ?? b.ngayPhanCong ?? 0) -
            new Date(a.NgayPhanCong ?? a.ngayPhanCong ?? 0)
        )[0];

    const name = getTechnicianName(assignment);

    const code = getTechnicianCode(assignment);

    const specialty =
        assignment.ChuyenMon ??
        assignment.chuyenMon ??
        assignment.ChuyenMonKyThuat ??
        assignment.chuyenMonKyThuat ??
        "Chưa cập nhật";

    const status = getAssignmentStatusLabel(assignment);

    const assignedAt = formatDate(
        assignment.NgayPhanCong ??
        assignment.ngayPhanCong
    );

    const statusCode = getAssignmentStatus(assignment);

    const isAccepted = [
        "DA_TIEP_NHAN",
        "DA_XAC_NHAN",
        "ACCEPTED",
        "DANG_XU_LY",
        "IN_PROGRESS"
    ].includes(statusCode);

    const statusColor = isAccepted
        ? "#16a34a"
        : "#d97706";

    container.replaceChildren();

    const header = document.createElement("div");
    header.className = "flex items-center gap-3";

    const avatar = document.createElement("div");
    avatar.className =
        "w-11 h-11 rounded-full flex items-center justify-center shrink-0";
    avatar.style.background =
        "var(--primary-light)";
    avatar.style.color =
        "var(--primary-color)";

    const avatarIcon = document.createElement("i");
    avatarIcon.setAttribute("data-lucide", "hard-hat");
    avatar.appendChild(avatarIcon);

    const info = document.createElement("div");
    info.className = "min-w-0";

    const nameElement = document.createElement("p");
    nameElement.className = "font-semibold text-sm";
    nameElement.textContent = name;

    const codeElement = document.createElement("p");
    codeElement.className = "text-xs opacity-50 mt-1";
    codeElement.textContent = code
        ? `Mã kỹ thuật: ${code}`
        : "Nhân viên kỹ thuật";

    info.append(nameElement, codeElement);
    header.append(avatar, info);

    const divider = document.createElement("div");
    divider.className = "h-px";
    divider.style.background = "var(--border-color)";

    const details = document.createElement("div");
    details.className = "space-y-2 text-xs";

    const specialtyRow = document.createElement("div");
    specialtyRow.className = "flex justify-between gap-3";

    const specialtyLabel = document.createElement("span");
    specialtyLabel.className = "opacity-50";
    specialtyLabel.textContent = "Chuyên môn";

    const specialtyValue = document.createElement("b");
    specialtyValue.textContent = specialty;

    specialtyRow.append(specialtyLabel, specialtyValue);

    const dateRow = document.createElement("div");
    dateRow.className = "flex justify-between gap-3";

    const dateLabel = document.createElement("span");
    dateLabel.className = "opacity-50";
    dateLabel.textContent = "Ngày phân công";

    const dateValue = document.createElement("b");
    dateValue.textContent = assignedAt;

    dateRow.append(dateLabel, dateValue);

    const statusRow = document.createElement("div");
    statusRow.className = "flex justify-between items-center gap-3";

    const statusLabel = document.createElement("span");
    statusLabel.className = "opacity-50";
    statusLabel.textContent = "Trạng thái";

    const statusValue = document.createElement("span");
    statusValue.className = "font-semibold";
    statusValue.textContent = status;
    statusValue.style.color = statusColor;

    statusRow.append(statusLabel, statusValue);

    details.append(specialtyRow, dateRow, statusRow);

    container.append(header, divider, details);

    refreshIcons(container);
}
    // =====================================================
    // 23. SOCKET - QUEUE UPDATED
    // =====================================================

    async function handleQueueUpdated(payload = {}) {
    const reason = payload?.reason ?? "UNKNOWN";

    // Nếu đang tải Queue mà có thêm sự kiện mới,
    // đánh dấu cần tải lại sau khi lần hiện tại hoàn tất.
    if (queueRefreshRunning) {
        queueRefreshPending = true;
        return;
    }

    queueRefreshRunning = true;

    try {
        do {
            queueRefreshPending = false;

            // Lấy Queue mới và render lại giao diện.
            await fetchQueue();

        } while (queueRefreshPending);

        console.log(
            `[SOCKET] Queue đã đồng bộ. Lý do: ${reason}`
        );

        // Aging thay đổi: chỉ cần cập nhật Queue.
        if (reason === "AGING_UPDATED") {
            return;
        }

        // Pipeline thay đổi: đồng bộ thêm các dữ liệu liên quan.
        await Promise.allSettled([
            loadAssignments(),
            refreshActivityLogs(),
            refreshStatistics()
        ]);

        setStep(
            "aiStepAnalysis",
            "analysisStatus",
            "done",
            "Hoàn thành"
        );

        setStep(
            "aiStepPriority",
            "priorityStatus",
            "done",
            "Hoàn thành"
        );

        setStep(
            "aiStepQueue",
            "queueStatus",
            "done",
            "Đã cập nhật"
        );

        setStep(
            "aiStepAssignment",
            "assignmentStatus",
            "done",
            "Đã điều phối"
        );

        DOM.analysisTask?.classList.remove("active");

        updateAIStatus(
            "Đã cập nhật hàng đợi",
            false
        );

    } catch (error) {
        console.error("[QUEUE UPDATED]", error);

        showToast(
            "Không thể đồng bộ Priority Queue"
        );

    } finally {
        queueRefreshRunning = false;

        // Xử lý lại nếu có sự kiện mới đến sát lúc kết thúc.
        if (queueRefreshPending) {
            void handleQueueUpdated({
                reason: "PENDING_UPDATE"
            });
        }
    }
}
    // =====================================================
    // 24. SOCKET - ASSIGNMENT UPDATED
    // =====================================================

    async function handleAssignmentUpdated() {
        try {
            await Promise.allSettled([
                loadQueue(),
                loadAssignments(),
                refreshActivityLogs(),
                refreshStatistics()
            ]);

            setStep(
                "aiStepAssignment",
                "assignmentStatus",
                "done",
                "Đã điều phối"
            );

            updateAIStatus(
                "Đã hoàn tất điều phối",
                false
            );

            DOM.notificationTask?.classList.add("active");

        } catch (error) {
            console.error("[ASSIGNMENT UPDATED]", error);

            showToast(
                "Không thể tải danh sách phân công"
            );
        }
    }

    // =====================================================
    // 25. SOCKET.IO
    // =====================================================

    function initSocket() {
        socket = window.adminSocket || null;

        // ---------------------------------------------
        // Nhận thông báo yêu cầu mới từ hệ thống Toast.
        // ---------------------------------------------

        window.addEventListener(
            "qltn:repair-notification",
            event => {
                handleNewRequest(event.detail);
            }
        );

        // ---------------------------------------------
        // Toast đã xuất hiện thật trên màn hình.
        // ---------------------------------------------

        window.addEventListener(
            "qltn:toast-shown",
            event => {
                const notification =
                    event.detail?.notification;

                const toast =
                    event.detail?.toast;

                const type =
                    notification?.LoaiThongBao ??
                    notification?.loaiThongBao ??
                    notification?.type;

                if (
                    type !== "YEU_CAU_SUA_CHUA" ||
                    !toast
                ) {
                    return;
                }

                const animationKey = String(
                    notification?.MaYeuCau ??
                    notification?.maYeuCau ??
                    notification?.data?.MaYeuCau ??
                    notification?.data?.maYeuCau ??
                    notification?.MaThongBao ??
                    notification?.maThongBao ??
                    notification?.notificationId ??
                    ""
                );

                if (
                    animationKey &&
                    animatedRequests.has(animationKey)
                ) {
                    return;
                }

                if (animationKey) {
                    animatedRequests.add(animationKey);
                }

                if (animatedRequests.size > 200) {
                    animatedRequests.delete(
                        animatedRequests.values().next().value
                    );
                }

                flyToastToResident(toast).catch(error => {
                    console.error(
                        "[ANIMATION] Toast -> Resident:",
                        error
                    );
                });
            }
        );

        if (!socket) {
            console.warn(
                "[AI MAINTENANCE] adminSocket chưa được khởi tạo."
            );

            return;
        }

        // ---------------------------------------------
        // QUEUE UPDATED
        // ---------------------------------------------

        socket.on(
            "repair-request:queue-updated",
            handleQueueUpdated
        );

        // ---------------------------------------------
        // ASSIGNMENT CREATED / UPDATED
        // ---------------------------------------------

        socket.on(
            "repair-assignment:created",
            handleAssignmentUpdated
        );

        socket.on(
            "repair-assignment:updated",
            handleAssignmentUpdated
        );

        // ---------------------------------------------
        // TECHNICIAN ACCEPTED
        // ---------------------------------------------

        socket.on(
            "repair-assignment:accepted",
            async () => {
                await Promise.allSettled([
                    loadQueue(),
                    loadAssignments(),
                    refreshActivityLogs(),
                    refreshStatistics()
                ]);

                console.log(
                    "[SOCKET] Technician accepted assignment"
                );
            }
        );

        // ---------------------------------------------
        // TECHNICIAN REJECTED
        // ---------------------------------------------

        socket.on(
            "repair-assignment:rejected",
            async () => {
                await refresh();

                console.log(
                    "[SOCKET] Technician rejected assignment"
                );
            }
        );

        // ---------------------------------------------
        // TECHNICIAN COMPLETED
        // ---------------------------------------------

        socket.on(
            "repair-assignment:completed",
            async () => {
                await refresh();

                console.log(
                    "[SOCKET] Technician completed assignment"
                );
            }
        );

        // ---------------------------------------------
        // REQUEST STATUS UPDATED
        // ---------------------------------------------

        socket.on(
            "repair-request:status-updated",
            async () => {
                await refresh();
            }
        );

        // ---------------------------------------------
        // CONNECTION
        // ---------------------------------------------

        socket.on("connect", async () => {
            console.log(
                "[AI MAINTENANCE] Socket connected:",
                socket.id
            );

            await refresh();
        });

        socket.on("disconnect", reason => {
            console.warn(
                "[AI MAINTENANCE] Socket disconnected:",
                reason
            );
        });

        console.log(
            "[AI MAINTENANCE] Đã đăng ký Socket events."
        );
    }

    // =====================================================
    // 26. REFRESH ALL
    // =====================================================

    async function refresh() {
        const results = await Promise.allSettled([
            loadQueue(),
            loadAssignments(),
            loadStatistics(),
            loadActivityLogs()
        ]);

        const failed = results.filter(
            result => result.status === "rejected"
        );

        failed.forEach(result => {
            console.error(
                "[REFRESH]",
                result.reason
            );
        });

        return failed.length === 0;
    }

    // =====================================================
    // 27. UI EVENTS
    // =====================================================

    function bindEvents() {
        DOM.refreshRequestsBtn?.addEventListener(
            "click",
            async () => {
                const button = DOM.refreshRequestsBtn;
                const icon = button.querySelector("i");

                icon?.classList.add("animate-spin");

                button.disabled = true;

                try {
                    const success = await refresh();

                    showToast(
                        success
                            ? "Đã đồng bộ dữ liệu"
                            : "Một số dữ liệu không thể đồng bộ"
                    );

                } finally {
                    setTimeout(() => {
                        icon?.classList.remove("animate-spin");
                        button.disabled = false;
                    }, 500);
                }
            }
        );

        DOM.closeDetailModal?.addEventListener(
            "click",
            closeDetailModal
        );

        DOM.closeDetailFooter?.addEventListener(
            "click",
            closeDetailModal
        );

        DOM.requestDetailModal?.addEventListener(
            "click",
            event => {
                if (event.target === DOM.requestDetailModal) {
                    closeDetailModal();
                }
            }
        );

        document.addEventListener(
            "keydown",
            event => {
                if (event.key === "Escape") {
                    closeDetailModal();
                }
            }
        );
    }

    // =====================================================
    // 28. INITIALIZATION
    // =====================================================

    async function init() {
        if (initialized) return;

        initialized = true;

        console.log(
            "[AI MAINTENANCE CENTER] Initializing..."
        );

        cacheDOM();

        bindEvents();

        resetSteps();

        updateAIStatus(
            "Đang chờ yêu cầu",
            false
        );

        // Kết nối Socket trước để tránh bỏ lỡ sự kiện.
        initSocket();

        // Tải lại toàn bộ dữ liệu từ Database.
        // Bao gồm số yêu cầu trong ngày và nhật ký hoạt động.
        await refresh();

        console.log(
            "[AI MAINTENANCE CENTER] Ready."
        );
    }

    // =====================================================
    // 29. PUBLIC API
    // =====================================================

    return {
        init,
        refresh,

        loadQueue,
        loadAssignments,
        loadStatistics,
        loadActivityLogs,

        openRequestDetail,
        closeDetailModal,

        handleNewRequest,
        handleQueueUpdated,
        handleAssignmentUpdated
    };

})();
