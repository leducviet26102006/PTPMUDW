import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// DAO CỦA CỔNG CÔNG TY
// - Mọi hàm đều lọc theo công ty (maCongTy lấy từ token), nên công ty chỉ thấy dữ liệu của mình.
// - Giá trị luôn truyền qua tham số @TenThamSo, không nối chuỗi vào câu SQL (chống SQL injection).
// =====================================================


// =====================================================
// 1. HỒ SƠ CÔNG TY
// =====================================================

export const getCompanyById = async (maCongTy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .query(`
            SELECT
                MaCongTy, TenCongTy, MaSoThue, NguoiDaiDien,
                SDT, Email, DiaChi, NgayDangKy, TrangThai
            FROM CongTy
            WHERE MaCongTy = @MaCongTy
        `);

    return result.recordset[0];
};

// Công ty chỉ được sửa thông tin liên hệ, các trường còn lại do ban quản lý quản lý
export const updateCompanyContact = async (maCongTy, contact) => {
    const db = await connectDB();

    await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .input("NguoiDaiDien", sql.NVarChar(100), contact.NguoiDaiDien)
        .input("SDT", sql.VarChar(15), contact.SDT)
        .input("Email", sql.VarChar(100), contact.Email)
        .input("DiaChi", sql.NVarChar(255), contact.DiaChi)
        .query(`
            UPDATE CongTy
            SET NguoiDaiDien = @NguoiDaiDien,
                SDT = @SDT,
                Email = @Email,
                DiaChi = @DiaChi
            WHERE MaCongTy = @MaCongTy
        `);
};


// =====================================================
// 2. HÓA ĐƠN
// Hóa đơn thuộc công ty khi hợp đồng của hóa đơn đó thuộc công ty.
// Mỗi hóa đơn trả về kèm danh sách khoản thu (lines) và lịch sử thanh toán (payments).
// =====================================================

// Đoạn nối bảng dùng chung cho 3 truy vấn bên dưới (bảng chính phải đặt tên là hoaDon)
const INVOICE_OWNED_BY_COMPANY = `
    JOIN HopDong hopDong ON hopDong.MaHopDong = hoaDon.MaHopDong
    WHERE hopDong.MaCongTy = @MaCongTy
`;

export const getInvoicesByCompany = async (maCongTy) => {
    const db = await connectDB();

    const runQuery = async (queryText) => {
        const result = await db.request()
            .input("MaCongTy", sql.Int, maCongTy)
            .query(queryText);
        return result.recordset;
    };

    const invoices = await runQuery(`
        SELECT
            hoaDon.MaHoaDon, hoaDon.MaHopDong, matBang.MaSo,
            hoaDon.NgayLap, hoaDon.ThangThanhToan, hoaDon.HanThanhToan,
            hoaDon.TongTien, hoaDon.TrangThai, hoaDon.GhiChu
        FROM HoaDon hoaDon
        JOIN HopDong hopDong ON hopDong.MaHopDong = hoaDon.MaHopDong
        JOIN MatBang matBang ON matBang.MaMatBang = hopDong.MaMatBang
        WHERE hopDong.MaCongTy = @MaCongTy
        ORDER BY hoaDon.ThangThanhToan DESC, hoaDon.MaHoaDon DESC
    `);

    const invoiceLines = await runQuery(`
        SELECT
            chiTiet.MaHoaDon, chiTiet.TenKhoanThu,
            chiTiet.SoLuong, chiTiet.DonGia, chiTiet.ThanhTien
        FROM ChiTietHoaDon chiTiet
        JOIN HoaDon hoaDon ON hoaDon.MaHoaDon = chiTiet.MaHoaDon
        ${INVOICE_OWNED_BY_COMPANY}
        ORDER BY chiTiet.MaChiTiet
    `);

    const payments = await runQuery(`
        SELECT
            thanhToan.MaHoaDon, thanhToan.NgayThanhToan, thanhToan.SoTien,
            thanhToan.PhuongThuc, thanhToan.TrangThai, thanhToan.MaGiaoDich
        FROM ThanhToan thanhToan
        JOIN HoaDon hoaDon ON hoaDon.MaHoaDon = thanhToan.MaHoaDon
        ${INVOICE_OWNED_BY_COMPANY}
        ORDER BY thanhToan.NgayThanhToan
    `);

    // Gắn khoản thu và thanh toán vào đúng hóa đơn
    return invoices.map((invoice) => ({
        ...invoice,
        lines: invoiceLines.filter((line) => line.MaHoaDon === invoice.MaHoaDon),
        payments: payments.filter((payment) => payment.MaHoaDon === invoice.MaHoaDon),
    }));
};


