
import { sql, connectDB } from "../config/database.js";

// =========================================================
// 1. ĐỊNH DẠNG THỜI GIAN
// =========================================================

function formatRelativeTime(date) {
    if (!date) return "";

    const time = new Date(date);

    if (Number.isNaN(time.getTime())) return "";

    const now = new Date();
    const diff = Math.max(0, now.getTime() - time.getTime());

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return "Vừa xong";
    if (minutes < 60) return `${minutes} phút trước`;
    if (hours < 24) return `${hours} giờ trước`;
    if (days < 30) return `${days} ngày trước`;

    return time.toLocaleDateString("vi-VN");
}


// =========================================================
// 2. CHUẨN HÓA PHÂN TRANG
// =========================================================

function normalizePagination(limit, offset) {
    const safeLimit = Math.max(
        1,
        Math.min(Number.parseInt(limit, 10) || 5, 100)
    );

    const safeOffset = Math.max(
        0,
        Number.parseInt(offset, 10) || 0
    );

    return {
        safeLimit,
        safeOffset
    };
}


// =========================================================
// 3. DANH SÁCH CÔNG VIỆC CẦN XỬ LÝ
// =========================================================

export const getPendingTasks = async (limit = 5, offset = 0) => {
    const db = await connectDB();

    const { safeLimit, safeOffset } = normalizePagination(
        limit,
        offset
    );

    const result = await db.request()
        .input("limit", sql.Int, safeLimit)
        .input("offset", sql.Int, safeOffset)
        .query(`
            SELECT
                title,
                subtitle,
                icon,
                [count],
                createdAt
            FROM (

                -- =====================================
                -- 1. YÊU CẦU SỬA CHỮA CHƯA HOÀN THÀNH
                -- =====================================

                SELECT
                    CONCAT(
                        N'Yêu cầu sửa chữa: ',
                        yc.TieuDe
                    ) AS title,

                    CONCAT(
                        N'Mặt bằng ',
                        mb.MaSo,
                        N' • ',
                        COALESCE(cd.HoTen, ct.TenCongTy)
                    ) AS subtitle,

                    CAST('wrench' AS VARCHAR(30)) AS icon,

                    CAST(
                        CASE yc.MucDoUuTien
                            WHEN 'KHAN_CAP' THEN N'Khẩn cấp'
                            WHEN 'CAO' THEN N'Ưu tiên cao'
                            WHEN 'BINH_THUONG' THEN N'Bình thường'
                            ELSE N'Ưu tiên thấp'
                        END AS NVARCHAR(30)
                    ) AS [count],

                    yc.NgayGui AS createdAt,

                    CASE yc.MucDoUuTien
                        WHEN 'KHAN_CAP' THEN 1
                        WHEN 'CAO' THEN 2
                        WHEN 'BINH_THUONG' THEN 3
                        ELSE 4
                    END AS priority

                FROM YeuCauSuaChua yc

                INNER JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang

                LEFT JOIN CuDan cd
                    ON yc.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON yc.MaCongTy = ct.MaCongTy

                WHERE yc.TrangThai IN (
                    'CHO_TIEP_NHAN',
                    'DA_TIEP_NHAN',
                    'DANG_XU_LY'
                )


                UNION ALL


                -- =====================================
                -- 2. ĐĂNG KÝ DỊCH VỤ CHỜ DUYỆT
                -- =====================================

                SELECT
                    CONCAT(
                        N'Duyệt đăng ký: ',
                        dv.TenDichVu
                    ) AS title,

                    CONCAT(
                        N'Người đăng ký: ',
                        COALESCE(cd.HoTen, ct.TenCongTy)
                    ) AS subtitle,

                    CAST('clipboard-list' AS VARCHAR(30)) AS icon,

                    CAST(N'Chờ duyệt' AS NVARCHAR(30)) AS [count],

                    dk.NgayDangKy AS createdAt,

                    2 AS priority

                FROM DangKyDichVu dk

                INNER JOIN DichVu dv
                    ON dk.MaDichVu = dv.MaDichVu

                LEFT JOIN CuDan cd
                    ON dk.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON dk.MaCongTy = ct.MaCongTy

                WHERE dk.TrangThai = 'CHO_DUYET'


                UNION ALL


                -- =====================================
                -- 3. HÓA ĐƠN CHƯA THANH TOÁN
                -- =====================================

                SELECT
                    CONCAT(
                        N'Hóa đơn cần thanh toán: ',
                        mb.MaSo
                    ) AS title,

                    CONCAT(
                        N'Người thuê: ',
                        COALESCE(cd.HoTen, ct.TenCongTy),
                        N' • ',
                        CONVERT(
                            NVARCHAR(30),
                            CONVERT(MONEY, hd.TongTien),
                            1
                        ),
                        N' VNĐ'
                    ) AS subtitle,

                    CAST('receipt' AS VARCHAR(30)) AS icon,

                    CAST(
                        CASE
                            WHEN hd.TrangThai = 'QUA_HAN'
                                OR (
                                    hd.HanThanhToan < GETDATE()
                                    AND hd.TrangThai IN (
                                        'CHUA_THANH_TOAN',
                                        'THANH_TOAN_MOT_PHAN'
                                    )
                                )
                            THEN N'Quá hạn'

                            WHEN hd.TrangThai = 'THANH_TOAN_MOT_PHAN'
                            THEN N'Thanh toán một phần'

                            ELSE N'Chưa thanh toán'
                        END AS NVARCHAR(30)
                    ) AS [count],

                    hd.NgayLap AS createdAt,

                    CASE
                        WHEN hd.TrangThai = 'QUA_HAN'
                            OR (
                                hd.HanThanhToan < GETDATE()
                                AND hd.TrangThai IN (
                                    'CHUA_THANH_TOAN',
                                    'THANH_TOAN_MOT_PHAN'
                                )
                            )
                        THEN 1
                        ELSE 3
                    END AS priority

                FROM (
                    SELECT
                        *,
                        ROW_NUMBER() OVER (
                            PARTITION BY
                                MaHopDong,
                                NgayLap,
                                TongTien,
                                HanThanhToan,
                                TrangThai
                            ORDER BY MaHoaDon ASC
                        ) AS rn
                    FROM HoaDon
                ) hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                INNER JOIN MatBang mb
                    ON h.MaMatBang = mb.MaMatBang

                LEFT JOIN CuDan cd
                    ON h.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON h.MaCongTy = ct.MaCongTy

                WHERE hd.rn = 1
                  AND hd.TrangThai IN (
                      'CHUA_THANH_TOAN',
                      'THANH_TOAN_MOT_PHAN',
                      'QUA_HAN'
                  )

            ) AS tasks

            ORDER BY
                priority ASC,
                createdAt DESC

            OFFSET @offset ROWS
            FETCH NEXT @limit ROWS ONLY;
        `);

    return result.recordset.map(item => ({
        title: item.title,
        subtitle: item.subtitle,
        icon: item.icon,
        count: item.count,
        time: formatRelativeTime(item.createdAt)
    }));
};


