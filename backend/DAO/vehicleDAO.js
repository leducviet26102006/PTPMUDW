
import sql from "mssql";
import { connectDB } from "../config/database.js";

// =========================================================
// 1. DATABASE HELPERS
// =========================================================

const pool = async () => connectDB();

const pageArgs = (page, limit) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));

    return {
        page: safePage,
        limit: safeLimit,
        offset: (safePage - 1) * safeLimit
    };
};

const getTotalPages = (total, limit) =>
    Math.max(1, Math.ceil(Number(total || 0) / limit));

const rollbackQuietly = async (transaction) => {
    try {
        await transaction.rollback();
    } catch {
        // Không ghi đè lỗi ban đầu.
    }
};


// =========================================================
// 2. SHARED QUERY FOR VEHICLE REGISTRATION
// =========================================================

const REQUEST_FROM = `
FROM DangKyGuiXe d
INNER JOIN PhuongTien p
    ON p.MaPhuongTien = d.MaPhuongTien
LEFT JOIN CuDan cd
    ON cd.MaCuDan = p.MaCuDan
LEFT JOIN CongTy ct
    ON ct.MaCongTy = p.MaCongTy
LEFT JOIN CuDanMatBang cdm
    ON cdm.MaCuDan = p.MaCuDan
    AND cdm.NgayKetThuc IS NULL
LEFT JOIN MatBang mb
    ON mb.MaMatBang = cdm.MaMatBang
LEFT JOIN ChoDoXe deXuat
    ON deXuat.MaChoDo = d.MaChoDoDeXuat
LEFT JOIN KhuVucGuiXe khuDeXuat
    ON khuDeXuat.MaKhuVuc = deXuat.MaKhuVuc
LEFT JOIN ChoDoXe choChinhThuc
    ON choChinhThuc.MaChoDo = d.MaChoDo
LEFT JOIN KhuVucGuiXe khuChinhThuc
    ON khuChinhThuc.MaKhuVuc = choChinhThuc.MaKhuVuc
LEFT JOIN TaiKhoan tkCuDan
    ON tkCuDan.MaCuDan = p.MaCuDan
    AND tkCuDan.TrangThai = 1
LEFT JOIN TaiKhoan tkCongTy
    ON tkCongTy.MaCongTy = p.MaCongTy
    AND tkCongTy.TrangThai = 1
`;

const REQUEST_SELECT = `
SELECT
    d.MaDangKyGuiXe,
    d.MaPhuongTien,
    d.MaChoDo,
    d.MaChoDoDeXuat,
    d.MaBangGia,
    d.NgayBatDau,
    d.NgayKetThuc,

    CASE
        -- Không có ngày kết thúc được hiểu là đăng ký không thời hạn.
        WHEN d.NgayKetThuc IS NULL
            THEN N'TRONG_HAN'

        WHEN CAST(d.NgayKetThuc AS DATE)
            >= CAST(GETDATE() AS DATE)
            THEN N'TRONG_HAN'

        ELSE N'QUA_HAN'
    END AS TrangThaiThoiHan,

    d.DonGiaThang,
    d.TrangThai,
    d.GhiChu,
    d.NgayTao,

    p.BienSo,
    p.LoaiPhuongTien,
    p.NhanHieu,
    p.MauSac,

    COALESCE(
        cd.HoTen,
        ct.TenCongTy,
        N'Không rõ'
    ) AS TenChuSoHuu,

    mb.MaSo AS MaMatBang,

    deXuat.MaSoCho AS MaSoChoDeXuat,
    khuDeXuat.TenKhuVuc AS TenKhuVucDeXuat,
    khuDeXuat.ViTri AS ViTriKhuVucDeXuat,

    choChinhThuc.MaSoCho,
    khuChinhThuc.TenKhuVuc,
    khuChinhThuc.ViTri AS ViTriKhuVuc,

    COALESCE(
        tkCuDan.MaTaiKhoan,
        tkCongTy.MaTaiKhoan
    ) AS MaTaiKhoanChuSoHuu

${REQUEST_FROM}
`;

