
import * as serviceDAO from "../DAO/serviceDAO.js";

const SERVICE_TYPES = [
    "GUI_XE",
    "VE_SINH",
    "SUA_CHUA",
    "TIEN_ICH",
    "SINH_HOAT",
    "KHAC"
];

const SERVICE_STATUSES = ["HOAT_DONG", "NGUNG"];

const parseId = (value) => {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const validateService = (body) => {
    const {
        tenDichVu,
        moTa,
        donGia,
        donViTinh,
        loaiDichVu
    } = body;

    if (!tenDichVu || !tenDichVu.trim()) {
        return "Tên dịch vụ không được để trống";
    }

    if (tenDichVu.trim().length > 100) {
        return "Tên dịch vụ không được vượt quá 100 ký tự";
    }

    if (moTa && moTa.length > 500) {
        return "Mô tả không được vượt quá 500 ký tự";
    }

    if (
        donGia === "" ||
        donGia === null ||
        donGia === undefined ||
        !Number.isFinite(Number(donGia)) ||
        Number(donGia) < 0 ||
        Number(donGia) > 9999999999999999
    ) {
        return "Đơn giá không hợp lệ";
    }

    if (donViTinh && donViTinh.length > 30) {
        return "Đơn vị tính không được vượt quá 30 ký tự";
    }

    if (!SERVICE_TYPES.includes(loaiDichVu)) {
        return "Loại dịch vụ không hợp lệ";
    }

    return null;
};


// =====================================================
// THỐNG KÊ
// GET /api/admin/services/summary
// =====================================================
export const getServiceSummary = async (req, res) => {
    try {
        const data = await serviceDAO.getServiceSummary();

        res.json({
            success: true,
            data
        });
    } catch (error) {
        console.error("getServiceSummary:", error);

        res.status(500).json({
            success: false,
            message: "Không thể tải thống kê dịch vụ"
        });
    }
};


// =====================================================
// DANH SÁCH DỊCH VỤ
// GET /api/admin/services
// =====================================================
export const getServices = async (req, res) => {
    try {
        const {
            search = "",
            type = "",
            status = ""
        } = req.query;

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        if (search.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Từ khóa tìm kiếm quá dài"
            });
        }

        if (type && !SERVICE_TYPES.includes(type)) {
            return res.status(400).json({
                success: false,
                message: "Loại dịch vụ không hợp lệ"
            });
        }

        if (status && !SERVICE_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái dịch vụ không hợp lệ"
            });
        }

        const result = await serviceDAO.getServices({
            search,
            type,
            status,
            page,
            limit
        });

        res.json({
            success: true,
            data: result.data,
            pagination: {
                page,
                limit,
                total: result.total,
                totalPages: Math.ceil(result.total / limit)
            }
        });
    } catch (error) {
        console.error("getServices:", error);

        res.status(500).json({
            success: false,
            message: "Không thể tải danh sách dịch vụ"
        });
    }
};


// =====================================================
// CHI TIẾT DỊCH VỤ
// GET /api/admin/services/:id
// =====================================================
export const getServiceDetail = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Mã dịch vụ không hợp lệ"
            });
        }

        const data = await serviceDAO.getServiceById(id);

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy dịch vụ"
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (error) {
        console.error("getServiceDetail:", error);

        res.status(500).json({
            success: false,
            message: "Không thể lấy thông tin dịch vụ"
        });
    }
};


// =====================================================
// THÊM DỊCH VỤ
// POST /api/admin/services
// =====================================================
export const createService = async (req, res) => {
    try {
        const error = validateService(req.body);

        if (error) {
            return res.status(400).json({
                success: false,
                message: error
            });
        }

        const data = await serviceDAO.createService({
            tenDichVu: req.body.tenDichVu.trim(),
            moTa: req.body.moTa?.trim() || null,
            donGia: Number(req.body.donGia),
            donViTinh: req.body.donViTinh?.trim() || null,
            loaiDichVu: req.body.loaiDichVu
        });

        res.status(201).json({
            success: true,
            message: "Thêm dịch vụ thành công",
            data
        });
    } catch (error) {
        console.error("createService:", error);

        res.status(500).json({
            success: false,
            message: "Không thể thêm dịch vụ"
        });
    }
};


