
import sql from "mssql";
import { connectDB } from "../config/database.js";

/**
 * Tạo dữ liệu điện nước tự động cho tháng trước.
 *
 * @param {Object} options
 * @param {number} options.month - Tháng cần tạo
 * @param {number} options.year - Năm cần tạo
 */
export const generateMonthlyUtilityData = async ({ month, year }) => {
    if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12 ||
        !Number.isInteger(year)
    ) {
        throw new Error("Tháng hoặc năm không hợp lệ.");
    }

    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    const kyBatDau = new Date(Date.UTC(year, month - 1, 1));
    const kyKetThuc = new Date(Date.UTC(year, month, 1));

    let transactionStarted = false;

    try {
        // SERIALIZABLE giúp hạn chế hai tiến trình cùng tạo một kỳ.
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        transactionStarted = true;

        // 1. Kiểm tra lịch sử tạo dữ liệu.
        const historyRequest = new sql.Request(transaction);

        historyRequest.input("Thang", sql.Int, month);
        historyRequest.input("Nam", sql.Int, year);

        const history = await historyRequest.query(`
            SELECT MaLichSu, TrangThai
            FROM LichSuTaoDuLieuDienNuoc
                WITH (UPDLOCK, HOLDLOCK)
            WHERE Thang = @Thang AND Nam = @Nam;
        `);

        if (history.recordset.length > 0) {
            const oldHistory = history.recordset[0];

            if (oldHistory.TrangThai === "THANH_CONG") {
                await transaction.rollback();
                transactionStarted = false;

                return {
                    success: true,
                    skipped: true,
                    message: `Dữ liệu tháng ${month}/${year} đã được tạo.`
                };
            }

            if (oldHistory.TrangThai === "DANG_XU_LY") {
                throw new Error(
                    `Kỳ ${month}/${year} đang được xử lý.`
                );
            }

            // Cho phép chạy lại kỳ đã thất bại.
            const retryRequest = new sql.Request(transaction);

            retryRequest.input(
                "MaLichSu",
                sql.Int,
                oldHistory.MaLichSu
            );

            await retryRequest.query(`
                UPDATE LichSuTaoDuLieuDienNuoc
                SET TrangThai = N'DANG_XU_LY',
                    NgayTao = SYSDATETIME(),
                    NgayHoanThanh = NULL
                WHERE MaLichSu = @MaLichSu;
            `);

        } else {
            // 2. Tạo lịch sử lần đầu.
            const insertHistory = new sql.Request(transaction);

            insertHistory.input("Thang", sql.Int, month);
            insertHistory.input("Nam", sql.Int, year);

            await insertHistory.query(`
                INSERT INTO LichSuTaoDuLieuDienNuoc
                    (Thang, Nam, TrangThai, NgayTao)
                VALUES
                    (@Thang, @Nam, N'DANG_XU_LY', SYSDATETIME());
            `);
        }

        // 3. Random chỉ số và lưu toàn bộ trong một transaction.
        const generateRequest = new sql.Request(transaction);

        generateRequest.input(
            "KyBatDau",
            sql.Date,
            kyBatDau
        );

        generateRequest.input(
            "KyKetThuc",
            sql.Date,
            kyKetThuc
        );

        const result = await generateRequest.query(`
            ;WITH CongToHopLe AS (
                SELECT
                    ct.MaCongTo,
                    ct.LoaiCongTo,
                    hd.MaHopDong,
                    bg.MaBangGia,
                    bg.DonGia,

                    ISNULL(
                        cs.TrangThaiChiSoCu,
                        CAST(
                            FLOOR(RAND(CHECKSUM(NEWID())) * 900) + 100
                            AS DECIMAL(18,3)
                        )
                    ) AS ChiSoCu,

                    ISNULL(
                        cs.TrangThaiChiSoCu,
                        CAST(
                            FLOOR(RAND(CHECKSUM(NEWID())) * 900) + 100
                            AS DECIMAL(18,3)
                        )
                    ) AS ChiSoCuDuPhong

                FROM CongToDienNuoc ct

                INNER JOIN HopDong hd
                    ON hd.MaMatBang = ct.MaMatBang
                    AND hd.TrangThai <> 'DA_HUY'
                    AND hd.NgayBatDau < @KyKetThuc
                    AND hd.NgayKetThuc >= @KyBatDau

                CROSS APPLY (
                    SELECT TOP 1
                        b.MaBangGia,
                        b.DonGia
                    FROM BangGiaDichVu b
                    INNER JOIN DichVu d
                        ON d.MaDichVu = b.MaDichVu
                    WHERE d.LoaiDichVu = ct.LoaiCongTo
                      AND d.TrangThai = 'HOAT_DONG'
                      AND b.NgayHieuLuc <= @KyBatDau
                      AND (
                          b.NgayHetHieuLuc IS NULL
                          OR b.NgayHetHieuLuc >= @KyBatDau
                      )
                    ORDER BY b.NgayHieuLuc DESC
                ) bg

                OUTER APPLY (
                    SELECT TOP 1
                        csm.ChiSoMoi AS TrangThaiChiSoCu
                    FROM ChiSoDienNuoc csm
                    WHERE csm.MaCongTo = ct.MaCongTo
                      AND csm.KyBatDau < @KyBatDau
                    ORDER BY csm.KyBatDau DESC
                ) cs

                WHERE ct.TrangThai = 'DANG_SU_DUNG'
                  AND ct.NgayLapDat < @KyKetThuc
                  AND (
                      ct.NgayNgungSuDung IS NULL
                      OR ct.NgayNgungSuDung >= @KyBatDau
                  )
            )

            INSERT INTO ChiSoDienNuoc (
                MaCongTo,
                MaHopDong,
                MaBangGia,
                KyBatDau,
                KyKetThuc,
                NgayGhi,
                ChiSoCu,
                ChiSoMoi,
                DonGiaApDung,
                GhiChu
            )
            SELECT
                c.MaCongTo,
                c.MaHopDong,
                c.MaBangGia,
                @KyBatDau,
                @KyKetThuc,
                SYSDATETIME(),
                c.ChiSoCu,
                c.ChiSoCu + r.MucTieuThu,
                c.DonGia,
                N'Dữ liệu điện nước được tạo tự động'
            FROM CongToHopLe c

            CROSS APPLY (
                SELECT
                    CASE
                        WHEN c.LoaiCongTo = 'DIEN'
                            THEN FLOOR(RAND(CHECKSUM(NEWID())) * 251) + 50
                        ELSE
                            FLOOR(RAND(CHECKSUM(NEWID())) * 28) + 3
                    END AS MucTieuThu
            ) r;
             `);

            
            const soBanGhi = result.rowsAffected.reduce(
                (total, value) => total + value,
                0
            );

            // 4. Cập nhật lịch sử thành công.
            const completeRequest = new sql.Request(transaction);

            completeRequest.input("Thang", sql.Int, month);
            completeRequest.input("Nam", sql.Int, year);

            await completeRequest.query(`
                UPDATE LichSuTaoDuLieuDienNuoc
                SET TrangThai = N'THANH_CONG',
                    NgayHoanThanh = SYSDATETIME()
                WHERE Thang = @Thang
                  AND Nam = @Nam;
            `);

            // 5. Commit toàn bộ.
            await transaction.commit();
            transactionStarted = false;

            console.log(
                `[UTILITY] Đã tạo ${soBanGhi} chỉ số cho ${month}/${year}`
            );

            return {
                success: true,
                skipped: false,
                month,
                year,
                total: soBanGhi,
                message: "Tạo dữ liệu điện nước thành công."
            };
    } catch (error) {

        if (transactionStarted) {
            try {
                await transaction.rollback();
                transactionStarted = false;
            } catch (rollbackError) {
                console.error(
                    "[UTILITY] Lỗi rollback:",
                    rollbackError
                );
            }
        }

        // Ghi nhận thất bại sau rollback bằng transaction riêng.
        try {
            const failureRequest = pool.request();

            failureRequest.input("Thang", sql.Int, month);
            failureRequest.input("Nam", sql.Int, year);

            await failureRequest.query(`
                UPDATE LichSuTaoDuLieuDienNuoc
                SET TrangThai = N'THAT_BAI',
                    NgayHoanThanh = SYSDATETIME()
                WHERE Thang = @Thang
                  AND Nam = @Nam
                  AND TrangThai = N'DANG_XU_LY';
            `);
        } catch (historyError) {
            console.error(
                "[UTILITY] Không thể ghi lịch sử thất bại:",
                historyError
            );
        }

        console.error(
            "[UTILITY] Lỗi tạo dữ liệu điện nước:",
            error
        );

        throw error;
    }
};
