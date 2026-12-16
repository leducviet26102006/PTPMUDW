
import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// 1. LẤY TOÀN BỘ DỊCH VỤ
// =====================================================
export const getAllServices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            MaDichVu,
            TenDichVu,
            MoTa,
            DonGia,
            DonViTinh,
            LoaiDichVu,
            TrangThai
        FROM DichVu
        ORDER BY MaDichVu DESC
    `);

    return result.recordset;
};



// =====================================================
// 4. LẤY DỊCH VỤ THEO LOẠI
// =====================================================
export const getServicesByType = async (loaiDichVu) => {
    const db = await connectDB();

    const result = await db.request()
        .input("LoaiDichVu", sql.NVarChar(50), loaiDichVu)
        .query(`
            SELECT
                MaDichVu,
                TenDichVu,
                MoTa,
                DonGia,
                DonViTinh,
                LoaiDichVu,
                TrangThai
            FROM DichVu
            WHERE LoaiDichVu = @LoaiDichVu
            ORDER BY MaDichVu DESC
        `);

    return result.recordset;
};


// =====================================================
// 9. TÌM KIẾM DỊCH VỤ
// Tìm theo mã, tên, loại hoặc đơn vị tính
// =====================================================
export const searchServices = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT
                MaDichVu,
                TenDichVu,
                MoTa,
                DonGia,
                DonViTinh,
                LoaiDichVu,
                TrangThai
            FROM DichVu
            WHERE
                CAST(MaDichVu AS NVARCHAR(20)) LIKE @Keyword
                OR TenDichVu LIKE @Keyword
                OR LoaiDichVu LIKE @Keyword
                OR DonViTinh LIKE @Keyword
            ORDER BY MaDichVu DESC
        `);

    return result.recordset;
};


// =====================================================
// 10. ĐẾM TỔNG SỐ DỊCH VỤ
// =====================================================
export const countServices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM DichVu
    `);

    return result.recordset[0].SoLuong;
};


// =====================================================
// 11. THỐNG KÊ DỊCH VỤ THEO TRẠNG THÁI
// =====================================================
export const countServicesByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong
        FROM DichVu
        GROUP BY TrangThai
    `);

    return result.recordset;
};


// =====================================================
// 12. THỐNG KÊ DỊCH VỤ THEO LOẠI
// =====================================================
export const countServicesByType = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            LoaiDichVu,
            COUNT(*) AS SoLuong
        FROM DichVu
        GROUP BY LoaiDichVu
        ORDER BY SoLuong DESC
    `);

    return result.recordset;
};


// =====================================================
// 13. ĐẾM SỐ DỊCH VỤ ĐANG HOẠT ĐỘNG
// =====================================================
export const countActiveServices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM DichVu
        WHERE TrangThai = 'HOAT_DONG'
    `);

    return result.recordset[0].SoLuong;
};


// =====================================================
// 14. ĐẾM SỐ DỊCH VỤ ĐANG NGỪNG
// =====================================================
export const countInactiveServices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM DichVu
        WHERE TrangThai = 'NGUNG'
    `);

    return result.recordset[0].SoLuong;
};



// =====================================================
// THỐNG KÊ DỊCH VỤ
// =====================================================
export const getServiceSummary = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            COUNT(*) AS TongDichVu,

            SUM(CASE
                WHEN TrangThai = 'HOAT_DONG' THEN 1
                ELSE 0
            END) AS DichVuHoatDong,

            SUM(CASE
                WHEN TrangThai = 'NGUNG' THEN 1
                ELSE 0
            END) AS DichVuNgung,

            (
                SELECT COUNT(*)
                FROM DangKyDichVu
            ) AS TongDangKy

        FROM DichVu
        WHERE DaXoa = 0;
    `);

    return result.recordset[0];
};


