import {
  getVehicleSummary,
  getAllVehicleRequests,
  getVehicleRequestById,
  getAllVehicles,
  getParkingMap,
  getAvailableParkingSlots,
  getActiveVehicleRegistrations,
  getAllParkingAreas,
  approveVehicleRequest,
  rejectVehicleRequest,
  revokeVehicleRegistration,
} from "../DAO/vehicleDAO.js";

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const auditDirectory = path.resolve(__dirname, "../logs");
const auditFile = path.join(auditDirectory, "vehicle-audit.log");

// =====================================================
// HELPERS
// =====================================================

const getAccountId = (req) => {
  return req.user?.maTaiKhoan ?? req.user?.MaTaiKhoan ?? req.user?.id ?? null;
};

const parsePositiveInt = (value, defaultValue = null) => {
  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    return defaultValue;
  }

  return number;
};

const sendError = (res, error, defaultMessage) => {
  const message = error.message || defaultMessage;

  const status = [
    "Không tìm thấy",
    "không còn",
    "không được",
    "không phù hợp",
    "đã được đăng ký",
    "Chỉ được",
    "không hoạt động",
    "không còn ở trạng thái",
    "không tìm thấy tài khoản",
  ].some((item) => message.toLowerCase().includes(item.toLowerCase()))
    ? 400
    : 500;

  return res.status(status).json({
    success: false,
    message,
  });
};

const writeVehicleAudit = async (data) => {
  await fs.mkdir(auditDirectory, { recursive: true });

  await fs.appendFile(
    auditFile,
    JSON.stringify({
      ...data,
      timestamp: new Date().toISOString(),
    }) + "\n",
    "utf8",
  );
};

// =====================================================
// DASHBOARD
// =====================================================

export const getVehicleDashboard = async (req, res) => {
  try {
    const data = await getVehicleSummary();

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải thống kê gửi xe.");
  }
};

// =====================================================
// DANH SÁCH ĐĂNG KÝ
// =====================================================

export const getVehicleRequests = async (req, res) => {
  try {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(parsePositiveInt(req.query.limit, 10), 100);

    const keyword = String(req.query.keyword || "").trim();
    const status = String(req.query.status || "").trim();

    const allowedStatus = [
      "",
      "CHO_DUYET",
      "DANG_GUI",
      "DA_KET_THUC",
      "TU_CHOI",
    ];

    if (!allowedStatus.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Trạng thái đăng ký không hợp lệ.",
      });
    }

    const data = await getAllVehicleRequests({
      page,
      limit,
      keyword,
      status,
    });

    return res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải danh sách đăng ký.");
  }
};

// =====================================================
// CHI TIẾT ĐĂNG KÝ
// =====================================================

export const getVehicleRequestDetail = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Mã đăng ký không hợp lệ.",
      });
    }

    const data = await getVehicleRequestById(id);

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đăng ký gửi xe.",
      });
    }

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải chi tiết đăng ký.");
  }
};

// =====================================================
// DANH SÁCH PHƯƠNG TIỆN
// =====================================================

export const getVehicles = async (req, res) => {
  try {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(parsePositiveInt(req.query.limit, 10), 100);

    const data = await getAllVehicles({
      page,
      limit,
      keyword: String(req.query.keyword || "").trim(),
      type: String(req.query.type || "").trim(),
      status: String(req.query.status || "").trim(),
    });

    return res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải danh sách phương tiện.");
  }
};

// =====================================================
// SƠ ĐỒ BÃI XE
// =====================================================

export const getVehicleParkingMap = async (req, res) => {
    try {
        const zone = String(req.query.zone || "").trim();

        const data = await getParkingMap(zone || null);

        return res.json({
            success: true,
            data
        });
    } catch (error) {
        return sendError(res, error, "Không thể tải sơ đồ bãi xe.");
    }
};
// =====================================================
// CHỖ ĐỖ CÒN TRỐNG
// =====================================================

export const getAvailableSlots = async (req, res) => {
  try {
    const type = String(req.query.type || "").trim();

    if (type && !["XE_MAY", "O_TO"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Loại phương tiện không hợp lệ.",
      });
    }

    const data = await getAvailableParkingSlots(type || null);

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải chỗ đỗ còn trống.");
  }
};

// =====================================================
// DANH SÁCH ĐANG GỬI
// =====================================================

export const getActiveVehicles = async (req, res) => {
  try {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(parsePositiveInt(req.query.limit, 10), 100);

    const data = await getActiveVehicleRegistrations({
      page,
      limit,
      keyword: String(req.query.search || "").trim(),
    });

    return res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải danh sách xe đang gửi.");
  }
};

// =====================================================
// KHU VỰC GỬI XE
// =====================================================

export const getParkingAreas = async (req, res) => {
  try {
    const data = await getAllParkingAreas();

    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return sendError(res, error, "Không thể tải khu vực gửi xe.");
  }
};

// =====================================================
// DUYỆT ĐĂNG KÝ
// =====================================================

export const approveVehicle = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const maChoDo = parsePositiveInt(req.body.maChoDo);

    if (!id || !maChoDo) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng cung cấp mã đăng ký và mã chỗ đỗ hợp lệ.",
      });
    }

    const result = await approveVehicleRequest({
      id,
      maChoDo,
      maTaiKhoanNguoiGui: getAccountId(req),
    });

    return res.json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    return sendError(res, error, "Không thể duyệt đăng ký gửi xe.");
  }
};

// =====================================================
// TỪ CHỐI ĐĂNG KÝ
// =====================================================

export const rejectVehicle = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const reason = String(req.body.lyDo ?? req.body.reason ?? "").trim();

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Mã đăng ký không hợp lệ.",
      });
    }

    if (reason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Lý do từ chối không được vượt quá 500 ký tự.",
      });
    }

    const result = await rejectVehicleRequest({
      id,
      reason,
      maTaiKhoanNguoiGui: getAccountId(req),
    });

    return res.json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    return sendError(res, error, "Không thể từ chối đăng ký gửi xe.");
  }
};

// =====================================================
// THU HỒI ĐĂNG KÝ
// =====================================================

export const revokeVehicle = async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const reason = String(req.body.lyDo ?? req.body.reason ?? "").trim();

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Mã đăng ký không hợp lệ.",
      });
    }

    if (reason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Lý do thu hồi không được vượt quá 500 ký tự.",
      });
    }

    const result = await revokeVehicleRegistration({
      id,
      reason,
      maTaiKhoanNguoiGui: getAccountId(req),
    });

    let logWarning = null;

    try {
      await writeVehicleAudit({
        action: "REVOKE_VEHICLE",
        registrationId: id,
        bienSo: result.bienSo,
        reason,
        performedBy: getAccountId(req),
      });
    } catch (logError) {
      console.error("Không ghi được vehicle-audit.log:", logError);

      logWarning =
        "Đã thu hồi trong database nhưng không ghi được file nhật ký.";
    }

    return res.json({
      success: true,
      message: result.message,
      warning: logWarning,
    });
  } catch (error) {
    return sendError(res, error, "Không thể thu hồi đăng ký gửi xe.");
  }
};
