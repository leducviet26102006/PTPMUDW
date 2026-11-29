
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
// 2. LẤY DỊCH VỤ THEO MÃ
// =====================================================
export const getServiceById = async (maDichVu) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, maDichVu)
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
            WHERE MaDichVu = @MaDichVu
        `);

    return result.recordset[0] || null;
};


// =====================================================
// 3. LẤY DỊCH VỤ THEO TRẠNG THÁI
// HOAT_DONG / NGUNG
// =====================================================
export const getServicesByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(20), trangThai)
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
            WHERE TrangThai = @TrangThai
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
// 5. THÊM DỊCH VỤ
// =====================================================
export const insertService = async (service) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TenDichVu", sql.NVarChar(100), service.TenDichVu)
        .input("MoTa", sql.NVarChar(500), service.MoTa ?? null)
        .input("DonGia", sql.Decimal(18, 2), service.DonGia)
        .input("DonViTinh", sql.NVarChar(50), service.DonViTinh)
        .input("LoaiDichVu", sql.NVarChar(50), service.LoaiDichVu)
        .input("TrangThai", sql.VarChar(20), service.TrangThai ?? "HOAT_DONG")
        .query(`
            INSERT INTO DichVu (
                TenDichVu,
                MoTa,
                DonGia,
                DonViTinh,
                LoaiDichVu,
                TrangThai
            )
            VALUES (
                @TenDichVu,
                @MoTa,
                @DonGia,
                @DonViTinh,
                @LoaiDichVu,
                @TrangThai
            );

            SELECT SCOPE_IDENTITY() AS MaDichVu;
        `);

    return result.recordset[0].MaDichVu;
};


// =====================================================
// 6. CẬP NHẬT THÔNG TIN DỊCH VỤ
// =====================================================
export const updateService = async (maDichVu, service) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, maDichVu)
        .input("TenDichVu", sql.NVarChar(100), service.TenDichVu)
        .input("MoTa", sql.NVarChar(500), service.MoTa ?? null)
        .input("DonGia", sql.Decimal(18, 2), service.DonGia)
        .input("DonViTinh", sql.NVarChar(50), service.DonViTinh)
        .input("LoaiDichVu", sql.NVarChar(50), service.LoaiDichVu)
        .query(`
            UPDATE DichVu
            SET
                TenDichVu = @TenDichVu,
                MoTa = @MoTa,
                DonGia = @DonGia,
                DonViTinh = @DonViTinh,
                LoaiDichVu = @LoaiDichVu
            WHERE MaDichVu = @MaDichVu
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 7. CẬP NHẬT TRẠNG THÁI DỊCH VỤ
// HOAT_DONG / NGUNG
// =====================================================
export const updateServiceStatus = async (maDichVu, trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, maDichVu)
        .input("TrangThai", sql.VarChar(20), trangThai)
        .query(`
            UPDATE DichVu
            SET TrangThai = @TrangThai
            WHERE MaDichVu = @MaDichVu
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 8. XÓA DỊCH VỤ
// =====================================================
export const deleteService = async (maDichVu) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaDichVu", sql.Int, maDichVu)
        .query(`
            DELETE FROM DichVu
            WHERE MaDichVu = @MaDichVu
        `);

    return result.rowsAffected[0];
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
