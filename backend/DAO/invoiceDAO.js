
import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// 1. LẤY TOÀN BỘ HÓA ĐƠN
// =====================================================
export const getAllInvoices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            hd.MaHoaDon,
            hd.MaHopDong,
            hd.NgayLap,
            hd.ThangThanhToan,
            hd.HanThanhToan,
            hd.TongTien,
            hd.TrangThai,
            hd.GhiChu,

            hop.MaMatBang,
            mb.MaSo,
            mb.LoaiMatBang,

            cd.HoTen AS TenCuDan,
            ct.TenCongTy,

            CASE
                WHEN hop.MaCuDan IS NOT NULL THEN cd.HoTen
                WHEN hop.MaCongTy IS NOT NULL THEN ct.TenCongTy
            END AS TenNguoiThue

        FROM HoaDon hd

        JOIN HopDong hop
            ON hd.MaHopDong = hop.MaHopDong

        JOIN MatBang mb
            ON hop.MaMatBang = mb.MaMatBang

        LEFT JOIN CuDan cd
            ON hop.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct
            ON hop.MaCongTy = ct.MaCongTy

        ORDER BY hd.MaHoaDon DESC
    `);

    return result.recordset;
};


// =====================================================
// 2. LẤY HÓA ĐƠN THEO MÃ
// =====================================================
export const getInvoiceById = async (maHoaDon) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .query(`
            SELECT
                hd.*,
                hop.MaMatBang,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                t.SoTang,

                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hop.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hop.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HoaDon hd

            JOIN HopDong hop
                ON hd.MaHopDong = hop.MaHopDong

            JOIN MatBang mb
                ON hop.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON hop.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON hop.MaCongTy = ct.MaCongTy

            WHERE hd.MaHoaDon = @MaHoaDon
        `);

    return result.recordset[0] || null;
};


// =====================================================
// 3. LẤY HÓA ĐƠN THEO TRẠNG THÁI
// =====================================================
export const getInvoicesByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(30), trangThai)
        .query(`
            SELECT
                hd.*,
                hop.MaMatBang,
                mb.MaSo,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hop.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hop.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HoaDon hd

            JOIN HopDong hop
                ON hd.MaHopDong = hop.MaHopDong

            JOIN MatBang mb
                ON hop.MaMatBang = mb.MaMatBang

            LEFT JOIN CuDan cd
                ON hop.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON hop.MaCongTy = ct.MaCongTy

            WHERE hd.TrangThai = @TrangThai

            ORDER BY hd.MaHoaDon DESC
        `);

    return result.recordset;
};


// =====================================================
// 4. LẤY HÓA ĐƠN THEO HỢP ĐỒ
// =====================================================
export const getInvoicesByContract = async (maHopDong) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, maHopDong)
        .query(`
            SELECT *
            FROM HoaDon
            WHERE MaHopDong = @MaHopDong
            ORDER BY ThangThanhToan DESC
        `);

    return result.recordset;
};


// =====================================================
// 5. LẤY HÓA ĐƠN THEO THÁNG THANH TOÁN
// =====================================================
export const getInvoicesByMonth = async (thang, nam) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Thang", sql.Int, thang)
        .input("Nam", sql.Int, nam)
        .query(`
            SELECT
                hd.*,
                hop.MaMatBang,
                mb.MaSo,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hop.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hop.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HoaDon hd

            JOIN HopDong hop
                ON hd.MaHopDong = hop.MaHopDong

            JOIN MatBang mb
                ON hop.MaMatBang = mb.MaMatBang

            LEFT JOIN CuDan cd
                ON hop.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON hop.MaCongTy = ct.MaCongTy

            WHERE MONTH(hd.ThangThanhToan) = @Thang
              AND YEAR(hd.ThangThanhToan) = @Nam

            ORDER BY hd.MaHoaDon DESC
        `);

    return result.recordset;
};


// =====================================================
// 6. LẤY CHI TIẾT HÓA ĐƠN
// =====================================================
export const getInvoiceDetails = async (maHoaDon) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .query(`
            SELECT
                MaChiTiet,
                MaHoaDon,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien

            FROM ChiTietHoaDon

            WHERE MaHoaDon = @MaHoaDon

            ORDER BY MaChiTiet ASC
        `);

    return result.recordset;
};


// =====================================================
// 7. TẠO HÓA ĐƠN
// =====================================================
export const insertInvoice = async (invoice) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, invoice.MaHopDong)
        .input("ThangThanhToan", sql.Date, invoice.ThangThanhToan)
        .input("HanThanhToan", sql.Date, invoice.HanThanhToan)
        .input("TongTien", sql.Decimal(18, 2), invoice.TongTien ?? 0)
        .input("TrangThai", sql.VarChar(30), invoice.TrangThai ?? "CHUA_THANH_TOAN")
        .input("GhiChu", sql.NVarChar(500), invoice.GhiChu ?? null)
        .query(`
            INSERT INTO HoaDon (
                MaHopDong,
                ThangThanhToan,
                HanThanhToan,
                TongTien,
                TrangThai,
                GhiChu
            )
            VALUES (
                @MaHopDong,
                @ThangThanhToan,
                @HanThanhToan,
                @TongTien,
                @TrangThai,
                @GhiChu
            );

            SELECT SCOPE_IDENTITY() AS MaHoaDon;
        `);

    return result.recordset[0].MaHoaDon;
};


// =====================================================
// 8. THÊM KHOẢN THU VÀO HÓA ĐƠN
// =====================================================
export const insertInvoiceDetail = async (detail) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, detail.MaHoaDon)
        .input("TenKhoanThu", sql.NVarChar(200), detail.TenKhoanThu)
        .input("SoLuong", sql.Decimal(18, 2), detail.SoLuong ?? 1)
        .input("DonGia", sql.Decimal(18, 2), detail.DonGia)
        .query(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )
            VALUES (
                @MaHoaDon,
                @TenKhoanThu,
                @SoLuong,
                @DonGia,
                @SoLuong * @DonGia
            );

            SELECT SCOPE_IDENTITY() AS MaChiTiet;
        `);

    return result.recordset[0].MaChiTiet;
};


