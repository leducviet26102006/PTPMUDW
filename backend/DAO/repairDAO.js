
import { connectDB } from "../config/database.js";
import sql from "mssql";

// 1. CONSTANTS

// Các trạng thái phân công đang chiếm kỹ thuật viên
const ACTIVE_ASSIGNMENT_STATUSES = [
    "CHO_XAC_NHAN",
    "CHO_TIEP_NHAN",
    "DA_PHAN_CONG",
    "DA_TIEP_NHAN",
    "DA_XAC_NHAN",
    "DANG_XU_LY",
    "IN_PROGRESS"
];

// Quy tắc chuyển trạng thái phân công
const ALLOWED_ASSIGNMENT_TRANSITIONS = {
    DA_TIEP_NHAN: {
        requestStatus: "DA_TIEP_NHAN",
        allowedFrom: [
            "CHO_XAC_NHAN",
            "CHO_TIEP_NHAN",
            "DA_PHAN_CONG"
        ]
    },

    DANG_XU_LY: {
        requestStatus: "DANG_XU_LY",
        allowedFrom: [
            "DA_TIEP_NHAN",
            "DA_XAC_NHAN"
        ]
    },

    TU_CHOI: {
        requestStatus: "CHO_TIEP_NHAN",
        allowedFrom: [
            "CHO_XAC_NHAN",
            "CHO_TIEP_NHAN",
            "DA_PHAN_CONG"
        ]
    },

    HOAN_THANH: {
        requestStatus: "HOAN_THANH",
        allowedFrom: [
            "DA_TIEP_NHAN",
            "DA_XAC_NHAN",
            "DANG_XU_LY",
            "IN_PROGRESS"
        ]
    }
};


// 2. COMMON HELPERS

const normalizeStatus = value =>
    String(value ?? "").trim().toUpperCase();


function addActiveAssignmentStatusInputs(request) {
    ACTIVE_ASSIGNMENT_STATUSES.forEach((status, index) => {
        request.input(
            `ActiveStatus${index}`,
            sql.VarChar(30),
            status
        );
    });

    return request;
}


function buildActiveStatusInClause() {
    return ACTIVE_ASSIGNMENT_STATUSES
        .map((_, index) => `@ActiveStatus${index}`)
        .join(", ");
}


async function rollbackQuietly(transaction) {
    try {
        await transaction.rollback();
    } catch (error) {
        console.warn(
            "[DAO] Rollback thất bại:",
            error.message
        );
    }
}


// 3. REPAIR REQUEST - QUEUE




// ============================================================
// 3. REPAIR REQUEST - QUEUE
// ============================================================

// Lấy danh sách yêu cầu sửa chữa phục vụ AI và Queue.
// Bao gồm thông tin người gửi yêu cầu:
// - Nếu cư dân gửi: lấy HoTen và SDT từ bảng CuDan.
// - Nếu công ty gửi: lấy NguoiDaiDien và SDT từ bảng CongTy.

export const getRepairRequestsForQueue = async () => {
    const pool = await connectDB();

    const request = addActiveAssignmentStatusInputs(
        pool.request()
    );

    const result = await request.query(`
        SELECT
            -- =========================================
            -- 1. THÔNG TIN YÊU CẦU
            -- =========================================

            yc.MaYeuCau,
            yc.MaMatBang,
            yc.MaCuDan,
            yc.MaCongTy,

            -- =========================================
            -- 2. THÔNG TIN MẶT BẰNG
            -- =========================================

            mb.MaSo,

            -- =========================================
            -- 3. THÔNG TIN NGƯỜI GỬI
            -- =========================================

            COALESCE(
                cd.HoTen,
                ct.NguoiDaiDien,
                ct.TenCongTy
            ) AS TenCuDan,

            COALESCE(
                cd.SDT,
                ct.SDT
            ) AS SoDienThoai,

            ct.TenCongTy,

            -- =========================================
            -- 4. NỘI DUNG YÊU CẦU
            -- =========================================

            yc.TieuDe,
            yc.MoTa,
            yc.LoaiSuCo,

            -- =========================================
            -- 5. THÔNG TIN AI
            -- =========================================

            yc.MucDoUuTien,
            yc.DiemUuTienAI,

            -- =========================================
            -- 6. TRẠNG THÁI VÀ THỜI GIAN
            -- =========================================

            yc.TrangThai,
            yc.NgayGui,
            pc.NgayPhanCong

        FROM YeuCauSuaChua yc

        INNER JOIN MatBang mb
            ON yc.MaMatBang = mb.MaMatBang

        LEFT JOIN CuDan cd
            ON yc.MaCuDan = cd.MaCuDan

        LEFT JOIN CongTy ct
            ON yc.MaCongTy = ct.MaCongTy

        OUTER APPLY (
            SELECT TOP 1
                p.NgayPhanCong

            FROM PhanCongKyThuat p

            WHERE p.MaYeuCau = yc.MaYeuCau

              AND p.TrangThai IN (
                  ${buildActiveStatusInClause()}
              )

            ORDER BY
                p.NgayPhanCong DESC,
                p.MaPhanCong DESC

        ) pc

        WHERE yc.TrangThai IN (
            'CHO_TIEP_NHAN',
            'DA_TIEP_NHAN',
            'DANG_XU_LY'
        )

        ORDER BY
            yc.MaYeuCau ASC;
    `);

    return result.recordset;
};

