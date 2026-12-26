
import * as staffDAO from "../DAO/staffDAO.js";

// =====================================================
// VALIDATION
// =====================================================

const validateStaff = (data, isUpdate = false) => {
    const {
        name,
        phone,
        email,
        role,
        username,
        password,
        status
    } = data;

    if (!name || !name.trim()) {
        return "Vui lòng nhập họ tên";
    }

    if (name.trim().length > 100) {
        return "Họ tên không được vượt quá 100 ký tự";
    }

    if (!phone || !phone.trim()) {
        return "Vui lòng nhập số điện thoại";
    }

    if (!/^[0-9]{9,15}$/.test(phone.trim())) {
        return "Số điện thoại không hợp lệ";
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return "Email không hợp lệ";
    }

    if (!["ADMIN", "KYTHUAT"].includes(role)) {
        return "Chức vụ không hợp lệ";
    }

    if (!username || !username.trim()) {
        return "Vui lòng nhập tên đăng nhập";
    }

    if (username.trim().length > 50) {
        return "Tên đăng nhập không được vượt quá 50 ký tự";
    }

    if (!isUpdate && (!password || !password.trim())) {
        return "Vui lòng nhập mật khẩu";
    }

    if (password && password.length > 255) {
        return "Mật khẩu không được vượt quá 255 ký tự";
    }

    if (!["ACTIVE", "INACTIVE"].includes(status)) {
        return "Trạng thái không hợp lệ";
    }

    return null;
};

const normalizeData = (data) => ({
    name: data.name.trim(),
    phone: data.phone.trim(),
    email: data.email?.trim() || null,
    role: data.role,
    username: data.username.trim(),
    password: data.password || "",
    status: data.status
});

const handleError = (res, error, defaultMessage) => {
    console.error(defaultMessage, error);

    const errors = {
        USERNAME_EXISTS: [409, "Tên đăng nhập đã tồn tại"],
        STAFF_NOT_FOUND: [404, "Không tìm thấy nhân viên"],
        ROLE_INVALID: [400, "Chức vụ không hợp lệ"],
        ROLE_CHANGE_NOT_ALLOWED: [400, "Không được thay đổi chức vụ nhân viên"],
        STATUS_INVALID: [400, "Trạng thái không hợp lệ"]
    };

    const matched = errors[error.message];

    if (matched) {
        return res.status(matched[0]).json({
            success: false,
            message: matched[1]
        });
    }

    return res.status(500).json({
        success: false,
        message: defaultMessage
    });
};

// =====================================================
// 1. SUMMARY
// =====================================================

export const getStaffSummary = async (req, res) => {
    try {
        const data = await staffDAO.getStaffSummary();

        return res.json({
            success: true,
            data
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể tải thống kê nhân viên"
        );
    }
};

// =====================================================
// 2. STAFF LIST
// =====================================================

export const getStaffList = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = "",
            role = "",
            status = ""
        } = req.query;

        if (!Number.isInteger(Number(page)) || Number(page) < 1) {
            return res.status(400).json({
                success: false,
                message: "Số trang không hợp lệ"
            });
        }

        if (!Number.isInteger(Number(limit)) ||
            Number(limit) < 1 ||
            Number(limit) > 100) {
            return res.status(400).json({
                success: false,
                message: "Số lượng mỗi trang không hợp lệ"
            });
        }

        if (!["", "ADMIN", "KYTHUAT"].includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Chức vụ không hợp lệ"
            });
        }

        if (!["", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái không hợp lệ"
            });
        }

        const result = await staffDAO.getStaffList({
            page,
            limit,
            search,
            role,
            status
        });

        return res.json({
            success: true,
            ...result
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể tải danh sách nhân viên"
        );
    }
};

// =====================================================
// 3. STAFF DETAIL
// =====================================================

export const getStaffDetail = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã nhân viên không hợp lệ"
            });
        }

        const data = await staffDAO.getStaffById(id);

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy nhân viên"
            });
        }

        return res.json({
            success: true,
            data
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể tải thông tin nhân viên"
        );
    }
};

// =====================================================
// 4. CREATE STAFF
// =====================================================

export const createStaff = async (req, res) => {
    try {
        const errorMessage = validateStaff(req.body);

        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const data = normalizeData(req.body);

        const id = await staffDAO.createStaff(data);

        return res.status(201).json({
            success: true,
            message: "Thêm nhân viên thành công",
            data: { id }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể thêm nhân viên"
        );
    }
};

// =====================================================
// 5. UPDATE STAFF
// =====================================================

export const updateStaff = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã nhân viên không hợp lệ"
            });
        }

        const errorMessage = validateStaff(req.body, true);

        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const data = normalizeData(req.body);

        await staffDAO.updateStaff(id, data);

        return res.json({
            success: true,
            message: "Cập nhật nhân viên thành công"
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể cập nhật nhân viên"
        );
    }
};

// =====================================================
// 6. UPDATE STATUS
// =====================================================

export const updateStaffStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { status } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã nhân viên không hợp lệ"
            });
        }

        if (!["ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái không hợp lệ"
            });
        }

        await staffDAO.updateStaffStatus(id, status);

        return res.json({
            success: true,
            message: status === "ACTIVE"
                ? "Đã kích hoạt tài khoản"
                : "Đã khóa tài khoản"
        });

    } catch (error) {
        return handleError(
            res,
            error,
            "Không thể cập nhật trạng thái nhân viên"
        );
    }
};
