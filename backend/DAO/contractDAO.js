
import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// 1. LẤY TOÀN BỘ HỢP ĐỒNG
// =====================================================
export const getAllContracts = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT 
            hd.MaHopDong,
            hd.MaMatBang,
            mb.MaSo,
            mb.LoaiMatBang,
            mb.ViTri,
            t.SoTang,

            hd.MaCuDan,
            hd.MaCongTy,

            cd.HoTen AS TenCuDan,
            ct.TenCongTy,

            CASE
                WHEN hd.MaCuDan IS NOT NULL THEN cd.HoTen
                WHEN hd.MaCongTy IS NOT NULL THEN ct.TenCongTy
            END AS TenNguoiThue,

            CASE
                WHEN hd.MaCuDan IS NOT NULL THEN 'CUDAN'
                WHEN hd.MaCongTy IS NOT NULL THEN 'CONGTY'
            END AS LoaiKhachThue,

            hd.NgayKy,
            hd.NgayBatDau,
            hd.NgayKetThuc,
            hd.GiaThue,
            hd.TienCoc,
            hd.TrangThai,
            hd.GhiChu

        FROM HopDong hd

        JOIN MatBang mb 
            ON hd.MaMatBang = mb.MaMatBang

        JOIN Tang t 
            ON mb.MaTang = t.MaTang

        LEFT JOIN CuDan cd 
            ON hd.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct 
            ON hd.MaCongTy = ct.MaCongTy

        ORDER BY hd.MaHopDong DESC
    `);

    return result.recordset;
};


// =====================================================
// 2. LẤY HỢP ĐỒ THEO MÃ
// =====================================================
export const getContractById = async (maHopDong) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, maHopDong)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hd.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hd.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            JOIN Tang t 
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd 
                ON hd.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct 
                ON hd.MaCongTy = ct.MaCongTy

            WHERE hd.MaHopDong = @MaHopDong
        `);

    return result.recordset[0] || null;
};


// =====================================================
// 3. LẤY HỢP ĐỒ THEO TRẠNG THÁI
// =====================================================
export const getContractsByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(20), trangThai)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hd.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hd.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            JOIN Tang t 
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd 
                ON hd.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct 
                ON hd.MaCongTy = ct.MaCongTy

            WHERE hd.TrangThai = @TrangThai

            ORDER BY hd.MaHopDong DESC
        `);

    return result.recordset;
};


// =====================================================
// 4. LẤY HỢP ĐỒ THEO MẶT BẰNG
// =====================================================
export const getContractsByApartment = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hd.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hd.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            LEFT JOIN CuDan cd 
                ON hd.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct 
                ON hd.MaCongTy = ct.MaCongTy

            WHERE hd.MaMatBang = @MaMatBang

            ORDER BY hd.NgayBatDau DESC
        `);

    return result.recordset;
};


// =====================================================
// 5. LẤY HỢP ĐỒ THEO CƯ DÂN
// =====================================================
export const getContractsByResident = async (maCuDan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            JOIN Tang t 
                ON mb.MaTang = t.MaTang

            WHERE hd.MaCuDan = @MaCuDan

            ORDER BY hd.MaHopDong DESC
        `);

    return result.recordset;
};


// =====================================================
// 6. LẤY HỢP ĐỒ THEO CÔNG TY
// =====================================================
export const getContractsByCompany = async (maCongTy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            JOIN Tang t 
                ON mb.MaTang = t.MaTang

            WHERE hd.MaCongTy = @MaCongTy

            ORDER BY hd.MaHopDong DESC
        `);

    return result.recordset;
};