// =====================================================
// DANH SÁCH DỊCH VỤ
// =====================================================
export const getServices = async ({
    search = "",
    type = "",
    status = "",
    page = 1,
    limit = 10
}) => {
    const db = await connectDB();

    const offset = (page - 1) * limit;

    const request = db.request();

    request.input("Search", sql.NVarChar(100), `%${search}%`);
    request.input("Type", sql.VarChar(30), type || null);
    request.input("Status", sql.VarChar(20), status || null);
    request.input("Offset", sql.Int, offset);
    request.input("Limit", sql.Int, limit);

    const result = await request.query(`
        SELECT
            dv.MaDichVu,
            dv.TenDichVu,
            dv.MoTa,
            dv.DonGia,
            dv.DonViTinh,
            dv.LoaiDichVu,
            dv.TrangThai,

            COUNT(dk.MaDangKy) AS SoDangKy

        FROM DichVu dv

        LEFT JOIN DangKyDichVu dk
            ON dv.MaDichVu = dk.MaDichVu
            AND dk.TrangThai <> 'DA_HUY'

        WHERE
            dv.DaXoa = 0
            AND (
                @Search = '%%'
                OR dv.TenDichVu LIKE @Search
            )
            AND (
                @Type IS NULL
                OR dv.LoaiDichVu = @Type
            )
            AND (
                @Status IS NULL
                OR dv.TrangThai = @Status
            )

        GROUP BY
            dv.MaDichVu,
            dv.TenDichVu,
            dv.MoTa,
            dv.DonGia,
            dv.DonViTinh,
            dv.LoaiDichVu,
            dv.TrangThai

        ORDER BY dv.MaDichVu DESC

        OFFSET @Offset ROWS
        FETCH NEXT @Limit ROWS ONLY;
    `);

    const countRequest = db.request();

    countRequest.input("Search", sql.NVarChar(100), `%${search}%`);
    countRequest.input("Type", sql.VarChar(30), type || null);
    countRequest.input("Status", sql.VarChar(20), status || null);

    const countResult = await countRequest.query(`
        SELECT COUNT(*) AS Total
        FROM DichVu
        WHERE
            DaXoa = 0
            AND (
                @Search = '%%'
                OR TenDichVu LIKE @Search
            )
            AND (
                @Type IS NULL
                OR LoaiDichVu = @Type
            )
            AND (
                @Status IS NULL
                OR TrangThai = @Status
            );
    `);

    return {
        data: result.recordset,
        total: countResult.recordset[0].Total
    };
};


// =====================================================
// LẤY CHI TIẾT DỊCH VỤ
// =====================================================
export const getServiceById = async (id) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, id)
        .query(`
            SELECT *
            FROM DichVu
            WHERE MaDichVu = @MaDichVu
              AND DaXoa = 0;
        `);

    return result.recordset[0] || null;
};


// =====================================================
// THÊM DỊCH VỤ
// =====================================================
export const createService = async (data) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TenDichVu", sql.NVarChar(100), data.tenDichVu)
        .input("MoTa", sql.NVarChar(500), data.moTa || null)
        .input("DonGia", sql.Decimal(18, 2), data.donGia)
        .input("DonViTinh", sql.NVarChar(30), data.donViTinh || null)
        .input("LoaiDichVu", sql.VarChar(30), data.loaiDichVu)
        .query(`
            INSERT INTO DichVu (
                TenDichVu,
                MoTa,
                DonGia,
                DonViTinh,
                LoaiDichVu,
                TrangThai,
                DaXoa
            )
            OUTPUT INSERTED.*
            VALUES (
                @TenDichVu,
                @MoTa,
                @DonGia,
                @DonViTinh,
                @LoaiDichVu,
                'HOAT_DONG',
                0
            );
        `);

    return result.recordset[0];
};


// =====================================================
// CẬP NHẬT DỊCH VỤ
// =====================================================
export const updateService = async (id, data) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, id)
        .input("TenDichVu", sql.NVarChar(100), data.tenDichVu)
        .input("MoTa", sql.NVarChar(500), data.moTa || null)
        .input("DonGia", sql.Decimal(18, 2), data.donGia)
        .input("DonViTinh", sql.NVarChar(30), data.donViTinh || null)
        .input("LoaiDichVu", sql.VarChar(30), data.loaiDichVu)
        .query(`
            UPDATE DichVu
            SET
                TenDichVu = @TenDichVu,
                MoTa = @MoTa,
                DonGia = @DonGia,
                DonViTinh = @DonViTinh,
                LoaiDichVu = @LoaiDichVu
            WHERE MaDichVu = @MaDichVu
              AND DaXoa = 0;

            SELECT @@ROWCOUNT AS Affected;
        `);

    return result.recordset[0].Affected > 0;
};