// 4. REPAIR REQUEST - AI PRIORITY

// Cập nhật điểm AI và mức độ ưu tiên
export const updateAIRepairPriority = async (
    maYeuCau,
    diemUuTienAI,
    mucDoUuTien
) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaYeuCau", sql.Int, Number(maYeuCau))
        .input(
            "DiemUuTienAI",
            sql.Decimal(6, 2),
            Number(diemUuTienAI)
        )
        .input(
            "MucDoUuTien",
            sql.VarChar(20),
            String(mucDoUuTien)
        )
        .query(`
            UPDATE YeuCauSuaChua

            SET
                DiemUuTienAI = @DiemUuTienAI,
                MucDoUuTien = @MucDoUuTien

            OUTPUT INSERTED.*

            WHERE MaYeuCau = @MaYeuCau;
        `);

    return result.recordset[0] || null;
};


// 5. REPAIR REQUEST - DETAIL

// Lấy chi tiết một yêu cầu sửa chữa

// ============================================================
// 5. REPAIR REQUEST - DETAIL
// ============================================================

// Lấy chi tiết yêu cầu sửa chữa
// Bao gồm thông tin cư dân hoặc công ty gửi yêu cầu.

export const getRepairRequestById = async (id) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaYeuCau", sql.Int, Number(id))
        .query(`
            SELECT
                -- Thông tin yêu cầu
                yc.*,

                -- Thông tin mặt bằng
                mb.MaSo,

                -- Thông tin người gửi
                COALESCE(
                    cd.HoTen,
                    ct.NguoiDaiDien,
                    ct.TenCongTy
                ) AS TenCuDan,

                COALESCE(
                    cd.SDT,
                    ct.SDT
                ) AS SoDienThoai,

                -- Thông tin công ty
                ct.TenCongTy

            FROM YeuCauSuaChua yc

            LEFT JOIN MatBang mb
                ON yc.MaMatBang = mb.MaMatBang

            LEFT JOIN CuDan cd
                ON yc.MaCuDan = cd.MaCuDan

            LEFT JOIN CongTy ct
                ON yc.MaCongTy = ct.MaCongTy

            WHERE yc.MaYeuCau = @MaYeuCau;
        `);

    return result.recordset[0] || null;
};



// 6. TECHNICIAN - AVAILABLE

// Lấy kỹ thuật viên đang hoạt động và chưa có phân công
export const getAvailableTechnicians = async () => {
    const pool = await connectDB();

    const request = addActiveAssignmentStatusInputs(
        pool.request()
    );

    const result = await request.query(`
        SELECT
            kt.MaKyThuat,
            kt.HoTen AS TenKyThuat,
            kt.ChuyenMon,
            kt.SDT,
            kt.Email

        FROM KyThuat kt

        WHERE kt.TrangThai = 'HOAT_DONG'

          AND NOT EXISTS (
                SELECT 1

                FROM PhanCongKyThuat pc

                WHERE pc.MaKyThuat = kt.MaKyThuat

                  AND pc.TrangThai IN (
                      ${buildActiveStatusInClause()}
                  )
          )

        ORDER BY kt.MaKyThuat;
    `);

    return result.recordset;
};


// 7. ASSIGNMENT - LIST

