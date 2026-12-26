(() => {
    "use strict";

    // Không tạo Socket.IO thứ hai trên cùng trang.
    if (window.adminSocket) return;

    if (typeof window.io !== "function") {
        console.error("[ADMIN SOCKET] Socket.IO client chưa được nạp.");
        return;
    }

    const getAccessToken = () => sessionStorage.getItem("qltn_access_token");
    let activeToken = getAccessToken();

    if (!activeToken) {
        console.warn("[ADMIN SOCKET] Không tìm thấy JWT. Socket.IO chưa kết nối.");
        return;
    }

    const socket = window.io({
        auth: { token: activeToken },
        autoConnect: false,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000
    });

    window.adminSocket = socket;

    // --------------------------------------------------------
    // Toast
    // --------------------------------------------------------
    function getToastContainer() {
        let container = document.getElementById("adminToastContainer");

        if (!container) {
            container = document.createElement("div");
            container.id = "adminToastContainer";
            Object.assign(container.style, {
                position: "fixed",
                top: "20px",
                right: "20px",
                zIndex: "99999",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                width: "min(380px, calc(100vw - 40px))",
                pointerEvents: "none"
            });
            document.body.appendChild(container);
        }

        return container;
    }

    function showToast(notification = {}) {
        const container = getToastContainer();
        const title = notification.TieuDe || notification.tieuDe || notification.title || "Thông báo mới";
        const message = notification.NoiDung || notification.noiDung || notification.message || "Bạn có một thông báo mới.";

        const toast = document.createElement("div");
        toast.className = "admin-live-toast";
        Object.assign(toast.style, {
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
            padding: "14px",
            borderRadius: "14px",
            border: "1px solid #e2e8f0",
            background: "#ffffff",
            color: "#1e293b",
            boxShadow: "0 12px 35px rgba(15, 23, 42, .18)",
            pointerEvents: "auto",
            opacity: "0",
            transform: "translateX(18px)",
            transition: "opacity .22s ease, transform .22s ease"
        });

        const iconBox = document.createElement("div");
        Object.assign(iconBox.style, {
            width: "40px",
            height: "40px",
            flex: "0 0 40px",
            display: "grid",
            placeItems: "center",
            borderRadius: "12px",
            background: "#dbeafe",
            color: "#2563eb"
        });

        const icon = document.createElement("i");
        icon.setAttribute("data-lucide", "bell-ring");
        icon.className = "w-5 h-5";
        iconBox.appendChild(icon);

        const content = document.createElement("div");
        content.style.cssText = "min-width:0;flex:1";

        const heading = document.createElement("p");
        heading.textContent = title;
        heading.style.cssText = "font-size:13px;font-weight:700;line-height:1.4";

        const body = document.createElement("p");
        body.textContent = message;
        body.style.cssText = "margin-top:4px;font-size:12px;line-height:1.5;color:#64748b;overflow-wrap:anywhere";
        content.append(heading, body);

        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.setAttribute("aria-label", "Đóng thông báo");
        closeButton.textContent = "×";
        closeButton.style.cssText = "border:0;background:transparent;color:#94a3b8;font-size:22px;line-height:1;cursor:pointer;padding:0 2px";

        toast.append(iconBox, content, closeButton);
        container.appendChild(toast);

        if (window.lucide) {
            window.lucide.createIcons({ nodes: [toast] });
        }

        // Đưa Toast vào trạng thái hiển thị trước khi báo cho animation.
        requestAnimationFrame(() => {
            toast.style.opacity = "1";
            toast.style.transform = "translateX(0)";

            window.dispatchEvent(new CustomEvent("qltn:toast-shown", {
                detail: { notification, toast }
            }));
        });

        let timeoutId = null;
        const removeToast = () => {
            if (!toast.isConnected) return;
            if (timeoutId) clearTimeout(timeoutId);
            toast.style.opacity = "0";
            toast.style.transform = "translateX(18px)";
            setTimeout(() => toast.remove(), 250);
        };

        closeButton.addEventListener("click", removeToast);
        timeoutId = setTimeout(removeToast, 5000);
        toast.addEventListener("mouseenter", () => clearTimeout(timeoutId));
        toast.addEventListener("mouseleave", () => {
            timeoutId = setTimeout(removeToast, 2500);
        });

        return toast;
    }

    // --------------------------------------------------------
    // Notification preferences
    // --------------------------------------------------------
    function isNotificationEnabled(notification) {
        const defaults = {
            notifyRepair: true,
            notifyContract: true,
            notifyPayment: true,
            notifyService: true
        };

        let settings = { ...defaults };
        try {
            const saved = localStorage.getItem("qltn_admin_settings");
            if (saved) settings = { ...defaults, ...JSON.parse(saved) };
        } catch (error) {
            console.error("[ADMIN SOCKET] Không đọc được cài đặt thông báo:", error);
        }

        const type = notification?.LoaiThongBao || notification?.loaiThongBao || notification?.type;
        const map = {
            YEU_CAU_SUA_CHUA: "notifyRepair",
            HOP_DONG: "notifyContract",
            THANH_TOAN: "notifyPayment",
            DANG_KY_DICH_VU: "notifyService"
        };

        const settingKey = map[type];
        return settingKey ? settings[settingKey] === true : false;
    }

    function updateNotificationCount() {
        document.querySelectorAll('[data-bind="notificationCount"]').forEach(element => {
            const current = Number(element.textContent.trim()) || 0;
            element.textContent = current + 1 > 99 ? "99+" : String(current + 1);
            element.classList.remove("hidden");
        });
    }

    function getNotificationType(notification) {
        return notification?.LoaiThongBao || notification?.loaiThongBao || notification?.type || "";
    }

    // --------------------------------------------------------
    // Socket events
    // --------------------------------------------------------
    socket.on("connect", () => {
        console.log("[ADMIN SOCKET] Connected:", socket.id);
    });

    socket.on("connect_error", error => {
        console.error("[ADMIN SOCKET] Connection error:", error.message);
    });

    socket.on("disconnect", reason => {
        console.warn("[ADMIN SOCKET] Disconnected:", reason);
    });

    socket.on("notification:new", notification => {
        if (!notification || typeof notification !== "object") return;

        const type = getNotificationType(notification);
        console.log("[ADMIN SOCKET] Notification received:", notification);

        // Event nghiệp vụ luôn được gửi trước, không phụ thuộc Toast bật/tắt.
        if (type === "YEU_CAU_SUA_CHUA") {
            window.dispatchEvent(new CustomEvent("qltn:repair-notification", {
                detail: notification
            }));
        }

        // Chỉ hiển thị Toast khi người quản trị bật loại thông báo này.
        if (!isNotificationEnabled(notification)) return;

        updateNotificationCount();
        showToast(notification);
    });

    window.addEventListener("qltn:token-refreshed", event => {
        const newToken = event.detail?.accessToken;
        if (!newToken || newToken === activeToken) return;

        activeToken = newToken;
        socket.auth = { token: newToken };
        if (socket.connected) socket.disconnect();
        socket.connect();
    });

    socket.connect();
})();
