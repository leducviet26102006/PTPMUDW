import { Router } from "express";
import sql from "mssql";
import { connectDB } from "../../config/database.js";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();


// =====================================================
// 1. CẤU HÌNH TRẠNG THÁI
// =====================================================

const WORK_STATUS = {
    ASSIGNED: "DA_PHAN_CONG",
    REJECTED: "HUY",
    PROCESSING: "DANG_XU_LY",
    COMPLETED: "HOAN_THANH"
};

const REQUEST_STATUS = {
    WAITING: "CHO_TIEP_NHAN",
    ACCEPTED: "DA_TIEP_NHAN",
    PROCESSING: "DANG_XU_LY",
    COMPLETED: "HOAN_THANH",
    REJECTED: "TU_CHOI"
};

const PRIORITY_STATUS = [
    "THAP",
    "BINH_THUONG",
    "CAO",
    "KHAN_CAP"
];

const ACTIVE_WORK_STATUSES = [
    WORK_STATUS.ASSIGNED,
    WORK_STATUS.PROCESSING
];

const TERMINAL_REQUEST_STATUSES = [
    REQUEST_STATUS.COMPLETED,
    REQUEST_STATUS.REJECTED
];


// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

// Chuẩn hóa trạng thái
function normalizeStatus(value) {
    return String(value ?? "")
        .trim()
        .toUpperCase();
}


// Lấy mã kỹ thuật viên từ JWT
function getTechnicianId(req) {
    const value =
        req.user?.maKyThuat ??
        req.user?.MaKyThuat;

    const maKyThuat = Number(value);

    if (!Number.isInteger(maKyThuat) || maKyThuat <= 0) {
        return null;
    }

    return maKyThuat;
}


// Lấy mã tài khoản từ JWT
function getAccountId(req) {
    const value =
        req.user?.id ??
        req.user?.MaTaiKhoan ??
        req.user?.maTaiKhoan;

    const maTaiKhoan = Number(value);

    if (!Number.isInteger(maTaiKhoan) || maTaiKhoan <= 0) {
        return null;
    }

    return maTaiKhoan;
}


// Kiểm tra ngày
function parseDate(value) {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return null;
    }

    const dateString = String(value);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return undefined;
    }

    const date = new Date(
        `${dateString}T00:00:00.000Z`
    );

    if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== dateString
    ) {
        return undefined;
    }

    return dateString;
}


// Rollback transaction an toàn
async function rollbackTransaction(transaction, started) {
    if (!transaction || !started) {
        return;
    }

    try {
        await transaction.rollback();
    } catch (error) {
        console.error("Lỗi rollback transaction:", error);
    }
}


// =====================================================
// 3. LƯU THÔNG BÁO ADMIN TRONG DATABASE
// =====================================================

async function createAdminNotification(
    transaction,
    req,
    {
        title,
        message,
        type,
        maYeuCau,
        maPhanCong,
        maKyThuat,
        trangThaiPhanCong,
        trangThaiYeuCau,
        extraData = {}
    }
) {
    const maTaiKhoanNguoiGui = getAccountId(req);

    // 3.1. Lấy danh sách tài khoản Admin đang hoạt động
    const adminResult = await new sql.Request(transaction)
        .query(`
            SELECT MaTaiKhoan

            FROM TaiKhoan

            WHERE MaVaiTro = 4
              AND TrangThai = 1
        `);

    // 3.2. Tạo thông báo
    const notificationResult = await new sql.Request(transaction)
        .input(
            "maTaiKhoanNguoiGui",
            sql.Int,
            maTaiKhoanNguoiGui
        )
        .input(
            "tieuDe",
            sql.NVarChar(200),
            title
        )
        .input(
            "noiDung",
            sql.NVarChar(sql.MAX),
            message
        )
        .input(
            "loaiThongBao",
            sql.VarChar(30),
            type
        )
        .query(`
            INSERT INTO ThongBao (
                MaTaiKhoanNguoiGui,
                TieuDe,
                NoiDung,
                LoaiThongBao
            )

            OUTPUT
                INSERTED.MaThongBao,
                INSERTED.NgayDang

            VALUES (
                @maTaiKhoanNguoiGui,
                @tieuDe,
                @noiDung,
                @loaiThongBao
            )
        `);

    const notification = notificationResult.recordset[0];

    if (!notification) {
        throw new Error("Không thể tạo thông báo trong database.");
    }

    const maThongBao = notification.MaThongBao;

    // 3.3. Gắn thông báo cho từng tài khoản Admin
    for (const admin of adminResult.recordset) {
        await new sql.Request(transaction)
            .input(
                "maThongBao",
                sql.Int,
                maThongBao
            )
            .input(
                "maTaiKhoan",
                sql.Int,
                admin.MaTaiKhoan
            )
            .query(`
                INSERT INTO NguoiNhanThongBao (
                    MaThongBao,
                    MaTaiKhoan
                )

                VALUES (
                    @maThongBao,
                    @maTaiKhoan
                )
            `);
    }

    // 3.4. Chuẩn bị dữ liệu gửi realtime
    return {
        MaThongBao: maThongBao,

        MaTaiKhoanNguoiGui: maTaiKhoanNguoiGui,

        TieuDe: title,

        NoiDung: message,

        LoaiThongBao: type,

        MaDoiTuong: maYeuCau,

        MaYeuCau: maYeuCau,

        MaPhanCong: maPhanCong,

        MaKyThuat: maKyThuat,

        TrangThaiPhanCong: trangThaiPhanCong,

        TrangThaiYeuCau: trangThaiYeuCau,

        DaDoc: false,

        NgayDang: notification.NgayDang,

        NgayTao: notification.NgayDang,

        ...extraData
    };
}