// Lấy phân công hiện hành của từng yêu cầu.
// Hàm chỉ đọc dữ liệu, không tạo phân công.
export const getRepairAssignmentsForAdmin = async () => {
    const pool = await connectDB();

    const result = await pool.request().query(`
        ;WITH RankedAssignments AS (
            SELECT
                pc.MaPhanCong,
                pc.MaYeuCau,
                pc.MaKyThuat,
                kt.HoTen AS TenKyThuat,
                pc.NgayPhanCong,
                pc.TrangThai AS TrangThaiPhanCong,

                ROW_NUMBER() OVER (
                    PARTITION BY pc.MaYeuCau
                    ORDER BY
                        pc.NgayPhanCong DESC,
                        pc.MaPhanCong DESC
                ) AS RowNumber

            FROM PhanCongKyThuat pc

            INNER JOIN KyThuat kt
                ON kt.MaKyThuat = pc.MaKyThuat

            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau

            WHERE pc.TrangThai IN (
                'CHO_XAC_NHAN',
                'CHO_TIEP_NHAN',
                'DA_PHAN_CONG',
                'DA_TIEP_NHAN',
                'DA_XAC_NHAN',
                'DANG_XU_LY',
                'IN_PROGRESS'
            )

            AND yc.TrangThai IN (
                'CHO_TIEP_NHAN',
                'DA_TIEP_NHAN',
                'DANG_XU_LY'
            )
        )

        SELECT
            MaPhanCong,
            MaYeuCau,
            MaKyThuat,
            TenKyThuat,
            NgayPhanCong,
            TrangThaiPhanCong

        FROM RankedAssignments

        WHERE RowNumber = 1

        ORDER BY
            NgayPhanCong DESC,
            MaPhanCong DESC;
    `);

    return result.recordset;
};


// 8. ASSIGNMENT - CREATE ATOMIC

// Tạo phân công an toàn.
//
// Điều kiện:
// - Kỹ thuật viên đang hoạt động.
// - Kỹ thuật viên chưa có công việc.
// - Yêu cầu đang chờ tiếp nhận.
// - Yêu cầu chưa có phân công hoạt động.
//
// Sử dụng SERIALIZABLE TRANSACTION.
//
// Trả về:
// - Object: tạo thành công.
// - null: không còn đủ điều kiện phân công.