// =====================================================
// 3. DỊCH VỤ
// Đơn giá hiện hành lấy từ BangGiaDichVu (bảng giá theo từng thời kỳ).
// Dịch vụ chưa có bảng giá thì dùng DichVu.DonGia.
// Gửi xe được quản lý riêng ở bảng DangKyGuiXe nên không đưa vào danh mục đăng ký chung.
// =====================================================

const SERVICE_WITH_CURRENT_PRICE = `
    SELECT
        dichVu.MaDichVu, dichVu.TenDichVu, dichVu.MoTa,
        COALESCE(bangGia.DonGia, dichVu.DonGia) AS DonGia,
        COALESCE(bangGia.DonViTinh, dichVu.DonViTinh) AS DonViTinh,
        dichVu.LoaiDichVu, dichVu.TrangThai
    FROM DichVu dichVu
    OUTER APPLY (
        SELECT TOP 1 gia.DonGia, gia.DonViTinh
        FROM BangGiaDichVu gia
        WHERE gia.MaDichVu = dichVu.MaDichVu
          AND gia.TrangThai = 'HOAT_DONG'
          AND gia.NgayHieuLuc <= CAST(SYSDATETIME() AS DATE)
          AND (gia.NgayHetHieuLuc IS NULL OR gia.NgayHetHieuLuc >= CAST(SYSDATETIME() AS DATE))
        ORDER BY gia.NgayHieuLuc DESC
    ) bangGia
    WHERE ISNULL(dichVu.LoaiDichVu, '') <> 'GUI_XE'
`;

export const getServices = async () => {
    const db = await connectDB();

    const result = await db.request()
        .query(`${SERVICE_WITH_CURRENT_PRICE} ORDER BY dichVu.MaDichVu`);

    return result.recordset;
};

export const getServiceById = async (maDichVu) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, maDichVu)
        .query(`${SERVICE_WITH_CURRENT_PRICE} AND dichVu.MaDichVu = @MaDichVu`);

    return result.recordset[0];
};


// =====================================================
// 4. VĂN PHÒNG CỦA CÔNG TY
// =====================================================

// Tìm văn phòng (theo mã số, ví dụ "B101") thuộc hợp đồng ĐANG HIỆU LỰC của công ty.
// Trả về { MaMatBang, MaHopDong }, hoặc undefined nếu văn phòng không thuộc công ty.
export const findOfficeOfCompany = async (maCongTy, maSo) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .input("MaSo", sql.VarChar(20), maSo)
        .query(`
            SELECT TOP 1 matBang.MaMatBang, hopDong.MaHopDong
            FROM HopDong hopDong
            JOIN MatBang matBang ON matBang.MaMatBang = hopDong.MaMatBang
            WHERE hopDong.MaCongTy = @MaCongTy
              AND hopDong.TrangThai = 'HIEU_LUC'
              AND matBang.MaSo = @MaSo
        `);

    return result.recordset[0];
};


// =====================================================
// 5. ĐĂNG KÝ DỊCH VỤ
// Một đăng ký thuộc công ty khi hợp đồng của nó thuộc công ty,
// hoặc khi do tài khoản của công ty đăng ký.
// =====================================================

