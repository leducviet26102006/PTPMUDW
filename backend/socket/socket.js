
import { Server } from "socket.io";

let io;

export function initSocket(server, sessionMiddleware) {
    io = new Server(server);

    // Sử dụng chung session với Express
    io.engine.use(sessionMiddleware);

    // Kiểm tra quyền truy cập Socket
    io.use((socket, next) => {
        const session = socket.request.session;

        if (!session || session.role !== "ADMIN") {
            return next(new Error("Không có quyền truy cập"));
        }

        next();
    });

    io.on("connection", socket => {
        console.log("Admin đã kết nối Socket:", socket.id);

        // Đưa Admin vào phòng riêng
        socket.join("ADMIN");

        socket.on("disconnect", () => {
            console.log("Admin đã ngắt kết nối:", socket.id);
        });
    });

    return io;
}

export function getIO() {
    if (!io) {
        throw new Error("Socket.IO chưa được khởi tạo");
    }

    return io;
}
