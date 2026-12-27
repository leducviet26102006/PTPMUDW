/* =====================================================
   TECHNICAL SOCKET - NHẬN THÔNG BÁO TỪ ADMIN
   ===================================================== */

(() => {
    "use strict";

    if (window.__technicalSocketInitialized) {
        return;
    }

    window.__technicalSocketInitialized = true;

    const token = sessionStorage.getItem("qltn_access_token");

    if (!token) {
        console.warn("Không tìm thấy JWT Kỹ thuật.");
        return;
    }

    if (typeof window.io !== "function") {
        console.error("Chưa tải Socket.IO client.");
        return;
    }

    const socket = window.io({
        auth: {
            token
        },
        withCredentials: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000
    });

    window.technicalSocket = socket;

    // -------------------------------------------------
    // 1. KẾT NỐI
    // -------------------------------------------------

    socket.on("connect", () => {
        console.log(
            "Technical Socket đã kết nối:",
            socket.id
        );
    });

    // -------------------------------------------------
    // 2. NHẬN THÔNG BÁO TỪ ADMIN
    // -------------------------------------------------

    socket.on("notification:new", payload => {
        console.log(
            "Kỹ thuật nhận thông báo từ Admin:",
            payload
        );

        window.dispatchEvent(
            new CustomEvent("technical:notification", {
                detail: payload
            })
        );
    });

    // -------------------------------------------------
    // 3. NGẮT KẾT NỐI
    // -------------------------------------------------

    socket.on("disconnect", reason => {
        console.warn(
            "Technical Socket đã ngắt kết nối:",
            reason
        );
    });

    // -------------------------------------------------
    // 4. LỖI KẾT NỐI
    // -------------------------------------------------

    socket.on("connect_error", error => {
        console.error(
            "Lỗi Technical Socket:",
            error.message
        );
    });

})();