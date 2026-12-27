
import { Server } from "socket.io";
import jwt from "jsonwebtoken";

let io = null;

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

            const role = Number(decoded.role);

            if (![1, 2, 3, 4].includes(role)) {
                return next(new Error("FORBIDDEN"));
            }

            socket.user = {
                id: decoded.id,
                username: decoded.username,
                role
            };

            next();

        } catch (error) {
            return next(new Error("UNAUTHORIZED"));
        }
    });

    // Xử lý khi người dùng kết nối thành công
    io.on("connection", (socket) => {
        const { id, username, role } = socket.user;

        console.log(
            `[SOCKET] Tài khoản ${username} (role ${role}) đã kết nối Socket.IO`
        );

        // Phân phòng theo vai trò
        switch (role) {
            case 1:
                socket.join("cudan");

                // Phòng riêng của từng tài khoản cư dân
                socket.join(`resident:${id}`);
                break;

            case 2:
                socket.join("congty");
                break;

            case 3:
                socket.join(`technician:${id}`);
                break;

            case 4:
                socket.join("admins");
                break;
        }

        // Ngắt kết nối
        socket.on("disconnect", (reason) => {
            console.log(
                `[SOCKET] Tài khoản ${username} đã ngắt kết nối: ${reason}`
            );
        });
    });

    console.log("Socket.IO đã khởi tạo thành công");

    return io;
};


// ================================================
// GỬI THÔNG BÁO ĐẾN TẤT CẢ ADMIN
// ================================================

export const emitToAdmins = (event, data) => {
    if (!io) {
        console.error("Socket.IO chưa được khởi tạo");
        return false;
    }

    io.to("admins").emit(event, data);

    return true;
};


// ================================================
// GỬI THÔNG BÁO THEO VAI TRÒ
// ================================================

export const emitToUser = ({ roles, event, data }) => {
    if (!io) {
        console.error("Socket.IO chưa được khởi tạo");
        return false;
    }

    if (!Array.isArray(roles) || !event) {
        console.error("[SOCKET] Thiếu roles hoặc event");
        return false;
    }

    const roleRooms = {
        CUDAN: "cudan",
        CONGTY: "congty",
        KYTHUAT: "kythuat",
        ADMIN: "admins"
    };

    const rooms = roles
        .map(role => roleRooms[String(role).toUpperCase()])
        .filter(Boolean);

    if (rooms.length === 0) {
        console.error("[SOCKET] Không tìm thấy phòng Socket.IO phù hợp");
        return false;
    }

    io.to(rooms).emit(event, data);

    return true;
};


// ================================================
// GỬI THÔNG BÁO ĐẾN CƯ DÂN CỤ THỂ
// ================================================

export const emitToAccounts = ({ accountIds, event, data }) => {
    if (!io) {
        console.error("Socket.IO chưa được khởi tạo");
        return false;
    }

    if (!Array.isArray(accountIds) || !event) {
        console.error("[SOCKET] Thiếu accountIds hoặc event");
        return false;
    }

    const rooms = [
        ...new Set(
            accountIds
                .filter(id => id !== null && id !== undefined)
                .map(id => `resident:${id}`)
        )
    ];

    if (rooms.length === 0) {
        console.error("[SOCKET] Không tìm thấy tài khoản nhận thông báo");
        return false;
    }

    io.to(rooms).emit(event, data);

    console.log("[SOCKET] Đã gửi sự kiện đến:", rooms);

    return true;
};

// ================================================
// LẤY INSTANCE SOCKET.IO
// ================================================

export const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO chưa được khởi tạo");
    }

    return io;
};

// ================================================
// GỬI THÔNG BÁO ĐẾN KỸ THUẬT VIÊN CỤ THỂ
// ================================================

export const emitToTechnician = ({ technicianId, event, data }) => {
    if (!io) {
        console.error("Socket.IO chưa được khởi tạo");
        return false;
    }

    if (!technicianId || !event) {
        console.error("[SOCKET] Thiếu technicianId hoặc event");
        return false;
    }

    io.to(`technician:${technicianId}`).emit(event, data);

    return true;
};