export const createRepairAssignmentAtomic = async ({
    MaYeuCau,
    MaKyThuat,
    TrangThaiPhanCong = "CHO_XAC_NHAN",
    NgayPhanCong = new Date()
} = {}) => {

    // --------------------------------------------------------
    // 8.1. VALIDATE INPUT
    // --------------------------------------------------------

    const requestId = Number(MaYeuCau);
    const technicianId = Number(MaKyThuat);

    const assignmentStatus = normalizeStatus(
        TrangThaiPhanCong
    );

    const assignmentDate = new Date(NgayPhanCong);

    if (
        !Number.isInteger(requestId) ||
        requestId <= 0
    ) {
        throw new Error("MaYeuCau không hợp lệ.");
    }

    if (
        !Number.isInteger(technicianId) ||
        technicianId <= 0
    ) {
        throw new Error("MaKyThuat không hợp lệ.");
    }

    if (assignmentStatus !== "CHO_XAC_NHAN") {
        throw new Error(
            "Phân công mới phải bắt đầu ở trạng thái CHO_XAC_NHAN."
        );
    }

    if (Number.isNaN(assignmentDate.getTime())) {
        throw new Error("NgayPhanCong không hợp lệ.");
    }

    // --------------------------------------------------------
    // 8.2. INITIALIZE TRANSACTION
    // --------------------------------------------------------

    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    let transactionStarted = false;

    try {
        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        transactionStarted = true;

        // ----------------------------------------------------
        // 8.3. CHECK TECHNICIAN
        // ----------------------------------------------------

        const technicianResult =
            await new sql.Request(transaction)
                .input(
                    "MaKyThuat",
                    sql.Int,
                    technicianId
                )
                .query(`
                    SELECT kt.MaKyThuat

                    FROM KyThuat kt WITH (
                        UPDLOCK,
                        HOLDLOCK
                    )

                    WHERE kt.MaKyThuat = @MaKyThuat
                      AND kt.TrangThai = 'HOAT_DONG';
                `);

        if (!technicianResult.recordset.length) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 8.4. CHECK REPAIR REQUEST
        // ----------------------------------------------------

        const requestResult =
            await new sql.Request(transaction)
                .input(
                    "MaYeuCau",
                    sql.Int,
                    requestId
                )
                .query(`
                    SELECT yc.MaYeuCau

                    FROM YeuCauSuaChua yc WITH (
                        UPDLOCK,
                        HOLDLOCK
                    )

                    WHERE yc.MaYeuCau = @MaYeuCau
                      AND yc.TrangThai = 'CHO_TIEP_NHAN';
                `);

        if (!requestResult.recordset.length) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 8.5. CHECK EXISTING ACTIVE ASSIGNMENT
        // ----------------------------------------------------

        const activeRequest = addActiveAssignmentStatusInputs(
            new sql.Request(transaction)
                .input(
                    "MaYeuCau",
                    sql.Int,
                    requestId
                )
        );

        const activeRequestResult =
            await activeRequest.query(`
                SELECT TOP 1
                    pc.MaPhanCong

                FROM PhanCongKyThuat pc WITH (
                    UPDLOCK,
                    HOLDLOCK
                )

                WHERE pc.MaYeuCau = @MaYeuCau

                  AND pc.TrangThai IN (
                      ${buildActiveStatusInClause()}
                  );
            `);

        if (activeRequestResult.recordset.length) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 8.6. CHECK TECHNICIAN BUSY STATUS
        // ----------------------------------------------------

        const activeTechnician = addActiveAssignmentStatusInputs(
            new sql.Request(transaction)
                .input(
                    "MaKyThuat",
                    sql.Int,
                    technicianId
                )
        );

        const activeTechnicianResult =
            await activeTechnician.query(`
                SELECT TOP 1
                    pc.MaPhanCong

                FROM PhanCongKyThuat pc WITH (
                    UPDLOCK,
                    HOLDLOCK
                )

                WHERE pc.MaKyThuat = @MaKyThuat

                  AND pc.TrangThai IN (
                      ${buildActiveStatusInClause()}
                  );
            `);

        if (activeTechnicianResult.recordset.length) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 8.7. INSERT ASSIGNMENT
        // ----------------------------------------------------

        const insertResult =
            await new sql.Request(transaction)
                .input(
                    "MaYeuCau",
                    sql.Int,
                    requestId
                )
                .input(
                    "MaKyThuat",
                    sql.Int,
                    technicianId
                )
                .input(
                    "NgayPhanCong",
                    sql.DateTime2,
                    assignmentDate
                )
                .input(
                    "TrangThai",
                    sql.VarChar(30),
                    assignmentStatus
                )
                .query(`
                    INSERT INTO PhanCongKyThuat (
                        MaYeuCau,
                        MaKyThuat,
                        NgayPhanCong,
                        TrangThai
                    )

                    OUTPUT INSERTED.MaPhanCong

                    VALUES (
                        @MaYeuCau,
                        @MaKyThuat,
                        @NgayPhanCong,
                        @TrangThai
                    );
                `);

        const assignmentId =
            insertResult.recordset[0]?.MaPhanCong;

        if (!assignmentId) {
            throw new Error(
                "Không lấy được MaPhanCong sau khi INSERT."
            );
        }

        // ----------------------------------------------------
        // 8.8. READ CREATED ASSIGNMENT
        // ----------------------------------------------------

        const savedResult =
            await new sql.Request(transaction)
                .input(
                    "MaPhanCong",
                    sql.Int,
                    assignmentId
                )
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        kt.HoTen AS TenKyThuat,
                        pc.NgayPhanCong,
                        pc.TrangThai AS TrangThaiPhanCong

                    FROM PhanCongKyThuat pc

                    INNER JOIN KyThuat kt
                        ON kt.MaKyThuat = pc.MaKyThuat

                    WHERE pc.MaPhanCong = @MaPhanCong;
                `);

        // Chỉ trả kết quả sau khi commit
        await transaction.commit();

        transactionStarted = false;

        return savedResult.recordset[0] || null;

    } catch (error) {
        if (transactionStarted) {
            await rollbackQuietly(transaction);
        }

        console.error(
            "[DAO] createRepairAssignmentAtomic:",
            error
        );

        throw error;
    }
};


// 9. ASSIGNMENT - UPDATE STATE ATOMIC

// Cập nhật trạng thái phân công và yêu cầu
// trong cùng một Transaction.
//
// Các trạng thái:
// DA_TIEP_NHAN
// DANG_XU_LY
// TU_CHOI
// HOAN_THANH
//
// Trạng thái rảnh/bận của kỹ thuật viên được xác định
// từ các phân công đang hoạt động, không cập nhật trực tiếp
// KyThuat.TrangThai.

export const updateRepairAssignmentStateAtomic = async ({
    MaPhanCong,
    MaKyThuat,
    TrangThaiPhanCong,
    TrangThaiYeuCau
} = {}) => {

    // --------------------------------------------------------
    // 9.1. VALIDATE INPUT
    // --------------------------------------------------------

    const assignmentId = Number(MaPhanCong);
    const technicianId = Number(MaKyThuat);

    const nextStatus = normalizeStatus(
        TrangThaiPhanCong
    );

    const transition =
        ALLOWED_ASSIGNMENT_TRANSITIONS[nextStatus];

    if (
        !Number.isInteger(assignmentId) ||
        assignmentId <= 0
    ) {
        throw new Error("MaPhanCong không hợp lệ.");
    }

    if (
        !Number.isInteger(technicianId) ||
        technicianId <= 0
    ) {
        throw new Error("MaKyThuat không hợp lệ.");
    }

    if (!transition) {
        throw new Error(
            `Trạng thái không được hỗ trợ: ${nextStatus}`
        );
    }

    if (
        normalizeStatus(TrangThaiYeuCau) !==
        transition.requestStatus
    ) {
        throw new Error(
            "Trạng thái yêu cầu không khớp trạng thái phân công."
        );
    }

    // --------------------------------------------------------
    // 9.2. INITIALIZE TRANSACTION
    // --------------------------------------------------------

    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    let transactionStarted = false;

    try {
        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        transactionStarted = true;

        // ----------------------------------------------------
        // 9.3. LOCK AND CHECK ASSIGNMENT
        // ----------------------------------------------------

        const currentResult =
            await new sql.Request(transaction)
                .input(
                    "MaPhanCong",
                    sql.Int,
                    assignmentId
                )
                .input(
                    "MaKyThuat",
                    sql.Int,
                    technicianId
                )
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        pc.TrangThai

                    FROM PhanCongKyThuat pc WITH (
                        UPDLOCK,
                        HOLDLOCK
                    )

                    WHERE pc.MaPhanCong = @MaPhanCong
                      AND pc.MaKyThuat = @MaKyThuat;
                `);

        const current = currentResult.recordset[0];

        if (!current) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 9.4. CHECK ALLOWED TRANSITION
        // ----------------------------------------------------

        const currentStatus = normalizeStatus(
            current.TrangThai
        );

        if (!transition.allowedFrom.includes(currentStatus)) {
            await rollbackQuietly(transaction);
            transactionStarted = false;
            return null;
        }

        // ----------------------------------------------------
        // 9.5. UPDATE ASSIGNMENT
        // ----------------------------------------------------

        const updateAssignmentResult =
            await new sql.Request(transaction)
                .input(
                    "MaPhanCong",
                    sql.Int,
                    assignmentId
                )
                .input(
                    "TrangThai",
                    sql.VarChar(30),
                    nextStatus
                )
                .query(`
                    UPDATE PhanCongKyThuat

                    SET TrangThai = @TrangThai

                    OUTPUT INSERTED.MaPhanCong

                    WHERE MaPhanCong = @MaPhanCong;
                `);

        if (!updateAssignmentResult.recordset.length) {
            throw new Error(
                "Không cập nhật được trạng thái phân công."
            );
        }

        // ----------------------------------------------------
        // 9.6. UPDATE REPAIR REQUEST
        // ----------------------------------------------------

        const updateRequestResult =
            await new sql.Request(transaction)
                .input(
                    "MaYeuCau",
                    sql.Int,
                    Number(current.MaYeuCau)
                )
                .input(
                    "TrangThaiYeuCau",
                    sql.VarChar(30),
                    transition.requestStatus
                )
                .query(`
                    UPDATE YeuCauSuaChua

                    SET TrangThai = @TrangThaiYeuCau

                    OUTPUT INSERTED.MaYeuCau

                    WHERE MaYeuCau = @MaYeuCau;
                `);

        if (!updateRequestResult.recordset.length) {
            throw new Error(
                "Không tìm thấy yêu cầu để cập nhật trạng thái."
            );
        }

        // ----------------------------------------------------
        // 9.7. READ UPDATED ASSIGNMENT
        // ----------------------------------------------------

        const savedResult =
            await new sql.Request(transaction)
                .input(
                    "MaPhanCong",
                    sql.Int,
                    assignmentId
                )
                .query(`
                    SELECT
                        pc.MaPhanCong,
                        pc.MaYeuCau,
                        pc.MaKyThuat,
                        kt.HoTen AS TenKyThuat,
                        pc.NgayPhanCong,
                        pc.TrangThai AS TrangThaiPhanCong

                    FROM PhanCongKyThuat pc

                    INNER JOIN KyThuat kt
                        ON kt.MaKyThuat = pc.MaKyThuat

                    WHERE pc.MaPhanCong = @MaPhanCong;
                `);

        // ----------------------------------------------------
        // 9.8. COMMIT
        // ----------------------------------------------------

        await transaction.commit();

        transactionStarted = false;

        return savedResult.recordset[0] || null;

    } catch (error) {
        if (transactionStarted) {
            await rollbackQuietly(transaction);
        }

        console.error(
            "[DAO] updateRepairAssignmentStateAtomic:",
            error
        );

        throw error;
    }
};