// =====================================================
// XÓA MỀM DỊCH VỤ
// =====================================================
export const softDeleteService = async (id) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, id)
        .query(`
            UPDATE DichVu
            SET DaXoa = 1
            WHERE MaDichVu = @MaDichVu
              AND DaXoa = 0;

            SELECT @@ROWCOUNT AS Affected;
        `);

    return result.recordset[0].Affected > 0;
};


// =====================================================
// THAY ĐỔI TRẠNG THÁI DỊCH VỤ
// =====================================================
export const updateServiceStatus = async (id, status) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, id)
        .input("TrangThai", sql.VarChar(20), status)
        .query(`
            UPDATE DichVu
            SET TrangThai = @TrangThai
            WHERE MaDichVu = @MaDichVu
              AND DaXoa = 0;

            SELECT @@ROWCOUNT AS Affected;
        `);

    return result.recordset[0].Affected > 0;
};


// =====================================================
// DANH SÁCH ĐĂNG KÝ DỊCH VỤ
// =====================================================
export const getRegistrations = async ({
    search = "",
    status = "",
    page = 1,
    limit = 10
}) => {
    const db = await connectDB();

    const offset = (page - 1) * limit;

    const request = db.request();

    request.input("Search", sql.NVarChar(200), `%${search}%`);
    request.input("Status", sql.VarChar(20), status || null);
    request.input("Offset", sql.Int, offset);
    request.input("Limit", sql.Int, limit);

    const result = await request.query(`
        SELECT
            dk.MaDangKy,
            dk.MaDichVu,
            dk.MaCuDan,
            dk.MaCongTy,
            dk.MaHopDong,
            dk.NgayDangKy,
            dk.NgayBatDau,
            dk.NgayKetThuc,
            dk.SoLuong,
            dk.DonGia,
            dk.TrangThai,
            dk.GhiChu,

            dv.TenDichVu,

            COALESCE(cd.HoTen, ct.TenCongTy)
                AS TenNguoiDangKy,

            CASE
                WHEN dk.MaCuDan IS NOT NULL
                    THEN N'Cư dân'
                ELSE N'Doanh nghiệp'
            END AS DoiTuong

        FROM DangKyDichVu dk

        INNER JOIN DichVu dv
            ON dk.MaDichVu = dv.MaDichVu

        LEFT JOIN CuDan cd
            ON dk.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct
            ON dk.MaCongTy = ct.MaCongTy

        WHERE
            (
                @Search = '%%'
                OR cd.HoTen LIKE @Search
                OR ct.TenCongTy LIKE @Search
                OR dv.TenDichVu LIKE @Search
            )
            AND (
                @Status IS NULL
                OR dk.TrangThai = @Status
            )

        ORDER BY dk.NgayDangKy DESC, dk.MaDangKy DESC

        OFFSET @Offset ROWS
        FETCH NEXT @Limit ROWS ONLY;
    `);

    const countRequest = db.request();

    countRequest.input("Search", sql.NVarChar(200), `%${search}%`);
    countRequest.input("Status", sql.VarChar(20), status || null);

    const countResult = await countRequest.query(`
        SELECT COUNT(*) AS Total

        FROM DangKyDichVu dk

        INNER JOIN DichVu dv
            ON dk.MaDichVu = dv.MaDichVu

        LEFT JOIN CuDan cd
            ON dk.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct
            ON dk.MaCongTy = ct.MaCongTy

        WHERE
            (
                @Search = '%%'
                OR cd.HoTen LIKE @Search
                OR ct.TenCongTy LIKE @Search
                OR dv.TenDichVu LIKE @Search
            )
            AND (
                @Status IS NULL
                OR dk.TrangThai = @Status
            );
    `);

    return {
        data: result.recordset,
        total: countResult.recordset[0].Total
    };
};


// =====================================================
// XÁC NHẬN / TỪ CHỐI ĐĂNG KÝ
// =====================================================
export const updateRegistrationStatus = async (id, status) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDangKy", sql.Int, id)
        .input("TrangThai", sql.VarChar(20), status)
        .query(`
            UPDATE DangKyDichVu
            SET TrangThai = @TrangThai
            WHERE MaDangKy = @MaDangKy
              AND TrangThai = 'CHO_DUYET';

            SELECT @@ROWCOUNT AS Affected;
        `);

    return result.recordset[0].Affected > 0;
};
