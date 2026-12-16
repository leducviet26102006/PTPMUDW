import { connectDB } from "../config/database.js";
import sql from "mssql";

// Mọi hàm đều nhận maCongTy lấy từ session và lọc theo nó, nên công ty chỉ thấy dữ liệu của mình.

// ---------- Hồ sơ công ty ----------
export const getCompanyById = async (maCongTy) => {
    const db = await connectDB();
    const r = await db.request().input("MaCongTy", sql.Int, maCongTy).query(`
        SELECT MaCongTy, TenCongTy, MaSoThue, NguoiDaiDien, SDT, Email, DiaChi, NgayDangKy, TrangThai
        FROM CongTy WHERE MaCongTy = @MaCongTy`);
    return r.recordset[0];
};

export const updateCompanyContact = async (maCongTy, c) => {
    const db = await connectDB();
    await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .input("NguoiDaiDien", sql.NVarChar(100), c.NguoiDaiDien)
        .input("SDT", sql.VarChar(15), c.SDT)
        .input("Email", sql.VarChar(100), c.Email)
        .input("DiaChi", sql.NVarChar(255), c.DiaChi)
        .query(`UPDATE CongTy SET NguoiDaiDien=@NguoiDaiDien, SDT=@SDT, Email=@Email, DiaChi=@DiaChi WHERE MaCongTy=@MaCongTy`);
};

// ---------- Hóa đơn (đi qua HopDong.MaCongTy), gộp khoản thu và thanh toán vào từng hóa đơn ----------
export const getInvoicesByCompany = async (maCongTy) => {
    const db = await connectDB();
    const q = async (text) => (await db.request().input("MaCongTy", sql.Int, maCongTy).query(text)).recordset;
    const from = `JOIN HopDong h ON h.MaHopDong = hd.MaHopDong WHERE h.MaCongTy = @MaCongTy`;
    const invoices = await q(`
        SELECT hd.MaHoaDon, hd.MaHopDong, mb.MaSo, hd.NgayLap, hd.ThangThanhToan, hd.HanThanhToan, hd.TongTien, hd.TrangThai, hd.GhiChu
        FROM HoaDon hd JOIN HopDong h ON h.MaHopDong = hd.MaHopDong JOIN MatBang mb ON mb.MaMatBang = h.MaMatBang
        WHERE h.MaCongTy = @MaCongTy ORDER BY hd.ThangThanhToan DESC, hd.MaHoaDon DESC`);
    const lines = await q(`SELECT ct.MaHoaDon, ct.TenKhoanThu, ct.SoLuong, ct.DonGia, ct.ThanhTien
        FROM ChiTietHoaDon ct JOIN HoaDon hd ON hd.MaHoaDon = ct.MaHoaDon ${from} ORDER BY ct.MaChiTiet`);
    const pays = await q(`SELECT tt.MaHoaDon, tt.NgayThanhToan, tt.SoTien, tt.PhuongThuc, tt.TrangThai, tt.MaGiaoDich
        FROM ThanhToan tt JOIN HoaDon hd ON hd.MaHoaDon = tt.MaHoaDon ${from} ORDER BY tt.NgayThanhToan`);
    return invoices.map((i) => ({ ...i, lines: lines.filter((l) => l.MaHoaDon === i.MaHoaDon), payments: pays.filter((p) => p.MaHoaDon === i.MaHoaDon) }));
};

