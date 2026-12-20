
(() => {
    // Lấy JWT của cư dân
    const token = sessionStorage.getItem("qltn_access_token");

    if (!token) {
        console.warn("Không tìm thấy JWT. Resident Socket.IO không kết nối.");
        return;
    }

    // Tránh tạo nhiều kết nối trên cùng một trang
    if (window.residentSocket) {
        return;
    }

    // Kết nối Socket.IO
    const socket = io({
        auth: {
            token: token
        }
    });

    // Lưu socket vào window để các trang có thể sử dụng
    window.residentSocket = socket;

    // Kết nối thành công
    socket.on("connect", () => {
        console.log(
            "Cư dân đã kết nối Socket.IO:",
            socket.id
        );
    });

    // Lỗi kết nối
    socket.on("connect_error", (error) => {
        console.error(
            "Resident Socket.IO lỗi:",
            error.message
        );
    });

    // Nhận thông báo mới từ Backend
    socket.on("notification:new", (notification) => {
        console.log("Nhận thông báo mới:", notification);

        // Chuyển thông báo cho giao diện Dashboard xử lý
        window.dispatchEvent(
            new CustomEvent("resident:notification", {
                detail: notification
            })
        );
    });

    // Ngắt kết nối
    socket.on("disconnect", (reason) => {
        console.log(
            "Resident Socket.IO đã ngắt kết nối:",
            reason
        );
    });

})();
