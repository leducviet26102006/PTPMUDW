import { connectDB } from "../config/database.js";
import sql from "mssql";

/* =====================================================
   1. LẤY DANH SÁCH CĂN HỘ
   ===================================================== */

export const getAllApartments = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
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
            ISNULL(cd.SoCuDan, 0) AS SoCuDan
        FROM MatBang mb
        JOIN Tang t
            ON mb.MaTang = t.MaTang
        JOIN ToaNha tn
            ON t.MaToaNha = tn.MaToaNha
        OUTER APPLY (
            SELECT COUNT(*) AS SoCuDan
            FROM CuDanMatBang cdm
            WHERE cdm.MaMatBang = mb.MaMatBang
              AND cdm.NgayKetThuc IS NULL
        ) cd
        WHERE mb.LoaiMatBang = 'CAN_HO'
        ORDER BY t.SoTang, mb.MaSo
    `);

    return result.recordset;
};


/* =====================================================
   2. LẤY CHI TIẾT CĂN HỘ THEO MÃ
   ===================================================== */

export const getApartmentById = async (maMatBang) => {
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
                tn.DiaChi
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            JOIN ToaNha tn
                ON t.MaToaNha = tn.MaToaNha
            WHERE mb.MaMatBang = @MaMatBang
              AND mb.LoaiMatBang = 'CAN_HO'
        `);

    if (!result.recordset[0]) return null;

    const residents = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            SELECT
                cd.MaCuDan,
                cd.HoTen,
                cd.SDT,
                cd.Email,
                cdm.VaiTro,
                cdm.NgayBatDau
            FROM CuDanMatBang cdm
            JOIN CuDan cd
                ON cdm.MaCuDan = cd.MaCuDan
            WHERE cdm.MaMatBang = @MaMatBang
              AND cdm.NgayKetThuc IS NULL
            ORDER BY
                CASE WHEN cdm.VaiTro = 'CHU_HO' THEN 0 ELSE 1 END,
                cd.HoTen
        `);

    return {
        ...result.recordset[0],
        CuDan: residents.recordset
    };
};
/* =====================================================
   3. LẤY DANH SÁCH CĂN HỘ THEO TẦNG
   ===================================================== */

export const getApartmentsByFloor = async (soTang) => {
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

                ISNULL(cd.SoCuDan, 0) AS SoCuDan,
                cd.ChuHo,
                cd.ThanhVien

            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang

            OUTER APPLY (
                SELECT
                    COUNT(*) AS SoCuDan,

                    MAX(
                        CASE
                            WHEN cdm.VaiTro = 'CHU_HO'
                            THEN cuDan.HoTen
                        END
                    ) AS ChuHo,

                    STRING_AGG(
                        CASE
                            WHEN cdm.VaiTro = 'THANH_VIEN'
                            THEN cuDan.HoTen
                        END,
                        ', '
                    ) AS ThanhVien

                FROM CuDanMatBang cdm
                JOIN CuDan cuDan
                    ON cdm.MaCuDan = cuDan.MaCuDan

                WHERE cdm.MaMatBang = mb.MaMatBang
                  AND cdm.NgayKetThuc IS NULL
            ) cd

            WHERE mb.LoaiMatBang = 'CAN_HO'
              AND t.SoTang = @SoTang

            ORDER BY mb.MaSo
        `);

    return result.recordset;
};
/* =====================================================
   4. LỌC CĂN HỘ THEO TRẠNG THÁI
   ===================================================== */

export const getApartmentsByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(20), trangThai)
        .query(`
            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.ViTri,
                mb.DienTich,
                mb.GiaThue,
                mb.TrangThai,
                t.SoTang
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            WHERE mb.LoaiMatBang = 'CAN_HO'
              AND mb.TrangThai = @TrangThai
            ORDER BY t.SoTang, mb.MaSo
        `);

    return result.recordset;
};


/* =====================================================
   5. THÊM CĂN HỘ
   ===================================================== */

export const insertApartment = async (apartment) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaTang", sql.Int, apartment.MaTang)
        .input("MaSo", sql.VarChar(10), apartment.MaSo)
        .input("ViTri", sql.VarChar(10), apartment.ViTri ?? "TRAI")
        .input("DienTich", sql.Decimal(10, 2), apartment.DienTich ?? null)
        .input("GiaThue", sql.Decimal(18, 2), apartment.GiaThue ?? null)
        .input("TrangThai", sql.VarChar(20), apartment.TrangThai ?? "TRONG")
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
                'CAN_HO',
                @ViTri,
                @DienTich,
                @GiaThue,
                @TrangThai
            )
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   6. CẬP NHẬT CĂN HỘ
   ===================================================== */

export const updateApartment = async (maMatBang, apartment) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .input("MaTang", sql.Int, apartment.MaTang)
        .input("MaSo", sql.VarChar(10), apartment.MaSo)
        .input("ViTri", sql.VarChar(10), apartment.ViTri)
        .input("DienTich", sql.Decimal(10, 2), apartment.DienTich)
        .input("GiaThue", sql.Decimal(18, 2), apartment.GiaThue)
        .input("TrangThai", sql.VarChar(20), apartment.TrangThai)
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
              AND LoaiMatBang = 'CAN_HO'
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   7. XÓA CĂN HỘ
   ===================================================== */

export const deleteApartment = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            DELETE FROM MatBang
            WHERE MaMatBang = @MaMatBang
              AND LoaiMatBang = 'CAN_HO'
        `);

    return result.rowsAffected[0];
};


/* =====================================================
   8. TÌM KIẾM CĂN HỘ
   ===================================================== */

export const searchApartments = async (keyword) => {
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
                t.SoTang
            FROM MatBang mb
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            WHERE mb.LoaiMatBang = 'CAN_HO'
              AND (
                    mb.MaSo LIKE @Keyword
                    OR CAST(t.SoTang AS NVARCHAR(10)) LIKE @Keyword
                  )
            ORDER BY t.SoTang, mb.MaSo
        `);

    return result.recordset;
};


/* =====================================================
   9. ĐẾM SỐ LƯỢNG CĂN HỘ THEO TRẠNG THÁI
   ===================================================== */

export const countApartmentsByStatus = async (status) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(20), status)
        .query(`
            SELECT COUNT(*) AS SoLuong
            FROM MatBang
            WHERE LoaiMatBang = 'CAN_HO'
            AND TrangThai = @TrangThai
        `);

    return result.recordset[0].SoLuong;
};


/* =====================================================
   10. ĐẾM TỔNG SỐ CĂN HỘ
   ===================================================== */

export const countApartments = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS TongSoCanHo
        FROM MatBang
        WHERE LoaiMatBang = 'CAN_HO'
    `);

    return result.recordset[0].TongSoCanHo;
};