import { Router } from "express";
import * as companyDAO from "../../DAO/companyDAO.js";
import { getContractsByCompany } from "../../DAO/contractDAO.js";
import { assessRequest } from "../../services/aiAssess.js";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();

// =====================================================
// ROUTER CỔNG CÔNG TY  (gắn vào app.js tại /api/company)
//
// Mỗi route làm 3 việc: kiểm tra dữ liệu nhập, gọi DAO, trả kết quả.
// Kết quả trả về theo định dạng của nhóm:
//   thành công: { success: true, data }
//   thất bại:   { success: false, message }
// =====================================================


// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const sendSuccess = (res, data, status = 200) => {
    res.status(status).json({ success: true, data });
};

const sendError = (res, status, message) => {
    res.status(status).json({ success: false, message });
};

// Bọc mỗi route để bắt lỗi bất ngờ (ví dụ lỗi database), tránh phải viết try/catch lặp lại
const handleRoute = (routeFunction) => async (req, res) => {
    try {
        await routeFunction(req, res);
    } catch (error) {
        console.error(error);
        sendError(res, 500, "Lỗi truy vấn");
    }
};

// req.user do verifyToken gắn vào sau khi đã kiểm tra chữ ký token,
// nên mã công ty lấy từ đây là đáng tin, không lấy từ dữ liệu trình duyệt gửi lên.
const getCompanyId = (req) => req.user.maCongTy;
const getAccountId = (req) => req.user.id;

const trimText = (value) => (typeof value === "string" ? value.trim() : "");

const isValidDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

// Gửi thông báo real-time cho admin SAU KHI đã lưu vào database.
// Lỗi socket không được làm hỏng yêu cầu của công ty (dữ liệu đã được lưu rồi).
const notifyAdmins = (notification) => {
    try {
        emitToAdmins("notification:new", notification);
    } catch (error) {
        console.error("Không gửi được thông báo real-time:", error.message);
    }
};

// Chỉ tài khoản có mã công ty mới được dùng các API này
router.use((req, res, next) => {
    if (!getCompanyId(req)) {
        return sendError(res, 403, "Tài khoản không thuộc công ty nào");
    }
    next();
});


// =====================================================
// KIỂM TRA DỮ LIỆU NHẬP
// Mỗi hàm trả về { error } nếu sai, hoặc { value } (dữ liệu đã làm sạch) nếu đúng.
// =====================================================

const validateContactForm = (body = {}) => {
    const nguoiDaiDien = trimText(body.NguoiDaiDien);
    const sdt = trimText(body.SDT);
    const email = trimText(body.Email);
    const diaChi = trimText(body.DiaChi);

    if (!nguoiDaiDien || nguoiDaiDien.length > 100) {
        return { error: "Người đại diện bắt buộc, tối đa 100 ký tự" };
    }
    if (sdt && !/^[0-9+\s.-]{9,15}$/.test(sdt)) {
        return { error: "Số điện thoại không hợp lệ" };
    }
    if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return { error: "Email không hợp lệ" };
    }
    if (diaChi.length > 255) {
        return { error: "Địa chỉ tối đa 255 ký tự" };
    }

    // Ô để trống thì lưu NULL vào database
    return {
        value: { NguoiDaiDien: nguoiDaiDien, SDT: sdt || null, Email: email || null, DiaChi: diaChi || null },
    };
};

const validateRegistrationForm = (body = {}) => {
    const maDichVu = Number(body.MaDichVu);
    const soLuong = Number(body.SoLuong);
    const maSo = trimText(body.MaSo);
    const ngayBatDau = trimText(body.NgayBatDau) || null;
    const ngayKetThuc = trimText(body.NgayKetThuc) || null;
    const ghiChu = trimText(body.GhiChu);

    if (!Number.isInteger(maDichVu)) {
        return { error: "Chọn dịch vụ cần đăng ký" };
    }
    if (!maSo) {
        return { error: "Chọn văn phòng đăng ký dịch vụ" };
    }
    if (!Number.isInteger(soLuong) || soLuong <= 0 || soLuong > 1000) {
        return { error: "Số lượng phải là số nguyên lớn hơn 0" };
    }
    if ((ngayBatDau && !isValidDate(ngayBatDau)) || (ngayKetThuc && !isValidDate(ngayKetThuc))) {
        return { error: "Ngày không hợp lệ" };
    }
    if (ngayBatDau && ngayKetThuc && ngayKetThuc < ngayBatDau) {
        return { error: "Ngày kết thúc không được trước ngày bắt đầu" };
    }
    if (ghiChu.length > 500) {
        return { error: "Ghi chú tối đa 500 ký tự" };
    }

    return { value: { maDichVu, maSo, soLuong, ngayBatDau, ngayKetThuc, ghiChu: ghiChu || null } };
};

const validateRepairRequestForm = (body = {}) => {
    const maSo = trimText(body.MaSo);
    const tieuDe = trimText(body.TieuDe);
    const moTa = trimText(body.MoTa);

    if (!tieuDe || tieuDe.length > 200) {
        return { error: "Tiêu đề bắt buộc, tối đa 200 ký tự" };
    }
    if (moTa.length < 10 || moTa.length > 1000) {
        return { error: "Mô tả cần từ 10 đến 1000 ký tự" };
    }

    // Cố ý không đọc LoaiSuCo và MucDoUuTien từ body: hai giá trị này do AI quyết định
    return { value: { maSo, tieuDe, moTa } };
};


// =====================================================
// 1. HỒ SƠ CÔNG TY
// =====================================================

router.get("/me", handleRoute(async (req, res) => {
    const company = await companyDAO.getCompanyById(getCompanyId(req));
    if (!company) {
        return sendError(res, 404, "Không tìm thấy công ty");
    }
    sendSuccess(res, company);
}));