// =========================================================
// 8. THỐNG KÊ YÊU CẦU SỬA CHỮA
// =========================================================

export const getRepairStatistics = async () => {
    const pool = await connectDB();

    const result = await pool.request().query(`
        DECLARE @TodayStart DATETIME2 =
            DATEADD(
                HOUR,
                -7,
                CONVERT(
                    DATETIME2,
                    CONVERT(
                        DATE,
                        DATEADD(HOUR, 7, SYSUTCDATETIME())
                    )
                )
            );

        DECLARE @TomorrowStart DATETIME2 =
            DATEADD(DAY, 1, @TodayStart);

        SELECT
            COUNT(
                CASE
                    WHEN TrangThai = 'CHO_TIEP_NHAN'
                    THEN 1
                END
            ) AS waiting,

            COUNT(
                CASE
                    WHEN TrangThai IN (
                        'DA_TIEP_NHAN',
                        'DANG_XU_LY'
                    )
                    THEN 1
                END
            ) AS processing,

            COUNT(
                CASE
                    WHEN TrangThai = 'HOAN_THANH'
                    THEN 1
                END
            ) AS completed,

            COUNT(*) AS total,

            COUNT(
                CASE
                    WHEN NgayGui >= @TodayStart
                     AND NgayGui < @TomorrowStart
                    THEN 1
                END
            ) AS todayNewRequests

        FROM YeuCauSuaChua;
    `);

    return result.recordset[0] || {
        waiting: 0,
        processing: 0,
        completed: 0,
        total: 0,
        todayNewRequests: 0
    };
};