// =====================================================
// 4. PHÁT THÔNG BÁO REALTIME ĐẾN ADMIN
// =====================================================

function emitAdminNotification(notification) {
    if (!notification) {
        return;
    }

    try {
        emitToAdmins("notification:new", notification);

        console.log(
            `Đã gửi thông báo ${notification.LoaiThongBao} đến Admin.`
        );

    } catch (error) {
        // Socket lỗi không làm ảnh hưởng dữ liệu SQL đã commit.
        console.error(
            "Lỗi phát thông báo realtime đến Admin:",
            error
        );
    }
}


// =====================================================
// 5. SQL DÙNG CHUNG
// LẤY THÔNG TIN CÔNG VIỆC VÀ YÊU CẦU SỬA CHỮA
// =====================================================

const WORK_SELECT = `
    SELECT
        pc.MaPhanCong,
        pc.MaYeuCau,
        pc.MaKyThuat,
        pc.NgayPhanCong,
        pc.NgayHoanThanh,
        pc.TrangThai AS TrangThaiPhanCong,
        pc.GhiChu AS GhiChuPhanCong,

        yc.TieuDe,
        yc.MoTa,
        yc.LoaiSuCo,
        yc.MucDoUuTien,
        yc.DiemUuTienAI,
        yc.NgayGui,
        yc.TrangThai AS TrangThaiYeuCau,
        yc.NgayHoanThanh AS NgayHoanThanhYeuCau,
        yc.KetQuaXuLy,
        yc.LyDoTuChoi,

        mb.MaMatBang,
        mb.MaSo AS MaSoMatBang,
        mb.LoaiMatBang,
        mb.ViTri,

        tg.SoTang,

        tn.MaToaNha,
        tn.TenToaNha,
        tn.DiaChi AS DiaChiToaNha,

        cd.MaCuDan,
        cd.HoTen AS HoTenCuDan,
        cd.SDT AS SDTCuDan,
        cd.Email AS EmailCuDan,

        ct.MaCongTy,
        ct.TenCongTy,
        ct.NguoiDaiDien,
        ct.SDT AS SDTCongTy,

        CASE
            WHEN yc.MaCuDan IS NOT NULL THEN cd.HoTen
            WHEN yc.MaCongTy IS NOT NULL THEN ct.TenCongTy
            ELSE N'Không xác định'
        END AS NguoiYeuCau

    FROM PhanCongKyThuat pc

    INNER JOIN YeuCauSuaChua yc
        ON yc.MaYeuCau = pc.MaYeuCau

    INNER JOIN MatBang mb
        ON mb.MaMatBang = yc.MaMatBang

    INNER JOIN Tang tg
        ON tg.MaTang = mb.MaTang

    INNER JOIN ToaNha tn
        ON tn.MaToaNha = tg.MaToaNha

    LEFT JOIN CuDan cd
        ON cd.MaCuDan = yc.MaCuDan

    LEFT JOIN CongTy ct
        ON ct.MaCongTy = yc.MaCongTy
`;


// =====================================================
// 6. GET /work-management
// LẤY DANH SÁCH CÔNG VIỆC ĐƯỢC GIAO
// =====================================================

