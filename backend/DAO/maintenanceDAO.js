
import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// 1. LẤY TOÀN BỘ YÊU CẦU SỬA CHỮA
// =====================================================
export const getAllMaintenanceRequests = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            yc.MaYeuCau,
            yc.MaMatBang,
            mb.MaSo,
            mb.LoaiMatBang,
            mb.ViTri,
            t.SoTang,

            yc.MaCuDan,
            yc.MaCongTy,

            cd.HoTen AS TenCuDan,
            ct.TenCongTy,

            CASE
                WHEN yc.MaCuDan IS NOT NULL THEN cd.HoTen
                WHEN yc.MaCongTy IS NOT NULL THEN ct.TenCongTy
            END AS TenNguoiGui,

            CASE
                WHEN yc.MaCuDan IS NOT NULL THEN 'CUDAN'
                WHEN yc.MaCongTy IS NOT NULL THEN 'CONGTY'
            END AS LoaiNguoiGui,

            yc.TieuDe,
            yc.MoTa,
            yc.LoaiSuCo,
            yc.MucDoUuTien,
            yc.NgayGui,
            yc.TrangThai,
            yc.NgayHoanThanh,
            yc.KetQuaXuLy

        FROM YeuCauSuaChua yc

        JOIN MatBang mb
            ON yc.MaMatBang = mb.MaMatBang

        JOIN Tang t
            ON mb.MaTang = t.MaTang

        LEFT JOIN CuDan cd
            ON yc.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct
            ON yc.MaCongTy = ct.MaCongTy

        ORDER BY
            CASE yc.MucDoUuTien
                WHEN 'KHAN_CAP' THEN 1
                WHEN 'CAO' THEN 2
                WHEN 'BINH_THUONG' THEN 3
                WHEN 'THAP' THEN 4
            END,
            yc.NgayGui DESC
    `);

    return result.recordset;
};


// =====================================================
// 2. LẤY YÊU CẦU THEO MÃ
// =====================================================
export const getMaintenanceRequestById = async (maYeuCau) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, maYeuCau)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN yc.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN yc.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiGui

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE yc.MaYeuCau = @MaYeuCau
        `);

    return result.recordset[0] || null;
};


// =====================================================
// 3. LẤY YÊU CẦU THEO TRẠNG THÁI
// =====================================================
export const getMaintenanceRequestsByStatus = async (trangThai) => {
    const db = await connectDB();

    const result = await db.request()
        .input("TrangThai", sql.VarChar(30), trangThai)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN yc.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN yc.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiGui

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE yc.TrangThai = @TrangThai

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 4. LẤY YÊU CẦU THEO MỨC ĐỘ ƯU TIÊN
// =====================================================
export const getMaintenanceRequestsByPriority = async (mucDoUuTien) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MucDoUuTien", sql.VarChar(20), mucDoUuTien)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE yc.MucDoUuTien = @MucDoUuTien

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 5. LẤY YÊU CẦU THEO MẶT BẰNG
// =====================================================
export const getMaintenanceRequestsByApartment = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE yc.MaMatBang = @MaMatBang

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 6. LẤY YÊU CẦU THEO CƯ DÂN
// =====================================================
export const getMaintenanceRequestsByResident = async (maCuDan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                t.SoTang

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            WHERE yc.MaCuDan = @MaCuDan

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 7. LẤY YÊU CẦU THEO CÔNG TY
// =====================================================
export const getMaintenanceRequestsByCompany = async (maCongTy) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCongTy", sql.Int, maCongTy)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                t.SoTang

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            WHERE yc.MaCongTy = @MaCongTy

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 8. TẠO YÊU CẦU SỬA CHỮA
// =====================================================
export const insertMaintenanceRequest = async (request) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, request.MaMatBang)
        .input("MaCuDan", sql.Int, request.MaCuDan ?? null)
        .input("MaCongTy", sql.Int, request.MaCongTy ?? null)
        .input("TieuDe", sql.NVarChar(200), request.TieuDe)
        .input("MoTa", sql.NVarChar(sql.MAX), request.MoTa)
        .input("LoaiSuCo", sql.NVarChar(100), request.LoaiSuCo)
        .input("MucDoUuTien", sql.VarChar(20), request.MucDoUuTien ?? "BINH_THUONG")
        .input("TrangThai", sql.VarChar(30), request.TrangThai ?? "CHO_TIEP_NHAN")
        .query(`
            IF @MaCuDan IS NOT NULL
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM CuDanMatBang
                    WHERE MaCuDan = @MaCuDan
                      AND MaMatBang = @MaMatBang
                      AND NgayKetThuc IS NULL
                )
                BEGIN
                    THROW 50001, N'Cư dân không thuộc căn hộ này.', 1;
                END
            END;

            INSERT INTO YeuCauSuaChua (
                MaMatBang,
                MaCuDan,
                MaCongTy,
                TieuDe,
                MoTa,
                LoaiSuCo,
                MucDoUuTien,
                TrangThai
            )
            VALUES (
                @MaMatBang,
                @MaCuDan,
                @MaCongTy,
                @TieuDe,
                @MoTa,
                @LoaiSuCo,
                @MucDoUuTien,
                @TrangThai
            );

            SELECT SCOPE_IDENTITY() AS MaYeuCau;
        `);

    return result.recordset[0].MaYeuCau;
};

