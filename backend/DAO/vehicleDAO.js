import sql from "mssql";
import { connectDB } from "../config/database.js";

// =====================================================
// HELPERS
// =====================================================

const normalizePagination = (page, limit) => {
    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageSize = Math.min(
        100,
        Math.max(1, Number.parseInt(limit, 10) || 10)
    );

    return {
        page: currentPage,
        limit: pageSize,
        offset: (currentPage - 1) * pageSize
    };
};

const getPagination = (rows, page, limit) => {
    const totalRecords = Number(rows[0]?.TotalRecords ?? 0);

    return {
        data: rows,
        pagination: {
            page,
            limit,
            totalRecords,
            totalPages: Math.ceil(totalRecords / limit)
        }
    };
};

const createNotification = async (
    transaction,
    {
        maTaiKhoanNguoiGui = null,
        maTaiKhoanNguoiNhan,
        tieuDe,
        noiDung
    }
) => {
    if (!maTaiKhoanNguoiNhan) {
        throw new Error("Không tìm thấy tài khoản nhận thông báo.");
    }

    const request = new sql.Request(transaction);

    request.input("maNguoiGui", sql.Int, maTaiKhoanNguoiGui);
    request.input("maNguoiNhan", sql.Int, maTaiKhoanNguoiNhan);
    request.input("tieuDe", sql.NVarChar(200), tieuDe);
    request.input("noiDung", sql.NVarChar(sql.MAX), noiDung);

    await request.query(`
        DECLARE @MaThongBao INT;

        INSERT INTO ThongBao (
            MaTaiKhoanNguoiGui,
            TieuDe,
            NoiDung,
            LoaiThongBao,
            TrangThai
        )
        VALUES (
            @maNguoiGui,
            @tieuDe,
            @noiDung,
            'GUI_XE',
            'HOAT_DONG'
        );

        SET @MaThongBao = SCOPE_IDENTITY();

        INSERT INTO NguoiNhanThongBao (
            MaThongBao,
            MaTaiKhoan
        )
        VALUES (
            @MaThongBao,
            @maNguoiNhan
        );
    `);
};

const getRecipientAccount = async (transaction, registrationId) => {
    const request = new sql.Request(transaction);

    request.input("maDangKy", sql.Int, registrationId);

    const result = await request.query(`
        SELECT TOP 1
            tk.MaTaiKhoan
        FROM DangKyGuiXe dk
        INNER JOIN PhuongTien pt
            ON pt.MaPhuongTien = dk.MaPhuongTien
        INNER JOIN TaiKhoan tk
            ON (
                (
                    pt.MaCuDan IS NOT NULL
                    AND tk.MaCuDan = pt.MaCuDan
                )
                OR
                (
                    pt.MaCongTy IS NOT NULL
                    AND tk.MaCongTy = pt.MaCongTy
                )
            )
        WHERE dk.MaDangKyGuiXe = @maDangKy
          AND tk.TrangThai = 1
        ORDER BY tk.MaTaiKhoan DESC;
    `);

    return result.recordset[0]?.MaTaiKhoan ?? null;
};

// =====================================================
// 1. THỐNG KÊ DASHBOARD
// =====================================================

