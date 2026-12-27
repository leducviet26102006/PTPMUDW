/* =====================================================
   TECHNICAL NOTIFICATIONS - DÙNG CHUNG 5 TRANG KỸ THUẬT
   ===================================================== */

(() => {
    "use strict";

    const STORAGE_KEY = "qltn_technical_notifications";
    const MAX_NOTIFICATIONS = 50;

    function initTechnicalNotifications() {

        const elements = {
            button: document.getElementById("notificationButton"),
            dropdown: document.getElementById("notificationDropdown"),
            badge: document.getElementById("notificationBadge"),
            list: document.getElementById("notificationList"),
            summary: document.getElementById("notificationSummary"),
            markAll: document.getElementById("markAllNotificationsRead")
        };

        if (
            !elements.button ||
            !elements.dropdown ||
            !elements.badge ||
            !elements.list
        ) {
            console.warn(
                "Trang Kỹ thuật chưa có đầy đủ giao diện thông báo."
            );
            return;
        }

        // -------------------------------------------------
        // 1. ĐỌC THÔNG BÁO ĐÃ LƯU
        // -------------------------------------------------

        function loadNotifications() {
            try {
                const saved = sessionStorage.getItem(STORAGE_KEY);
                const parsed = saved ? JSON.parse(saved) : [];

                return Array.isArray(parsed) ? parsed : [];

            } catch (error) {
                console.error(
                    "Không đọc được thông báo Kỹ thuật:",
                    error
                );

                return [];
            }
        }

        let notifications = loadNotifications();

        function saveNotifications() {
            try {
                sessionStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify(notifications)
                );

            } catch (error) {
                console.error(
                    "Không lưu được thông báo Kỹ thuật:",
                    error
                );
            }
        }

        // -------------------------------------------------
        // 2. CHUẨN HÓA DỮ LIỆU
        // -------------------------------------------------

        function normalizeNotification(payload) {
            const data =
                payload && typeof payload === "object"
                    ? payload
                    : {};

            return {
                id: String(
                    data.MaThongBao ??
                    data.maThongBao ??
                    data.id ??
                    `${Date.now()}-${Math.random().toString(16).slice(2)}`
                ),

                tieuDe: String(
                    data.TieuDe ??
                    data.tieuDe ??
                    data.title ??
                    "Thông báo mới"
                ),

                noiDung: String(
                    data.NoiDung ??
                    data.noiDung ??
                    data.message ??
                    "Bạn có một thông báo mới."
                ),

                loaiThongBao: String(
                    data.LoaiThongBao ??
                    data.loaiThongBao ??
                    "THONG_BAO_CHUNG"
                ),

                ngayTao:
                    data.NgayDang ??
                    data.NgayTao ??
                    data.ngayDang ??
                    data.ngayTao ??
                    new Date().toISOString(),

                daDoc: false,

                maYeuCau:
                    data.MaYeuCau ??
                    data.maYeuCau ??
                    null,

                maPhanCong:
                    data.MaPhanCong ??
                    data.maPhanCong ??
                    null
            };
        }

        // -------------------------------------------------
        // 3. ĐẾM THÔNG BÁO CHƯA ĐỌC
        // -------------------------------------------------

        function getUnreadCount() {
            return notifications.filter(
                item => !item.daDoc
            ).length;
        }

        function updateBadge() {
            const count = getUnreadCount();

            if (count === 0) {
                elements.badge.textContent = "";
                elements.badge.style.display = "none";
            } else {
                elements.badge.textContent =
                    count > 99 ? "99+" : String(count);

                elements.badge.style.display = "flex";
            }

            if (elements.summary) {
                elements.summary.textContent =
                    count > 0
                        ? `Bạn có ${count} thông báo chưa đọc`
                        : "Bạn đã đọc hết thông báo";
            }

            if (elements.markAll) {
                elements.markAll.disabled = count === 0;
            }
        }

        // -------------------------------------------------
        // 4. ĐỊNH DẠNG NGÀY
        // -------------------------------------------------

        function formatTime(value) {
            if (!value) {
                return "Vừa nhận";
            }

            const date = new Date(value);

            if (Number.isNaN(date.getTime())) {
                return "Vừa nhận";
            }

            return date.toLocaleString("vi-VN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            });
        }

        // -------------------------------------------------
        // 5. HIỂN THỊ DANH SÁCH
        // -------------------------------------------------

        function renderNotifications() {
            updateBadge();

            elements.list.replaceChildren();

            if (notifications.length === 0) {
                const empty = document.createElement("div");

                empty.className =
                    "px-4 py-8 text-center text-sm text-slate-400";

                const icon = document.createElement("i");

                icon.setAttribute("data-lucide", "bell-ring");

                icon.className =
                    "w-7 h-7 mx-auto mb-2 opacity-60";

                const message = document.createElement("p");

                message.textContent = "Chưa có thông báo";

                empty.append(icon, message);

                elements.list.appendChild(empty);

                window.lucide?.createIcons();

                return;
            }

            notifications.forEach(item => {
                const button = document.createElement("button");

                button.type = "button";

                button.className =
                    `notification-item${item.daDoc ? "" : " unread"}`;

                const title = document.createElement("span");

                title.className = "notification-item-title";

                title.textContent = item.tieuDe;

                const message = document.createElement("span");

                message.className = "notification-item-message";

                message.textContent = item.noiDung;

                const time = document.createElement("span");

                time.className = "notification-item-time";

                time.textContent = formatTime(item.ngayTao);

                button.append(title, message, time);

                button.addEventListener("click", () => {
                    markAsRead(item.id);
                });

                elements.list.appendChild(button);
            });

            window.lucide?.createIcons();
        }

        // -------------------------------------------------
        // 6. THÊM THÔNG BÁO MỚI
        // -------------------------------------------------

        function addNotification(payload) {
            const notification = normalizeNotification(payload);

            const exists = notifications.some(
                item => String(item.id) === notification.id
            );

            if (exists) {
                return;
            }

            notifications.unshift(notification);

            notifications = notifications.slice(
                0,
                MAX_NOTIFICATIONS
            );

            saveNotifications();

            updateBadge();

            renderNotifications();

            console.log(
                "Đã thêm thông báo Kỹ thuật:",
                notification
            );
        }

        // -------------------------------------------------
        // 7. ĐÁNH DẤU MỘT THÔNG BÁO ĐÃ ĐỌC
        // -------------------------------------------------

        function markAsRead(id) {
            notifications = notifications.map(item =>
                String(item.id) === String(id)
                    ? { ...item, daDoc: true }
                    : item
            );

            saveNotifications();

            updateBadge();

            renderNotifications();
        }

        // -------------------------------------------------
        // 8. ĐÁNH DẤU TẤT CẢ ĐÃ ĐỌC
        // -------------------------------------------------

        function markAllAsRead() {
            notifications = notifications.map(item => ({
                ...item,
                daDoc: true
            }));

            saveNotifications();

            updateBadge();

            renderNotifications();
        }

        // -------------------------------------------------
        // 9. ĐÓNG / MỞ CHUÔNG
        // -------------------------------------------------

        function setDropdown(open) {
            elements.dropdown.classList.toggle(
                "hidden",
                !open
            );

            elements.button.setAttribute(
                "aria-expanded",
                String(open)
            );

            if (open) {
                renderNotifications();
            }
        }

        elements.button.addEventListener("click", event => {
            event.stopPropagation();

            const isOpening =
                elements.dropdown.classList.contains("hidden");

            setDropdown(isOpening);
        });

        // -------------------------------------------------
        // 10. ĐÁNH DẤU TẤT CẢ ĐÃ ĐỌC
        // -------------------------------------------------

        elements.markAll?.addEventListener("click", event => {
            event.stopPropagation();

            markAllAsRead();
        });

        // -------------------------------------------------
        // 11. CLICK RA NGOÀI ĐỂ ĐÓNG
        // -------------------------------------------------

        document.addEventListener("click", event => {
            const menu = elements.button.closest(
                ".notification-menu"
            );

            if (menu && !menu.contains(event.target)) {
                setDropdown(false);
            }
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                setDropdown(false);
            }
        });

        // -------------------------------------------------
        // 12. LẮNG NGHE SOCKET TỪ technicalSocket.js
        // -------------------------------------------------

        window.addEventListener(
            "technical:notification",
            event => {
                addNotification(event.detail);
            }
        );

        // -------------------------------------------------
        // 13. KHỞI TẠO
        // -------------------------------------------------

        updateBadge();

        renderNotifications();

        window.TechnicalNotifications = {
            add: addNotification,
            markAsRead,
            markAllAsRead,
            render: renderNotifications,
            getAll: () => [...notifications],
            getUnreadCount
        };

        console.log(
            "Technical Notifications đã khởi tạo."
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initTechnicalNotifications
        );
    } else {
        initTechnicalNotifications();
    }

})();