// =========================================================
// 4. HOẠT ĐỘNG GẦN ĐÂY
// =========================================================

export const getRecentActivities = async (limit = 5, offset = 0) => {
    const db = await connectDB();

    const { safeLimit, safeOffset } = normalizePagination(
        limit,
        offset
    );

    const result = await db.request()
        .input("limit", sql.Int, safeLimit)
        .input("offset", sql.Int, safeOffset)
        .query(`
            SELECT
                title,
                subtitle,
                icon,
                createdAt

            FROM (

                -- =====================================
                -- 1. YÊU CẦU SỬA CHỮA
                -- =====================================

                SELECT
                    CONCAT(
                        N'Gửi yêu cầu sửa chữa: ',
                        yc.TieuDe
                    ) AS title,

                    CONCAT(
                        N'Mặt bằng ',
                        mb.MaSo,
                        N' • ',
                        COALESCE(cd.HoTen, ct.TenCongTy)
                    ) AS subtitle,

                    CAST('wrench' AS VARCHAR(30)) AS icon,

                    yc.NgayGui AS createdAt

                FROM YeuCauSuaChua yc

                INNER JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang

                LEFT JOIN CuDan cd
                    ON yc.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON yc.MaCongTy = ct.MaCongTy


                UNION ALL


                -- =====================================
                -- 2. ĐĂNG KÝ DỊCH VỤ
                -- =====================================

                SELECT
                    CONCAT(
                        N'Đăng ký dịch vụ: ',
                        dv.TenDichVu
                    ) AS title,

                    CONCAT(
                        N'Người đăng ký: ',
                        COALESCE(cd.HoTen, ct.TenCongTy),
                        N' • ',
                        dk.TrangThai
                    ) AS subtitle,

                    CAST('clipboard-list' AS VARCHAR(30)) AS icon,

                    dk.NgayDangKy AS createdAt

                FROM DangKyDichVu dk

                INNER JOIN DichVu dv
                    ON dk.MaDichVu = dv.MaDichVu

                LEFT JOIN CuDan cd
                    ON dk.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON dk.MaCongTy = ct.MaCongTy


                UNION ALL


                -- =====================================
                -- 3. THANH TOÁN HÓA ĐƠN
                -- =====================================

                SELECT
                    N'Thanh toán hóa đơn' AS title,

                    CONCAT(
                        N'Người thuê: ',
                        COALESCE(cd.HoTen, ct.TenCongTy),
                        N' • ',
                        CONVERT(
                            NVARCHAR(30),
                            CONVERT(MONEY, tt.SoTien),
                            1
                        ),
                        N' VNĐ'
                    ) AS subtitle,

                    CAST('credit-card' AS VARCHAR(30)) AS icon,

                    tt.NgayThanhToan AS createdAt

                FROM ThanhToan tt

                INNER JOIN HoaDon hd
                    ON tt.MaHoaDon = hd.MaHoaDon

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                LEFT JOIN CuDan cd
                    ON h.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON h.MaCongTy = ct.MaCongTy

                WHERE tt.TrangThai = 'THANH_CONG'


                UNION ALL


                -- =====================================
                -- 4. KÝ HỢP ĐỒNG
                -- =====================================

                SELECT
                    CONCAT(
                        N'Ký hợp đồng: ',
                        mb.MaSo
                    ) AS title,

                    CONCAT(
                        N'Người thuê: ',
                        COALESCE(cd.HoTen, ct.TenCongTy)
                    ) AS subtitle,

                    CAST('file-signature' AS VARCHAR(30)) AS icon,

                    CAST(h.NgayKy AS DATETIME) AS createdAt

                FROM HopDong h

                INNER JOIN MatBang mb
                    ON h.MaMatBang = mb.MaMatBang

                LEFT JOIN CuDan cd
                    ON h.MaCuDan = cd.MaCuDan

                LEFT JOIN CongTy ct
                    ON h.MaCongTy = ct.MaCongTy

                WHERE h.NgayKy IS NOT NULL


                UNION ALL


                -- =====================================
                -- 5. ĐĂNG THÔNG BÁO
                -- =====================================

                SELECT
                    CONCAT(
                        N'Đăng thông báo: ',
                        tb.TieuDe
                    ) AS title,

                    CONCAT(
                        N'Loại thông báo: ',
                        tb.LoaiThongBao
                    ) AS subtitle,

                    CAST('megaphone' AS VARCHAR(30)) AS icon,

                    tb.NgayDang AS createdAt

                FROM ThongBao tb

                WHERE tb.TrangThai = 'HOAT_DONG'

            ) AS activities

            WHERE createdAt IS NOT NULL

            ORDER BY createdAt DESC

            OFFSET @offset ROWS
            FETCH NEXT @limit ROWS ONLY;
        `);

    return result.recordset.map(item => ({
        title: item.title,
        subtitle: item.subtitle,
        icon: item.icon,
        time: formatRelativeTime(item.createdAt)
    }));
};