const REQUEST_SEARCH_CONDITION = `
(
    @keyword = N'%%'
    OR p.BienSo LIKE @keyword
    OR cd.HoTen LIKE @keyword
    OR ct.TenCongTy LIKE @keyword
    OR mb.MaSo LIKE @keyword
)
`;


// =========================================================
// 3. VEHICLE DAO
// =========================================================

export const vehicleDao = {

    // =====================================================
    // 3.1. PARKING SUMMARY
    // =====================================================

    async getSummary() {

        const db = await pool();

        const result = await db.request().query(`

            SELECT
                COUNT(*) AS totalSlots,

                SUM(
                    CASE
                        WHEN c.TrangThai = 'HOAT_DONG'
                            AND active.MaDangKyGuiXe IS NULL
                        THEN 1 ELSE 0
                    END
                ) AS emptySlots,

                SUM(
                    CASE
                        WHEN active.MaDangKyGuiXe IS NOT NULL
                        THEN 1 ELSE 0
                    END
                ) AS usedSlots,

                (
                    SELECT COUNT(*)
                    FROM DangKyGuiXe
                    WHERE TrangThai = 'DANG_GUI'
                        AND (
                            NgayKetThuc IS NULL
                            OR NgayKetThuc >= CONVERT(date, GETDATE())
                        )
                ) AS activeCount

            FROM ChoDoXe c

            OUTER APPLY (
                SELECT TOP 1
                    d.MaDangKyGuiXe

                FROM DangKyGuiXe d

                WHERE d.MaChoDo = c.MaChoDo
                    AND d.TrangThai = 'DANG_GUI'
                    AND (
                        d.NgayKetThuc IS NULL
                        OR d.NgayKetThuc >= CONVERT(date, GETDATE())
                    )

                ORDER BY
                    d.NgayBatDau DESC,
                    d.MaDangKyGuiXe DESC
            ) active;

        `);

        const row = result.recordset[0] || {};

        return {
            totalSlots: Number(row.totalSlots || 0),
            usedSlots: Number(row.usedSlots || 0),
            emptySlots: Number(row.emptySlots || 0),
            activeCount: Number(row.activeCount || 0)
        };
    },


    // =====================================================
    // 3.2. LIST VEHICLE REGISTRATION REQUESTS
    // =====================================================

    async listRequests({
        page = 1,
        limit = 10,
        keyword = "",
        status = "CHO_DUYET"
    } = {}) {

        const db = await pool();

        const pagination = pageArgs(page, limit);

        const searchKeyword =
            `%${String(keyword).trim()}%`;

        const requestStatus =
            status || "CHO_DUYET";

        const [rowsResult, countResult] = await Promise.all([

            db.request()

                .input("offset", sql.Int, pagination.offset)
                .input("limit", sql.Int, pagination.limit)
                .input("keyword", sql.NVarChar(150), searchKeyword)
                .input("status", sql.VarChar(20), requestStatus)

                .query(`
                    ${REQUEST_SELECT}

                    WHERE d.TrangThai = @status
                        AND ${REQUEST_SEARCH_CONDITION}

                    ORDER BY
                        d.NgayTao DESC,
                        d.MaDangKyGuiXe DESC

                    OFFSET @offset ROWS
                    FETCH NEXT @limit ROWS ONLY;
                `),

            db.request()

                .input("keyword", sql.NVarChar(150), searchKeyword)
                .input("status", sql.VarChar(20), requestStatus)

                .query(`
                    SELECT COUNT(
                        DISTINCT d.MaDangKyGuiXe
                    ) AS total

                    ${REQUEST_FROM}

                    WHERE d.TrangThai = @status
                        AND ${REQUEST_SEARCH_CONDITION};
                `)
        ]);

        const total =
            Number(countResult.recordset[0]?.total || 0);

        return {
            items: rowsResult.recordset,
            total,
            page: pagination.page,
            limit: pagination.limit,
            totalPages: getTotalPages(
                total,
                pagination.limit
            )
        };
    },


    // =====================================================
    // 3.3. GET REQUEST BY ID
    // =====================================================

    async getRequestById(id) {

        const db = await pool();

        const result = await db.request()

            .input("id", sql.Int, Number(id))

            .query(`
                ${REQUEST_SELECT}

                WHERE d.MaDangKyGuiXe = @id;
            `);

        return result.recordset[0] || null;
    },


    // =====================================================
    // 3.4. GET PARKING MAP
    // B1: MOTORCYCLE - RETURN ZONE STATISTICS
    // B2: CAR - RETURN INDIVIDUAL PARKING SLOTS
    // =====================================================

    async getParkingMap(zone = "B1") {

        const db = await pool();

        const normalizedZone =
            String(zone || "B1").toUpperCase();

        if (!["B1", "B2"].includes(normalizedZone)) {

            throw Object.assign(
                new Error("Khu vực bãi xe không hợp lệ."),
                { status: 400 }
            );
        }


        // =================================================
        // B1: THỐNG KÊ SỐ XE ĐANG GỬI THEO ZONE A/B
        // MỖI ZONE CÓ SỨC CHỨA 50 XE
        // =================================================

        if (normalizedZone === "B1") {

            const result = await db.request().query(`

                WITH Zones AS (

                    SELECT
                        'A' AS Zone,
                        'ZONE-A' AS MaSoCho,
                        50 AS Capacity

                    UNION ALL

                    SELECT
                        'B' AS Zone,
                        'ZONE-B' AS MaSoCho,
                        50 AS Capacity

                ),

                ActiveByZone AS (

                    SELECT
                        c.MaSoCho,

                        COUNT(
                            DISTINCT dg.MaDangKyGuiXe
                        ) AS UsedCount

                    FROM ChoDoXe c

                    INNER JOIN DangKyGuiXe dg
                        ON dg.MaChoDo = c.MaChoDo

                    WHERE c.LoaiPhuongTien = 'XE_MAY'

                        AND c.MaSoCho IN (
                            'ZONE-A',
                            'ZONE-B'
                        )

                        AND dg.TrangThai = 'DANG_GUI'

                        AND (
                            dg.NgayKetThuc IS NULL
                            OR dg.NgayKetThuc >= CONVERT(date, GETDATE())
                        )

                    GROUP BY
                        c.MaSoCho

                )

                SELECT

                    z.Zone,

                    ISNULL(
                        a.UsedCount,
                        0
                    ) AS UsedCount,

                    z.Capacity,

                    CAST(
                        ISNULL(a.UsedCount, 0) * 100.0
                        / z.Capacity
                        AS DECIMAL(5, 2)
                    ) AS UsagePercent

                FROM Zones z

                LEFT JOIN ActiveByZone a
                    ON a.MaSoCho = z.MaSoCho

                ORDER BY
                    z.Zone;

            `);

            return result.recordset;
        }


        // =================================================
        // B2: TRUY VẤN TỪNG VỊ TRÍ ĐỖ Ô TÔ
        // =================================================

        const vehicleType = "O_TO";

        const result = await db.request()

            .input("type", sql.VarChar(20), vehicleType)

            .query(`

                SELECT

                    c.MaChoDo,
                    c.MaSoCho,
                    c.MaKhuVuc,
                    c.LoaiPhuongTien,

                    c.TrangThai AS TrangThaiCho,

                    k.TrangThai AS TrangThaiKhuVuc,
                    k.TenKhuVuc,
                    k.TenKhuVuc AS KhuVuc,
                    k.ViTri,

                    zoneInfo.Zone,

                    CASE
                        WHEN active.MaDangKyGuiXe IS NULL
                        THEN NULL

                        ELSE 'DANG_GUI'
                    END AS TrangThaiSuDung,

                    active.MaDangKyGuiXe,
                    active.MaPhuongTien,

                    p.BienSo

                FROM ChoDoXe c

                INNER JOIN KhuVucGuiXe k
                    ON k.MaKhuVuc = c.MaKhuVuc

                OUTER APPLY (

                    SELECT TOP 1

                        dg.MaDangKyGuiXe,
                        dg.MaPhuongTien

                    FROM DangKyGuiXe dg

                    WHERE dg.MaChoDo = c.MaChoDo
                        AND dg.TrangThai = 'DANG_GUI'
                        AND (
                            dg.NgayKetThuc IS NULL
                            OR dg.NgayKetThuc >= CONVERT(date, GETDATE())
                        )

                    ORDER BY
                        dg.NgayBatDau DESC,
                        dg.MaDangKyGuiXe DESC

                ) active

                LEFT JOIN PhuongTien p
                    ON p.MaPhuongTien = active.MaPhuongTien

                CROSS APPLY (

                    SELECT
                        UPPER(
                            REPLACE(
                                REPLACE(
                                    CONCAT(
                                        N' ',
                                        COALESCE(c.MaSoCho, N''), N' ',
                                        COALESCE(k.TenKhuVuc, N''), N' ',
                                        COALESCE(k.ViTri, N''), N' '
                                    ),
                                    N'_', N' '
                                ),
                                N'-', N' '
                            )
                        ) AS ZoneText

                ) zoneText

                CROSS APPLY (

                    SELECT CASE

                        WHEN
                            UPPER(LTRIM(RTRIM(
                                COALESCE(k.TenKhuVuc, N'')
                            ))) = N'A'

                            OR UPPER(LTRIM(RTRIM(
                                COALESCE(k.ViTri, N'')
                            ))) = N'A'

                            OR zoneText.ZoneText LIKE N'%ZONE A%'
                            OR zoneText.ZoneText LIKE N'%KHU A%'
                            OR zoneText.ZoneText LIKE N'%PHAN KHU A%'

                        THEN 'A'


                        WHEN
                            UPPER(LTRIM(RTRIM(
                                COALESCE(k.TenKhuVuc, N'')
                            ))) = N'B'

                            OR UPPER(LTRIM(RTRIM(
                                COALESCE(k.ViTri, N'')
                            ))) = N'B'

                            OR zoneText.ZoneText LIKE N'%ZONE B%'
                            OR zoneText.ZoneText LIKE N'%KHU B%'
                            OR zoneText.ZoneText LIKE N'%PHAN KHU B%'

                        THEN 'B'

                        ELSE NULL

                    END AS Zone

                ) zoneInfo

                WHERE c.LoaiPhuongTien = @type

                ORDER BY
                    k.TenKhuVuc,
                    c.MaSoCho;

            `);

        return result.recordset;
    },


    // =====================================================
    // 3.5. GET AVAILABLE PARKING SLOTS
    // =====================================================

    async getAvailableSlots(type) {

        const db = await pool();

        const vehicleType =
            String(type || "").toUpperCase();

        if (!["XE_MAY", "O_TO"].includes(vehicleType)) {

            throw Object.assign(
                new Error("Loại phương tiện không hợp lệ."),
                { status: 400 }
            );
        }

        const result = await db.request()

            .input("type", sql.VarChar(20), vehicleType)

            .query(`

                SELECT

                    c.MaChoDo,
                    c.MaSoCho,
                    c.MaKhuVuc,
                    c.LoaiPhuongTien,

                    c.TrangThai AS TrangThaiCho,

                    k.TenKhuVuc,
                    k.ViTri,

                    'AVAILABLE' AS TrangThaiSuDung

                FROM ChoDoXe c

                INNER JOIN KhuVucGuiXe k
                    ON k.MaKhuVuc = c.MaKhuVuc

                WHERE
                    c.LoaiPhuongTien = @type

                    AND c.TrangThai = 'HOAT_DONG'

                    AND k.TrangThai = 'HOAT_DONG'

                    AND NOT EXISTS (

                        SELECT 1

                        FROM DangKyGuiXe d

                        WHERE d.MaChoDo = c.MaChoDo
                            AND d.TrangThai = 'DANG_GUI'
                            AND (
                                d.NgayKetThuc IS NULL
                                OR d.NgayKetThuc >= CONVERT(date, GETDATE())
                            )

                    )

                ORDER BY
                    k.MaKhuVuc,
                    c.MaSoCho;

            `);

        return result.recordset;
    },


    // =====================================================
    // 3.6. LIST ACTIVE VEHICLES
    // HỖ TRỢ LỌC THỜI HẠN
    // =====================================================

    async listActive({
        page = 1,
        limit = 10,
        keyword = "",
        expiryStatus = ""
    } = {}) {

        const db = await pool();

        const pagination = pageArgs(page, limit);

        const searchKeyword =
            `%${String(keyword).trim()}%`;

        const normalizedExpiryStatus =
            String(expiryStatus || "").trim().toUpperCase();

        const allowedExpiryStatuses = [
            "",
            "TRONG_HAN",
            "QUA_HAN"
        ];

        if (!allowedExpiryStatuses.includes(normalizedExpiryStatus)) {

            throw Object.assign(
                new Error("Trạng thái thời hạn không hợp lệ."),
                { status: 400 }
            );
        }

        const expiryCondition = `

            (
                @expiryStatus = ''

                OR (
                    @expiryStatus = 'TRONG_HAN'
                    AND (
                        d.NgayKetThuc IS NULL
                        OR d.NgayKetThuc >= CONVERT(date, GETDATE())
                    )
                )

                OR (
                    @expiryStatus = 'QUA_HAN'
                    AND d.NgayKetThuc IS NOT NULL
                    AND d.NgayKetThuc < CONVERT(date, GETDATE())
                )
            )

        `;

        const [rowsResult, countResult] = await Promise.all([

            db.request()

                .input("offset", sql.Int, pagination.offset)
                .input("limit", sql.Int, pagination.limit)

                .input(
                    "keyword",
                    sql.NVarChar(150),
                    searchKeyword
                )

                .input(
                    "expiryStatus",
                    sql.VarChar(30),
                    normalizedExpiryStatus
                )

                .query(`

                    ${REQUEST_SELECT}

                    WHERE d.TrangThai = 'DANG_GUI'

                        AND ${REQUEST_SEARCH_CONDITION}

                        AND ${expiryCondition}

                    ORDER BY

                        CASE
                            WHEN d.NgayKetThuc IS NOT NULL
                                AND d.NgayKetThuc < CONVERT(date, GETDATE())
                            THEN 1
                            ELSE 0
                        END,

                        d.NgayKetThuc ASC,

                        d.NgayBatDau DESC,

                        d.MaDangKyGuiXe DESC

                    OFFSET @offset ROWS

                    FETCH NEXT @limit ROWS ONLY;

                `),

            db.request()

                .input(
                    "keyword",
                    sql.NVarChar(150),
                    searchKeyword
                )

                .input(
                    "expiryStatus",
                    sql.VarChar(30),
                    normalizedExpiryStatus
                )

                .query(`

                    SELECT COUNT(
                        DISTINCT d.MaDangKyGuiXe
                    ) AS total

                    ${REQUEST_FROM}

                    WHERE d.TrangThai = 'DANG_GUI'

                        AND ${REQUEST_SEARCH_CONDITION}

                        AND ${expiryCondition};

                `)

        ]);

        const total =
            Number(countResult.recordset[0]?.total || 0);

        return {
            items: rowsResult.recordset,
            total,
            page: pagination.page,
            limit: pagination.limit,
            totalPages: getTotalPages(
                total,
                pagination.limit
            )
        };
    },


    // =====================================================
    // 3.7. APPROVE VEHICLE REQUEST
    // =====================================================

    async approveRequest(id, selectedSlotId, _adminAccountId = null) {

        const db = await pool();

        const transaction = new sql.Transaction(db);

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        try {

            const requestResult =
                await new sql.Request(transaction)

                    .input("id", sql.Int, Number(id))

                    .query(`

                        SELECT TOP 1

                            d.MaDangKyGuiXe,
                            d.MaChoDoDeXuat,
                            d.NgayBatDau,
                            d.NgayKetThuc,

                            CASE
                                WHEN d.NgayKetThuc IS NOT NULL
                                    AND d.NgayKetThuc < CONVERT(date, GETDATE())
                                THEN 1
                                ELSE 0
                            END AS DaHetHan,

                            d.TrangThai,

                            p.LoaiPhuongTien,
                            p.MaCuDan,
                            p.MaCongTy,

                            COALESCE(
                                tk1.MaTaiKhoan,
                                tk2.MaTaiKhoan
                            ) AS MaTaiKhoanChuSoHuu

                        FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)

                        INNER JOIN PhuongTien p
                            ON p.MaPhuongTien = d.MaPhuongTien

                        LEFT JOIN TaiKhoan tk1
                            ON tk1.MaCuDan = p.MaCuDan
                            AND tk1.TrangThai = 1

                        LEFT JOIN TaiKhoan tk2
                            ON tk2.MaCongTy = p.MaCongTy
                            AND tk2.TrangThai = 1

                        WHERE d.MaDangKyGuiXe = @id;

                    `);

            const requestItem =
                requestResult.recordset[0];

            if (!requestItem) {

                throw Object.assign(
                    new Error("Không tìm thấy yêu cầu."),
                    { status: 404 }
                );
            }

            if (requestItem.TrangThai !== "CHO_DUYET") {

                throw Object.assign(
                    new Error("Yêu cầu đã được xử lý trước đó."),
                    { status: 409 }
                );
            }

            if (Number(requestItem.DaHetHan) === 1) {

                throw Object.assign(
                    new Error(
                        "Đăng ký gửi xe đã hết hạn, không thể duyệt."
                    ),
                    { status: 400 }
                );
            }

            const finalSlotId = Number(selectedSlotId);

            if (
                !Number.isInteger(finalSlotId) ||
                finalSlotId <= 0
            ) {

                throw Object.assign(
                    new Error("Vị trí đỗ xe không hợp lệ."),
                    { status: 400 }
                );
            }

            // Xe máy phải duyệt đúng vị trí đề xuất.

            if (
                requestItem.LoaiPhuongTien === "XE_MAY" &&
                finalSlotId !== Number(requestItem.MaChoDoDeXuat)
            ) {

                throw Object.assign(
                    new Error(
                        "Xe máy chỉ được duyệt đúng vị trí cư dân đề xuất."
                    ),
                    { status: 400 }
                );
            }

            // Kiểm tra vị trí đỗ xe.

            const slotResult =
                await new sql.Request(transaction)

                    .input("slotId", sql.Int, finalSlotId)

                    .query(`

                        SELECT

                            c.MaChoDo,
                            c.LoaiPhuongTien,
                            c.TrangThai,

                            k.TrangThai AS TrangThaiKhuVuc

                        FROM ChoDoXe c WITH (UPDLOCK, HOLDLOCK)

                        INNER JOIN KhuVucGuiXe k
                            ON k.MaKhuVuc = c.MaKhuVuc

                        WHERE c.MaChoDo = @slotId;

                    `);

            const slot = slotResult.recordset[0];

            if (
                !slot ||
                slot.TrangThai !== "HOAT_DONG" ||
                slot.TrangThaiKhuVuc !== "HOAT_DONG"
            ) {

                throw Object.assign(
                    new Error(
                        "Vị trí không tồn tại hoặc không hoạt động."
                    ),
                    { status: 400 }
                );
            }

            if (
                slot.LoaiPhuongTien !==
                requestItem.LoaiPhuongTien
            ) {

                throw Object.assign(
                    new Error(
                        "Loại vị trí không phù hợp với phương tiện."
                    ),
                    { status: 400 }
                );
            }

            // Kiểm tra vị trí đã được sử dụng chưa.

            const occupiedResult =
                await new sql.Request(transaction)

                    .input("slotId", sql.Int, finalSlotId)

                    .query(`

                        SELECT TOP 1 MaDangKyGuiXe

                        FROM DangKyGuiXe WITH (UPDLOCK, HOLDLOCK)

                        WHERE MaChoDo = @slotId
                            AND TrangThai = 'DANG_GUI'
                            AND (
                                NgayKetThuc IS NULL
                                OR NgayKetThuc >= CONVERT(date, GETDATE())
                            );

                    `);

            if (occupiedResult.recordset.length > 0) {

                throw Object.assign(
                    new Error(
                        "Vị trí vừa được phương tiện khác sử dụng."
                    ),
                    { status: 409 }
                );
            }

            // Kiểm tra phương tiện đã có đăng ký còn hiệu lực chưa.

            const duplicateVehicleResult =
                await new sql.Request(transaction)

                    .input("id", sql.Int, Number(id))

                    .query(`

                        SELECT TOP 1
                            d.MaDangKyGuiXe

                        FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)

                        INNER JOIN DangKyGuiXe currentRequest
                            ON currentRequest.MaDangKyGuiXe = @id

                        WHERE d.MaPhuongTien = currentRequest.MaPhuongTien

                            AND d.MaDangKyGuiXe <> @id

                            AND d.TrangThai = 'DANG_GUI'

                            AND (
                                d.NgayKetThuc IS NULL
                                OR d.NgayKetThuc >= CONVERT(date, GETDATE())
                            );

                    `);

            if (duplicateVehicleResult.recordset.length > 0) {

                throw Object.assign(
                    new Error(
                        "Phương tiện này đã có đăng ký gửi xe còn hiệu lực."
                    ),
                    { status: 409 }
                );
            }

            // Cập nhật trạng thái đăng ký.

            await new sql.Request(transaction)

                .input("id", sql.Int, Number(id))
                .input("slotId", sql.Int, finalSlotId)

                .query(`

                    UPDATE DangKyGuiXe

                    SET
                        MaChoDo = @slotId,

                        TrangThai = 'DANG_GUI',

                        NgayBatDau = COALESCE(
                            NgayBatDau,
                            CONVERT(date, GETDATE())
                        )

                    WHERE MaDangKyGuiXe = @id
                        AND TrangThai = 'CHO_DUYET';

                    IF @@ROWCOUNT = 0

                        THROW 51001,
                        'Yêu cầu đã được xử lý.',
                        1;

                `);

            await transaction.commit();

            return {
                MaDangKyGuiXe: Number(id),
                MaChoDo: finalSlotId,
                MaTaiKhoanChuSoHuu:
                    requestItem.MaTaiKhoanChuSoHuu,
                TrangThai: "DANG_GUI"
            };

        } catch (error) {

            await rollbackQuietly(transaction);

            throw error;
        }
    },


    // =====================================================
    // 3.8. REJECT VEHICLE REQUEST
    // =====================================================

    async rejectRequest(id, reason = "") {

        const db = await pool();

        const transaction = new sql.Transaction(db);

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        try {

            const requestResult =
                await new sql.Request(transaction)

                    .input("id", sql.Int, Number(id))

                    .query(`

                        SELECT TOP 1

                            d.MaDangKyGuiXe,
                            d.TrangThai,

                            p.MaCuDan,
                            p.MaCongTy,

                            COALESCE(
                                tk1.MaTaiKhoan,
                                tk2.MaTaiKhoan
                            ) AS MaTaiKhoanChuSoHuu

                        FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)

                        INNER JOIN PhuongTien p
                            ON p.MaPhuongTien = d.MaPhuongTien

                        LEFT JOIN TaiKhoan tk1
                            ON tk1.MaCuDan = p.MaCuDan
                            AND tk1.TrangThai = 1

                        LEFT JOIN TaiKhoan tk2
                            ON tk2.MaCongTy = p.MaCongTy
                            AND tk2.TrangThai = 1

                        WHERE d.MaDangKyGuiXe = @id;

                    `);

            const requestItem =
                requestResult.recordset[0];

            if (!requestItem) {

                throw Object.assign(
                    new Error("Không tìm thấy yêu cầu."),
                    { status: 404 }
                );
            }

            if (requestItem.TrangThai !== "CHO_DUYET") {

                throw Object.assign(
                    new Error("Yêu cầu đã được xử lý trước đó."),
                    { status: 409 }
                );
            }

            await new sql.Request(transaction)

                .input("id", sql.Int, Number(id))

                .input(
                    "reason",
                    sql.NVarChar(500),
                    String(reason || "").trim()
                )

                .query(`

                    UPDATE DangKyGuiXe

                    SET

                        TrangThai = 'TU_CHOI',

                        GhiChu = CASE

                            WHEN NULLIF(
                                LTRIM(RTRIM(GhiChu)),
                                N''
                            ) IS NULL

                            THEN CONCAT(
                                N'Lý do từ chối: ',
                                @reason
                            )

                            ELSE CONCAT(
                                GhiChu,
                                N' | Lý do từ chối: ',
                                @reason
                            )

                        END

                    WHERE MaDangKyGuiXe = @id
                        AND TrangThai = 'CHO_DUYET';

                    IF @@ROWCOUNT = 0

                        THROW 51002,
                        'Yêu cầu đã được xử lý.',
                        1;

                `);

            await transaction.commit();

            return {
                MaDangKyGuiXe: Number(id),
                MaTaiKhoanChuSoHuu:
                    requestItem.MaTaiKhoanChuSoHuu,
                TrangThai: "TU_CHOI",
                LyDo: String(reason || "").trim()
            };

        } catch (error) {

            await rollbackQuietly(transaction);

            throw error;
        }
    },


    // =====================================================
    // 3.9. REVOKE ACTIVE VEHICLE
    // =====================================================

    async revokeVehicle(id, reason = "") {

        const db = await pool();

        const transaction = new sql.Transaction(db);

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        try {

            const registrationResult =
                await new sql.Request(transaction)

                    .input("id", sql.Int, Number(id))

                    .query(`

                        SELECT TOP 1

                            d.TrangThai,

                            p.BienSo,

                            COALESCE(
                                tk1.MaTaiKhoan,
                                tk2.MaTaiKhoan
                            ) AS MaTaiKhoanChuSoHuu

                        FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)

                        INNER JOIN PhuongTien p
                            ON p.MaPhuongTien = d.MaPhuongTien

                        LEFT JOIN TaiKhoan tk1
                            ON tk1.MaCuDan = p.MaCuDan
                            AND tk1.TrangThai = 1

                        LEFT JOIN TaiKhoan tk2
                            ON tk2.MaCongTy = p.MaCongTy
                            AND tk2.TrangThai = 1

                        WHERE d.MaDangKyGuiXe = @id;

                    `);

            const registration =
                registrationResult.recordset[0];

            if (!registration) {

                throw Object.assign(
                    new Error("Không tìm thấy lượt gửi xe."),
                    { status: 404 }
                );
            }

            if (registration.TrangThai !== "DANG_GUI") {

                throw Object.assign(
                    new Error("Lượt gửi xe không còn hoạt động."),
                    { status: 409 }
                );
            }

            await new sql.Request(transaction)

                .input("id", sql.Int, Number(id))

                .input(
                    "reason",
                    sql.NVarChar(500),
                    String(reason || "").trim()
                )

                .query(`

                    UPDATE DangKyGuiXe

                    SET

                        TrangThai = 'DA_KET_THUC',

                        NgayKetThuc = CONVERT(date, GETDATE()),

                        GhiChu = CONCAT(

                            COALESCE(
                                NULLIF(GhiChu, N'') + N' | ',
                                N''
                            ),

                            N'Thu hồi: ',
                            @reason

                        )

                    WHERE MaDangKyGuiXe = @id
                        AND TrangThai = 'DANG_GUI';

                    IF @@ROWCOUNT = 0

                        THROW 51003,
                        'Lượt gửi xe không còn hoạt động.',
                        1;

                `);

            await transaction.commit();

            return {
                MaDangKyGuiXe: Number(id),
                BienSo: registration.BienSo,
                MaTaiKhoanChuSoHuu:
                    registration.MaTaiKhoanChuSoHuu,
                TrangThai: "DA_KET_THUC",
                LyDo: String(reason || "").trim()
            };

        } catch (error) {

            await rollbackQuietly(transaction);

            throw error;
        }
    }

};