// =====================================================
// 9. CẬP NHẬT THÔNG TIN HÓA ĐƠN
// =====================================================
export const updateInvoice = async (maHoaDon, invoice) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .input("MaHopDong", sql.Int, invoice.MaHopDong)
        .input("ThangThanhToan", sql.Date, invoice.ThangThanhToan)
        .input("HanThanhToan", sql.Date, invoice.HanThanhToan)
        .input("GhiChu", sql.NVarChar(500), invoice.GhiChu ?? null)
        .query(`
            UPDATE HoaDon
            SET
                MaHopDong = @MaHopDong,
                ThangThanhToan = @ThangThanhToan,
                HanThanhToan = @HanThanhToan,
                GhiChu = @GhiChu

            WHERE MaHoaDon = @MaHoaDon
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 10. CẬP NHẬT TRẠNG THÁI HÓA ĐƠN
// =====================================================
export const updateInvoiceStatus = async (maHoaDon, trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .input("TrangThai", sql.VarChar(30), trangThai)
        .query(`
            UPDATE HoaDon
            SET TrangThai = @TrangThai
            WHERE MaHoaDon = @MaHoaDon
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 11. CẬP NHẬT TỔNG TIỀN HÓA ĐƠN
// Tính tổng dựa trên ChiTietHoaDon
// =====================================================
export const updateInvoiceTotal = async (maHoaDon) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .query(`
            UPDATE HoaDon
            SET TongTien = (
                SELECT ISNULL(SUM(ThanhTien), 0)
                FROM ChiTietHoaDon
                WHERE MaHoaDon = @MaHoaDon
            )
            WHERE MaHoaDon = @MaHoaDon
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 12. XÓA CHI TIẾT HÓA ĐƠN
// =====================================================
export const deleteInvoiceDetail = async (maChiTiet) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaChiTiet", sql.Int, maChiTiet)
        .query(`
            DELETE FROM ChiTietHoaDon
            WHERE MaChiTiet = @MaChiTiet
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 13. XÓA HÓA ĐƠN
// =====================================================
export const deleteInvoice = async (maHoaDon) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHoaDon", sql.Int, maHoaDon)
        .query(`
            DELETE FROM HoaDon
            WHERE MaHoaDon = @MaHoaDon
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 14. TÌM KIẾM HÓA ĐƠN
// Tìm theo mã hóa đơn, mã mặt bằng, tên người thuê
// =====================================================
export const searchInvoices = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT
                hd.*,
                hop.MaMatBang,
                mb.MaSo,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hop.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hop.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HoaDon hd

            JOIN HopDong hop
                ON hd.MaHopDong = hop.MaHopDong

            JOIN MatBang mb
                ON hop.MaMatBang = mb.MaMatBang

            LEFT JOIN CuDan cd
                ON hop.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON hop.MaCongTy = ct.MaCongTy

            WHERE
                CAST(hd.MaHoaDon AS NVARCHAR(20)) LIKE @Keyword
                OR mb.MaSo LIKE @Keyword
                OR cd.HoTen LIKE @Keyword
                OR ct.TenCongTy LIKE @Keyword

            ORDER BY hd.MaHoaDon DESC
        `);

    return result.recordset;
};


// =====================================================
// 15. THỐNG KÊ SỐ HÓA ĐƠN THEO TRẠNG THÁI
// =====================================================
export const countInvoicesByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong

        FROM HoaDon

        GROUP BY TrangThai
    `);

    return result.recordset;
};


// =====================================================
// 16. ĐẾM TỔNG SỐ HÓA ĐƠN
// =====================================================
export const countInvoices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM HoaDon
    `);

    return result.recordset[0].SoLuong;
};


// =====================================================
// 17. THỐNG KÊ TỔNG TIỀN HÓA ĐƠN THEO THÁNG
// Lưu ý: đây là tổng giá trị hóa đơn, không phải tiền
// thực tế đã thu được.
// =====================================================
export const getInvoiceTotalByMonth = async (thang, nam) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Thang", sql.Int, thang)
        .input("Nam", sql.Int, nam)
        .query(`
            SELECT
                MONTH(ThangThanhToan) AS Thang,
                YEAR(ThangThanhToan) AS Nam,
                COUNT(*) AS SoHoaDon,
                SUM(TongTien) AS TongGiaTriHoaDon

            FROM HoaDon

            WHERE MONTH(ThangThanhToan) = @Thang
              AND YEAR(ThangThanhToan) = @Nam

            GROUP BY
                MONTH(ThangThanhToan),
                YEAR(ThangThanhToan)
        `);

    return result.recordset[0] || {
        Thang: thang,
        Nam: nam,
        SoHoaDon: 0,
        TongGiaTriHoaDon: 0
    };
};