router.get("/work-management", async (req, res) => {
    try {
        const maKyThuat = getTechnicianId(req);

        if (!maKyThuat) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên trong JWT."
            });
        }

        const pool = await connectDB();

        // 6.1. Bộ lọc
        const keyword = String(req.query.keyword || "")
            .trim()
            .slice(0, 200);

        const trangThai = normalizeStatus(
            req.query.trangThai
        );

        const mucDoUuTien = normalizeStatus(
            req.query.mucDoUuTien
        );

        const tuNgay = parseDate(req.query.tuNgay);
        const denNgay = parseDate(req.query.denNgay);

        if (
            tuNgay === undefined ||
            denNgay === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "Ngày lọc không hợp lệ. Định dạng yêu cầu YYYY-MM-DD."
            });
        }

        if (tuNgay && denNgay && tuNgay > denNgay) {
            return res.status(400).json({
                success: false,
                message: "Ngày bắt đầu không được lớn hơn ngày kết thúc."
            });
        }

        if (
            trangThai &&
            !Object.values(WORK_STATUS).includes(trangThai)
        ) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái công việc không hợp lệ."
            });
        }

        if (
            mucDoUuTien &&
            !PRIORITY_STATUS.includes(mucDoUuTien)
        ) {
            return res.status(400).json({
                success: false,
                message: "Mức độ ưu tiên không hợp lệ."
            });
        }

        // 6.2. Phân trang
        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            500,
            Math.max(
                1,
                Number.parseInt(req.query.limit, 10) || 20
            )
        );

        const offset = (page - 1) * limit;

        // 6.3. Điều kiện lọc dùng chung
        const applyFilters = request => {
            request
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("keyword", sql.NVarChar(200), keyword || null)
                .input("trangThai", sql.VarChar(30), trangThai || null)
                .input("mucDoUuTien", sql.VarChar(30), mucDoUuTien || null)
                .input("tuNgay", sql.Date, tuNgay || null)
                .input("denNgay", sql.Date, denNgay || null);

            return request;
        };

        // 6.4. Thống kê công việc
        const statsResult = await pool.request()
            .input("maKyThuat", sql.Int, maKyThuat)
            .query(`
                SELECT
                    COUNT(*) AS TongCongViec,

                    COUNT(
                        CASE
                            WHEN UPPER(LTRIM(RTRIM(TrangThai))) = 'DA_PHAN_CONG'
                            THEN 1
                        END
                    ) AS ChoTiepNhan,

                    COUNT(
                        CASE
                            WHEN UPPER(LTRIM(RTRIM(TrangThai))) = 'DANG_XU_LY'
                            THEN 1
                        END
                    ) AS DangXuLy,

                    COUNT(
                        CASE
                            WHEN UPPER(LTRIM(RTRIM(TrangThai))) = 'HOAN_THANH'
                            THEN 1
                        END
                    ) AS DaHoanThanh,

                    COUNT(
                        CASE
                            WHEN UPPER(LTRIM(RTRIM(TrangThai))) = 'HUY'
                            THEN 1
                        END
                    ) AS DaTuChoi

                FROM PhanCongKyThuat

                WHERE MaKyThuat = @maKyThuat
            `);

        // 6.5. Danh sách công việc
        const listRequest = applyFilters(pool.request());

        listRequest
            .input("offset", sql.Int, offset)
            .input("limit", sql.Int, limit);

        const listResult = await listRequest.query(`
            ${WORK_SELECT}

            WHERE
                pc.MaKyThuat = @maKyThuat

                AND (
                    @trangThai IS NULL
                    OR UPPER(LTRIM(RTRIM(pc.TrangThai))) = @trangThai
                )

                AND (
                    @mucDoUuTien IS NULL
                    OR UPPER(LTRIM(RTRIM(yc.MucDoUuTien))) = @mucDoUuTien
                )

                AND (
                    @tuNgay IS NULL
                    OR pc.NgayPhanCong >= @tuNgay
                )

                AND (
                    @denNgay IS NULL
                    OR pc.NgayPhanCong < DATEADD(DAY, 1, @denNgay)
                )

                AND (
                    @keyword IS NULL
                    OR yc.TieuDe LIKE N'%' + @keyword + N'%'
                    OR yc.MoTa LIKE N'%' + @keyword + N'%'
                    OR yc.LoaiSuCo LIKE N'%' + @keyword + N'%'
                    OR mb.MaSo LIKE '%' + @keyword + '%'
                    OR cd.HoTen LIKE N'%' + @keyword + N'%'
                    OR ct.TenCongTy LIKE N'%' + @keyword + N'%'
                )

            ORDER BY
                CASE yc.MucDoUuTien
                    WHEN 'KHAN_CAP' THEN 1
                    WHEN 'CAO' THEN 2
                    WHEN 'BINH_THUONG' THEN 3
                    WHEN 'THAP' THEN 4
                    ELSE 5
                END,

                pc.NgayPhanCong DESC,
                pc.MaPhanCong DESC

            OFFSET @offset ROWS
            FETCH NEXT @limit ROWS ONLY
        `);

        // 6.6. Đếm tổng bản ghi sau khi lọc
        const countRequest = applyFilters(pool.request());

        const countResult = await countRequest.query(`
            SELECT COUNT(*) AS Total

            FROM PhanCongKyThuat pc

            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau

            INNER JOIN MatBang mb
                ON mb.MaMatBang = yc.MaMatBang

            LEFT JOIN CuDan cd
                ON cd.MaCuDan = yc.MaCuDan

            LEFT JOIN CongTy ct
                ON ct.MaCongTy = yc.MaCongTy

            WHERE
                pc.MaKyThuat = @maKyThuat

                AND (
                    @trangThai IS NULL
                    OR UPPER(LTRIM(RTRIM(pc.TrangThai))) = @trangThai
                )

                AND (
                    @mucDoUuTien IS NULL
                    OR UPPER(LTRIM(RTRIM(yc.MucDoUuTien))) = @mucDoUuTien
                )

                AND (
                    @tuNgay IS NULL
                    OR pc.NgayPhanCong >= @tuNgay
                )

                AND (
                    @denNgay IS NULL
                    OR pc.NgayPhanCong < DATEADD(DAY, 1, @denNgay)
                )

                AND (
                    @keyword IS NULL
                    OR yc.TieuDe LIKE N'%' + @keyword + N'%'
                    OR yc.MoTa LIKE N'%' + @keyword + N'%'
                    OR yc.LoaiSuCo LIKE N'%' + @keyword + N'%'
                    OR mb.MaSo LIKE '%' + @keyword + '%'
                    OR cd.HoTen LIKE N'%' + @keyword + N'%'
                    OR ct.TenCongTy LIKE N'%' + @keyword + N'%'
                )
        `);

        const stats = statsResult.recordset[0];

        const total = Number(
            countResult.recordset[0].Total
        );

        return res.status(200).json({
            success: true,
            message: "Lấy danh sách công việc thành công.",

            data: {
                stats: {
                    total: Number(stats.TongCongViec),
                    pending: Number(stats.ChoTiepNhan),

                    // Không còn trạng thái DA_TIEP_NHAN
                    accepted: 0,

                    inProgress: Number(stats.DangXuLy),
                    completed: Number(stats.DaHoanThanh),
                    rejected: Number(stats.DaTuChoi),
                    cancelled: 0
                },

                workList: listResult.recordset,

                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            }
        });

    } catch (error) {
        console.error("Lỗi GET work-management:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi khi lấy danh sách công việc."
        });
    }
});


