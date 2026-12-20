import * as serviceDAO from "../DAO/serviceDAO.js";
import { emitToUser } from "../socket/socket.js";

const SERVICE_TYPES = [
    "GUI_XE",
    "VE_SINH",
    "SUA_CHUA",
    "TIEN_ICH",
    "SINH_HOAT",
    "KHAC"
];

const SERVICE_STATUSES = [
    "HOAT_DONG",
    "NGUNG"
];

const REGISTRATION_STATUSES = [
    "CHO_DUYET",
    "DA_DUYET",
    "TU_CHOI",
    "DANG_SU_DUNG",
    "DA_HUY",
    "HOAN_THANH"
];

const PAGE_DEFAULT = 10;
const PAGE_MAX = 100;

const parseId = (value) => {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0
        ? id
        : null;
};

const parsePagination = (query) => {
    const page = Math.max(
        1,
        Number.parseInt(query.page, 10) || 1
    );

    const limit = Math.min(
        PAGE_MAX,
        Math.max(
            1,
            Number.parseInt(query.limit, 10) || PAGE_DEFAULT
        )
    );

    return { page, limit };
};

const validateService = (body = {}) => {
    const {
        tenDichVu,
        moTa,
        donGia,
        donViTinh,
        loaiDichVu
    } = body;

    if (
        typeof tenDichVu !== "string" ||
        !tenDichVu.trim()
    ) {
        return "Tên dịch vụ không được để trống";
    }

    if (tenDichVu.trim().length > 100) {
        return "Tên dịch vụ không được vượt quá 100 ký tự";
    }

    if (
        moTa !== undefined &&
        moTa !== null &&
        typeof moTa !== "string"
    ) {
        return "Mô tả không hợp lệ";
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

    if (
        donViTinh !== undefined &&
        donViTinh !== null &&
        typeof donViTinh !== "string"
    ) {
        return "Đơn vị tính không hợp lệ";
    }

    if (donViTinh && donViTinh.trim().length > 30) {
        return "Đơn vị tính không được vượt quá 30 ký tự";
    }

    if (!SERVICE_TYPES.includes(loaiDichVu)) {
        return "Loại dịch vụ không hợp lệ";
    }

    return null;
};

const getServicePayload = (body) => ({
    tenDichVu: body.tenDichVu.trim(),
    moTa: body.moTa?.trim() || null,
    donGia: Number(body.donGia),
    donViTinh: body.donViTinh?.trim() || null,
    loaiDichVu: body.loaiDichVu
});

const sendError = (res, status, message) => {
    return res.status(status).json({
        success: false,
        message
    });
};

export const getServiceSummary = async (req, res) => {
    try {
        const data = await serviceDAO.getServiceSummary();

        return res.json({
            success: true,
            data
        });

    } catch (error) {
        console.error("getServiceSummary:", error);

        return sendError(
            res,
            500,
            "Không thể tải thống kê dịch vụ"
        );
    }
};


export const getServices = async (req, res) => {
    try {
        const {
            search = "",
            type = "",
            status = ""
        } = req.query;

        const { page, limit } = parsePagination(req.query);

        if (typeof search !== "string" || search.length > 100) {
            return sendError(
                res,
                400,
                "Từ khóa tìm kiếm không hợp lệ"
            );
        }

        if (type && !SERVICE_TYPES.includes(type)) {
            return sendError(
                res,
                400,
                "Loại dịch vụ không hợp lệ"
            );
        }

        if (status && !SERVICE_STATUSES.includes(status)) {
            return sendError(
                res,
                400,
                "Trạng thái dịch vụ không hợp lệ"
            );
        }

        const result = await serviceDAO.getServices({
            search: search.trim(),
            type,
            status,
            page,
            limit
        });

        return res.json({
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

        return sendError(
            res,
            500,
            "Không thể tải danh sách dịch vụ"
        );
    }
};

export const getServiceDetail = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return sendError(
                res,
                400,
                "Mã dịch vụ không hợp lệ"
            );
        }

        const data = await serviceDAO.getServiceById(id);

        if (!data) {
            return sendError(
                res,
                404,
                "Không tìm thấy dịch vụ"
            );
        }

        return res.json({
            success: true,
            data
        });

    } catch (error) {
        console.error("getServiceDetail:", error);

        return sendError(
            res,
            500,
            "Không thể lấy thông tin dịch vụ"
        );
    }
};


export const createService = async (req, res) => {
    try {
        const validationError = validateService(req.body);

        if (validationError) {
            return sendError(
                res,
                400,
                validationError
            );
        }

        // 1. Lưu dịch vụ vào database
        const data = await serviceDAO.createService(
            getServicePayload(req.body)
        );

        // 2. Phát thông báo Socket.IO
        // Gửi đến CUDAN và CONGTY
        // Không gửi ADMIN và KYTHUAT
        try {
            emitToUser({
                roles: ["CUDAN", "CONGTY"],
                event: "notification:new",
                data: {
                    loaiThongBao: "DICH_VU_MOI",
                    tieuDe: "Dịch vụ mới được mở đăng ký",
                    noiDung: `Ban quản lý vừa cung cấp dịch vụ ${req.body.tenDichVu.trim()}. Vui lòng truy cập mục Dịch vụ để xem chi tiết.`,
                    maDichVu: data?.MaDichVu ?? null,
                    ngayTao: new Date()
                }
            });
        } catch (socketError) {
            console.error(
                "Lỗi phát thông báo dịch vụ qua Socket:",
                socketError
            );
        }

        // 3. Trả kết quả
        return res.status(201).json({
            success: true,
            message: "Thêm dịch vụ thành công",
            data
        });

    } catch (error) {
        console.error("createService:", error);

        return sendError(
            res,
            500,
            "Không thể thêm dịch vụ"
        );
    }
};

