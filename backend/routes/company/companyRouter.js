import { Router } from "express";
import * as dao from "../../DAO/companyDAO.js";
import { getContractsByCompany } from "../../DAO/contractDAO.js";
import { getAllServices, getServiceById } from "../../DAO/serviceDAO.js";
import { insertMaintenanceRequest } from "../../DAO/maintenanceDAO.js";
import { assessRequest } from "../../services/aiAssess.js";
import { emitToAdmins } from "../../socket/socket.js";
const router = Router();

// Công ty chỉ xem được dữ liệu của chính mình: maCongTy lấy từ access token đã xác thực (req.user), KHÔNG nhận từ trình duyệt.
router.use((req, res, next) => {
    if (!req.user?.maCongTy) return fail(res, 403, "Tài khoản không thuộc công ty nào");
    next();
});

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const h = (fn) => async (req, res) => {
    try { await fn(req, res); } catch (error) { console.error(error); fail(res, 500, "Lỗi truy vấn"); }
};
const cid = (req) => req.user.maCongTy;
// Gửi thông báo real-time cho admin SAU KHI đã lưu vào database. Lỗi socket không được làm hỏng yêu cầu.
const notifyAdmins = (payload) => {
    try { emitToAdmins("notification:new", payload); } catch (e) { console.error("Không gửi được thông báo real-time:", e.message); }
};
const s = (v) => (typeof v === "string" ? v.trim() : "");
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const bad = (res, message) => fail(res, 400, message);

// ---- Hồ sơ ----
router.get("/me", h(async (req, res) => {
    const c = await dao.getCompanyById(cid(req));
    c ? ok(res, c) : fail(res, 404, "Không tìm thấy công ty");
}));
router.put("/me", h(async (req, res) => {
    const b = req.body || {}, dd = s(b.NguoiDaiDien), sdt = s(b.SDT), email = s(b.Email), dc = s(b.DiaChi);
    if (!dd || dd.length > 100) return bad(res, "Người đại diện bắt buộc, tối đa 100 ký tự");
    if (sdt && !/^[0-9+\s.-]{9,15}$/.test(sdt)) return bad(res, "Số điện thoại không hợp lệ");
    if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return bad(res, "Email không hợp lệ");
    if (dc.length > 255) return bad(res, "Địa chỉ tối đa 255 ký tự");
    await dao.updateCompanyContact(cid(req), { NguoiDaiDien: dd, SDT: sdt || null, Email: email || null, DiaChi: dc || null });
    ok(res, await dao.getCompanyById(cid(req)));
}));

// ---- Hợp đồng, hóa đơn ----
router.get("/contracts", h(async (req, res) => ok(res, await getContractsByCompany(cid(req)))));
router.get("/invoices", h(async (req, res) => ok(res, await dao.getInvoicesByCompany(cid(req)))));

// ---- Dịch vụ ----
router.get("/services", h(async (req, res) => ok(res, (await getAllServices()).reverse())));
router.get("/registrations", h(async (req, res) => ok(res, await dao.getRegistrationsByCompany(cid(req)))));
router.post("/registrations", h(async (req, res) => {
    const b = req.body || {}, maDichVu = Number(b.MaDichVu), soLuong = Number(b.SoLuong);
    const bd = s(b.NgayBatDau) || null, kt = s(b.NgayKetThuc) || null, gc = s(b.GhiChu);
    if (!Number.isInteger(maDichVu)) return bad(res, "Chọn dịch vụ cần đăng ký");
    if (!Number.isInteger(soLuong) || soLuong <= 0 || soLuong > 1000) return bad(res, "Số lượng phải là số nguyên lớn hơn 0");
    if ((bd && !isDate(bd)) || (kt && !isDate(kt))) return bad(res, "Ngày không hợp lệ");
    if (bd && kt && kt < bd) return bad(res, "Ngày kết thúc không được trước ngày bắt đầu");
    if (gc.length > 500) return bad(res, "Ghi chú tối đa 500 ký tự");
    const svc = await getServiceById(maDichVu);
    if (!svc || svc.TrangThai !== "HOAT_DONG") return bad(res, "Dịch vụ không tồn tại hoặc đã ngừng hoạt động");
    const maHopDong = b.MaHopDong ? Number(b.MaHopDong) : null;
    if (maHopDong !== null && !(Number.isInteger(maHopDong) && await dao.isActiveContractOfCompany(maHopDong, cid(req)))) return bad(res, "Hợp đồng không hợp lệ");
    const created = await dao.createRegistration(cid(req), { MaDichVu: maDichVu, MaHopDong: maHopDong, NgayBatDau: bd, NgayKetThuc: kt, SoLuong: soLuong, DonGia: svc.DonGia, GhiChu: gc || null });
    notifyAdmins({ title: "Đăng ký dịch vụ mới", message: "Có một đăng ký dịch vụ đang chờ duyệt.", type: "SERVICE_REGISTRATION", id: created.MaDangKy });
    ok(res, created, 201);
}));
router.patch("/registrations/:id/cancel", h(async (req, res) => {
    const n = await dao.cancelRegistration(cid(req), Number(req.params.id));
    n ? ok(res, { message: "Đã hủy đăng ký" }) : fail(res, 409, "Chỉ hủy được đăng ký đang chờ duyệt");
}));

// ---- Yêu cầu sửa chữa: loại sự cố và mức ưu tiên do AI quyết định ----
router.get("/requests", h(async (req, res) => ok(res, await dao.getRequestsByCompany(cid(req)))));
router.post("/requests", h(async (req, res) => {
    const b = req.body || {}, maSo = s(b.MaSo), tieuDe = s(b.TieuDe), moTa = s(b.MoTa);
    if (!tieuDe || tieuDe.length > 200) return bad(res, "Tiêu đề bắt buộc, tối đa 200 ký tự");
    if (moTa.length < 10 || moTa.length > 1000) return bad(res, "Mô tả cần từ 10 đến 1000 ký tự");
    const maMatBang = await dao.findOfficeOfCompany(cid(req), maSo);
    if (!maMatBang) return bad(res, "Văn phòng không thuộc hợp đồng đang hiệu lực của công ty");
    // Bỏ qua mọi LoaiSuCo/MucDoUuTien do trình duyệt gửi lên
    const ai = await assessRequest(tieuDe, moTa);
    const maYeuCau = await insertMaintenanceRequest({ MaMatBang: maMatBang, MaCongTy: cid(req), TieuDe: tieuDe, MoTa: moTa, LoaiSuCo: ai.LoaiSuCo, MucDoUuTien: ai.MucDoUuTien });
    // Thông báo cố định, không đưa nội dung công ty nhập vào để tránh chèn mã độc ở giao diện admin
    notifyAdmins({ title: "Yêu cầu sửa chữa mới", message: "Có một yêu cầu sửa chữa cần xử lý.", type: "REPAIR_REQUEST", id: Number(maYeuCau) });
    ok(res, { MaYeuCau: Number(maYeuCau), TrangThai: "CHO_TIEP_NHAN", LoaiSuCo: ai.LoaiSuCo, MucDoUuTien: ai.MucDoUuTien, LyDoAI: ai.LyDo }, 201);
}));

// ---- Thông báo ----
router.get("/notifications", h(async (req, res) => ok(res, await dao.getNotifications(req.user.id))));
router.patch("/notifications/:id/read", h(async (req, res) => {
    await dao.markNotificationRead(req.user.id, Number(req.params.id));
    ok(res, { message: "Đã đánh dấu đã đọc" });
}));

export default router;