// =====================================================
// 7. GET /work-management/:maPhanCong
// CHI TIẾT MỘT CÔNG VIỆC
// =====================================================

router.get("/work-management/:maPhanCong", async (req, res) => {
    try {
        const maKyThuat = getTechnicianId(req);
        const maPhanCong = Number(req.params.maPhanCong);

        if (!maKyThuat) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên."
            });
        }

        if (!Number.isInteger(maPhanCong) || maPhanCong <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã phân công không hợp lệ."
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("maKyThuat", sql.Int, maKyThuat)
            .input("maPhanCong", sql.Int, maPhanCong)
            .query(`
                ${WORK_SELECT}

                WHERE pc.MaPhanCong = @maPhanCong
                  AND pc.MaKyThuat = @maKyThuat
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy công việc hoặc bạn không có quyền xem."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Lấy chi tiết công việc thành công.",
            data: result.recordset[0]
        });

    } catch (error) {
        console.error("Lỗi GET chi tiết công việc:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi khi lấy chi tiết công việc."
        });
    }
});


// =====================================================
// 8. PATCH /work-management/:maPhanCong/accept
// KỸ THUẬT VIÊN NHẬN CÔNG VIỆC
// DA_PHAN_CONG -> DANG_XU_LY
// =====================================================

router.patch(
    "/work-management/:maPhanCong/accept",
    async (req, res) => {
        const maKyThuat = getTechnicianId(req);
        const maPhanCong = Number(req.params.maPhanCong);

        if (!maKyThuat) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên trong JWT."
            });
        }

        if (!Number.isInteger(maPhanCong) || maPhanCong <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã phân công không hợp lệ."
            });
        }

        let transaction;
        let transactionStarted = false;

        try {
            const pool = await connectDB();

            transaction = new sql.Transaction(pool);

            await transaction.begin(
                sql.ISOLATION_LEVEL.SERIALIZABLE
            );

            transactionStarted = true;

            // 8.1. Lấy thông tin phân công
            const currentResult = await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("maPhanCong", sql.Int, maPhanCong)
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        pc.TrangThai AS TrangThaiPhanCong,
                        yc.TrangThai AS TrangThaiYeuCau

                    FROM PhanCongKyThuat pc
                        WITH (UPDLOCK, HOLDLOCK)

                    INNER JOIN YeuCauSuaChua yc
                        ON yc.MaYeuCau = pc.MaYeuCau

                    WHERE pc.MaPhanCong = @maPhanCong
                      AND pc.MaKyThuat = @maKyThuat
                `);

            if (currentResult.recordset.length === 0) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy công việc được giao hoặc bạn không có quyền tiếp nhận."
                });
            }

            const current = currentResult.recordset[0];

            const trangThaiPhanCong = normalizeStatus(
                current.TrangThaiPhanCong
            );

            const trangThaiYeuCau = normalizeStatus(
                current.TrangThaiYeuCau
            );

            // 8.2. Kiểm tra trạng thái phân công
            if (trangThaiPhanCong !== WORK_STATUS.ASSIGNED) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Công việc không còn ở trạng thái chờ tiếp nhận."
                });
            }

            if (TERMINAL_REQUEST_STATUSES.includes(trangThaiYeuCau)) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Yêu cầu sửa chữa đã kết thúc."
                });
            }

            if (
                ![
                    REQUEST_STATUS.WAITING,
                    REQUEST_STATUS.ACCEPTED,
                    REQUEST_STATUS.PROCESSING
                ].includes(trangThaiYeuCau)
            ) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Trạng thái yêu cầu không phù hợp để tiếp nhận."
                });
            }

            // 8.3. Chuyển phân công trực tiếp sang DANG_XU_LY
            const updateWorkResult =
                await new sql.Request(transaction)
                    .input("maPhanCong", sql.Int, maPhanCong)
                    .input("maKyThuat", sql.Int, maKyThuat)
                    .query(`
                        UPDATE PhanCongKyThuat

                        SET TrangThai = 'DANG_XU_LY'

                        OUTPUT INSERTED.MaPhanCong

                        WHERE MaPhanCong = @maPhanCong
                          AND MaKyThuat = @maKyThuat
                          AND UPPER(LTRIM(RTRIM(TrangThai))) = 'DA_PHAN_CONG'
                    `);

            if (updateWorkResult.recordset.length === 0) {
                throw new Error(
                    "Không thể cập nhật trạng thái phân công. Vui lòng tải lại dữ liệu."
                );
            }

            // 8.4. Cập nhật yêu cầu sửa chữa sang DANG_XU_LY
            const updateRequestResult =
                await new sql.Request(transaction)
                    .input("maYeuCau", sql.Int, current.MaYeuCau)
                    .query(`
                        UPDATE YeuCauSuaChua

                        SET TrangThai = 'DANG_XU_LY'

                        OUTPUT INSERTED.MaYeuCau

                        WHERE MaYeuCau = @maYeuCau

                          AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                              'CHO_TIEP_NHAN',
                              'DA_TIEP_NHAN',
                              'DANG_XU_LY'
                          )
                    `);

            if (updateRequestResult.recordset.length === 0) {
                throw new Error(
                    "Không thể cập nhật trạng thái yêu cầu sửa chữa."
                );
            }

            // 8.5. Tạo thông báo trong database
            const notification = await createAdminNotification(
                transaction,
                req,
                {
                    title: "Kỹ thuật viên đã tiếp nhận công việc",

                    message:
                        `Kỹ thuật viên mã ${maKyThuat} đã tiếp nhận và bắt đầu xử lý phân công ${maPhanCong}, thuộc yêu cầu sửa chữa ${current.MaYeuCau}.`,

                    type: "CONG_VIEC_TIEP_NHAN",

                    maYeuCau: current.MaYeuCau,

                    maPhanCong,

                    maKyThuat,

                    trangThaiPhanCong: WORK_STATUS.PROCESSING,

                    trangThaiYeuCau: REQUEST_STATUS.PROCESSING
                }
            );

            // 8.6. Commit transaction
            await transaction.commit();
            transactionStarted = false;

            // 8.7. Phát realtime sau commit
            emitAdminNotification(notification);

            return res.status(200).json({
                success: true,

                message: "Đã tiếp nhận và bắt đầu xử lý công việc.",

                data: {
                    MaPhanCong: maPhanCong,

                    MaYeuCau: current.MaYeuCau,

                    MaKyThuat: maKyThuat,

                    TrangThaiPhanCong: WORK_STATUS.PROCESSING,

                    TrangThaiYeuCau: REQUEST_STATUS.PROCESSING
                }
            });

        } catch (error) {
            await rollbackTransaction(transaction, transactionStarted);

            console.error("Lỗi tiếp nhận công việc:", error);

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Lỗi khi tiếp nhận công việc."
            });
        }
    }
);


