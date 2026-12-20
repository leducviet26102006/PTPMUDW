
import sql from "mssql";
import { connectDB } from "../config/database.js";

// =====================================================
// 1. CONFIGURATION
// =====================================================

const PAGE_DEFAULT = 10;

const SERVICE_TYPES = [
    "GUI_XE",
    "VE_SINH",
    "SUA_CHUA",
    "TIEN_ICH",
    "SINH_HOAT",
    "KHAC"
];

// =====================================================
// 2. DATABASE HELPER
// =====================================================

const getDB = async () => {
    return await connectDB();
};

const getRowsAffected = (result) => {
    return result?.rowsAffected?.[0] || 0;
};

// =====================================================
// 3. GET SERVICE SUMMARY
// =====================================================

export const getServiceSummary = async () => {
    const db = await getDB();

    // -------------------------------------------------
    // 3.1. Tổng số dịch vụ, dịch vụ hoạt động, ngừng
    // -------------------------------------------------

    const summaryResult = await db.request().query(`
        SELECT
            COUNT(*) AS TongDichVu,

            SUM(
                CASE
                    WHEN TrangThai = 'HOAT_DONG' THEN 1
                    ELSE 0
                END
            ) AS DichVuHoatDong,

            SUM(
                CASE
                    WHEN TrangThai = 'NGUNG' THEN 1
                    ELSE 0
                END
            ) AS DichVuNgung

        FROM DichVu;
    `);

    // -------------------------------------------------
    // 3.2. Tổng số đăng ký
    // -------------------------------------------------

    const registrationResult = await db.request().query(`
        SELECT
            COUNT(*) AS TongDangKy
        FROM DangKyDichVu;
    `);

    // -------------------------------------------------
    // 3.3. Lượt sử dụng theo dịch vụ
    // -------------------------------------------------

    const usageResult = await db.request().query(`
        SELECT
            DV.MaDichVu,
            DV.TenDichVu,

            COUNT(DK.MaDangKy) AS LuotSuDung

        FROM DichVu DV

        LEFT JOIN DangKyDichVu DK
            ON DV.MaDichVu = DK.MaDichVu
            AND DK.TrangThai NOT IN (
                'TU_CHOI',
                'DA_HUY'
            )

        GROUP BY
            DV.MaDichVu,
            DV.TenDichVu

        ORDER BY
            LuotSuDung DESC,
            DV.TenDichVu ASC;
    `);

    // -------------------------------------------------
    // 3.4. Doanh thu dịch vụ theo 6 tháng gần nhất
    //
    // Phân bổ tiền thanh toán thành công cho từng
    // dòng hóa đơn theo tỷ trọng ThanhTien/TongTien.
    // -------------------------------------------------

    const revenueResult = await db.request().query(`
        DECLARE @StartDate DATE =
            DATEADD(
                MONTH,
                -5,
                DATEFROMPARTS(
                    YEAR(GETDATE()),
                    MONTH(GETDATE()),
                    1
                )
            );

        ;WITH Months AS (
            SELECT
                @StartDate AS Thang

            UNION ALL

            SELECT
                DATEADD(MONTH, 1, Thang)

            FROM Months

            WHERE Thang <
                DATEFROMPARTS(
                    YEAR(GETDATE()),
                    MONTH(GETDATE()),
                    1
                )
        ),

        ServiceRevenue AS (
            SELECT
                DATEFROMPARTS(
                    YEAR(TT.NgayThanhToan),
                    MONTH(TT.NgayThanhToan),
                    1
                ) AS Thang,

                SUM(
                    TT.SoTien *
                    CT.ThanhTien /
                    NULLIF(HD.TongTien, 0)
                ) AS DoanhThu

            FROM ThanhToan TT

            INNER JOIN HoaDon HD
                ON TT.MaHoaDon = HD.MaHoaDon

            INNER JOIN ChiTietHoaDon CT
                ON HD.MaHoaDon = CT.MaHoaDon

            WHERE
                TT.TrangThai = 'THANH_CONG'

                AND HD.TrangThai <> 'DA_HUY'

                AND CT.MaDangKyDichVu IS NOT NULL

                AND TT.NgayThanhToan >= @StartDate

            GROUP BY
                DATEFROMPARTS(
                    YEAR(TT.NgayThanhToan),
                    MONTH(TT.NgayThanhToan),
                    1
                )
        )

        SELECT
            FORMAT(M.Thang, 'MM/yyyy') AS Thang,

            CAST(
                ISNULL(SR.DoanhThu, 0)
                AS DECIMAL(18, 2)
            ) AS DoanhThu

        FROM Months M

        LEFT JOIN ServiceRevenue SR
            ON M.Thang = SR.Thang

        ORDER BY M.Thang

        OPTION (MAXRECURSION 12);
    `);

    // -------------------------------------------------
    // 3.5. Tổng doanh thu dịch vụ
    // -------------------------------------------------

    const totalRevenueResult = await db.request().query(`
        SELECT
            CAST(
                ISNULL(
                    SUM(
                        TT.SoTien *
                        CT.ThanhTien /
                        NULLIF(HD.TongTien, 0)
                    ),
                    0
                )
                AS DECIMAL(18, 2)
            ) AS TongDoanhThu

        FROM ThanhToan TT

        INNER JOIN HoaDon HD
            ON TT.MaHoaDon = HD.MaHoaDon

        INNER JOIN ChiTietHoaDon CT
            ON HD.MaHoaDon = CT.MaHoaDon

        WHERE
            TT.TrangThai = 'THANH_CONG'

            AND HD.TrangThai <> 'DA_HUY'

            AND CT.MaDangKyDichVu IS NOT NULL;
    `);

    return {
        ...summaryResult.recordset[0],

        TongDangKy:
            registrationResult.recordset[0]?.TongDangKy || 0,

        LuotSuDungTheoDichVu:
            usageResult.recordset,

        DoanhThuTheoThang:
            revenueResult.recordset,

        TongDoanhThu:
            totalRevenueResult.recordset[0]?.TongDoanhThu || 0
    };
};