// ---------- Dịch vụ (danh mục và tra cứu dịch vụ dùng lại serviceDAO.js) ----------
export const isActiveContractOfCompany = async (maHopDong, maCongTy) => {
    const db = await connectDB();
    const r = await db.request().input("h", sql.Int, maHopDong).input("c", sql.Int, maCongTy)
        .query(`SELECT 1 AS ok FROM HopDong WHERE MaHopDong = @h AND MaCongTy = @c AND TrangThai = 'HIEU_LUC'`);
    return r.recordset.length > 0;
};
export const getRegistrationsByCompany = async (maCongTy) => {
    const db = await connectDB();
    return (await db.request().input("c", sql.Int, maCongTy).query(`
        SELECT MaDangKy, MaDichVu, MaHopDong, NgayDangKy, NgayBatDau, NgayKetThuc, SoLuong, DonGia, TrangThai, GhiChu
        FROM DangKyDichVu WHERE MaCongTy = @c ORDER BY MaDangKy DESC`)).recordset;
};
// DonGia lấy từ bảng DichVu ở server, không nhận từ trình duyệt
export const createRegistration = async (maCongTy, d) => {
    const db = await connectDB();
    return (await db.request()
        .input("c", sql.Int, maCongTy).input("dv", sql.Int, d.MaDichVu).input("hd", sql.Int, d.MaHopDong)
        .input("bd", sql.Date, d.NgayBatDau).input("kt", sql.Date, d.NgayKetThuc).input("sl", sql.Int, d.SoLuong)
        .input("gia", sql.Decimal(18, 2), d.DonGia).input("gc", sql.NVarChar(500), d.GhiChu)
        .query(`INSERT INTO DangKyDichVu (MaDichVu, MaCongTy, MaHopDong, NgayBatDau, NgayKetThuc, SoLuong, DonGia, GhiChu)
                OUTPUT INSERTED.MaDangKy, INSERTED.TrangThai
                VALUES (@dv, @c, @hd, @bd, @kt, @sl, @gia, @gc)`)).recordset[0];
};
export const cancelRegistration = async (maCongTy, maDangKy) => {
    const db = await connectDB();
    const r = await db.request().input("c", sql.Int, maCongTy).input("id", sql.Int, maDangKy)
        .query(`UPDATE DangKyDichVu SET TrangThai = 'DA_HUY' WHERE MaDangKy = @id AND MaCongTy = @c AND TrangThai = 'CHO_DUYET'`);
    return r.rowsAffected[0];
};

// ---------- Yêu cầu sửa chữa (tạo yêu cầu dùng lại insertMaintenanceRequest trong maintenanceDAO.js) ----------
export const getRequestsByCompany = async (maCongTy) => {
    const db = await connectDB();
    const rows = (await db.request().input("c", sql.Int, maCongTy).query(`
        SELECT y.MaYeuCau, mb.MaSo, y.TieuDe, y.MoTa, y.LoaiSuCo, y.MucDoUuTien, y.NgayGui, y.TrangThai, y.NgayHoanThanh, y.KetQuaXuLy,
               pc.HoTen, pc.GhiChu AS GhiChuPC, pc.TrangThai AS TrangThaiPC
        FROM YeuCauSuaChua y JOIN MatBang mb ON mb.MaMatBang = y.MaMatBang
        OUTER APPLY (SELECT TOP 1 kt.HoTen, p.GhiChu, p.TrangThai FROM PhanCongKyThuat p JOIN KyThuat kt ON kt.MaKyThuat = p.MaKyThuat
                     WHERE p.MaYeuCau = y.MaYeuCau AND p.TrangThai <> 'HUY' ORDER BY p.NgayPhanCong DESC) pc
        WHERE y.MaCongTy = @c ORDER BY y.MaYeuCau DESC`)).recordset;
    return rows.map(({ HoTen, GhiChuPC, TrangThaiPC, ...r }) => ({ ...r, phanCong: HoTen ? { HoTen, GhiChu: GhiChuPC, TrangThai: TrangThaiPC } : null }));
};
// Chỉ nhận văn phòng thuộc hợp đồng đang hiệu lực của chính công ty
export const findOfficeOfCompany = async (maCongTy, maSo) => {
    const db = await connectDB();
    const r = await db.request().input("c", sql.Int, maCongTy).input("s", sql.VarChar(10), maSo).query(`
        SELECT TOP 1 mb.MaMatBang FROM HopDong h JOIN MatBang mb ON mb.MaMatBang = h.MaMatBang
        WHERE h.MaCongTy = @c AND h.TrangThai = 'HIEU_LUC' AND mb.MaSo = @s`);
    return r.recordset[0]?.MaMatBang;
};
// ---------- Thông báo (theo tài khoản đăng nhập) ----------
export const getNotifications = async (maTaiKhoan) => {
    const db = await connectDB();
    return (await db.request().input("tk", sql.Int, maTaiKhoan).query(`
        SELECT t.MaThongBao, t.TieuDe, t.NoiDung, t.LoaiThongBao, t.NgayDang, n.NgayDoc
        FROM NguoiNhanThongBao n JOIN ThongBao t ON t.MaThongBao = n.MaThongBao
        WHERE n.MaTaiKhoan = @tk AND t.TrangThai = 'HOAT_DONG' ORDER BY t.NgayDang DESC`)).recordset;
};
export const markNotificationRead = async (maTaiKhoan, maThongBao) => {
    const db = await connectDB();
    await db.request().input("tk", sql.Int, maTaiKhoan).input("id", sql.Int, maThongBao)
        .query(`UPDATE NguoiNhanThongBao SET NgayDoc = GETDATE() WHERE MaThongBao = @id AND MaTaiKhoan = @tk AND NgayDoc IS NULL`);
};