export const getVehicleSummary = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            (
                SELECT COUNT(*)
                FROM ChoDoXe cd
                INNER JOIN KhuVucGuiXe kv
                    ON kv.MaKhuVuc = cd.MaKhuVuc
                WHERE cd.TrangThai = 'HOAT_DONG'
                  AND kv.TrangThai = 'HOAT_DONG'
            ) AS totalSlots,

            (
                SELECT COUNT(*)
                FROM DangKyGuiXe dk
                INNER JOIN ChoDoXe cd
                    ON cd.MaChoDo = dk.MaChoDo
                INNER JOIN KhuVucGuiXe kv
                    ON kv.MaKhuVuc = cd.MaKhuVuc
                WHERE dk.TrangThai = 'DANG_GUI'
                  AND dk.NgayKetThuc IS NULL
                  AND cd.TrangThai = 'HOAT_DONG'
                  AND kv.TrangThai = 'HOAT_DONG'
            ) AS usedSlots,

            (
                SELECT COUNT(*)
                FROM ChoDoXe cd
                INNER JOIN KhuVucGuiXe kv
                    ON kv.MaKhuVuc = cd.MaKhuVuc
                WHERE cd.TrangThai = 'HOAT_DONG'
                  AND kv.TrangThai = 'HOAT_DONG'
                  AND NOT EXISTS (
                      SELECT 1
                      FROM DangKyGuiXe dk
                      WHERE dk.MaChoDo = cd.MaChoDo
                        AND dk.TrangThai = 'DANG_GUI'
                        AND dk.NgayKetThuc IS NULL
                  )
            ) AS emptySlots,

            (
                SELECT COUNT(*)
                FROM PhuongTien
                WHERE TrangThai = 'HOAT_DONG'
            ) AS activeCount,

            (
                SELECT COUNT(*)
                FROM DangKyGuiXe
                WHERE TrangThai = 'CHO_DUYET'
            ) AS pendingCount,

            (
                SELECT COUNT(*)
                FROM DangKyGuiXe
                WHERE TrangThai = 'TU_CHOI'
            ) AS rejectedCount,

            (
                SELECT COUNT(*)
                FROM ChoDoXe
                WHERE TrangThai = 'BAO_TRI'
            ) AS maintenanceCount;
    `);

    const data = result.recordset[0];

    // Bổ sung tên tiếng Việt để tương thích với các trang cũ.
    return {
        ...data,
        TongSoCho: data.totalSlots,
        SoChoDangSuDung: data.usedSlots,
        SoChoTrong: data.emptySlots,
        TongPhuongTien: data.activeCount,
        ChoDuyet: data.pendingCount,
        DaTuChoi: data.rejectedCount,
        ChoBaoTri: data.maintenanceCount
    };
};

// =====================================================
// 2. DANH SÁCH YÊU CẦU GỬI XE
// =====================================================

export const getAllVehicleRequests = async ({
    page = 1,
    limit = 10,
    keyword = "",
    status = ""
} = {}) => {
    const db = await connectDB();

    const paging = normalizePagination(page, limit);

    const request = db.request();

    request.input("offset", sql.Int, paging.offset);
    request.input("limit", sql.Int, paging.limit);
    request.input(
        "keyword",
        sql.NVarChar(200),
        keyword.trim() ? `%${keyword.trim()}%` : null
    );
    request.input("status", sql.VarChar(20), status || null);

    const result = await request.query(`
        SELECT
            dk.MaDangKyGuiXe,
            dk.MaPhuongTien,
            dk.MaChoDo,
            dk.MaChoDoDeXuat,
            dk.MaBangGia,
            dk.NgayBatDau,
            dk.NgayKetThuc,
            dk.DonGiaThang,
            dk.TrangThai,
            dk.GhiChu,
            dk.NgayTao,

            pt.BienSo,
            pt.LoaiPhuongTien,
            pt.NhanHieu,
            pt.MauSac,

            cd.MaSoCho AS MaSoCho,
            cd.MaSoCho AS ChoDuocGan,

            deXuat.MaSoCho AS MaSoChoDeXuat,
            deXuat.MaSoCho AS ChoDeXuat,

            kv.TenKhuVuc,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.HoTen
                ELSE cty.TenCongTy
            END AS TenChuSoHuu,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.SDT
                ELSE cty.SDT
            END AS SDT,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.Email
                ELSE cty.Email
            END AS Email,

            COUNT(*) OVER() AS TotalRecords

        FROM DangKyGuiXe dk

        INNER JOIN PhuongTien pt
            ON pt.MaPhuongTien = dk.MaPhuongTien

        LEFT JOIN ChoDoXe cd
            ON cd.MaChoDo = dk.MaChoDo

        LEFT JOIN KhuVucGuiXe kv
            ON kv.MaKhuVuc = cd.MaKhuVuc

        LEFT JOIN ChoDoXe deXuat
            ON deXuat.MaChoDo = dk.MaChoDoDeXuat

        LEFT JOIN CuDan cdn
            ON cdn.MaCuDan = pt.MaCuDan

        LEFT JOIN CongTy cty
            ON cty.MaCongTy = pt.MaCongTy

        WHERE
            (
                @status IS NULL
                OR dk.TrangThai = @status
            )
            AND (
                @keyword IS NULL
                OR pt.BienSo LIKE @keyword
                OR cd.MaSoCho LIKE @keyword
                OR deXuat.MaSoCho LIKE @keyword
                OR cdn.HoTen LIKE @keyword
                OR cty.TenCongTy LIKE @keyword
            )

        ORDER BY
            dk.NgayTao DESC,
            dk.MaDangKyGuiXe DESC

        OFFSET @offset ROWS
        FETCH NEXT @limit ROWS ONLY;
    `);

    return getPagination(
        result.recordset,
        paging.page,
        paging.limit
    );
};

// =====================================================
// 3. CHI TIẾT ĐĂNG KÝ GỬI XE
// =====================================================

export const getVehicleRequestById = async (id) => {
    const db = await connectDB();

    const result = await db.request()
        .input("id", sql.Int, id)
        .query(`
            SELECT
                dk.*,

                pt.BienSo,
                pt.LoaiPhuongTien,
                pt.NhanHieu,
                pt.MauSac,
                pt.MoTa AS MoTaPhuongTien,

                cd.MaSoCho AS ChoDuocGan,
                cd.MaSoCho AS MaSoCho,

                kv.TenKhuVuc,
                kv.ViTri AS ViTriKhuVuc,

                deXuat.MaSoCho AS MaSoChoDeXuat,
                deXuat.MaSoCho AS ChoDeXuat,

                CASE
                    WHEN pt.MaCuDan IS NOT NULL
                        THEN cdn.HoTen
                    ELSE cty.TenCongTy
                END AS TenChuSoHuu,

                CASE
                    WHEN pt.MaCuDan IS NOT NULL
                        THEN cdn.SDT
                    ELSE cty.SDT
                END AS SDT,

                CASE
                    WHEN pt.MaCuDan IS NOT NULL
                        THEN cdn.Email
                    ELSE cty.Email
                END AS Email

            FROM DangKyGuiXe dk

            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dk.MaPhuongTien

            LEFT JOIN ChoDoXe cd
                ON cd.MaChoDo = dk.MaChoDo

            LEFT JOIN KhuVucGuiXe kv
                ON kv.MaKhuVuc = cd.MaKhuVuc

            LEFT JOIN ChoDoXe deXuat
                ON deXuat.MaChoDo = dk.MaChoDoDeXuat

            LEFT JOIN CuDan cdn
                ON cdn.MaCuDan = pt.MaCuDan

            LEFT JOIN CongTy cty
                ON cty.MaCongTy = pt.MaCongTy

            WHERE dk.MaDangKyGuiXe = @id;
        `);

    return result.recordset[0] ?? null;
};

// =====================================================
// 4. DANH SÁCH PHƯƠNG TIỆN
// =====================================================

export const getAllVehicles = async ({
    page = 1,
    limit = 10,
    keyword = "",
    type = "",
    status = ""
} = {}) => {
    const db = await connectDB();

    const paging = normalizePagination(page, limit);

    const request = db.request();

    request.input("offset", sql.Int, paging.offset);
    request.input("limit", sql.Int, paging.limit);

    request.input(
        "keyword",
        sql.NVarChar(200),
        keyword.trim() ? `%${keyword.trim()}%` : null
    );

    request.input("type", sql.VarChar(20), type || null);
    request.input("status", sql.VarChar(20), status || null);

    const result = await request.query(`
        SELECT
            pt.MaPhuongTien,
            pt.MaCuDan,
            pt.MaCongTy,
            pt.BienSo,
            pt.LoaiPhuongTien,
            pt.NhanHieu,
            pt.MauSac,
            pt.MoTa,
            pt.TrangThai,
            pt.NgayTao,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cd.HoTen
                ELSE ct.TenCongTy
            END AS TenChuSoHuu,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cd.SDT
                ELSE ct.SDT
            END AS SDT,

            dk.MaDangKyGuiXe,
            dk.TrangThai AS TrangThaiGuiXe,
            dk.NgayBatDau,
            dk.NgayKetThuc,
            dk.DonGiaThang,

            cho.MaChoDo,
            cho.MaSoCho,

            kv.MaKhuVuc,
            kv.TenKhuVuc,

            COUNT(*) OVER() AS TotalRecords

        FROM PhuongTien pt

        LEFT JOIN CuDan cd
            ON cd.MaCuDan = pt.MaCuDan

        LEFT JOIN CongTy ct
            ON ct.MaCongTy = pt.MaCongTy

        LEFT JOIN DangKyGuiXe dk
            ON dk.MaPhuongTien = pt.MaPhuongTien
            AND dk.TrangThai = 'DANG_GUI'
            AND dk.NgayKetThuc IS NULL

        LEFT JOIN ChoDoXe cho
            ON cho.MaChoDo = dk.MaChoDo

        LEFT JOIN KhuVucGuiXe kv
            ON kv.MaKhuVuc = cho.MaKhuVuc

        WHERE
            (
                @keyword IS NULL
                OR pt.BienSo LIKE @keyword
                OR cd.HoTen LIKE @keyword
                OR ct.TenCongTy LIKE @keyword
            )
            AND (
                @type IS NULL
                OR pt.LoaiPhuongTien = @type
            )
            AND (
                @status IS NULL
                OR pt.TrangThai = @status
            )

        ORDER BY
            pt.NgayTao DESC,
            pt.MaPhuongTien DESC

        OFFSET @offset ROWS
        FETCH NEXT @limit ROWS ONLY;
    `);

    return getPagination(
        result.recordset,
        paging.page,
        paging.limit
    );
};

// =====================================================
// 5. SƠ ĐỒ BÃI XE
// zone có thể là B1, B2... hoặc tên khu vực.
// =====================================================

export const getParkingMap = async (zone = null) => {
    const db = await connectDB();

    const request = db.request();

    request.input(
        "zone",
        sql.NVarChar(100),
        zone?.trim() ? `%${zone.trim()}%` : null
    );

    const result = await request.query(`
        SELECT
            kv.MaKhuVuc,
            kv.TenKhuVuc,
            kv.ViTri,
            kv.MoTa,
            kv.TrangThai AS TrangThaiKhuVuc,

            cd.MaChoDo,
            cd.MaSoCho,
            cd.LoaiPhuongTien,
            cd.TrangThai AS TrangThaiCho,

            CASE
                WHEN kv.TrangThai = 'BAO_TRI'
                    OR cd.TrangThai = 'BAO_TRI'
                    THEN 'BAO_TRI'

                WHEN kv.TrangThai <> 'HOAT_DONG'
                    OR cd.TrangThai <> 'HOAT_DONG'
                    THEN 'NGUNG'

                WHEN activeDK.MaDangKyGuiXe IS NOT NULL
                    THEN 'DANG_GUI'

                ELSE 'TRONG'
            END AS TrangThaiSuDung,

            CASE
                WHEN kv.TrangThai = 'BAO_TRI'
                    OR cd.TrangThai = 'BAO_TRI'
                    THEN 'BAO_TRI'

                WHEN kv.TrangThai <> 'HOAT_DONG'
                    OR cd.TrangThai <> 'HOAT_DONG'
                    THEN 'NGUNG'

                WHEN activeDK.MaDangKyGuiXe IS NOT NULL
                    THEN 'DANG_SU_DUNG'

                ELSE 'TRONG'
            END AS TrangThaiHienThi,

            activeDK.MaDangKyGuiXe,

            pt.MaPhuongTien,
            pt.BienSo,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.HoTen
                ELSE cty.TenCongTy
            END AS TenChuSoHuu

        FROM KhuVucGuiXe kv

        LEFT JOIN ChoDoXe cd
            ON cd.MaKhuVuc = kv.MaKhuVuc

        OUTER APPLY (
            SELECT TOP 1
                dk.MaDangKyGuiXe,
                dk.MaPhuongTien
            FROM DangKyGuiXe dk
            WHERE dk.MaChoDo = cd.MaChoDo
              AND dk.TrangThai = 'DANG_GUI'
              AND dk.NgayKetThuc IS NULL
            ORDER BY dk.NgayBatDau DESC,
                     dk.MaDangKyGuiXe DESC
        ) activeDK

        LEFT JOIN PhuongTien pt
            ON pt.MaPhuongTien = activeDK.MaPhuongTien

        LEFT JOIN CuDan cdn
            ON cdn.MaCuDan = pt.MaCuDan

        LEFT JOIN CongTy cty
            ON cty.MaCongTy = pt.MaCongTy

        WHERE
            @zone IS NULL
            OR kv.TenKhuVuc LIKE @zone
            OR kv.ViTri LIKE @zone

        ORDER BY
            kv.MaKhuVuc,
            cd.MaChoDo;
    `);

    return result.recordset;
};

// =====================================================
// 6. DANH SÁCH CHỖ ĐỖ CÒN TRỐNG
// =====================================================

export const getAvailableParkingSlots = async (
    type = null,
    zone = null
) => {
    const db = await connectDB();

    const request = db.request();

    request.input("type", sql.VarChar(20), type || null);

    request.input(
        "zone",
        sql.NVarChar(100),
        zone?.trim() ? `%${zone.trim()}%` : null
    );

    const result = await request.query(`
        SELECT
            cd.MaChoDo,
            cd.MaKhuVuc,
            cd.MaSoCho,
            cd.LoaiPhuongTien,

            kv.TenKhuVuc,
            kv.ViTri,

            cd.TrangThai AS TrangThaiCho,
            kv.TrangThai AS TrangThaiKhuVuc

        FROM ChoDoXe cd

        INNER JOIN KhuVucGuiXe kv
            ON kv.MaKhuVuc = cd.MaKhuVuc

        WHERE cd.TrangThai = 'HOAT_DONG'
          AND kv.TrangThai = 'HOAT_DONG'

          AND (
              @type IS NULL
              OR cd.LoaiPhuongTien = @type
          )

          AND (
              @zone IS NULL
              OR kv.TenKhuVuc LIKE @zone
              OR kv.ViTri LIKE @zone
          )

          AND NOT EXISTS (
              SELECT 1
              FROM DangKyGuiXe dk
              WHERE dk.MaChoDo = cd.MaChoDo
                AND dk.TrangThai = 'DANG_GUI'
                AND dk.NgayKetThuc IS NULL
          )

        ORDER BY
            kv.MaKhuVuc,
            cd.MaSoCho;
    `);

    return result.recordset;
};

// =====================================================
// 7. DANH SÁCH XE ĐANG GỬI
// =====================================================

export const getActiveVehicleRegistrations = async ({
    page = 1,
    limit = 10,
    keyword = "",
    type = "",
    apartment = "",
    status = ""
} = {}) => {
    const db = await connectDB();

    const paging = normalizePagination(page, limit);

    const request = db.request();

    request.input("offset", sql.Int, paging.offset);
    request.input("limit", sql.Int, paging.limit);

    request.input(
        "keyword",
        sql.NVarChar(200),
        keyword.trim() ? `%${keyword.trim()}%` : null
    );

    request.input("type", sql.VarChar(20), type || null);
    request.input("status", sql.VarChar(20), status || null);

    // Hiện schema phương tiện không có cột căn hộ trực tiếp.
    // Giữ tham số để Controller có thể truyền bộ lọc khi bổ sung quan hệ.
    request.input(
        "apartment",
        sql.NVarChar(100),
        apartment.trim() ? `%${apartment.trim()}%` : null
    );

    const result = await request.query(`
        SELECT
            dk.MaDangKyGuiXe,
            dk.MaPhuongTien,
            dk.MaChoDo,
            dk.MaBangGia,
            dk.NgayBatDau,
            dk.NgayKetThuc,
            dk.DonGiaThang,
            dk.TrangThai AS TrangThaiDangKy,

            pt.BienSo,
            pt.LoaiPhuongTien,
            pt.NhanHieu,
            pt.MauSac,

            cd.MaSoCho,
            cd.MaKhuVuc,

            kv.TenKhuVuc,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.HoTen
                ELSE ct.TenCongTy
            END AS TenChuSoHuu,

            CASE
                WHEN pt.MaCuDan IS NOT NULL
                    THEN cdn.SDT
                ELSE ct.SDT
            END AS SDT,

            COUNT(*) OVER() AS TotalRecords

        FROM DangKyGuiXe dk

        INNER JOIN PhuongTien pt
            ON pt.MaPhuongTien = dk.MaPhuongTien

        INNER JOIN ChoDoXe cd
            ON cd.MaChoDo = dk.MaChoDo

        INNER JOIN KhuVucGuiXe kv
            ON kv.MaKhuVuc = cd.MaKhuVuc

        LEFT JOIN CuDan cdn
            ON cdn.MaCuDan = pt.MaCuDan

        LEFT JOIN CongTy ct
            ON ct.MaCongTy = pt.MaCongTy

        WHERE
            (
                @status IS NULL
                AND dk.TrangThai = 'DANG_GUI'
                AND dk.NgayKetThuc IS NULL
            )
            OR
            (
                @status IS NOT NULL
                AND dk.TrangThai = @status
            )

            AND (
                @keyword IS NULL
                OR pt.BienSo LIKE @keyword
                OR cd.MaSoCho LIKE @keyword
                OR cdn.HoTen LIKE @keyword
                OR ct.TenCongTy LIKE @keyword
            )

            AND (
                @type IS NULL
                OR pt.LoaiPhuongTien = @type
            )

        ORDER BY
            dk.NgayBatDau DESC,
            dk.MaDangKyGuiXe DESC

        OFFSET @offset ROWS
        FETCH NEXT @limit ROWS ONLY;
    `);

    return getPagination(
        result.recordset,
        paging.page,
        paging.limit
    );
};

// =====================================================
// 8. DUYỆT ĐĂNG KÝ GỬI XE
// =====================================================

export const approveVehicleRequest = async ({
    id,
    maChoDo,
    maTaiKhoanNguoiGui
}) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        // -------------------------------------------------
        // Lấy thông tin đăng ký và khóa bản ghi
        // -------------------------------------------------

        const detailRequest = new sql.Request(transaction);

        detailRequest.input("id", sql.Int, id);

        const detailResult = await detailRequest.query(`
            SELECT
                dk.MaDangKyGuiXe,
                dk.MaPhuongTien,
                dk.MaBangGia,
                dk.DonGiaThang,
                dk.TrangThai,

                pt.LoaiPhuongTien,
                pt.MaCuDan,
                pt.MaCongTy,
                pt.TrangThai AS TrangThaiPhuongTien,

                cdn.TrangThai AS TrangThaiCuDan,
                ct.TrangThai AS TrangThaiCongTy

            FROM DangKyGuiXe dk WITH (UPDLOCK, HOLDLOCK)

            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dk.MaPhuongTien

            LEFT JOIN CuDan cdn
                ON cdn.MaCuDan = pt.MaCuDan

            LEFT JOIN CongTy ct
                ON ct.MaCongTy = pt.MaCongTy

            WHERE dk.MaDangKyGuiXe = @id;
        `);

        const registration = detailResult.recordset[0];

        if (!registration) {
            throw new Error("Không tìm thấy đăng ký gửi xe.");
        }

        if (registration.TrangThai !== "CHO_DUYET") {
            throw new Error("Đăng ký này không còn ở trạng thái chờ duyệt.");
        }

        if (registration.TrangThaiPhuongTien !== "HOAT_DONG") {
            throw new Error("Phương tiện hiện không hoạt động.");
        }

        // Cư dân chỉ cần còn hoạt động, không bắt buộc có hợp đồng thuê.
        if (
            registration.MaCuDan !== null &&
            registration.TrangThaiCuDan !== "HOAT_DONG"
        ) {
            throw new Error("Cư dân sở hữu phương tiện không còn hoạt động.");
        }

        if (
            registration.MaCongTy !== null &&
            registration.TrangThaiCongTy !== "HOAT_DONG"
        ) {
            throw new Error("Công ty sở hữu phương tiện không còn hoạt động.");
        }

        // -------------------------------------------------
        // Kiểm tra chỗ đỗ được chọn
        // -------------------------------------------------

        const slotRequest = new sql.Request(transaction);

        slotRequest.input("maChoDo", sql.Int, maChoDo);

        const slotResult = await slotRequest.query(`
            SELECT
                cd.MaChoDo,
                cd.MaKhuVuc,
                cd.MaSoCho,
                cd.LoaiPhuongTien,
                cd.TrangThai AS TrangThaiCho,

                kv.TrangThai AS TrangThaiKhuVuc

            FROM ChoDoXe cd WITH (UPDLOCK, HOLDLOCK)

            INNER JOIN KhuVucGuiXe kv WITH (UPDLOCK, HOLDLOCK)
                ON kv.MaKhuVuc = cd.MaKhuVuc

            WHERE cd.MaChoDo = @maChoDo;
        `);

        const slot = slotResult.recordset[0];

        if (!slot) {
            throw new Error("Không tìm thấy chỗ đỗ xe.");
        }

        if (
            slot.TrangThaiCho !== "HOAT_DONG" ||
            slot.TrangThaiKhuVuc !== "HOAT_DONG"
        ) {
            throw new Error("Khu vực hoặc chỗ đỗ hiện không hoạt động.");
        }

        if (slot.LoaiPhuongTien !== registration.LoaiPhuongTien) {
            throw new Error("Loại chỗ đỗ không phù hợp với phương tiện.");
        }

        // -------------------------------------------------
        // Kiểm tra chỗ đã được sử dụng chưa
        // -------------------------------------------------

        const occupiedRequest = new sql.Request(transaction);

        occupiedRequest.input("maChoDo", sql.Int, maChoDo);
        occupiedRequest.input("id", sql.Int, id);

        const occupiedResult = await occupiedRequest.query(`
            SELECT TOP 1
                MaDangKyGuiXe
            FROM DangKyGuiXe WITH (UPDLOCK, HOLDLOCK)
            WHERE MaChoDo = @maChoDo
              AND MaDangKyGuiXe <> @id
              AND TrangThai = 'DANG_GUI'
              AND NgayKetThuc IS NULL;
        `);

        if (occupiedResult.recordset.length > 0) {
            throw new Error("Chỗ đỗ này đã có phương tiện sử dụng.");
        }

        // -------------------------------------------------
        // Kiểm tra bảng giá được tham chiếu
        // -------------------------------------------------

        const priceRequest = new sql.Request(transaction);

        priceRequest.input(
            "maBangGia",
            sql.Int,
            registration.MaBangGia
        );

        const priceResult = await priceRequest.query(`
            SELECT
                MaBangGia,
                DonGia
            FROM BangGiaDichVu
            WHERE MaBangGia = @maBangGia;
        `);

        if (!priceResult.recordset[0]) {
            throw new Error("Không tìm thấy bảng giá của đăng ký gửi xe.");
        }

        // -------------------------------------------------
        // Lấy tài khoản nhận thông báo
        // -------------------------------------------------

        const accountId = await getRecipientAccount(transaction, id);

        if (!accountId) {
            throw new Error("Không tìm thấy tài khoản nhận thông báo.");
        }

        // -------------------------------------------------
        // Cập nhật đăng ký
        // Không cập nhật DonGiaThang vì đây là giá đã chụp
        // tại thời điểm đăng ký.
        // -------------------------------------------------

        const updateRequest = new sql.Request(transaction);

        updateRequest.input("id", sql.Int, id);
        updateRequest.input("maChoDo", sql.Int, maChoDo);

        await updateRequest.query(`
            UPDATE DangKyGuiXe
            SET
                MaChoDo = @maChoDo,
                NgayBatDau = CONVERT(DATE, GETDATE()),
                NgayKetThuc = NULL,
                TrangThai = 'DANG_GUI'
            WHERE MaDangKyGuiXe = @id
              AND TrangThai = 'CHO_DUYET';
        `);

        // -------------------------------------------------
        // Gửi thông báo
        // -------------------------------------------------

        await createNotification(transaction, {
            maTaiKhoanNguoiGui,
            maTaiKhoanNguoiNhan: accountId,
            tieuDe: "Đăng ký gửi xe đã được duyệt",
            noiDung: `Đăng ký gửi xe của bạn đã được duyệt. Vị trí: ${slot.MaSoCho}.`
        });

        await transaction.commit();

        return {
            success: true,
            message: "Duyệt đăng ký gửi xe thành công."
        };

    } catch (error) {
        try {
            await transaction.rollback();
        } catch {}

        if (error.number === 2601 || error.number === 2627) {
            throw new Error(
                "Phương tiện hoặc chỗ đỗ đã được đăng ký bởi yêu cầu khác."
            );
        }

        throw error;
    }
};

// =====================================================
// 9. TỪ CHỐI ĐĂNG KÝ GỬI XE
// =====================================================

export const rejectVehicleRequest = async ({
    id,
    reason,
    maTaiKhoanNguoiGui
}) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        const request = new sql.Request(transaction);

        request.input("id", sql.Int, id);

        const result = await request.query(`
            SELECT
                MaDangKyGuiXe,
                TrangThai
            FROM DangKyGuiXe WITH (UPDLOCK, HOLDLOCK)
            WHERE MaDangKyGuiXe = @id;
        `);

        const registration = result.recordset[0];

        if (!registration) {
            throw new Error("Không tìm thấy đăng ký gửi xe.");
        }

        if (registration.TrangThai !== "CHO_DUYET") {
            throw new Error("Chỉ được từ chối đăng ký đang chờ duyệt.");
        }

        const accountId = await getRecipientAccount(transaction, id);

        if (!accountId) {
            throw new Error("Không tìm thấy tài khoản nhận thông báo.");
        }

        const updateRequest = new sql.Request(transaction);

        updateRequest.input("id", sql.Int, id);
        updateRequest.input(
            "reason",
            sql.NVarChar(500),
            reason?.trim() || null
        );

        await updateRequest.query(`
            UPDATE DangKyGuiXe
            SET
                TrangThai = 'TU_CHOI',
                GhiChu = CASE
                    WHEN @reason IS NULL THEN GhiChu
                    ELSE @reason
                END
            WHERE MaDangKyGuiXe = @id
              AND TrangThai = 'CHO_DUYET';
        `);

        await createNotification(transaction, {
            maTaiKhoanNguoiGui,
            maTaiKhoanNguoiNhan: accountId,
            tieuDe: "Đăng ký gửi xe bị từ chối",
            noiDung: reason?.trim()
                ? `Đăng ký gửi xe của bạn đã bị từ chối. Lý do: ${reason.trim()}`
                : "Đăng ký gửi xe của bạn đã bị từ chối."
        });

        await transaction.commit();

        return {
            success: true,
            message: "Đã từ chối đăng ký gửi xe."
        };

    } catch (error) {
        try {
            await transaction.rollback();
        } catch {}

        throw error;
    }
};

// =====================================================
// 10. THU HỒI ĐĂNG KÝ GỬI XE
// =====================================================

export const revokeVehicleRegistration = async ({
    id,
    reason,
    maTaiKhoanNguoiGui
}) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        const request = new sql.Request(transaction);

        request.input("id", sql.Int, id);

        const result = await request.query(`
            SELECT
                dk.MaDangKyGuiXe,
                dk.TrangThai,
                dk.NgayKetThuc,

                pt.BienSo,
                cd.MaSoCho

            FROM DangKyGuiXe dk WITH (UPDLOCK, HOLDLOCK)

            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dk.MaPhuongTien

            INNER JOIN ChoDoXe cd
                ON cd.MaChoDo = dk.MaChoDo

            WHERE dk.MaDangKyGuiXe = @id;
        `);

        const registration = result.recordset[0];

        if (!registration) {
            throw new Error("Không tìm thấy đăng ký gửi xe.");
        }

        if (
            registration.TrangThai !== "DANG_GUI" ||
            registration.NgayKetThuc !== null
        ) {
            throw new Error("Phương tiện này không còn đang gửi xe.");
        }

        const accountId = await getRecipientAccount(transaction, id);

        if (!accountId) {
            throw new Error("Không tìm thấy tài khoản nhận thông báo.");
        }

        const updateRequest = new sql.Request(transaction);

        updateRequest.input("id", sql.Int, id);
        updateRequest.input(
            "reason",
            sql.NVarChar(500),
            reason?.trim() || null
        );

        await updateRequest.query(`
            UPDATE DangKyGuiXe
            SET
                TrangThai = 'DA_KET_THUC',
                NgayKetThuc = CONVERT(DATE, GETDATE()),

                GhiChu = CASE
                    WHEN @reason IS NULL THEN GhiChu
                    ELSE CONCAT(
                        COALESCE(GhiChu + N' | ', N''),
                        N'Thu hồi: ',
                        @reason
                    )
                END

            WHERE MaDangKyGuiXe = @id
              AND TrangThai = 'DANG_GUI'
              AND NgayKetThuc IS NULL;
        `);

        await createNotification(transaction, {
            maTaiKhoanNguoiGui,
            maTaiKhoanNguoiNhan: accountId,
            tieuDe: "Thông báo kết thúc gửi xe",
            noiDung: reason?.trim()
                ? `Phương tiện ${registration.BienSo} tại vị trí ${registration.MaSoCho} đã bị thu hồi quyền gửi xe. Lý do: ${reason.trim()}`
                : `Phương tiện ${registration.BienSo} tại vị trí ${registration.MaSoCho} đã kết thúc đăng ký gửi xe.`
        });

        await transaction.commit();

        return {
            success: true,
            bienSo: registration.BienSo,
            message: "Đã thu hồi đăng ký gửi xe."
        };

    } catch (error) {
        try {
            await transaction.rollback();
        } catch {}

        throw error;
    }
};

// =====================================================
// 11. DANH SÁCH KHU VỰC GỬI XE
// =====================================================

export const getAllParkingAreas = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            kv.MaKhuVuc,
            kv.TenKhuVuc,
            kv.ViTri,
            kv.MoTa,
            kv.TrangThai,

            COUNT(cd.MaChoDo) AS TongCho,

            SUM(
                CASE
                    WHEN cd.MaChoDo IS NOT NULL
                     AND cd.TrangThai = 'HOAT_DONG'
                     AND kv.TrangThai = 'HOAT_DONG'
                     AND NOT EXISTS (
                         SELECT 1
                         FROM DangKyGuiXe dk
                         WHERE dk.MaChoDo = cd.MaChoDo
                           AND dk.TrangThai = 'DANG_GUI'
                           AND dk.NgayKetThuc IS NULL
                     )
                    THEN 1
                    ELSE 0
                END
            ) AS ChoTrong,

            SUM(
                CASE
                    WHEN cd.MaChoDo IS NOT NULL
                     AND cd.TrangThai = 'HOAT_DONG'
                     AND kv.TrangThai = 'HOAT_DONG'
                     AND EXISTS (
                         SELECT 1
                         FROM DangKyGuiXe dk
                         WHERE dk.MaChoDo = cd.MaChoDo
                           AND dk.TrangThai = 'DANG_GUI'
                           AND dk.NgayKetThuc IS NULL
                     )
                    THEN 1
                    ELSE 0
                END
            ) AS ChoDangSuDung,

            SUM(
                CASE
                    WHEN cd.TrangThai = 'BAO_TRI'
                    THEN 1
                    ELSE 0
                END
            ) AS ChoBaoTri

        FROM KhuVucGuiXe kv

        LEFT JOIN ChoDoXe cd
            ON cd.MaKhuVuc = kv.MaKhuVuc

        GROUP BY
            kv.MaKhuVuc,
            kv.TenKhuVuc,
            kv.ViTri,
            kv.MoTa,
            kv.TrangThai

        ORDER BY kv.MaKhuVuc;
    `);

    return result.recordset;
};