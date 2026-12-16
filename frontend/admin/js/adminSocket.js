
(() => {
    const token = sessionStorage.getItem("qltn_access_token");

    if (!token) {
        console.warn("Không tìm thấy JWT. Socket.IO không kết nối.");
        return;
    }

    // Tránh tạo nhiều kết nối trên cùng một trang
    if (window.adminSocket) return;

    const socket = io({
        auth: {
            token: token
        }
    });

    window.adminSocket = socket;

    socket.on("connect", () => {
        console.log("Admin đã kết nối Socket.IO:", socket.id);
    });

    socket.on("connect_error", (error) => {
        console.error("Socket.IO lỗi:", error.message);
    });

    socket.on("notification:new", (notification) => {
        console.log("Nhận thông báo mới:", notification);

        // Sẽ tích hợp cập nhật chuông thông báo tại đây
    });

    socket.on("disconnect", (reason) => {
        console.log("Socket.IO đã ngắt kết nối:", reason);
    });
})();