// =====================================================
// 4. GET SERVICES
// =====================================================

export const getServices = async ({
    search = "",
    type = "",
    status = "",
    page = 1,
    limit = PAGE_DEFAULT
} = {}) => {
    const db = await getDB();

    const offset = (page - 1) * limit;

    const request = db.request();

    request.input("search", sql.NVarChar(100), search);
    request.input("type", sql.VarChar(30), type);
    request.input("status", sql.VarChar(20), status);
    request.input("offset", sql.Int, offset);
    request.input("limit", sql.Int, limit);

    // -------------------------------------------------
    // 4.1. Lấy tổng số bản ghi
    // -------------------------------------------------

    const countResult = await request.query(`
        SELECT
            COUNT(*) AS Total

        FROM DichVu

        WHERE
            (
                @search = ''
                OR TenDichVu LIKE N'%' + @search + N'%'
                OR MoTa LIKE N'%' + @search + N'%'
            )

            AND (
                @type = ''
                OR LoaiDichVu = @type
            )

            AND (
                @status = ''
                OR TrangThai = @status
            );
    `);

    const total = countResult.recordset[0]?.Total || 0;

    // -------------------------------------------------
    // 4.2. Lấy danh sách dịch vụ
    // -------------------------------------------------

    const dataResult = await request.query(`
        SELECT
            DV.MaDichVu,
            DV.TenDichVu,
            DV.MoTa,
            DV.DonGia,
            DV.DonViTinh,
            DV.LoaiDichVu,
            DV.TrangThai,

            COUNT(DK.MaDangKy) AS SoDangKy

        FROM DichVu DV

        LEFT JOIN DangKyDichVu DK
            ON DV.MaDichVu = DK.MaDichVu

        WHERE
            (
                @search = ''
                OR DV.TenDichVu LIKE N'%' + @search + N'%'
                OR DV.MoTa LIKE N'%' + @search + N'%'
            )

            AND (
                @type = ''
                OR DV.LoaiDichVu = @type
            )

            AND (
                @status = ''
                OR DV.TrangThai = @status
            )

        GROUP BY
            DV.MaDichVu,
            DV.TenDichVu,
            DV.MoTa,
            DV.DonGia,
            DV.DonViTinh,
            DV.LoaiDichVu,
            DV.TrangThai

        ORDER BY DV.MaDichVu DESC

        OFFSET @offset ROWS

        FETCH NEXT @limit ROWS ONLY;
    `);

    return {
        data: dataResult.recordset,
        total
    };
};

// =====================================================
// 5. GET SERVICE BY ID
// =====================================================