export const getRegistrationsByCompany = async (maCongTy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .query(`
            SELECT
                dangKy.MaDangKy, dangKy.MaDichVu, matBang.MaSo, dangKy.MaHopDong,
                dangKy.NgayDangKy, dangKy.NgayBatDau, dangKy.NgayKetThuc,
                dangKy.SoLuong, dangKy.DonGia, dangKy.TrangThai, dangKy.GhiChu
            FROM DangKyDichVu dangKy
            JOIN MatBang matBang ON matBang.MaMatBang = dangKy.MaMatBang
            LEFT JOIN HopDong hopDong ON hopDong.MaHopDong = dangKy.MaHopDong
            WHERE hopDong.MaCongTy = @MaCongTy
               OR dangKy.MaTaiKhoanNguoiDangKy IN (SELECT MaTaiKhoan FROM TaiKhoan WHERE MaCongTy = @MaCongTy)
            ORDER BY dangKy.MaDangKy DESC
        `);

    return result.recordset;
};

// DonGia do server lấy từ bảng giá, không nhận từ trình duyệt
export const createRegistration = async (registration) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, registration.MaMatBang)
        .input("MaDichVu", sql.Int, registration.MaDichVu)
        .input("MaTaiKhoan", sql.Int, registration.MaTaiKhoan)
        .input("MaHopDong", sql.Int, registration.MaHopDong)
        .input("NgayBatDau", sql.Date, registration.NgayBatDau)
        .input("NgayKetThuc", sql.Date, registration.NgayKetThuc)
        .input("SoLuong", sql.Int, registration.SoLuong)
        .input("DonGia", sql.Decimal(18, 2), registration.DonGia)
        .input("GhiChu", sql.NVarChar(500), registration.GhiChu)
        .query(`
            INSERT INTO DangKyDichVu
                (MaMatBang, MaDichVu, MaTaiKhoanNguoiDangKy, MaHopDong,
                 NgayBatDau, NgayKetThuc, SoLuong, DonGia, GhiChu)
            OUTPUT INSERTED.MaDangKy, INSERTED.TrangThai
            VALUES
                (@MaMatBang, @MaDichVu, @MaTaiKhoan, @MaHopDong,
                 @NgayBatDau, @NgayKetThuc, @SoLuong, @DonGia, @GhiChu)
        `);

    return result.recordset[0];
};

