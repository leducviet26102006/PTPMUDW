
(() => {
    "use strict";

    // =====================================================
    // KHỞI TẠO
    // =====================================================

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        [...parent.querySelectorAll(selector)];

    let notificationList = [];
    let isLoading = false;

    const API_URL = "/api/admin/notifications";

    const elements = {
        list: $("#notificationList"),
        emptyState: $("#emptyState"),

        markAllBtn: $("#markAllReadBtn"),

        totalCount: $("#totalCount"),
        unreadCount: $("#unreadCount"),
        readCount: $("#readCount"),
        visibleCount: $("#visibleCount"),

        searchInput: $("#searchInput"),
        typeFilter: $("#typeFilter"),
        readFilter: $("#readFilter"),

        detailModal: $("#detailModal"),
        closeDetailBtn: $("#closeDetailBtn"),
        detailDoneBtn: $("#detailDoneBtn"),
        detailContent: $("#detailContent")
    };

    // =====================================================
    // CẤU HÌNH LOẠI THÔNG BÁO
    // =====================================================

    const NOTIFICATION_TYPES = {
        CU_DAN: {
            text: "Cư dân",
            icon: "users",
            color: "bg-blue-50 text-blue-600"
        },

        CONG_TY: {
            text: "Doanh nghiệp",
            icon: "building-2",
            color: "bg-purple-50 text-purple-600"
        },

        KY_THUAT: {
            text: "Kỹ thuật",
            icon: "wrench",
            color: "bg-orange-50 text-orange-600"
        },

        HE_THONG: {
            text: "Hệ thống",
            icon: "monitor",
            color: "bg-emerald-50 text-emerald-600"
        },

        CHUNG: {
            text: "Chung",
            icon: "bell",
            color: "bg-slate-100 text-slate-600"
        }
    };

    // =====================================================
    // TIỆN ÍCH
    // =====================================================

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatDate(value) {
        if (!value) return "Không xác định";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Không xác định";
        }

        return date.toLocaleString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        });
    }

    function showMessage(message, type = "success") {
        if (typeof window.showToast === "function") {
            window.showToast(message);
            return;
        }

        console[type === "error" ? "error" : "log"](
            `[NOTIFICATIONS] ${message}`
        );
    }

    function getNotificationType(type) {
        return NOTIFICATION_TYPES[type] ||
            NOTIFICATION_TYPES.CHUNG;
    }

    function isNotificationRead(notification) {
        return Boolean(notification.NgayDoc);
    }

    function getUnreadCount() {
        return notificationList.filter(
            item => !isNotificationRead(item)
        ).length;
    }

    // =====================================================
    // GỌI API
    // =====================================================

    async function requestApi(url, options = {}) {
        if (typeof window.apiRequest !== "function") {
            throw new Error(
                "Không tìm thấy apiRequest. Hãy kiểm tra shared/api.js."
            );
        }

        const result = await window.apiRequest(url, options);

        if (result && result.success === false) {
            throw new Error(
                result.message || "Yêu cầu không thành công."
            );
        }

        return result;
    }

    // =====================================================
    // CẬP NHẬT THỐNG KÊ
    // =====================================================

    function renderStatistics() {
        const total = notificationList.length;
        const unread = getUnreadCount();
        const read = total - unread;

        if (elements.totalCount) {
            elements.totalCount.textContent = total;
        }

        if (elements.unreadCount) {
            elements.unreadCount.textContent = unread;
        }

        if (elements.readCount) {
            elements.readCount.textContent = read;
        }

        if (elements.markAllBtn) {
            elements.markAllBtn.disabled = unread === 0;
            elements.markAllBtn.classList.toggle(
                "opacity-50",
                unread === 0
            );
            elements.markAllBtn.classList.toggle(
                "cursor-not-allowed",
                unread === 0
            );
        }
    }

    // =====================================================
    // LỌC VÀ TÌM KIẾM
    // =====================================================

    function getFilteredNotifications() {
        const keyword = (
            elements.searchInput?.value || ""
        ).trim().toLowerCase();

        const selectedType =
            elements.typeFilter?.value || "";

        const selectedReadStatus =
            elements.readFilter?.value || "";

        return [...notificationList]
            .filter(notification => {
                // Tìm kiếm
                const title = String(
                    notification.TieuDe || ""
                ).toLowerCase();

                const content = String(
                    notification.NoiDung || ""
                ).toLowerCase();

                const sender = String(
                    notification.TenNguoiGui || ""
                ).toLowerCase();

                const matchesKeyword =
                    !keyword ||
                    title.includes(keyword) ||
                    content.includes(keyword) ||
                    sender.includes(keyword);

                // Lọc loại thông báo
                const matchesType =
                    !selectedType ||
                    notification.LoaiThongBao === selectedType;

                // Lọc trạng thái
                const isRead =
                    isNotificationRead(notification);

                const matchesReadStatus =
                    !selectedReadStatus ||
                    (
                        selectedReadStatus === "read" &&
                        isRead
                    ) ||
                    (
                        selectedReadStatus === "unread" &&
                        !isRead
                    );

                return (
                    matchesKeyword &&
                    matchesType &&
                    matchesReadStatus
                );
            })
            .sort((a, b) => {
                return (
                    new Date(b.NgayDang || 0) -
                    new Date(a.NgayDang || 0)
                );
            });
    }

    // =====================================================
    // HTML MỘT THÔNG BÁO
    // =====================================================

    function buildNotificationHtml(notification) {
        const type = getNotificationType(
            notification.LoaiThongBao
        );

        const isRead = isNotificationRead(notification);

        const id = escapeHtml(notification.MaThongBao);

        return `
            <article
                data-id="${id}"
                tabindex="0"
                role="button"
                aria-label="Xem thông báo ${escapeHtml(notification.TieuDe)}"
                class="
                    flex cursor-pointer gap-4 rounded-2xl
                    border bg-white p-5
                    transition-all duration-200
                    hover:border-blue-300 hover:shadow-sm
                    ${isRead
                        ? "border-slate-200"
                        : "border-blue-200 bg-blue-50/30"
                    }
                "
            >
                <div class="
                    flex h-11 w-11 shrink-0 items-center
                    justify-center rounded-full
                    ${type.color}
                ">
                    <i data-lucide="${type.icon}"></i>
                </div>

                <div class="min-w-0 flex-1">

                    <div class="flex items-start justify-between gap-3">
                        <h3 class="
                            break-words text-sm text-slate-800
                            ${isRead ? "font-medium" : "font-bold"}
                        ">
                            ${escapeHtml(notification.TieuDe)}
                        </h3>

                        ${!isRead ? `
                            <span
                                class="
                                    mt-1.5 h-2.5 w-2.5 shrink-0
                                    rounded-full bg-blue-600
                                "
                                title="Chưa đọc"
                            ></span>
                        ` : ""}
                    </div>

                    <p class="
                        mt-1 line-clamp-2 whitespace-pre-line
                        text-sm text-slate-600
                    ">
                        ${escapeHtml(notification.NoiDung)}
                    </p>

                    <div class="
                        mt-3 flex flex-wrap items-center
                        gap-x-3 gap-y-1 text-xs text-slate-400
                    ">
                        <span>${escapeHtml(type.text)}</span>

                        <span>•</span>

                        <span>
                            ${escapeHtml(formatDate(notification.NgayDang))}
                        </span>

                        ${notification.TenNguoiGui ? `
                            <span>•</span>
                            <span>
                                Người gửi:
                                ${escapeHtml(notification.TenNguoiGui)}
                            </span>
                        ` : ""}

                        ${!isRead ? `
                            <span class="font-medium text-blue-600">
                                Chưa đọc
                            </span>
                        ` : ""}
                    </div>

                </div>
            </article>
        `;
    }

    // =====================================================
    // HIỂN THỊ DANH SÁCH
    // =====================================================

    function renderNotifications() {
        if (!elements.list) return;

        renderStatistics();

        const visibleNotifications =
            getFilteredNotifications();

        if (elements.visibleCount) {
            elements.visibleCount.textContent =
                visibleNotifications.length;
        }

        if (elements.emptyState) {
            elements.emptyState.classList.toggle(
                "hidden",
                visibleNotifications.length > 0
            );
        }

        // Xóa các thông báo cũ nhưng giữ lại emptyState
        $$(".notification-item", elements.list).forEach(
            element => element.remove()
        );

        if (visibleNotifications.length === 0) {
            if (elements.emptyState) {
                elements.emptyState.classList.remove("hidden");

                const emptyText = $(
                    "p",
                    elements.emptyState
                );

                if (emptyText) {
                    const hasFilter =
                        Boolean(elements.searchInput?.value) ||
                        Boolean(elements.typeFilter?.value) ||
                        Boolean(elements.readFilter?.value);

                    emptyText.textContent = hasFilter
                        ? "Không tìm thấy thông báo phù hợp."
                        : "Chưa có thông báo nào.";
                }
            }

            return;
        }

        if (elements.emptyState) {
            elements.emptyState.classList.add("hidden");
        }

        const html = visibleNotifications
            .map(notification => `
                <div class="notification-item">
                    ${buildNotificationHtml(notification)}
                </div>
            `)
            .join("");

        elements.list.insertAdjacentHTML(
            "beforeend",
            html
        );

        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    // =====================================================
    // TẢI THÔNG BÁO
    // =====================================================

    async function fetchNotifications() {
        if (isLoading) return;

        isLoading = true;

        try {
            const result = await requestApi(API_URL);

            notificationList = Array.isArray(
                result?.notifications
            )
                ? result.notifications
                : [];

            renderNotifications();

        } catch (error) {
            console.error(
                "[ADMIN NOTIFICATIONS] Lỗi tải thông báo:",
                error
            );

            showMessage(
                error.message || "Không thể tải thông báo.",
                "error"
            );

        } finally {
            isLoading = false;
        }
    }

    // =====================================================
    // ĐÁNH DẤU MỘT THÔNG BÁO ĐÃ ĐỌC
    // =====================================================

    async function markAsRead(notification) {
        if (!notification) return false;

        if (isNotificationRead(notification)) {
            return true;
        }

        try {
            await requestApi(
                `${API_URL}/${encodeURIComponent(
                    notification.MaThongBao
                )}/read`,
                {
                    method: "PATCH"
                }
            );

            notification.NgayDoc = new Date().toISOString();

            renderNotifications();

            return true;

        } catch (error) {
            console.error(
                "[ADMIN NOTIFICATIONS] Lỗi đánh dấu đã đọc:",
                error
            );

            showMessage(
                error.message || "Không thể cập nhật trạng thái.",
                "error"
            );

            return false;
        }
    }

    // =====================================================
    // MỞ POPUP CHI TIẾT
    // =====================================================

    function openDetailModal(notification) {
        if (!elements.detailModal ||
            !elements.detailContent) {
            showMessage(
                "Không tìm thấy popup chi tiết thông báo.",
                "error"
            );
            return;
        }

        const type = getNotificationType(
            notification.LoaiThongBao
        );

        const isRead = isNotificationRead(notification);

        elements.detailContent.innerHTML = `
            <div class="space-y-4">

                <div class="
                    flex items-center gap-3
                    rounded-xl bg-slate-50 p-4
                ">
                    <div class="
                        flex h-11 w-11 shrink-0
                        items-center justify-center
                        rounded-full ${type.color}
                    ">
                        <i data-lucide="${type.icon}"></i>
                    </div>

                    <div class="min-w-0">
                        <p class="text-xs text-slate-400">
                            Loại thông báo
                        </p>

                        <p class="font-semibold text-slate-800">
                            ${escapeHtml(type.text)}
                        </p>
                    </div>
                </div>

                <div>
                    <p class="mb-1 text-xs text-slate-400">
                        Tiêu đề
                    </p>

                    <h3 class="font-semibold text-slate-800">
                        ${escapeHtml(notification.TieuDe)}
                    </h3>
                </div>

                <div>
                    <p class="mb-1 text-xs text-slate-400">
                        Nội dung
                    </p>

                    <p class="
                        whitespace-pre-line break-words
                        text-sm leading-6 text-slate-600
                    ">
                        ${escapeHtml(notification.NoiDung)}
                    </p>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">

                    <div>
                        <p class="mb-1 text-xs text-slate-400">
                            Người gửi
                        </p>

                        <p class="text-sm font-medium text-slate-700">
                            ${escapeHtml(
                                notification.TenNguoiGui ||
                                "Không xác định"
                            )}
                        </p>
                    </div>

                    <div>
                        <p class="mb-1 text-xs text-slate-400">
                            Thời gian gửi
                        </p>

                        <p class="text-sm font-medium text-slate-700">
                            ${escapeHtml(
                                formatDate(notification.NgayDang)
                            )}
                        </p>
                    </div>

                    <div>
                        <p class="mb-1 text-xs text-slate-400">
                            Trạng thái
                        </p>

                        <p class="
                            text-sm font-semibold
                            ${isRead
                                ? "text-emerald-600"
                                : "text-blue-600"
                            }
                        ">
                            ${isRead ? "Đã đọc" : "Chưa đọc"}
                        </p>
                    </div>

                </div>

            </div>
        `;

        elements.detailModal.classList.remove("hidden");
        elements.detailModal.classList.add("flex");

        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    function closeDetailModal() {
        if (!elements.detailModal) return;

        elements.detailModal.classList.add("hidden");
        elements.detailModal.classList.remove("flex");
    }

    async function openNotification(notificationId) {
        const notification = notificationList.find(
            item =>
                String(item.MaThongBao) ===
                String(notificationId)
        );

        if (!notification) return;

        // Đánh dấu đã đọc trước khi hiển thị chi tiết
        const success = await markAsRead(notification);

        if (!success) return;

        openDetailModal(notification);
    }

    // =====================================================
    // ĐÁNH DẤU TẤT CẢ ĐÃ ĐỌC
    // =====================================================

    async function markAllAsRead() {
        if (getUnreadCount() === 0) return;

        if (!elements.markAllBtn) return;

        const button = elements.markAllBtn;

        button.disabled = true;

        try {
            const result = await requestApi(
                `${API_URL}/read-all`,
                {
                    method: "PATCH"
                }
            );

            const now = new Date().toISOString();

            notificationList.forEach(notification => {
                if (!isNotificationRead(notification)) {
                    notification.NgayDoc = now;
                }
            });

            renderNotifications();

            showMessage(
                result?.message ||
                "Đã đánh dấu tất cả thông báo là đã đọc."
            );

        } catch (error) {
            console.error(
                "[ADMIN NOTIFICATIONS] Lỗi đánh dấu tất cả:",
                error
            );

            showMessage(
                error.message ||
                "Không thể đánh dấu tất cả thông báo.",
                "error"
            );

        } finally {
            button.disabled = false;
            renderStatistics();
        }
    }

    // =====================================================
    // GẮN SỰ KIỆN
    // =====================================================

    function bindEvents() {

        // Click một thông báo
        elements.list?.addEventListener(
            "click",
            event => {
                const article = event.target.closest(
                    "article[data-id]"
                );

                if (!article) return;

                openNotification(article.dataset.id);
            }
        );

        // Hỗ trợ Enter và Space để mở thông báo
        elements.list?.addEventListener(
            "keydown",
            event => {
                if (
                    event.key !== "Enter" &&
                    event.key !== " "
                ) {
                    return;
                }

                const article = event.target.closest(
                    "article[data-id]"
                );

                if (!article) return;

                event.preventDefault();

                openNotification(article.dataset.id);
            }
        );

        // Tìm kiếm
        elements.searchInput?.addEventListener(
            "input",
            renderNotifications
        );

        // Lọc loại thông báo
        elements.typeFilter?.addEventListener(
            "change",
            renderNotifications
        );

        // Lọc trạng thái đọc
        elements.readFilter?.addEventListener(
            "change",
            renderNotifications
        );

        // Đánh dấu tất cả đã đọc
        elements.markAllBtn?.addEventListener(
            "click",
            markAllAsRead
        );

        // Đóng popup
        elements.closeDetailBtn?.addEventListener(
            "click",
            closeDetailModal
        );

        elements.detailDoneBtn?.addEventListener(
            "click",
            closeDetailModal
        );

        // Click lớp nền popup để đóng
        elements.detailModal?.addEventListener(
            "click",
            event => {
                if (event.target === elements.detailModal) {
                    closeDetailModal();
                }
            }
        );

        // Nhấn Escape để đóng popup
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
    // KHỞI ĐỘNG TRANG
    // =====================================================

    async function init() {
        if (!elements.list) {
            console.error(
                "[ADMIN NOTIFICATIONS] Không tìm thấy #notificationList."
            );
            return;
        }

        bindEvents();

        await fetchNotifications();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }

})();