// =====================================================
// 9. PATCH /work-management/:maPhanCong/reject
// KỸ THUẬT VIÊN TỪ CHỐI PHÂN CÔNG
// DA_PHAN_CONG -> HUY
// =====================================================

router.patch(
    "/work-management/:maPhanCong/reject",
    async (req, res) => {
        const maKyThuat = getTechnicianId(req);
        const maPhanCong = Number(req.params.maPhanCong);

        const lyDoTuChoi = String(
            req.body?.lyDoTuChoi ??
            req.body?.reason ??
            ""
        ).trim();

        // 9.1. Kiểm tra dữ liệu
        if (!maKyThuat) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên trong JWT."
            });
        }

        if (!Number.isInteger(maPhanCong) || maPhanCong <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã phân công không hợp lệ."
            });
        }

        if (!lyDoTuChoi) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập lý do từ chối."
            });
        }

        if (lyDoTuChoi.length > 500) {
            return res.status(400).json({
                success: false,
                message: "Lý do từ chối không được vượt quá 500 ký tự."
            });
        }

        let transaction;
        let transactionStarted = false;

        try {
            const pool = await connectDB();

            transaction = new sql.Transaction(pool);

            await transaction.begin(
                sql.ISOLATION_LEVEL.SERIALIZABLE
            );

            transactionStarted = true;

            // 9.2. Kiểm tra phân công
            const currentResult = await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("maPhanCong", sql.Int, maPhanCong)
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        pc.TrangThai AS TrangThaiPhanCong,
                        yc.TrangThai AS TrangThaiYeuCau

                    FROM PhanCongKyThuat pc
                        WITH (UPDLOCK, HOLDLOCK)

                    INNER JOIN YeuCauSuaChua yc
                        ON yc.MaYeuCau = pc.MaYeuCau

                    WHERE pc.MaPhanCong = @maPhanCong
                      AND pc.MaKyThuat = @maKyThuat
                `);

            if (currentResult.recordset.length === 0) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy công việc được giao hoặc bạn không có quyền từ chối."
                });
            }

            const current = currentResult.recordset[0];

            const trangThaiPhanCong = normalizeStatus(
                current.TrangThaiPhanCong
            );

            const trangThaiYeuCau = normalizeStatus(
                current.TrangThaiYeuCau
            );

            // 9.3. Kiểm tra trạng thái
            if (trangThaiPhanCong !== WORK_STATUS.ASSIGNED) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Chỉ được từ chối công việc đang chờ tiếp nhận."
                });
            }

            if (TERMINAL_REQUEST_STATUSES.includes(trangThaiYeuCau)) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Yêu cầu sửa chữa đã kết thúc."
                });
            }

            if (
                ![
                    REQUEST_STATUS.WAITING,
                    REQUEST_STATUS.ACCEPTED,
                    REQUEST_STATUS.PROCESSING
                ].includes(trangThaiYeuCau)
            ) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Trạng thái yêu cầu không phù hợp để từ chối."
                });
            }

            // 9.4. Cập nhật phân công thành HUY
            const updateResult = await new sql.Request(transaction)
                .input("maPhanCong", sql.Int, maPhanCong)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("lyDoTuChoi", sql.NVarChar(500), lyDoTuChoi)
                .query(`
                    UPDATE PhanCongKyThuat

                    SET
                        TrangThai = 'HUY',
                        GhiChu = @lyDoTuChoi

                    OUTPUT INSERTED.MaPhanCong

                    WHERE MaPhanCong = @maPhanCong
                      AND MaKyThuat = @maKyThuat
                      AND UPPER(LTRIM(RTRIM(TrangThai))) = 'DA_PHAN_CONG'
                `);

            if (updateResult.recordset.length === 0) {
                throw new Error(
                    "Không thể cập nhật trạng thái từ chối. Vui lòng tải lại dữ liệu."
                );
            }

            // 9.5. Đếm phân công còn hoạt động
            const activeResult = await new sql.Request(transaction)
                .input("maYeuCau", sql.Int, current.MaYeuCau)
                .query(`
                    SELECT COUNT(*) AS SoPhanCongConLai

                    FROM PhanCongKyThuat

                    WHERE MaYeuCau = @maYeuCau

                      AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                          'DA_PHAN_CONG',
                          'DANG_XU_LY'
                      )
                `);

            const soPhanCongConLai = Number(
                activeResult.recordset[0]?.SoPhanCongConLai || 0
            );

            // 9.6. Mở lại yêu cầu nếu không còn người xử lý
            let trangThaiYeuCauMoi = trangThaiYeuCau;

            if (soPhanCongConLai === 0) {
                const requestUpdate = await new sql.Request(transaction)
                    .input("maYeuCau", sql.Int, current.MaYeuCau)
                    .query(`
                        UPDATE YeuCauSuaChua

                        SET TrangThai = 'CHO_TIEP_NHAN'

                        OUTPUT INSERTED.MaYeuCau

                        WHERE MaYeuCau = @maYeuCau

                          AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                              'CHO_TIEP_NHAN',
                              'DA_TIEP_NHAN',
                              'DANG_XU_LY'
                          )
                    `);

                if (requestUpdate.recordset.length > 0) {
                    trangThaiYeuCauMoi = REQUEST_STATUS.WAITING;
                }
            }

            // 9.7. Tạo thông báo trong database
            const notification = await createAdminNotification(
                transaction,
                req,
                {
                    title: "Kỹ thuật viên đã từ chối công việc",

                    message:
                        `Kỹ thuật viên mã ${maKyThuat} đã từ chối phân công ${maPhanCong}, thuộc yêu cầu sửa chữa ${current.MaYeuCau}. Lý do: ${lyDoTuChoi}.`,

                    type: "CONG_VIEC_TU_CHOI",

                    maYeuCau: current.MaYeuCau,

                    maPhanCong,

                    maKyThuat,

                    trangThaiPhanCong: WORK_STATUS.REJECTED,

                    trangThaiYeuCau: trangThaiYeuCauMoi,

                    extraData: {
                        LyDoTuChoi: lyDoTuChoi,

                        SoPhanCongConLai: soPhanCongConLai
                    }
                }
            );

            // 9.8. Commit
            await transaction.commit();
            transactionStarted = false;

            // 9.9. Phát realtime đến Admin
            emitAdminNotification(notification);

            return res.status(200).json({
                success: true,

                message: "Đã từ chối công việc và lưu lý do thành công.",

                data: {
                    MaPhanCong: maPhanCong,

                    MaYeuCau: current.MaYeuCau,

                    MaKyThuat: maKyThuat,

                    TrangThaiPhanCong: WORK_STATUS.REJECTED,

                    TrangThaiYeuCau: trangThaiYeuCauMoi,

                    LyDoTuChoi: lyDoTuChoi,

                    SoPhanCongConLai: soPhanCongConLai
                }
            });

        } catch (error) {
            await rollbackTransaction(transaction, transactionStarted);

            console.error("Lỗi từ chối công việc:", error);

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Lỗi khi từ chối công việc."
            });
        }
    }
);


// =====================================================
// 10. PATCH /work-management/:maPhanCong/status
// BẮT ĐẦU XỬ LÝ HOẶC HOÀN THÀNH CÔNG VIỆC
// =====================================================

router.patch(
    "/work-management/:maPhanCong/status",
    async (req, res) => {
        const maKyThuat = getTechnicianId(req);
        const maPhanCong = Number(req.params.maPhanCong);

        if (!maKyThuat) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin kỹ thuật viên."
            });
        }

        if (!Number.isInteger(maPhanCong) || maPhanCong <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã phân công không hợp lệ."
            });
        }

        const trangThaiMoi = normalizeStatus(
            req.body?.trangThai ??
            req.body?.status
        );

        const ghiChuRaw =
            req.body?.ghiChu ??
            req.body?.note;

        const ketQuaRaw =
            req.body?.ketQuaXuLy ??
            req.body?.result;

        const ghiChu = ghiChuRaw == null
            ? null
            : String(ghiChuRaw).trim();

        const ketQuaXuLy = ketQuaRaw == null
            ? ""
            : String(ketQuaRaw).trim();

        // Chỉ cho phép bắt đầu xử lý hoặc hoàn thành
        if (
            ![
                WORK_STATUS.PROCESSING,
                WORK_STATUS.COMPLETED
            ].includes(trangThaiMoi)
        ) {
            return res.status(400).json({
                success: false,
                message: "Trạng thái cập nhật không hợp lệ."
            });
        }

        if (ghiChu !== null && ghiChu.length > 500) {
            return res.status(400).json({
                success: false,
                message: "Ghi chú không được vượt quá 500 ký tự."
            });
        }

        if (ketQuaXuLy.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Kết quả xử lý không được vượt quá 1000 ký tự."
            });
        }

        if (
            trangThaiMoi === WORK_STATUS.COMPLETED &&
            !ketQuaXuLy
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập kết quả xử lý trước khi hoàn thành."
            });
        }

        let transaction;
        let transactionStarted = false;

        try {
            const pool = await connectDB();

            transaction = new sql.Transaction(pool);

            await transaction.begin(
                sql.ISOLATION_LEVEL.SERIALIZABLE
            );

            transactionStarted = true;

            // 10.1. Khóa và kiểm tra công việc
            const currentResult = await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("maPhanCong", sql.Int, maPhanCong)
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        pc.TrangThai AS TrangThaiPhanCong,
                        yc.TrangThai AS TrangThaiYeuCau

                    FROM PhanCongKyThuat pc
                        WITH (UPDLOCK, HOLDLOCK)

                    INNER JOIN YeuCauSuaChua yc
                        ON yc.MaYeuCau = pc.MaYeuCau

                    WHERE pc.MaPhanCong = @maPhanCong
                      AND pc.MaKyThuat = @maKyThuat
                `);

            if (currentResult.recordset.length === 0) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy công việc được giao."
                });
            }

            const current = currentResult.recordset[0];

            const trangThaiHienTai = normalizeStatus(
                current.TrangThaiPhanCong
            );

            const trangThaiYeuCau = normalizeStatus(
                current.TrangThaiYeuCau
            );

            let trangThaiYeuCauMoi = trangThaiYeuCau;

            let soPhanCongConLai = null;

            let notification = null;

            // 10.2. Kiểm tra trạng thái hiện tại
            if (
                [
                    WORK_STATUS.REJECTED,
                    WORK_STATUS.COMPLETED
                ].includes(trangThaiHienTai)
            ) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Công việc đã kết thúc, không thể cập nhật."
                });
            }

            if (TERMINAL_REQUEST_STATUSES.includes(trangThaiYeuCau)) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Yêu cầu sửa chữa đã kết thúc, không thể cập nhật."
                });
            }

            // =================================================
            // 10.3. BẮT ĐẦU XỬ LÝ
            // DA_PHAN_CONG -> DANG_XU_LY
            // Dùng cho dữ liệu cũ hoặc thao tác tương thích.
            // =================================================

            if (trangThaiMoi === WORK_STATUS.PROCESSING) {
                if (trangThaiHienTai !== WORK_STATUS.ASSIGNED) {
                    await rollbackTransaction(transaction, transactionStarted);
                    transactionStarted = false;

                    return res.status(409).json({
                        success: false,
                        message: "Chỉ công việc đang chờ tiếp nhận mới được chuyển sang đang xử lý."
                    });
                }

                const updateWorkResult =
                    await new sql.Request(transaction)
                        .input("maPhanCong", sql.Int, maPhanCong)
                        .input("maKyThuat", sql.Int, maKyThuat)
                        .input("ghiChu", sql.NVarChar(500), ghiChu)
                        .query(`
                            UPDATE PhanCongKyThuat

                            SET
                                TrangThai = 'DANG_XU_LY',

                                GhiChu = CASE
                                    WHEN @ghiChu IS NULL THEN GhiChu
                                    ELSE @ghiChu
                                END

                            OUTPUT INSERTED.MaPhanCong

                            WHERE MaPhanCong = @maPhanCong
                              AND MaKyThuat = @maKyThuat
                              AND UPPER(LTRIM(RTRIM(TrangThai))) = 'DA_PHAN_CONG'
                        `);

                if (updateWorkResult.recordset.length === 0) {
                    throw new Error(
                        "Không thể cập nhật công việc sang trạng thái đang xử lý."
                    );
                }

                const updateRequestResult =
                    await new sql.Request(transaction)
                        .input("maYeuCau", sql.Int, current.MaYeuCau)
                        .query(`
                            UPDATE YeuCauSuaChua

                            SET TrangThai = 'DANG_XU_LY'

                            OUTPUT INSERTED.MaYeuCau

                            WHERE MaYeuCau = @maYeuCau

                              AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                                  'CHO_TIEP_NHAN',
                                  'DA_TIEP_NHAN',
                                  'DANG_XU_LY'
                              )
                        `);

                if (updateRequestResult.recordset.length === 0) {
                    throw new Error(
                        "Không thể cập nhật trạng thái yêu cầu sửa chữa."
                    );
                }

                trangThaiYeuCauMoi = REQUEST_STATUS.PROCESSING;
            }

            // =================================================
            // 10.4. HOÀN THÀNH CÔNG VIỆC
            // DANG_XU_LY -> HOAN_THANH
            // =================================================

            if (trangThaiMoi === WORK_STATUS.COMPLETED) {
                if (trangThaiHienTai !== WORK_STATUS.PROCESSING) {
                    await rollbackTransaction(transaction, transactionStarted);
                    transactionStarted = false;

                    return res.status(409).json({
                        success: false,
                        message: "Công việc phải đang xử lý trước khi hoàn thành."
                    });
                }

                // Cập nhật phân công
                const updateWorkResult =
                    await new sql.Request(transaction)
                        .input("maPhanCong", sql.Int, maPhanCong)
                        .input("maKyThuat", sql.Int, maKyThuat)
                        .input("ghiChu", sql.NVarChar(500), ghiChu)
                        .query(`
                            UPDATE PhanCongKyThuat

                            SET
                                TrangThai = 'HOAN_THANH',
                                NgayHoanThanh = SYSDATETIME(),

                                GhiChu = CASE
                                    WHEN @ghiChu IS NULL THEN GhiChu
                                    ELSE @ghiChu
                                END

                            OUTPUT INSERTED.MaPhanCong

                            WHERE MaPhanCong = @maPhanCong
                              AND MaKyThuat = @maKyThuat
                              AND UPPER(LTRIM(RTRIM(TrangThai))) = 'DANG_XU_LY'
                        `);

                if (updateWorkResult.recordset.length === 0) {
                    throw new Error(
                        "Không thể cập nhật phân công thành hoàn thành."
                    );
                }

                // Đếm phân công còn hoạt động
                const activeResult =
                    await new sql.Request(transaction)
                        .input("maYeuCau", sql.Int, current.MaYeuCau)
                        .query(`
                            SELECT COUNT(*) AS SoPhanCongConLai

                            FROM PhanCongKyThuat

                            WHERE MaYeuCau = @maYeuCau

                              AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                                  'DA_PHAN_CONG',
                                  'DANG_XU_LY'
                              )
                        `);

                soPhanCongConLai = Number(
                    activeResult.recordset[0]?.SoPhanCongConLai || 0
                );

                // Nếu không còn phân công hoạt động:
                // Hoàn thành yêu cầu sửa chữa.
                if (soPhanCongConLai === 0) {
                    const requestUpdate =
                        await new sql.Request(transaction)
                            .input("maYeuCau", sql.Int, current.MaYeuCau)
                            .input("ketQuaXuLy", sql.NVarChar(1000), ketQuaXuLy)
                            .query(`
                                UPDATE YeuCauSuaChua

                                SET
                                    TrangThai = 'HOAN_THANH',
                                    NgayHoanThanh = SYSDATETIME(),
                                    KetQuaXuLy = @ketQuaXuLy

                                OUTPUT INSERTED.MaYeuCau

                                WHERE MaYeuCau = @maYeuCau

                                  AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                                      'CHO_TIEP_NHAN',
                                      'DA_TIEP_NHAN',
                                      'DANG_XU_LY'
                                  )
                            `);

                    if (requestUpdate.recordset.length === 0) {
                        throw new Error(
                            "Không thể cập nhật trạng thái yêu cầu sửa chữa thành hoàn thành."
                        );
                    }

                    trangThaiYeuCauMoi = REQUEST_STATUS.COMPLETED;

                } else {
                    // Vẫn còn phân công đang hoạt động.
                    // Giữ yêu cầu ở trạng thái đang xử lý.
                    const requestUpdate =
                        await new sql.Request(transaction)
                            .input("maYeuCau", sql.Int, current.MaYeuCau)
                            .input("ketQuaXuLy", sql.NVarChar(1000), ketQuaXuLy)
                            .query(`
                                UPDATE YeuCauSuaChua

                                SET
                                    TrangThai = 'DANG_XU_LY',
                                    KetQuaXuLy = @ketQuaXuLy

                                OUTPUT INSERTED.MaYeuCau

                                WHERE MaYeuCau = @maYeuCau

                                  AND UPPER(LTRIM(RTRIM(TrangThai))) IN (
                                      'CHO_TIEP_NHAN',
                                      'DA_TIEP_NHAN',
                                      'DANG_XU_LY'
                                  )
                            `);

                    if (requestUpdate.recordset.length === 0) {
                        throw new Error(
                            "Không thể cập nhật kết quả xử lý yêu cầu sửa chữa."
                        );
                    }

                    trangThaiYeuCauMoi = REQUEST_STATUS.PROCESSING;
                }

                // Tạo thông báo hoàn thành trong database
                const noiDung = soPhanCongConLai === 0
                    ? `Kỹ thuật viên mã ${maKyThuat} đã hoàn thành phân công ${maPhanCong}. Tất cả phân công của yêu cầu ${current.MaYeuCau} đã hoàn tất. Kết quả: ${ketQuaXuLy}`
                    : `Kỹ thuật viên mã ${maKyThuat} đã hoàn thành phân công ${maPhanCong} thuộc yêu cầu ${current.MaYeuCau}. Còn ${soPhanCongConLai} phân công đang hoạt động. Kết quả: ${ketQuaXuLy}`;

                notification = await createAdminNotification(
                    transaction,
                    req,
                    {
                        title: "Công việc kỹ thuật đã hoàn thành",

                        message: noiDung,

                        type: "CONG_VIEC_HOAN_THANH",

                        maYeuCau: current.MaYeuCau,

                        maPhanCong,

                        maKyThuat,

                        trangThaiPhanCong: WORK_STATUS.COMPLETED,

                        trangThaiYeuCau: trangThaiYeuCauMoi,

                        extraData: {
                            KetQuaXuLy: ketQuaXuLy,

                            SoPhanCongConLai: soPhanCongConLai
                        }
                    }
                );
            }

            // =================================================
            // 10.5. COMMIT
            // =================================================

            await transaction.commit();
            transactionStarted = false;

            // Chỉ phát realtime sau khi SQL commit thành công.
            if (notification) {
                emitAdminNotification(notification);
            }

            return res.status(200).json({
                success: true,

                message: trangThaiMoi === WORK_STATUS.PROCESSING
                    ? "Đã bắt đầu xử lý công việc."
                    : "Đã hoàn thành công việc.",

                data: {
                    MaPhanCong: maPhanCong,

                    MaYeuCau: current.MaYeuCau,

                    MaKyThuat: maKyThuat,

                    TrangThaiPhanCong: trangThaiMoi,

                    TrangThaiYeuCau: trangThaiYeuCauMoi,

                    SoPhanCongConLai: soPhanCongConLai,

                    GhiChu: ghiChu,

                    KetQuaXuLy: trangThaiMoi === WORK_STATUS.COMPLETED
                        ? ketQuaXuLy
                        : null
                }
            });

        } catch (error) {
            await rollbackTransaction(transaction, transactionStarted);

            console.error("Lỗi PATCH trạng thái công việc:", error);

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Lỗi khi cập nhật trạng thái công việc."
            });
        }
    }
);


// =====================================================
// 11. EXPORT ROUTER
// =====================================================

export default router;