router.put("/me", handleRoute(async (req, res) => {
    const { error, value } = validateContactForm(req.body);
    if (error) {
        return sendError(res, 400, error);
    }

    await companyDAO.updateCompanyContact(getCompanyId(req), value);
    sendSuccess(res, await companyDAO.getCompanyById(getCompanyId(req)));
}));


// =====================================================
// 2. HỢP ĐỒNG VÀ HÓA ĐƠN
// =====================================================

router.get("/contracts", handleRoute(async (req, res) => {
    sendSuccess(res, await getContractsByCompany(getCompanyId(req)));
}));

router.get("/invoices", handleRoute(async (req, res) => {
    sendSuccess(res, await companyDAO.getInvoicesByCompany(getCompanyId(req)));
}));


// =====================================================
// 3. DỊCH VỤ
// =====================================================

router.get("/services", handleRoute(async (req, res) => {
    sendSuccess(res, await companyDAO.getServices());
}));

router.get("/registrations", handleRoute(async (req, res) => {
    sendSuccess(res, await companyDAO.getRegistrationsByCompany(getCompanyId(req)));
}));

router.post("/registrations", handleRoute(async (req, res) => {
    const { error, value: form } = validateRegistrationForm(req.body);
    if (error) {
        return sendError(res, 400, error);
    }

    const service = await companyDAO.getServiceById(form.maDichVu);
    if (!service || service.TrangThai !== "HOAT_DONG") {
        return sendError(res, 400, "Dịch vụ không tồn tại hoặc đã ngừng hoạt động");
    }

    const office = await companyDAO.findOfficeOfCompany(getCompanyId(req), form.maSo);
    if (!office) {
        return sendError(res, 400, "Văn phòng không thuộc hợp đồng đang hiệu lực của công ty");
    }

    // Đơn giá lấy từ bảng giá ở server, người đăng ký là tài khoản đang đăng nhập
    const registration = await companyDAO.createRegistration({
        MaMatBang: office.MaMatBang,
        MaDichVu: form.maDichVu,
        MaTaiKhoan: getAccountId(req),
        MaHopDong: office.MaHopDong,
        NgayBatDau: form.ngayBatDau,
        NgayKetThuc: form.ngayKetThuc,
        SoLuong: form.soLuong,
        DonGia: service.DonGia,
        GhiChu: form.ghiChu,
    });

    notifyAdmins({
        title: "Đăng ký dịch vụ mới",
        message: "Có một đăng ký dịch vụ đang chờ duyệt.",
        type: "SERVICE_REGISTRATION",
        id: registration.MaDangKy,
    });

    sendSuccess(res, registration, 201);
}));

router.patch("/registrations/:id/cancel", handleRoute(async (req, res) => {
    const cancelledCount = await companyDAO.cancelRegistration(getCompanyId(req), Number(req.params.id));
    if (cancelledCount === 0) {
        return sendError(res, 409, "Chỉ hủy được đăng ký đang chờ duyệt");
    }
    sendSuccess(res, { message: "Đã hủy đăng ký" });
}));


// =====================================================
// 4. YÊU CẦU SỬA CHỮA
// Loại sự cố, mức ưu tiên và điểm ưu tiên do AI quyết định, công ty không chọn.
// =====================================================

router.get("/requests", handleRoute(async (req, res) => {
    sendSuccess(res, await companyDAO.getRequestsByCompany(getCompanyId(req)));
}));

router.post("/requests", handleRoute(async (req, res) => {
    const { error, value: form } = validateRepairRequestForm(req.body);
    if (error) {
        return sendError(res, 400, error);
    }

    const office = await companyDAO.findOfficeOfCompany(getCompanyId(req), form.maSo);
    if (!office) {
        return sendError(res, 400, "Văn phòng không thuộc hợp đồng đang hiệu lực của công ty");
    }

    // AI đánh giá nội dung yêu cầu (Gemini, hoặc luật từ khóa nếu Gemini lỗi)
    const assessment = await assessRequest(form.tieuDe, form.moTa);

    const request = await companyDAO.createRequest(getCompanyId(req), {
        MaMatBang: office.MaMatBang,
        TieuDe: form.tieuDe,
        MoTa: form.moTa,
        LoaiSuCo: assessment.LoaiSuCo,
        MucDoUuTien: assessment.MucDoUuTien,
        DiemUuTienAI: assessment.DiemUuTien,
    });

    // Thông báo cố định, không đưa chữ công ty nhập vào để tránh chèn mã độc ở giao diện admin
    notifyAdmins({
        title: "Yêu cầu sửa chữa mới",
        message: "Có một yêu cầu sửa chữa cần xử lý.",
        type: "REPAIR_REQUEST",
        id: Number(request.MaYeuCau),
    });

    sendSuccess(res, {
        MaYeuCau: Number(request.MaYeuCau),
        TrangThai: request.TrangThai,
        LoaiSuCo: assessment.LoaiSuCo,
        MucDoUuTien: assessment.MucDoUuTien,
        DiemUuTienAI: assessment.DiemUuTien,
        LyDoAI: assessment.LyDo,
    }, 201);
}));


// =====================================================
// 5. THÔNG BÁO
// =====================================================

router.get("/notifications", handleRoute(async (req, res) => {
    sendSuccess(res, await companyDAO.getNotifications(getAccountId(req)));
}));

router.patch("/notifications/:id/read", handleRoute(async (req, res) => {
    await companyDAO.markNotificationRead(getAccountId(req), Number(req.params.id));
    sendSuccess(res, { message: "Đã đánh dấu đã đọc" });
}));

export default router;