// =====================================================
// 9. CẬP NHẬT NỘI DUNG YÊU CẦU
// =====================================================
export const updateMaintenanceRequest = async (maYeuCau, request) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, maYeuCau)
        .input("TieuDe", sql.NVarChar(200), request.TieuDe)
        .input("MoTa", sql.NVarChar(sql.MAX), request.MoTa)
        .input("LoaiSuCo", sql.NVarChar(100), request.LoaiSuCo)
        .input("MucDoUuTien", sql.VarChar(20), request.MucDoUuTien)
        .query(`
            UPDATE YeuCauSuaChua
            SET
                TieuDe = @TieuDe,
                MoTa = @MoTa,
                LoaiSuCo = @LoaiSuCo,
                MucDoUuTien = @MucDoUuTien

            WHERE MaYeuCau = @MaYeuCau
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 10. CẬP NHẬT TRẠNG THÁI YÊU CẦU
// =====================================================
export const updateMaintenanceRequestStatus = async (
    maYeuCau,
    trangThai,
    ngayHoanThanh = null,
    ketQuaXuLy = null
) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, maYeuCau)
        .input("TrangThai", sql.VarChar(30), trangThai)
        .input("NgayHoanThanh", sql.DateTime, ngayHoanThanh)
        .input("KetQuaXuLy", sql.NVarChar(sql.MAX), ketQuaXuLy)
        .query(`
            UPDATE YeuCauSuaChua
            SET
                TrangThai = @TrangThai,
                NgayHoanThanh = @NgayHoanThanh,
                KetQuaXuLy = @KetQuaXuLy

            WHERE MaYeuCau = @MaYeuCau
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 11. XÓA YÊU CẦU SỬA CHỮA
// =====================================================
export const deleteMaintenanceRequest = async (maYeuCau) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, maYeuCau)
        .query(`
            DELETE FROM YeuCauSuaChua
            WHERE MaYeuCau = @MaYeuCau
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 12. PHÂN CÔNG KỸ THUẬT VIÊN
// =====================================================
export const assignTechnician = async (assignment) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, assignment.MaYeuCau)
        .input("MaKyThuat", sql.Int, assignment.MaKyThuat)
        .input("TrangThai", sql.VarChar(30), assignment.TrangThai ?? "DA_PHAN_CONG")
        .input("GhiChu", sql.NVarChar(500), assignment.GhiChu ?? null)
        .query(`
            INSERT INTO PhanCongKyThuat (
                MaYeuCau,
                MaKyThuat,
                TrangThai,
                GhiChu
            )
            VALUES (
                @MaYeuCau,
                @MaKyThuat,
                @TrangThai,
                @GhiChu
            );

            SELECT SCOPE_IDENTITY() AS MaPhanCong;
        `);

    return result.recordset[0].MaPhanCong;
};


// =====================================================
// 13. LẤY DANH SÁCH PHÂN CÔNG THEO YÊU CẦU
// =====================================================
export const getAssignmentsByRequest = async (maYeuCau) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaYeuCau", sql.Int, maYeuCau)
        .query(`
            SELECT
                pc.MaPhanCong,
                pc.MaYeuCau,
                pc.MaKyThuat,
                kt.HoTen AS TenKyThuat,
                kt.SDT,
                kt.ChuyenMon,
                pc.NgayPhanCong,
                pc.NgayHoanThanh,
                pc.TrangThai,
                pc.GhiChu

            FROM PhanCongKyThuat pc

            JOIN KyThuat kt
                ON pc.MaKyThuat = kt.MaKyThuat

            WHERE pc.MaYeuCau = @MaYeuCau

            ORDER BY pc.NgayPhanCong DESC
        `);

    return result.recordset;
};


// =====================================================
// 14. LẤY DANH SÁCH PHÂN CÔNG THEO KỸ THUẬT VIÊN
// =====================================================
export const getAssignmentsByTechnician = async (maKyThuat) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaKyThuat", sql.Int, maKyThuat)
        .query(`
            SELECT
                pc.MaPhanCong,
                pc.MaYeuCau,
                pc.MaKyThuat,
                pc.NgayPhanCong,
                pc.NgayHoanThanh,
                pc.TrangThai AS TrangThaiPhanCong,
                pc.GhiChu,

                yc.TieuDe,
                yc.MoTa,
                yc.LoaiSuCo,
                yc.MucDoUuTien,
                yc.TrangThai AS TrangThaiYeuCau,

                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang

            FROM PhanCongKyThuat pc

            JOIN YeuCauSuaChua yc
                ON pc.MaYeuCau = yc.MaYeuCau

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            WHERE pc.MaKyThuat = @MaKyThuat

            ORDER BY pc.NgayPhanCong DESC
        `);

    return result.recordset;
};


// =====================================================
// 15. CẬP NHẬT TRẠNG THÁI PHÂN CÔNG
// =====================================================
export const updateAssignmentStatus = async (
    maPhanCong,
    trangThai,
    ngayHoanThanh = null,
    ghiChu = null
) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaPhanCong", sql.Int, maPhanCong)
        .input("TrangThai", sql.VarChar(30), trangThai)
        .input("NgayHoanThanh", sql.DateTime, ngayHoanThanh)
        .input("GhiChu", sql.NVarChar(500), ghiChu)
        .query(`
            UPDATE PhanCongKyThuat
            SET
                TrangThai = @TrangThai,
                NgayHoanThanh = @NgayHoanThanh,
                GhiChu = @GhiChu

            WHERE MaPhanCong = @MaPhanCong
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 16. XÓA PHÂN CÔNG
// =====================================================
export const deleteAssignment = async (maPhanCong) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaPhanCong", sql.Int, maPhanCong)
        .query(`
            DELETE FROM PhanCongKyThuat
            WHERE MaPhanCong = @MaPhanCong
        `);

    return result.rowsAffected[0];
};


