import { vehicleDao } from "../DAO/vehicleDAO.js";
import { emitToAccounts, emitToAdmins } from "../socket/socket.js";

const ok = (res, data, message = "OK") =>
  res.json({ success: true, message, data });
const fail = (res, error) =>
  res
    .status(error.status || 500)
    .json({ success: false, message: error.message || "Lỗi máy chủ." });
const positiveInt = (value) =>
  Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;

export const vehicleController = {
  summary: async (req, res) => {
    try {
      return ok(res, await vehicleDao.getSummary());
    } catch (e) {
      return fail(res, e);
    }
  },
  listRequests: async (req, res) => {
    try {
      return ok(
        res,
        await vehicleDao.listRequests({
          page: req.query.page,
          limit: req.query.limit,
          keyword: String(req.query.keyword || ""),
          status: String(req.query.status || "CHO_DUYET"),
        }),
      );
    } catch (e) {
      return fail(res, e);
    }
  },
  getRequest: async (req, res) => {
    try {
      const id = positiveInt(req.params.id);
      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Mã yêu cầu không hợp lệ." });
      const row = await vehicleDao.getRequestById(id);
      return row
        ? ok(res, row)
        : res
            .status(404)
            .json({ success: false, message: "Không tìm thấy yêu cầu." });
    } catch (e) {
      return fail(res, e);
    }
  },
  parkingMap: async (req, res) => {
    try {
      const zone = String(req.query.zone || "").toUpperCase();
      if (!["B1", "B2"].includes(zone))
        return res
          .status(400)
          .json({ success: false, message: "Khu vực không hợp lệ." });
      const rows = await vehicleDao.getParkingMap(zone);
      return ok(res, rows);
    } catch (e) {
      return fail(res, e);
    }
  },
  availableSlots: async (req, res) => {
    try {
      const type = String(req.query.type || "").toUpperCase();
      if (!["XE_MAY", "O_TO"].includes(type))
        return res
          .status(400)
          .json({ success: false, message: "Loại phương tiện không hợp lệ." });
      return ok(res, await vehicleDao.getAvailableSlots(type));
    } catch (e) {
      return fail(res, e);
    }
  },
  active: async (req, res) => {
    try {
        const expiryStatus = String(
            req.query.expiryStatus || ""
        ).trim().toUpperCase();

        const allowedStatuses = [
            "",
            "TRONG_HAN",
            "QUA_HAN"
        ];

        if (!allowedStatuses.includes(expiryStatus)) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái thời hạn không hợp lệ."
            });
        }

        const result = await vehicleDao.listActive({
            page: req.query.page,
            limit: req.query.limit,
            keyword: String(req.query.keyword || ""),
            expiryStatus
        });

        return ok(res, result);

    } catch (e) {
        return fail(res, e);
    }
},
  approve: async (req, res) => {
    try {
      const id = positiveInt(req.params.id),
        slotId = positiveInt(req.body?.maChoDo);
      if (!id || !slotId)
        return res.status(400).json({
          success: false,
          message: "Mã yêu cầu hoặc vị trí không hợp lệ.",
        });
      const adminId = positiveInt(
        req.user?.id ?? req.user?.MaTaiKhoan ?? req.user?.maTaiKhoan,
      );
      const result = await vehicleDao.approveRequest(id, slotId, adminId);
      // Chỉ phát socket sau khi DAO đã COMMIT transaction.
      if (result.MaTaiKhoanChuSoHuu)
        emitToAccounts({
          accountIds: [result.MaTaiKhoanChuSoHuu],
          event: "vehicle:request:result",
          data: {
            requestId: id,
            status: "DANG_GUI",
            slotId: result.MaChoDo,
            message: "Yêu cầu gửi xe đã được duyệt.",
          },
        });
      return ok(
        res,
        { requestId: id, status: "DANG_GUI", slotId: result.MaChoDo },
        "Đã duyệt yêu cầu gửi xe.",
      );
    } catch (e) {
      return fail(res, e);
    }
  },
  reject: async (req, res) => {
    try {
      const id = positiveInt(req.params.id),
        reason = String(req.body?.reason || "").trim();
      if (!id || !reason)
        return res.status(400).json({
          success: false,
          message: "Vui lòng cung cấp lý do từ chối.",
        });
      const result = await vehicleDao.rejectRequest(id, reason);
      if (result.MaTaiKhoanChuSoHuu)
        emitToAccounts({
          accountIds: [result.MaTaiKhoanChuSoHuu],
          event: "vehicle:request:result",
          data: {
            requestId: id,
            status: "TU_CHOI",
            message: "Yêu cầu gửi xe đã bị từ chối.",
            reason,
          },
        });
      return ok(
        res,
        { requestId: id, status: "TU_CHOI" },
        "Đã từ chối yêu cầu.",
      );
    } catch (e) {
      return fail(res, e);
    }
  },
  revoke: async (req, res) => {
    try {
      const id = positiveInt(req.params.id),
        reason = String(req.body?.reason || "").trim();
      if (!id || !reason)
        return res
          .status(400)
          .json({ success: false, message: "Vui lòng nhập lý do thu hồi." });
      const result = await vehicleDao.revokeVehicle(id, reason);
      if (result.MaTaiKhoanChuSoHuu)
        emitToAccounts({
          accountIds: [result.MaTaiKhoanChuSoHuu],
          event: "vehicle:request:result",
          data: {
            requestId: id,
            status: "DA_KET_THUC",
            message: "Lượt gửi xe đã bị thu hồi.",
            reason,
          },
        });
      return ok(
        res,
        { requestId: id, status: "DA_KET_THUC" },
        "Đã thu hồi lượt gửi xe.",
      );
    } catch (e) {
      return fail(res, e);
    }
  },
};

export function notifyNewVehicleRequest(request) {
  emitToAdmins("vehicle:request:new", {
    requestId: request.MaDangKyGuiXe,
    vehiclePlate: request.BienSo,
    vehicleType: request.LoaiPhuongTien,
    proposedSlotId: request.MaChoDoDeXuat,
  });
}