// Chỉ hủy được đăng ký của chính công ty và đang chờ duyệt.
// Trả về số dòng đã hủy (0 nghĩa là không hủy được).
export const cancelRegistration = async (maCongTy, maDangKy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .input("MaDangKy", sql.Int, maDangKy)
        .query(`
            UPDATE DangKyDichVu
            SET TrangThai = 'DA_HUY'
            WHERE MaDangKy = @MaDangKy
              AND TrangThai = 'CHO_DUYET'
              AND (MaHopDong IN (SELECT MaHopDong FROM HopDong WHERE MaCongTy = @MaCongTy)
                   OR MaTaiKhoanNguoiDangKy IN (SELECT MaTaiKhoan FROM TaiKhoan WHERE MaCongTy = @MaCongTy))
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 6. YÊU CẦU SỬA CHỮA
// =====================================================

// Mỗi yêu cầu kèm kỹ thuật viên phụ trách mới nhất (phanCong), hoặc null nếu chưa phân công
export const getRequestsByCompany = async (maCongTy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .query(`
            SELECT
                yeuCau.MaYeuCau, matBang.MaSo, yeuCau.TieuDe, yeuCau.MoTa,
                yeuCau.LoaiSuCo, yeuCau.MucDoUuTien, yeuCau.DiemUuTienAI,
                yeuCau.NgayGui, yeuCau.TrangThai, yeuCau.NgayHoanThanh,
                yeuCau.KetQuaXuLy, yeuCau.LyDoTuChoi,
                phanCong.HoTen, phanCong.GhiChu AS GhiChuPhanCong, phanCong.TrangThai AS TrangThaiPhanCong
            FROM YeuCauSuaChua yeuCau
            JOIN MatBang matBang ON matBang.MaMatBang = yeuCau.MaMatBang
            OUTER APPLY (
                SELECT TOP 1 kyThuat.HoTen, pc.GhiChu, pc.TrangThai
                FROM PhanCongKyThuat pc
                JOIN KyThuat kyThuat ON kyThuat.MaKyThuat = pc.MaKyThuat
                WHERE pc.MaYeuCau = yeuCau.MaYeuCau AND pc.TrangThai <> 'HUY'
                ORDER BY pc.NgayPhanCong DESC
            ) phanCong
            WHERE yeuCau.MaCongTy = @MaCongTy
            ORDER BY yeuCau.MaYeuCau DESC
        `);

    return result.recordset.map((row) => {
        const { HoTen, GhiChuPhanCong, TrangThaiPhanCong, ...request } = row;
        const assignment = HoTen
            ? { HoTen, GhiChu: GhiChuPhanCong, TrangThai: TrangThaiPhanCong }
            : null;
        return { ...request, phanCong: assignment };
    });
};

// Loại sự cố, mức ưu tiên và điểm ưu tiên (0 đến 100) do AI quyết định
export const createRequest = async (maCongTy, request) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, request.MaMatBang)
        .input("MaCongTy", sql.Int, maCongTy)
        .input("TieuDe", sql.NVarChar(200), request.TieuDe)
        .input("MoTa", sql.NVarChar(1000), request.MoTa)
        .input("LoaiSuCo", sql.NVarChar(100), request.LoaiSuCo)
        .input("MucDoUuTien", sql.VarChar(20), request.MucDoUuTien)
        .input("DiemUuTienAI", sql.Decimal(6, 2), request.DiemUuTienAI)
        .query(`
            INSERT INTO YeuCauSuaChua
                (MaMatBang, MaCongTy, TieuDe, MoTa, LoaiSuCo, MucDoUuTien, DiemUuTienAI)
            OUTPUT INSERTED.MaYeuCau, INSERTED.NgayGui, INSERTED.TrangThai
            VALUES
                (@MaMatBang, @MaCongTy, @TieuDe, @MoTa, @LoaiSuCo, @MucDoUuTien, @DiemUuTienAI)
        `);

    return result.recordset[0];
};


// =====================================================
// 7. THÔNG BÁO
// Thông báo gắn với tài khoản đăng nhập (bảng NguoiNhanThongBao).
// =====================================================

export const getNotifications = async (maTaiKhoan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaTaiKhoan", sql.Int, maTaiKhoan)
        .query(`
            SELECT
                thongBao.MaThongBao, thongBao.TieuDe, thongBao.NoiDung,
                thongBao.LoaiThongBao, thongBao.NgayDang, nguoiNhan.NgayDoc
            FROM NguoiNhanThongBao nguoiNhan
            JOIN ThongBao thongBao ON thongBao.MaThongBao = nguoiNhan.MaThongBao
            WHERE nguoiNhan.MaTaiKhoan = @MaTaiKhoan
              AND thongBao.TrangThai = 'HOAT_DONG'
            ORDER BY thongBao.NgayDang DESC
        `);

    return result.recordset;
};

// Đánh dấu đã đọc (chỉ cập nhật nếu chưa đọc)
export const markNotificationRead = async (maTaiKhoan, maThongBao) => {
    const db = await connectDB();

    await db.request()
        .input("MaTaiKhoan", sql.Int, maTaiKhoan)
        .input("MaThongBao", sql.Int, maThongBao)
        .query(`
            UPDATE NguoiNhanThongBao
            SET NgayDoc = SYSDATETIME()
            WHERE MaThongBao = @MaThongBao
              AND MaTaiKhoan = @MaTaiKhoan
              AND NgayDoc IS NULL
        `);
};