// =====================================================
// 17. TÌM KIẾM YÊU CẦU SỬA CHỮA
// Tìm theo mã yêu cầu, tiêu đề, mã mặt bằng,
// tên cư dân hoặc tên công ty
// =====================================================
export const searchMaintenanceRequests = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input("Keyword", sql.NVarChar(100), `%${keyword}%`)
        .query(`
            SELECT
                yc.*,
                mb.MaSo,
                mb.LoaiMatBang,
                t.SoTang,
                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                CASE
                    WHEN yc.MaCuDan IS NOT NULL THEN cd.HoTen
                    WHEN yc.MaCongTy IS NOT NULL THEN ct.TenCongTy
                END AS TenNguoiGui

            FROM YeuCauSuaChua yc

            JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            JOIN Tang t
                ON mb.MaTang = t.MaTang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE
                CAST(yc.MaYeuCau AS NVARCHAR(20)) LIKE @Keyword
                OR yc.TieuDe LIKE @Keyword
                OR mb.MaSo LIKE @Keyword
                OR cd.HoTen LIKE @Keyword
                OR ct.TenCongTy LIKE @Keyword

            ORDER BY yc.NgayGui DESC
        `);

    return result.recordset;
};


// =====================================================
// 18. THỐNG KÊ YÊU CẦU THEO TRẠNG THÁI
// =====================================================
export const countMaintenanceByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong

        FROM YeuCauSuaChua

        GROUP BY TrangThai
    `);

    return result.recordset;
};


// =====================================================
// 19. THỐNG KÊ YÊU CẦU THEO MỨC ĐỘ ƯU TIÊN
// =====================================================
export const countMaintenanceByPriority = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            MucDoUuTien,
            COUNT(*) AS SoLuong

        FROM YeuCauSuaChua

        GROUP BY MucDoUuTien
    `);

    return result.recordset;
};


// =====================================================
// 20. ĐẾM TỔNG SỐ YÊU CẦU SỬA CHỮA
// =====================================================
export const countMaintenanceRequests = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM YeuCauSuaChua
    `);

    return result.recordset[0].SoLuong;
};


// =====================================================
// 21. ĐẾM SỐ YÊU CẦU ĐANG XỬ LÝ
// =====================================================
export const countMaintenanceInProgress = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM YeuCauSuaChua
        WHERE TrangThai = 'DANG_XU_LY'
    `);

    return result.recordset[0].SoLuong;
};




// =====================================================
// 22. ĐẾM SỐ YÊU CẦU CHƯA HOÀN THÀNH
// =====================================================
export const countMaintenancePending = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM YeuCauSuaChua
        WHERE TrangThai IN (
            'CHO_TIEP_NHAN',
            'DA_TIEP_NHAN',
            'DANG_XU_LY'
        )
    `);

    return result.recordset[0].SoLuong;
};