// =====================================================
// CẬP NHẬT DỊCH VỤ
// PUT /api/admin/services/:id
// =====================================================
export const updateService = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Mã dịch vụ không hợp lệ"
            });
        }

        const error = validateService(req.body);

        if (error) {
            return res.status(400).json({
                success: false,
                message: error
            });
        }

        const exists = await serviceDAO.getServiceById(id);

        if (!exists) {
            return res.status(404).json({
                success: false,
                message: "Dịch vụ không tồn tại hoặc đã bị xóa"
            });
        }

        const updated = await serviceDAO.updateService(id, {
            tenDichVu: req.body.tenDichVu.trim(),
            moTa: req.body.moTa?.trim() || null,
            donGia: Number(req.body.donGia),
            donViTinh: req.body.donViTinh?.trim() || null,
            loaiDichVu: req.body.loaiDichVu
        });

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Không thể cập nhật dịch vụ"
            });
        }

        res.json({
            success: true,
            message: "Cập nhật dịch vụ thành công"
        });
    } catch (error) {
        console.error("updateService:", error);

        res.status(500).json({
            success: false,
            message: "Không thể cập nhật dịch vụ"
        });
    }
};


// =====================================================
// XÓA MỀM
// DELETE /api/admin/services/:id
// =====================================================
export const deleteService = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Mã dịch vụ không hợp lệ"
            });
        }

        const deleted = await serviceDAO.softDeleteService(id);

        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: "Dịch vụ không tồn tại hoặc đã được xóa"
            });
        }

        res.json({
            success: true,
            message: "Đã xóa dịch vụ khỏi danh sách quản lý"
        });
    } catch (error) {
        console.error("deleteService:", error);

        res.status(500).json({
            success: false,
            message: "Không thể xóa dịch vụ"
        });
    }
};


// =====================================================
// THAY ĐỔI TRẠNG THÁI
// PATCH /api/admin/services/:id/status
// =====================================================
export const changeServiceStatus = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        const { trangThai } = req.body;

        if (!id || !SERVICE_STATUSES.includes(trangThai)) {
            return res.status(400).json({
                success: false,
                message: "Thông tin trạng thái không hợp lệ"
            });
        }

        const updated = await serviceDAO.updateServiceStatus(
            id,
            trangThai
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy dịch vụ"
            });
        }

        res.json({
            success: true,
            message: trangThai === "HOAT_DONG"
                ? "Đã kích hoạt dịch vụ"
                : "Đã tạm ngừng dịch vụ"
        });
    } catch (error) {
        console.error("changeServiceStatus:", error);

        res.status(500).json({
            success: false,
            message: "Không thể thay đổi trạng thái dịch vụ"
        });
    }
};


// =====================================================
// DANH SÁCH ĐĂNG KÝ
// GET /api/admin/services/registrations
// =====================================================
export const getRegistrations = async (req, res) => {
    try {
        const search = req.query.search || "";
        const status = req.query.status || "";

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const allowedStatuses = [
            "CHO_DUYET",
            "DA_DUYET",
            "TU_CHOI",
            "DANG_SU_DUNG",
            "DA_HUY",
            "HOAN_THANH"
        ];

        if (search.length > 200) {
            return res.status(400).json({
                success: false,
                message: "Từ khóa tìm kiếm quá dài"
            });
        }

        if (status && !allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái đăng ký không hợp lệ"
            });
        }

        const result = await serviceDAO.getRegistrations({
            search,
            status,
            page,
            limit
        });

        res.json({
            success: true,
            data: result.data,
            pagination: {
                page,
                limit,
                total: result.total,
                totalPages: Math.ceil(result.total / limit)
            }
        });
    } catch (error) {
        console.error("getRegistrations:", error);

        res.status(500).json({
            success: false,
            message: "Không thể tải danh sách đăng ký"
        });
    }
};


// =====================================================
// XÁC NHẬN / TỪ CHỐI ĐĂNG KÝ
// PATCH /api/admin/services/registrations/:id/status
// =====================================================
export const changeRegistrationStatus = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        const { trangThai } = req.body;

        if (!id || !["DA_DUYET", "TU_CHOI"].includes(trangThai)) {
            return res.status(400).json({
                success: false,
                message: "Thông tin xử lý đăng ký không hợp lệ"
            });
        }

        const updated = await serviceDAO.updateRegistrationStatus(
            id,
            trangThai
        );

        if (!updated) {
            return res.status(400).json({
                success: false,
                message: "Đăng ký không tồn tại hoặc đã được xử lý"
            });
        }

        res.json({
            success: true,
            message: trangThai === "DA_DUYET"
                ? "Đã xác nhận đăng ký"
                : "Đã từ chối đăng ký"
        });
    } catch (error) {
        console.error("changeRegistrationStatus:", error);

        res.status(500).json({
            success: false,
            message: "Không thể xử lý đăng ký"
        });
    }
};