export const updateService = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return sendError(
                res,
                400,
                "Mã dịch vụ không hợp lệ"
            );
        }

        const validationError = validateService(req.body);

        if (validationError) {
            return sendError(
                res,
                400,
                validationError
            );
        }

        const exists = await serviceDAO.getServiceById(id);

        if (!exists) {
            return sendError(
                res,
                404,
                "Dịch vụ không tồn tại hoặc đã bị xóa"
            );
        }

        const updated = await serviceDAO.updateService(
            id,
            getServicePayload(req.body)
        );

        if (!updated) {
            return sendError(
                res,
                404,
                "Không thể cập nhật dịch vụ"
            );
        }

        return res.json({
            success: true,
            message: "Cập nhật dịch vụ thành công"
        });

    } catch (error) {
        console.error("updateService:", error);

        return sendError(
            res,
            500,
            "Không thể cập nhật dịch vụ"
        );
    }
};


export const deleteService = async (req, res) => {
    try {
        const id = parseId(req.params.id);

        if (!id) {
            return sendError(
                res,
                400,
                "Mã dịch vụ không hợp lệ"
            );
        }

        const deleted = await serviceDAO.softDeleteService(id);

        if (!deleted) {
            return sendError(
                res,
                404,
                "Dịch vụ không tồn tại hoặc đã được xóa"
            );
        }

        return res.json({
            success: true,
            message: "Đã xóa dịch vụ khỏi danh sách quản lý"
        });

    } catch (error) {
        console.error("deleteService:", error);

        return sendError(
            res,
            500,
            "Không thể xóa dịch vụ"
        );
    }
};

export const changeServiceStatus = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        const { trangThai } = req.body;

        if (!id) {
            return sendError(
                res,
                400,
                "Mã dịch vụ không hợp lệ"
            );
        }

        if (!SERVICE_STATUSES.includes(trangThai)) {
            return sendError(
                res,
                400,
                "Trạng thái dịch vụ không hợp lệ"
            );
        }

        const updated = await serviceDAO.updateServiceStatus(
            id,
            trangThai
        );

        if (!updated) {
            return sendError(
                res,
                404,
                "Không tìm thấy dịch vụ"
            );
        }

        return res.json({
            success: true,
            message: trangThai === "HOAT_DONG"
                ? "Đã kích hoạt dịch vụ"
                : "Đã tạm ngừng dịch vụ"
        });

    } catch (error) {
        console.error("changeServiceStatus:", error);

        return sendError(
            res,
            500,
            "Không thể thay đổi trạng thái dịch vụ"
        );
    }
};


export const getRegistrations = async (req, res) => {
    try {
        const search = req.query.search || "";
        const status = req.query.status || "";

        const { page, limit } = parsePagination(req.query);

        if (typeof search !== "string" || search.length > 200) {
            return sendError(
                res,
                400,
                "Từ khóa tìm kiếm không hợp lệ"
            );
        }

        if (
            status &&
            !REGISTRATION_STATUSES.includes(status)
        ) {
            return sendError(
                res,
                400,
                "Trạng thái đăng ký không hợp lệ"
            );
        }

        const result = await serviceDAO.getRegistrations({
            search: search.trim(),
            status,
            page,
            limit
        });

        return res.json({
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

        return sendError(
            res,
            500,
            "Không thể tải danh sách đăng ký"
        );
    }
};

export const changeRegistrationStatus = async (req, res) => {
    try {
        const id = parseId(req.params.id);
        const { trangThai } = req.body;

        if (!id) {
            return sendError(
                res,
                400,
                "Mã đăng ký không hợp lệ"
            );
        }

        if (!["DA_DUYET", "TU_CHOI"].includes(trangThai)) {
            return sendError(
                res,
                400,
                "Thông tin xử lý đăng ký không hợp lệ"
            );
        }

        const updated = await serviceDAO.updateRegistrationStatus(
            id,
            trangThai
        );

        if (!updated) {
            return sendError(
                res,
                400,
                "Đăng ký không tồn tại hoặc đã được xử lý"
            );
        }

        return res.json({
            success: true,
            message: trangThai === "DA_DUYET"
                ? "Đã xác nhận đăng ký"
                : "Đã từ chối đăng ký"
        });

    } catch (error) {
        console.error("changeRegistrationStatus:", error);

        return sendError(
            res,
            500,
            "Không thể xử lý đăng ký"
        );
    }
};
