
import { Server } from "socket.io";
import jwt from "jsonwebtoken";

let io = null;

// Khởi tạo Socket.IO
export const initSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: true,
            credentials: true
        }
    });

    // Xác thực JWT trước khi cho phép kết nối
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("UNAUTHORIZED"));
            }

            const decoded = jwt.verify(
                token,
                process.env.JWT_ACCESS_SECRET
            );

            // Chỉ cho phép Admin kết nối
            if (Number(decoded.role) !== 4) {
                return next(new Error("FORBIDDEN"));
            }

            // Lưu thông tin tài khoản vào socket
            socket.user = {
                id: decoded.id,
                username: decoded.username,
                role: decoded.role
            };

            next();

        } catch (error) {
            return next(new Error("UNAUTHORIZED"));
        }
    });

    // Xử lý khi Admin kết nối thành công
    io.on("connection", (socket) => {
        console.log(
            `Admin ${socket.user.username} đã kết nối Socket.IO`
        );

        // Đưa Admin vào phòng chung
        socket.join("admins");

        // Khi Admin ngắt kết nối
        socket.on("disconnect", (reason) => {
            console.log(
                `Admin ${socket.user.username} đã ngắt kết nối: ${reason}`
            );
        });
    });

    console.log("Socket.IO đã khởi tạo thành công");

    return io;
};


// Gửi thông báo đến tất cả Admin đang online
export const emitToAdmins = (event, data) => {
    if (!io) {
        console.error("Socket.IO chưa được khởi tạo");
        return false;
    }

    io.to("admins").emit(event, data);

    return true;
};


// Lấy instance Socket.IO nếu cần sử dụng
export const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO chưa được khởi tạo");
    }

    return io;
};