// =====================================================
// 7. THÊM HỢP ĐỒ
// =====================================================
export const insertContract = async (contract) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, contract.MaMatBang)
        .input("MaCuDan", sql.Int, contract.MaCuDan ?? null)
        .input("MaCongTy", sql.Int, contract.MaCongTy ?? null)
        .input("NgayKy", sql.Date, contract.NgayKy)
        .input("NgayBatDau", sql.Date, contract.NgayBatDau)
        .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
        .input("GiaThue", sql.Decimal(18, 2), contract.GiaThue)
        .input("TienCoc", sql.Decimal(18, 2), contract.TienCoc ?? 0)
        .input("TrangThai", sql.VarChar(20), contract.TrangThai ?? "CHO_HIEU_LUC")
        .input("GhiChu", sql.NVarChar(500), contract.GhiChu ?? null)
        .query(`
            INSERT INTO HopDong (
                MaMatBang,
                MaCuDan,
                MaCongTy,
                NgayKy,
                NgayBatDau,
                NgayKetThuc,
                GiaThue,
                TienCoc,
                TrangThai,
                GhiChu
            )
            VALUES (
                @MaMatBang,
                @MaCuDan,
                @MaCongTy,
                @NgayKy,
                @NgayBatDau,
                @NgayKetThuc,
                @GiaThue,
                @TienCoc,
                @TrangThai,
                @GhiChu
            );

            SELECT SCOPE_IDENTITY() AS MaHopDong;
        `);

    return result.recordset[0].MaHopDong;
};


// =====================================================
// 8. CẬP NHẬT HỢP ĐỒNG
// =====================================================
export const updateContract = async (maHopDong, contract) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, maHopDong)
        .input("MaMatBang", sql.Int, contract.MaMatBang)
        .input("MaCuDan", sql.Int, contract.MaCuDan ?? null)
        .input("MaCongTy", sql.Int, contract.MaCongTy ?? null)
        .input("NgayKy", sql.Date, contract.NgayKy)
        .input("NgayBatDau", sql.Date, contract.NgayBatDau)
        .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
        .input("GiaThue", sql.Decimal(18, 2), contract.GiaThue)
        .input("TienCoc", sql.Decimal(18, 2), contract.TienCoc ?? 0)
        .input("GhiChu", sql.NVarChar(500), contract.GhiChu ?? null)
        .query(`
            UPDATE HopDong
            SET 
                MaMatBang = @MaMatBang,
                MaCuDan = @MaCuDan,
                MaCongTy = @MaCongTy,
                NgayKy = @NgayKy,
                NgayBatDau = @NgayBatDau,
                NgayKetThuc = @NgayKetThuc,
                GiaThue = @GiaThue,
                TienCoc = @TienCoc,
                GhiChu = @GhiChu
            WHERE MaHopDong = @MaHopDong
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 9. CẬP NHẬT TRẠNG THÁI HỢP ĐỒ
// =====================================================
export const updateContractStatus = async (maHopDong, trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, maHopDong)
        .input("TrangThai", sql.VarChar(20), trangThai)
        .query(`
            UPDATE HopDong
            SET TrangThai = @TrangThai
            WHERE MaHopDong = @MaHopDong
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 10. XÓA HỢP ĐỒ
// =====================================================
export const deleteContract = async (maHopDong) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaHopDong", sql.Int, maHopDong)
        .query(`
            DELETE FROM HopDong
            WHERE MaHopDong = @MaHopDong
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 11. TÌM KIẾM HỢP ĐỒ
// =====================================================
export const searchContracts = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT 
                hd.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN hd.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN hd.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiThue

            FROM HopDong hd

            JOIN MatBang mb 
                ON hd.MaMatBang = mb.MaMatBang

            JOIN Tang t 
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd 
                ON hd.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct 
                ON hd.MaCongTy = ct.MaCongTy

            WHERE 
                mb.MaSo LIKE @Keyword
                OR cd.HoTen LIKE @Keyword
                OR ct.TenCongTy LIKE @Keyword

            ORDER BY hd.MaHopDong DESC
        `);

    return result.recordset;
};


// =====================================================
// 12. THỐNG KÊ SỐ LƯỢNG HỢP ĐỒ THEO TRẠNG THÁI
// =====================================================
export const countContractsByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT 
            TrangThai,
            COUNT(*) AS SoLuong

        FROM HopDong

        GROUP BY TrangThai
    `);

    return result.recordset;
};


// =====================================================
// 13. ĐẾM HỢP ĐỒ ĐANG HIỆU LỰC
// =====================================================
export const countActiveContracts = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM HopDong
        WHERE TrangThai = 'HIEU_LUC'
    `);

    return result.recordset[0].SoLuong;
};
