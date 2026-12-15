import { connectDB } from "../config/database.js";
import sql from "mssql";

/* =====================================================
   1. LẤY DANH SÁCH VĂN PHÒNG
   ===================================================== */

export const getAllOffices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            -- Thông tin mặt bằng
            mb.MaMatBang,
            mb.MaSo,
            mb.LoaiMatBang,
            mb.ViTri,
            mb.DienTich,
            mb.GiaThue,
            mb.TrangThai AS TrangThaiMatBang,

            -- Thông tin tầng và tòa nhà
            t.MaTang,
            t.SoTang,
            tn.MaToaNha,
            tn.TenToaNha,

            -- Thông tin doanh nghiệp
            ct.MaCongTy,
            ct.TenCongTy,
            ct.MaSoThue,
            ct.NguoiDaiDien,
            ct.SDT,
            ct.TrangThai AS TrangThaiCongTy,

            -- Thông tin hợp đồng
            hd.MaHopDong,
            hd.NgayBatDau,
            hd.NgayKetThuc,
            hd.TrangThai AS TrangThaiHopDong

        FROM MatBang mb

        JOIN Tang t
            ON mb.MaTang = t.MaTang

        JOIN ToaNha tn
            ON t.MaToaNha = tn.MaToaNha

        OUTER APPLY (
            SELECT TOP 1
                h.MaHopDong,
                h.MaCongTy,
                h.NgayBatDau,
                h.NgayKetThuc,
                h.TrangThai
            FROM HopDong h
            WHERE h.MaMatBang = mb.MaMatBang
              AND h.MaCongTy IS NOT NULL
              AND h.TrangThai IN ('HIEU_LUC', 'CHO_HIEU_LUC')
            ORDER BY h.MaHopDong DESC
        ) hd

        LEFT JOIN CongTy ct
            ON hd.MaCongTy = ct.MaCongTy

        WHERE mb.LoaiMatBang = 'VAN_PHONG'

        ORDER BY t.SoTang, mb.MaSo
    `);

    return result.recordset;
};

/* =====================================================
   2. LẤY CHI TIẾT VĂN PHÒNG THEO MÃ
   ===================================================== */

export const getOfficeById = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                mb.DienTich,
                mb.GiaThue,
                mb.TrangThai,
                t.MaTang,
                t.SoTang,
                tn.MaToaNha,
                tn.TenToaNha,
                tn.DiaChi,
                ct.MaCongTy,
                ct.TenCongTy,
                ct.MaSoThue,
                ct.NguoiDaiDien,
                ct.SDT AS SDTCongTy,
                ct.Email AS EmailCongTy
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            JOIN ToaNha tn
                ON t.MaToaNha = tn.MaToaNha
            OUTER APPLY (
                SELECT TOP 1
                    c.MaCongTy,
                    c.TenCongTy,
                    c.MaSoThue,
                    c.NguoiDaiDien,
                    c.SDT,
                    c.Email
                FROM HopDong hd
                JOIN CongTy c
                    ON hd.MaCongTy = c.MaCongTy
                WHERE hd.MaMatBang = mb.MaMatBang
                  AND hd.TrangThai IN ('HIEU_LUC', 'CHO_HIEU_LUC')
                ORDER BY hd.MaHopDong DESC
            ) ct
            WHERE mb.MaMatBang = @MaMatBang
              AND mb.LoaiMatBang = 'VAN_PHONG'
        `);

    return result.recordset[0] || null;
};


/* =====================================================
   3. LẤY DANH SÁCH VĂN PHÒNG THEO TẦNG
   ===================================================== */

