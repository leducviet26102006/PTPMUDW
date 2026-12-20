
(() => {
    // =====================================================
    // QLTN - ADMIN SOCKET.IO
    // =====================================================

    // Tránh khởi tạo nhiều Socket.IO trên cùng một trang
    if (window.adminSocket) {
        return;
    }

    const getAccessToken = () => {
        return sessionStorage.getItem("qltn_access_token");
    };

    let token = getAccessToken();

    if (!token) {
        console.warn("Không tìm thấy JWT. Socket.IO không kết nối.");
        return;
    }

    // =====================================================
    // SOCKET INITIALIZATION
    // =====================================================

    const socket = io({
        auth: { token },
        autoConnect: false
    });

    window.adminSocket = socket;

    // Kết nối lần đầu
    socket.connect();

    // =====================================================
    // TOKEN SYNCHRONIZATION
    // =====================================================

    window.addEventListener("qltn:token-refreshed", (event) => {
        const newToken = event.detail?.accessToken;

        if (!newToken) return;

        console.log("Socket.IO nhận Access Token mới.");

        // Cập nhật token cho lần handshake tiếp theo
        socket.auth = {
            token: newToken
        };

        // Chỉ kết nối lại khi token thực sự thay đổi
        if (socket.connected) {
            socket.disconnect();
            socket.connect();
        }
    });

    // =====================================================
    // TOAST CONTAINER
    // =====================================================

    function getToastContainer() {
        let container = document.getElementById("adminToastContainer");

        if (!container) {
            container = document.createElement("div");

            container.id = "adminToastContainer";

            container.className = `
                fixed top-5 right-5 z-[9999]
                flex flex-col gap-3
                w-[calc(100%-2rem)] max-w-sm
                pointer-events-none
            `;

            document.body.appendChild(container);
        }

        return container;
    }

    // =====================================================
    // SHOW TOAST
    // =====================================================

    function showToast(notification = {}) {
        const container = getToastContainer();

        const title =
            notification.TieuDe ||
            notification.tieuDe ||
            notification.title ||
            "Thông báo mới";

        const message =
            notification.NoiDung ||
            notification.noiDung ||
            notification.message ||
            "Bạn có một thông báo mới.";

        const toast = document.createElement("div");

        toast.className = `
            pointer-events-auto
            flex items-start gap-3
            p-4 rounded-xl
            bg-white text-slate-800
            border border-slate-200
            shadow-xl
            animate-[toastIn_.25s_ease-out]
        `;

        const icon = document.createElement("div");

        icon.className = `
            shrink-0 w-10 h-10 rounded-full
            bg-blue-100 text-blue-600
            flex items-center justify-center
        `;

        icon.innerHTML = `
            <i data-lucide="bell" class="w-5 h-5"></i>
        `;

        const content = document.createElement("div");
        content.className = "min-w-0 flex-1";

        const heading = document.createElement("p");
        heading.className = "font-semibold text-sm";
        heading.textContent = title;

        const body = document.createElement("p");
        body.className = "text-sm text-slate-500 mt-1 break-words";
        body.textContent = message;

        content.append(heading, body);

        const closeButton = document.createElement("button");

        closeButton.type = "button";
        closeButton.className = "text-slate-400 hover:text-slate-700";

        closeButton.innerHTML = `
            <i data-lucide="x" class="w-4 h-4"></i>
        `;

        closeButton.setAttribute("aria-label", "Đóng thông báo");

        toast.append(icon, content, closeButton);
        container.appendChild(toast);

        if (window.lucide) {
            window.lucide.createIcons({
                nodes: [toast]
            });
        }

        const removeToast = () => {
            if (!toast.isConnected) return;

            toast.style.transition = "opacity .2s, transform .2s";
            toast.style.opacity = "0";
            toast.style.transform = "translateX(20px)";

            setTimeout(() => toast.remove(), 200);
        };

        closeButton.addEventListener("click", removeToast);

        const timeout = setTimeout(removeToast, 5000);

        toast.addEventListener("mouseenter", () => {
            clearTimeout(timeout);
        });
    }

    // =====================================================
    // UPDATE NOTIFICATION COUNT
    // =====================================================

    function updateNotificationCount() {
        document
            .querySelectorAll('[data-bind="notificationCount"]')
            .forEach(element => {
                const current = Number(element.textContent.trim()) || 0;
                const next = current + 1;

                element.textContent = next > 99 ? "99+" : next;

                element.classList.remove("hidden");
            });
    }

    // =====================================================
    // NOTIFICATION SETTINGS
    // =====================================================

    function isNotificationEnabled(notification) {
        const STORAGE_KEY = "qltn_admin_settings";

        const defaultSettings = {
            notifyRepair: true,
            notifyContract: true,
            notifyPayment: true,
            notifyService: true
        };

        let settings = { ...defaultSettings };

        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (saved) {
                settings = {
                    ...defaultSettings,
                    ...JSON.parse(saved)
                };
            }
        } catch (error) {
            console.error(
                "Không đọc được cài đặt thông báo:",
                error
            );
        }

        const type =
            notification.LoaiThongBao ||
            notification.loaiThongBao ||
            notification.type;

        const notificationSettings = {
            YEU_CAU_SUA_CHUA: "notifyRepair",
            HOP_DONG: "notifyContract",
            THANH_TOAN: "notifyPayment",
            DANG_KY_DICH_VU: "notifyService"
        };

        const settingKey = notificationSettings[type];

        if (!settingKey) {
            console.warn(
                "Loại thông báo chưa được hỗ trợ:",
                type
            );

            return false;
        }

        return settings[settingKey] === true;
    }

    // =====================================================
    // SOCKET EVENTS
    // =====================================================

    // Kết nối thành công
    socket.on("connect", () => {
        console.log(
            "Socket.IO đã kết nối:",
            socket.id
        );
    });

    // Nhận thông báo mới
    socket.on("notification:new", (notification) => {
        console.log("Nhận thông báo mới:", notification);

        if (!isNotificationEnabled(notification)) {
            return;
        }

        updateNotificationCount();

        showToast(notification);

        const type =
            notification.LoaiThongBao ||
            notification.loaiThongBao ||
            notification.type;

        switch (type) {
            case "DANG_KY_DICH_VU":
                console.log(
                    "Có đăng ký dịch vụ mới:",
                    notification.MaDangKy
                );
                break;

            case "YEU_CAU_SUA_CHUA":
                console.log("Có yêu cầu sửa chữa mới");
                break;

            case "HOP_DONG":
                console.log("Có cập nhật hợp đồng");
                break;

            case "THANH_TOAN":
                console.log("Có cập nhật thanh toán");
                break;
        }
    });

    // Lỗi kết nối
    socket.on("connect_error", (error) => {
        console.error(
            "Socket.IO lỗi:",
            error.message
        );
    });

    // Ngắt kết nối
    socket.on("disconnect", (reason) => {
        console.log(
            "Socket.IO đã ngắt kết nối:",
            reason
        );
    });

})();