export const getServiceById = async (id) => {
    const db = await getDB();

    const result = await db.request()
        .input("id", sql.Int, id)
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

            WHERE MaDichVu = @id;
        `);

    return result.recordset[0] || null;
};

// =====================================================
// 6. CREATE SERVICE
// =====================================================

export const createService = async (data) => {
    const db = await getDB();

    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        // -------------------------------------------------
        // 6.1. Thêm dịch vụ
        // -------------------------------------------------

        const insertResult = await new sql.Request(transaction)
            .input(
                "tenDichVu",
                sql.NVarChar(100),
                data.tenDichVu
            )
            .input(
                "moTa",
                sql.NVarChar(500),
                data.moTa
            )
            .input(
                "donGia",
                sql.Decimal(18, 2),
                data.donGia
            )
            .input(
                "donViTinh",
                sql.NVarChar(30),
                data.donViTinh
            )
            .input(
                "loaiDichVu",
                sql.VarChar(30),
                data.loaiDichVu
            )
            .query(`
                INSERT INTO DichVu (
                    TenDichVu,
                    MoTa,
                    DonGia,
                    DonViTinh,
                    LoaiDichVu,
                    TrangThai
                )

                OUTPUT
                    INSERTED.MaDichVu,
                    INSERTED.TenDichVu,
                    INSERTED.MoTa,
                    INSERTED.DonGia,
                    INSERTED.DonViTinh,
                    INSERTED.LoaiDichVu,
                    INSERTED.TrangThai

                VALUES (
                    @tenDichVu,
                    @moTa,
                    @donGia,
                    @donViTinh,
                    @loaiDichVu,
                    'HOAT_DONG'
                );
            `);

        const service = insertResult.recordset[0];

        // -------------------------------------------------
        // 6.2. Tạo bảng giá ban đầu
        //
        // BangGiaDichVu yêu cầu DonViTinh NOT NULL.
        // Chỉ tạo bảng giá khi có đơn vị tính hợp lệ.
        // -------------------------------------------------

        if (data.donViTinh) {
            await new sql.Request(transaction)
                .input(
                    "maDichVu",
                    sql.Int,
                    service.MaDichVu
                )
                .input(
                    "donGia",
                    sql.Decimal(18, 2),
                    data.donGia
                )
                .input(
                    "donViTinh",
                    sql.NVarChar(30),
                    data.donViTinh
                )
                .query(`
                    INSERT INTO BangGiaDichVu (
                        MaDichVu,
                        DonGia,
                        DonViTinh,
                        NgayHieuLuc,
                        TrangThai
                    )

                    VALUES (
                        @maDichVu,
                        @donGia,
                        @donViTinh,
                        CAST(GETDATE() AS DATE),
                        'HOAT_DONG'
                    );
                `);
        }

        await transaction.commit();

        return service;

    } catch (error) {
        await transaction.rollback();

        throw error;
    }
};

// =====================================================
// 7. UPDATE SERVICE
// =====================================================

export const updateService = async (id, data) => {
    const db = await getDB();

    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        // -------------------------------------------------
        // 7.1. Kiểm tra dịch vụ
        // -------------------------------------------------

        const existsResult = await new sql.Request(transaction)
            .input("id", sql.Int, id)
            .query(`
                SELECT
                    MaDichVu,
                    DonGia,
                    DonViTinh

                FROM DichVu

                WHERE MaDichVu = @id;
            `);

        const oldService = existsResult.recordset[0];

        if (!oldService) {
            await transaction.rollback();
            return false;
        }

        // -------------------------------------------------
        // 7.2. Cập nhật thông tin dịch vụ
        // -------------------------------------------------

        await new sql.Request(transaction)
            .input("id", sql.Int, id)
            .input(
                "tenDichVu",
                sql.NVarChar(100),
                data.tenDichVu
            )
            .input(
                "moTa",
                sql.NVarChar(500),
                data.moTa
            )
            .input(
                "donGia",
                sql.Decimal(18, 2),
                data.donGia
            )
            .input(
                "donViTinh",
                sql.NVarChar(30),
                data.donViTinh
            )
            .input(
                "loaiDichVu",
                sql.VarChar(30),
                data.loaiDichVu
            )
            .query(`
                UPDATE DichVu

                SET
                    TenDichVu = @tenDichVu,
                    MoTa = @moTa,
                    DonGia = @donGia,
                    DonViTinh = @donViTinh,
                    LoaiDichVu = @loaiDichVu

                WHERE MaDichVu = @id;
            `);

        // -------------------------------------------------
        // 7.3. Xử lý lịch sử bảng giá
        //
        // Không sửa giá lịch sử đã có hiệu lực.
        // Nếu đổi giá hoặc đơn vị tính:
        // - Đóng bảng giá cũ.
        // - Tạo bảng giá mới.
        // - Nếu đã có bảng giá trong ngày thì cập nhật
        //   bản ghi cùng ngày để tránh vi phạm UNIQUE.
        // -------------------------------------------------

        const priceChanged =
            Number(oldService.DonGia) !== Number(data.donGia) ||
            String(oldService.DonViTinh || "") !==
                String(data.donViTinh || "");

        if (priceChanged && data.donViTinh) {
            const todayResult = await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .query(`
                    SELECT TOP 1
                        MaBangGia,
                        NgayHieuLuc

                    FROM BangGiaDichVu

                    WHERE
                        MaDichVu = @id
                        AND NgayHieuLuc = CAST(GETDATE() AS DATE)

                    ORDER BY MaBangGia DESC;
                `);

            const todayPrice = todayResult.recordset[0];

            if (todayPrice) {
                // Giá đã được tạo trong ngày:
                // cập nhật bản ghi cùng ngày.

                await new sql.Request(transaction)
                    .input(
                        "maBangGia",
                        sql.Int,
                        todayPrice.MaBangGia
                    )
                    .input(
                        "donGia",
                        sql.Decimal(18, 2),
                        data.donGia
                    )
                    .input(
                        "donViTinh",
                        sql.NVarChar(30),
                        data.donViTinh
                    )
                    .query(`
                        UPDATE BangGiaDichVu

                        SET
                            DonGia = @donGia,
                            DonViTinh = @donViTinh,
                            TrangThai = 'HOAT_DONG',
                            NgayHetHieuLuc = NULL

                        WHERE MaBangGia = @maBangGia;
                    `);

            } else {
                // Đóng bảng giá hiện tại.

                await new sql.Request(transaction)
                    .input("id", sql.Int, id)
                    .query(`
                        UPDATE BangGiaDichVu

                        SET
                            NgayHetHieuLuc = DATEADD(
                                DAY,
                                -1,
                                CAST(GETDATE() AS DATE)
                            ),

                            TrangThai = 'NGUNG'

                        WHERE
                            MaDichVu = @id
                            AND TrangThai = 'HOAT_DONG'
                            AND NgayHetHieuLuc IS NULL;
                    `);

                // Tạo bảng giá mới.

                await new sql.Request(transaction)
                    .input("id", sql.Int, id)
                    .input(
                        "donGia",
                        sql.Decimal(18, 2),
                        data.donGia
                    )
                    .input(
                        "donViTinh",
                        sql.NVarChar(30),
                        data.donViTinh
                    )
                    .query(`
                        INSERT INTO BangGiaDichVu (
                            MaDichVu,
                            DonGia,
                            DonViTinh,
                            NgayHieuLuc,
                            TrangThai
                        )

                        VALUES (
                            @id,
                            @donGia,
                            @donViTinh,
                            CAST(GETDATE() AS DATE),
                            'HOAT_DONG'
                        );
                    `);
            }
        }

        await transaction.commit();

        return true;

    } catch (error) {
        await transaction.rollback();

        throw error;
    }
};

// =====================================================
// 8. SOFT DELETE SERVICE
// =====================================================

export const softDeleteService = async (id) => {
    const db = await getDB();

    // Database hiện tại không có cột IsDeleted
    // nên chuyển dịch vụ sang trạng thái NGUNG.

    const result = await db.request()
        .input("id", sql.Int, id)
        .query(`
            UPDATE DichVu

            SET TrangThai = 'NGUNG'

            WHERE
                MaDichVu = @id
                AND TrangThai <> 'NGUNG';
        `);

    return getRowsAffected(result) > 0;
};

// =====================================================
// 9. UPDATE SERVICE STATUS
// =====================================================

export const updateServiceStatus = async (id, status) => {
    if (!["HOAT_DONG", "NGUNG"].includes(status)) {
        return false;
    }

    const db = await getDB();

    const result = await db.request()
        .input("id", sql.Int, id)
        .input("status", sql.VarChar(20), status)
        .query(`
            UPDATE DichVu

            SET TrangThai = @status

            WHERE MaDichVu = @id;
        `);

    return getRowsAffected(result) > 0;
};

// =====================================================
// 10. GET REGISTRATIONS
// =====================================================


export const getRegistrations = async ({
    search = "",
    status = "",
    page = 1,
    limit = PAGE_DEFAULT
} = {}) => {
    const db = await getDB();

    const offset = (page - 1) * limit;
    const request = db.request();

    request.input("search", sql.NVarChar(200), search);
    request.input("status", sql.VarChar(20), status);
    request.input("offset", sql.Int, offset);
    request.input("limit", sql.Int, limit);

    // Điều kiện tìm kiếm và lọc trạng thái dùng chung
    const whereCondition = `
        WHERE
            (
                @search = ''
                OR CD.HoTen LIKE N'%' + @search + N'%'
                OR CT.TenCongTy LIKE N'%' + @search + N'%'
                OR TK.HoTen LIKE N'%' + @search + N'%'
                OR TK.TenDangNhap LIKE '%' + @search + '%'
                OR DV.TenDichVu LIKE N'%' + @search + N'%'
                OR MB.MaSo LIKE N'%' + @search + N'%'
            )
            AND (
                @status = ''
                OR DK.TrangThai = @status
            )
    `;

    // -------------------------------------------------
    // 10.1. Đếm tổng đăng ký
    // -------------------------------------------------

    const countResult = await request.query(`
        SELECT COUNT(*) AS Total

        FROM DangKyDichVu DK

        INNER JOIN DichVu DV
            ON DK.MaDichVu = DV.MaDichVu

        INNER JOIN MatBang MB
            ON DK.MaMatBang = MB.MaMatBang

        INNER JOIN TaiKhoan TK
            ON DK.MaTaiKhoanNguoiDangKy = TK.MaTaiKhoan

        LEFT JOIN CuDan CD
            ON TK.MaCuDan = CD.MaCuDan

        LEFT JOIN CongTy CT
            ON TK.MaCongTy = CT.MaCongTy

        ${whereCondition};
    `);

    const total = countResult.recordset[0]?.Total || 0;

    // -------------------------------------------------
    // 10.2. Lấy danh sách đăng ký
    // -------------------------------------------------

    const dataResult = await request.query(`
        SELECT
            DK.MaDangKy,

            DK.MaMatBang,

            DK.MaDichVu,

            DK.MaTaiKhoanNguoiDangKy,

            DK.MaHopDong,

            DK.NgayDangKy,

            DK.NgayBatDau,

            DK.NgayKetThuc,

            DK.SoLuong,

            DK.DonGia,

            DK.TrangThai,

            DK.GhiChu,

            DV.TenDichVu,

            MB.MaSo AS MaMatBangHienThi,

            MB.LoaiMatBang,

            COALESCE(
                CD.HoTen,
                CT.TenCongTy,
                TK.HoTen,
                TK.TenDangNhap
            ) AS TenNguoiDangKy,

            CASE
                WHEN TK.MaCuDan IS NOT NULL
                    THEN N'Cư dân'

                WHEN TK.MaCongTy IS NOT NULL
                    THEN N'Công ty'

                WHEN TK.MaKyThuat IS NOT NULL
                    THEN N'Kỹ thuật'

                ELSE N'Quản trị viên'
            END AS DoiTuong

        FROM DangKyDichVu DK

        INNER JOIN DichVu DV
            ON DK.MaDichVu = DV.MaDichVu

        INNER JOIN MatBang MB
            ON DK.MaMatBang = MB.MaMatBang

        INNER JOIN TaiKhoan TK
            ON DK.MaTaiKhoanNguoiDangKy = TK.MaTaiKhoan

        LEFT JOIN CuDan CD
            ON TK.MaCuDan = CD.MaCuDan

        LEFT JOIN CongTy CT
            ON TK.MaCongTy = CT.MaCongTy

        ${whereCondition}

        ORDER BY
            DK.NgayDangKy DESC,
            DK.MaDangKy DESC

        OFFSET @offset ROWS

        FETCH NEXT @limit ROWS ONLY;
    `);

    return {
        data: dataResult.recordset,
        total
    };
};

// =====================================================
// 11. UPDATE REGISTRATION STATUS
// =====================================================

export const updateRegistrationStatus = async (id, status) => {
    if (!["DA_DUYET", "TU_CHOI"].includes(status)) {
        return false;
    }

    const db = await getDB();

    // Chỉ cho phép xử lý đăng ký đang chờ duyệt.
    // Tránh trường hợp duyệt hoặc từ chối nhiều lần.

    const result = await db.request()
        .input("id", sql.Int, id)
        .input("status", sql.VarChar(20), status)
        .query(`
            UPDATE DangKyDichVu

            SET TrangThai = @status

            WHERE
                MaDangKy = @id
                AND TrangThai = 'CHO_DUYET';
        `);

    return getRowsAffected(result) > 0;
};