export const getOfficesByFloor = async (soTang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("SoTang", sql.Int, soTang)
        .query(`
            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.ViTri,
                mb.DienTich,
                mb.GiaThue,
                mb.TrangThai,
                t.MaTang,
                t.SoTang,
                ct.MaCongTy,
                ct.TenCongTy
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            OUTER APPLY (
                SELECT TOP 1
                    hd.MaCongTy,
                    c.TenCongTy
                FROM HopDong hd
                JOIN CongTy c
                    ON hd.MaCongTy = c.MaCongTy
                WHERE hd.MaMatBang = mb.MaMatBang
                  AND hd.TrangThai IN ('HIEU_LUC', 'CHO_HIEU_LUC')
                ORDER BY hd.MaHopDong DESC
            ) ct
            WHERE mb.LoaiMatBang = 'VAN_PHONG'
              AND t.SoTang = @SoTang
            ORDER BY mb.MaSo
        `);

    return result.recordset;
};


/* =====================================================
   4. LẤY VĂN PHÒNG SẮP HẾT HẠN CÒN KHOẢNG 2 TUẦN
   ===================================================== */

export const countExpiringContracts = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS Total
        FROM HopDong hd
        JOIN MatBang mb
            ON hd.MaMatBang = mb.MaMatBang
        WHERE
            hd.TrangThai = 'HIEU_LUC'
            AND hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
            AND hd.NgayKetThuc <= DATEADD(
                DAY, 14, CAST(GETDATE() AS DATE)
            );
    `);

    return result.recordset[0].Total;
};

/* =====================================================
   5. THÊM VĂN PHÒNG
   ===================================================== */

export const createCompanyDAO = async (company, office) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        // 1. Thêm thông tin doanh nghiệp
        const companyResult = await new sql.Request(transaction)
            .input("TenCongTy", sql.NVarChar(255), company.TenCongTy)
            .input("MaSoThue", sql.VarChar(20), company.MaSoThue)
            .input("NguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien)
            .input("Email", sql.VarChar(100), company.Email)
            .input("SDT", sql.VarChar(15), company.SDT)
            .input("DiaChi", sql.NVarChar(255), company.DiaChi)
            .input("TrangThai", sql.VarChar(20), company.TrangThai ?? "HOAT_DONG")
            .query(`
                INSERT INTO CongTy (
                    TenCongTy,
                    MaSoThue,
                    NguoiDaiDien,
                    Email,
                    SDT,
                    DiaChi,
                    TrangThai
                )
                VALUES (
                    @TenCongTy,
                    @MaSoThue,
                    @NguoiDaiDien,
                    @Email,
                    @SDT,
                    @DiaChi,
                    @TrangThai
                );

                SELECT SCOPE_IDENTITY() AS MaCongTy;
            `);

        const maCongTy = companyResult.recordset[0].MaCongTy;

        // 2. Thêm mặt bằng văn phòng
        const officeResult = await new sql.Request(transaction)
            .input("MaTang", sql.Int, office.MaTang)
            .input("MaSo", sql.VarChar(10), office.MaSo)
            .input("ViTri", sql.VarChar(10), office.ViTri ?? "PHAI")
            .input("DienTich", sql.Decimal(10, 2), office.DienTich ?? null)
            .input("GiaThue", sql.Decimal(18, 2), office.GiaThue ?? null)
            .input("TrangThai", sql.VarChar(20), office.TrangThai ?? "TRONG")
            .query(`
                INSERT INTO MatBang (
                    MaTang,
                    MaSo,
                    LoaiMatBang,
                    ViTri,
                    DienTich,
                    GiaThue,
                    TrangThai
                )
                VALUES (
                    @MaTang,
                    @MaSo,
                    'VAN_PHONG',
                    @ViTri,
                    @DienTich,
                    @GiaThue,
                    @TrangThai
                );

                SELECT SCOPE_IDENTITY() AS MaMatBang;
            `);

        const maMatBang = officeResult.recordset[0].MaMatBang;

        // 3. Hoàn tất transaction
        await transaction.commit();

        return {
            MaCongTy: maCongTy,
            MaMatBang: maMatBang
        };

    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};

/* =====================================================
   6. CẬP NHẬT VĂN PHÒNG
   ===================================================== */

export const updateCompanyDAO = async (maCongTy, maMatBang, company, office) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        // 1. Cập nhật thông tin công ty
        await new sql.Request(transaction)
            .input("MaCongTy", sql.Int, maCongTy)
            .input("TenCongTy", sql.NVarChar(255), company.TenCongTy)
            .input("MaSoThue", sql.VarChar(20), company.MaSoThue)
            .input("NguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien)
            .input("Email", sql.VarChar(100), company.Email)
            .input("SDT", sql.VarChar(15), company.SDT)
            .input("DiaChi", sql.NVarChar(255), company.DiaChi)
            .input("TrangThaiCongTy", sql.VarChar(20), company.TrangThai)
            .query(`
                UPDATE CongTy
                SET
                    TenCongTy = @TenCongTy,
                    MaSoThue = @MaSoThue,
                    NguoiDaiDien = @NguoiDaiDien,
                    Email = @Email,
                    SDT = @SDT,
                    DiaChi = @DiaChi,
                    TrangThai = @TrangThaiCongTy
                WHERE MaCongTy = @MaCongTy
            `);

        // 2. Cập nhật thông tin văn phòng
        await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, maMatBang)
            .input("MaTang", sql.Int, office.MaTang)
            .input("MaSo", sql.VarChar(10), office.MaSo)
            .input("ViTri", sql.VarChar(10), office.ViTri ?? "PHAI")
            .input("DienTich", sql.Decimal(10, 2), office.DienTich)
            .input("GiaThue", sql.Decimal(18, 2), office.GiaThue)
            .input("TrangThai", sql.VarChar(20), office.TrangThai)
            .query(`
                UPDATE MatBang
                SET
                    MaTang = @MaTang,
                    MaSo = @MaSo,
                    ViTri = @ViTri,
                    DienTich = @DienTich,
                    GiaThue = @GiaThue,
                    TrangThai = @TrangThai
                WHERE MaMatBang = @MaMatBang
                  AND LoaiMatBang = 'VAN_PHONG'
            `);

        await transaction.commit();

        return true;

    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};


/* =====================================================
   7. XÓA VĂN PHÒNG
   ===================================================== */

export const deleteOffice = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            DELETE FROM MatBang
            WHERE MaMatBang = @MaMatBang
              AND LoaiMatBang = 'VAN_PHONG'
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   8. TÌM KIẾM VĂN PHÒNG
   ===================================================== */

export const searchOffices = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.ViTri,
                mb.DienTich,
                mb.GiaThue,
                mb.TrangThai,
                t.SoTang,
                ct.MaCongTy,
                ct.TenCongTy
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            OUTER APPLY (
                SELECT TOP 1
                    hd.MaCongTy,
                    c.TenCongTy
                FROM HopDong hd
                JOIN CongTy c
                    ON hd.MaCongTy = c.MaCongTy
                WHERE hd.MaMatBang = mb.MaMatBang
                  AND hd.TrangThai IN ('HIEU_LUC', 'CHO_HIEU_LUC')
                ORDER BY hd.MaHopDong DESC
            ) ct
            WHERE mb.LoaiMatBang = 'VAN_PHONG'
              AND (
                    mb.MaSo LIKE @Keyword
                    OR CAST(t.SoTang AS NVARCHAR(10)) LIKE @Keyword
                    OR ct.TenCongTy LIKE @Keyword
                  )
            ORDER BY t.SoTang, mb.MaSo
        `);

    return result.recordset;
};


/* =====================================================
   9. ĐẾM SỐ LƯỢNG VĂN PHÒNG THEO TRẠNG THÁI
   ===================================================== */

export const countCompanyContractsByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.NVarChar(30), trangThai)
        .query(`
            SELECT COUNT(*) AS SoLuong
            FROM HopDong
            WHERE MaCongTy IS NOT NULL
                AND TrangThai = @TrangThai
        `);

    return result.recordset[0].SoLuong;
};

/* =====================================================
   10. ĐẾM TỔNG SỐ VĂN PHÒNG
   ===================================================== */

export const countOffices = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS TongSoVanPhong
        FROM MatBang
        WHERE LoaiMatBang = 'VAN_PHONG'
    `);

    return result.recordset[0].TongSoVanPhong;
};