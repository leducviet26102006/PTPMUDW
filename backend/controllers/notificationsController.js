
import {
    getNotificationsByAccount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    countUnreadNotifications
} from "../DAO/notificationsDAO.js";

// Lấy mã tài khoản từ thông tin JWT
const getAccountId = (req) => {
    return Number(
        req.user?.MaTaiKhoan ??
        req.user?.maTaiKhoan ??
        req.user?.id
    );
};

// GET /notifications
export const getNotifications = async (req, res, next) => {
    try {
        const maTaiKhoan = getAccountId(req);

        if (!Number.isInteger(maTaiKhoan) || maTaiKhoan <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản đăng nhập."
            });
        }

        const [notifications, unreadCount] = await Promise.all([
            getNotificationsByAccount(maTaiKhoan),
            countUnreadNotifications(maTaiKhoan)
        ]);

        return res.status(200).json({
            success: true,
            notifications,
            unreadCount
        });

    } catch (error) {
        next(error);
    }
};

// PATCH /notifications/:id/read
export const markAsRead = async (req, res, next) => {
    try {
        const maTaiKhoan = getAccountId(req);
        const maThongBao = Number(req.params.id);

        if (!Number.isInteger(maTaiKhoan) || maTaiKhoan <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản."
            });
        }

        if (!Number.isInteger(maThongBao) || maThongBao <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã thông báo không hợp lệ."
            });
        }

        const affectedRows = await markNotificationAsRead(
            maThongBao,
            maTaiKhoan
        );

        if (affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Thông báo không tồn tại hoặc đã được đọc."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Đã đánh dấu thông báo là đã đọc."
        });

    } catch (error) {
        next(error);
    }
};

// PATCH /notifications/read-all
export const markAllAsRead = async (req, res, next) => {
    try {
        const maTaiKhoan = getAccountId(req);

        if (!Number.isInteger(maTaiKhoan) || maTaiKhoan <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản."
            });
        }

        const affectedRows = await markAllNotificationsAsRead(
            maTaiKhoan
        );

        return res.status(200).json({
            success: true,
            message: "Đã đánh dấu tất cả thông báo là đã đọc.",
            affectedRows
        });

    } catch (error) {
        next(error);
    }
};
