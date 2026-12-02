import { connectDB } from "../config/database.js";
import sql from "mssql";

/* =====================================================
   1. LẤY DANH SÁCH TẤT CẢ CƯ DÂN
   ===================================================== */

export const getAllResidents = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            MaCuDan,
            HoTen,
            NgaySinh,
            GioiTinh,
            CCCD,
            SDT,
            Email,
            NgayDangKy,
            TrangThai
        FROM CuDan
        ORDER BY MaCuDan DESC
    `);

    return result.recordset;
};


/* =====================================================
   2. LẤY CƯ DÂN THEO MÃ CƯ DÂN
   ===================================================== */

export const getResidentById = async (maCuDan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT *
            FROM CuDan
            WHERE MaCuDan = @MaCuDan
        `);

    return result.recordset[0] || null;
};


/* =====================================================
   3. TÌM CƯ DÂN THEO CCCD
   ===================================================== */

export const getResidentByCCCD = async (cccd) => {
    const db = await connectDB();

    const result = await db.request()
        .input("CCCD", sql.VarChar(20), cccd)
        .query(`
            SELECT *
            FROM CuDan
            WHERE CCCD = @CCCD
        `);

    return result.recordset[0] || null;
};


/* =====================================================
   4. THÊM CƯ DÂN
   ===================================================== */

export const insertResident = async (resident) => {
    const db = await connectDB();

    const result = await db.request()
        .input("HoTen", sql.NVarChar(100), resident.HoTen)
        .input("NgaySinh", sql.Date, resident.NgaySinh ?? null)
        .input("GioiTinh", sql.NVarChar(10), resident.GioiTinh ?? null)
        .input("CCCD", sql.VarChar(20), resident.CCCD ?? null)
        .input("SDT", sql.VarChar(15), resident.SDT ?? null)
        .input("Email", sql.VarChar(100), resident.Email ?? null)
        .input("TrangThai", sql.VarChar(20), resident.TrangThai ?? "HOAT_DONG")
        .query(`
            INSERT INTO CuDan (
                HoTen,
                NgaySinh,
                GioiTinh,
                CCCD,
                SDT,
                Email,
                TrangThai
            )
            VALUES (
                @HoTen,
                @NgaySinh,
                @GioiTinh,
                @CCCD,
                @SDT,
                @Email,
                @TrangThai
            );

            SELECT SCOPE_IDENTITY() AS MaCuDan;
        `);

    return result.recordset[0].MaCuDan;
};


/* =====================================================
   5. CẬP NHẬT THÔNG TIN CƯ DÂN
   ===================================================== */

export const updateResident = async (maCuDan, resident) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .input("HoTen", sql.NVarChar(100), resident.HoTen)
        .input("NgaySinh", sql.Date, resident.NgaySinh ?? null)
        .input("GioiTinh", sql.NVarChar(10), resident.GioiTinh ?? null)
        .input("CCCD", sql.VarChar(20), resident.CCCD ?? null)
        .input("SDT", sql.VarChar(15), resident.SDT ?? null)
        .input("Email", sql.VarChar(100), resident.Email ?? null)
        .query(`
            UPDATE CuDan
            SET
                HoTen = @HoTen,
                NgaySinh = @NgaySinh,
                GioiTinh = @GioiTinh,
                CCCD = @CCCD,
                SDT = @SDT,
                Email = @Email
            WHERE MaCuDan = @MaCuDan
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   6. CẬP NHẬT TRẠNG THÁI CƯ DÂN
   ===================================================== */

export const updateResidentStatus = async (maCuDan, trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .input("TrangThai", sql.VarChar(20), trangThai)
        .query(`
            UPDATE CuDan
            SET TrangThai = @TrangThai
            WHERE MaCuDan = @MaCuDan
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   7. XÓA CƯ DÂN
   ===================================================== */

export const deleteResident = async (maCuDan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE FROM CuDan
            WHERE MaCuDan = @MaCuDan
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   8. TÌM KIẾM CƯ DÂN
   ===================================================== */

export const searchResidents = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT
                MaCuDan,
                HoTen,
                NgaySinh,
                GioiTinh,
                CCCD,
                SDT,
                Email,
                NgayDangKy,
                TrangThai
            FROM CuDan
            WHERE HoTen LIKE @Keyword
               OR CCCD LIKE @Keyword
               OR SDT LIKE @Keyword
               OR Email LIKE @Keyword
            ORDER BY MaCuDan DESC
        `);

    return result.recordset;
};


/* =====================================================
   9. ĐẾM TỔNG SỐ CƯ DÂN
   ===================================================== */

export const countResidents = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS TongSoCuDan
        FROM CuDan
        WHERE TrangThai = 'HOAT_DONG'
    `);

    return result.recordset[0].TongSoCuDan;
};


/* =====================================================
   10. THỐNG KÊ CƯ DÂN THEO TRẠNG THÁI
   ===================================================== */

export const countResidentsByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong
        FROM CuDan
        GROUP BY TrangThai
    `);

    return result.recordset;
};

//BIẾN ĐỘNG CƯ DÂN
export const getResidentTrend = async () => {
    const db = await connectDB();

    const result = await db.request()
        .query(`
            DECLARE @StartThisMonth DATE =
                DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1);

            DECLARE @StartLastMonth DATE =
                DATEADD(MONTH, -1, @StartThisMonth);

            SELECT
                COUNT(CASE
                    WHEN NgayDangKy >= @StartThisMonth
                    THEN 1
                END) AS ThisMonth,

                COUNT(CASE
                    WHEN NgayDangKy >= @StartLastMonth
                     AND NgayDangKy < @StartThisMonth
                    THEN 1
                END) AS LastMonth

            FROM CuDan;
        `);

    const data = result.recordset[0];

    
    const different = data.ThisMonth - data.LastMonth;
    if(different>0){
        return `Tăng ${Math.abs(different)} so với tháng trước`;
    }else{
        return `Giảm ${Math.abs(different)} so với tháng trước`;
    }
};