// =========================================================
// 9. GHI NHẬT KÝ HOẠT ĐỘNG
// =========================================================

export const createRepairActivityLog = async ({
    TieuDe,
    MoTa = "",
    LoaiHoatDong
} = {}) => {
    if (!TieuDe || !LoaiHoatDong) {
        throw new Error(
            "Thiếu tiêu đề hoặc loại hoạt động."
        );
    }

    const pool = await connectDB();

    const result = await pool.request()
        .input(
            "TieuDe",
            sql.NVarChar(200),
            String(TieuDe)
        )
        .input(
            "MoTa",
            sql.NVarChar(1000),
            String(MoTa)
        )
        .input(
            "LoaiHoatDong",
            sql.VarChar(50),
            String(LoaiHoatDong)
        )
        .query(`
            INSERT INTO NhatKyHoatDong
            (
                TieuDe,
                MoTa,
                LoaiHoatDong
            )
            OUTPUT
                INSERTED.MaNhatKy,
                INSERTED.TieuDe,
                INSERTED.MoTa,
                INSERTED.LoaiHoatDong,
                INSERTED.ThoiGian
            VALUES
            (
                @TieuDe,
                @MoTa,
                @LoaiHoatDong
            );
        `);

    return result.recordset[0] || null;
};


// =========================================================
// 10. LẤY NHẬT KÝ HOẠT ĐỘNG
// =========================================================

export const getRepairActivityLogs = async (limit = 10) => {
    const pool = await connectDB();

    const safeLimit = Math.min(
        Math.max(Number.parseInt(limit, 10) || 10, 1),
        100
    );

    const result = await pool.request()
        .input("Limit", sql.Int, safeLimit)
        .query(`
            SELECT TOP (@Limit)
                MaNhatKy,
                TieuDe,
                MoTa,
                LoaiHoatDong,
                ThoiGian

            FROM NhatKyHoatDong

            ORDER BY
                ThoiGian DESC,
                MaNhatKy DESC;
        `);

    return result.recordset;
};