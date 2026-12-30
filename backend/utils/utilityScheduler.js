import sql from "mssql";
import { connectDB } from "../config/database.js";

// ============================================================
// 1. TẠO DỮ LIỆU ĐIỆN NƯỚC HÀNG THÁNG
// ============================================================

export const generateMonthlyUtilityData = async ({ month, year }) => {

    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    const kyBatDau = new Date(Date.UTC(year, month - 1, 1));
    const kyKetThuc = new Date(Date.UTC(year, month, 1));

    let transactionStarted = false;

    try {
        // SERIALIZABLE giúp hạn chế hai tiến trình cùng tạo một kỳ.
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        transactionStarted = true;

        // =====================================================
        // 1. KIỂM TRA LỊCH SỬ TẠO DỮ LIỆU
        // =====================================================

        const historyRequest = new sql.Request(transaction);

        historyRequest.input("Thang", sql.Int, month);
        historyRequest.input("Nam", sql.Int, year);

        const history = await historyRequest.query(`
            SELECT MaLichSu, TrangThai
            FROM LichSuTaoDuLieuDienNuoc
                WITH (UPDLOCK, HOLDLOCK)
            WHERE Thang = @Thang
              AND Nam = @Nam;
        `);

        if (history.recordset.length > 0) {

            const oldHistory = history.recordset[0];

            // Nếu đã tạo thành công thì bỏ qua.
            if (oldHistory.TrangThai === "THANH_CONG") {

                await transaction.rollback();
                transactionStarted = false;

                return {
                    success: true,
                    skipped: true,
                    message: `Dữ liệu tháng ${month}/${year} đã được tạo.`
                };
            }

            // Nếu đang xử lý thì không chạy tiếp.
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

            // =================================================
            // 2. TẠO LỊCH SỬ LẦN ĐẦU
            // =================================================

            const insertHistory = new sql.Request(transaction);

            insertHistory.input("Thang", sql.Int, month);
            insertHistory.input("Nam", sql.Int, year);

            await insertHistory.query(`
                INSERT INTO LichSuTaoDuLieuDienNuoc (
                    Thang,
                    Nam,
                    TrangThai,
                    NgayTao
                )
                VALUES (
                    @Thang,
                    @Nam,
                    N'DANG_XU_LY',
                    SYSDATETIME()
                );
            `);
        }

        // =====================================================
        // 3. TẠO NGẪU NHIÊN CHỈ SỐ ĐIỆN NƯỚC
        // =====================================================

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
                            THEN FLOOR(
                                RAND(CHECKSUM(NEWID())) * 251
                            ) + 50

                        ELSE FLOOR(
                            RAND(CHECKSUM(NEWID())) * 28
                        ) + 3

                    END AS MucTieuThu
            ) r;
        `);

        const soBanGhi = result.rowsAffected.reduce(
            (total, value) => total + value,
            0
        );

        // =====================================================
        // 4. CẬP NHẬT LỊCH SỬ THÀNH CÔNG
        // =====================================================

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

        // =====================================================
        // 5. COMMIT TOÀN BỘ
        // =====================================================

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

        // =====================================================
        // ROLLBACK NẾU CÓ LỖI
        // =====================================================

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

        // =====================================================
        // GHI NHẬN THẤT BẠI SAU ROLLBACK
        // =====================================================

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


// ============================================================
// 2. TỔNG HỢP HÓA ĐƠN HÀNG THÁNG
// ============================================================

export const generateMonthlyInvoices = async ({ month, year }) => {

    // ========================================================
    // 1. KIỂM TRA THÁNG VÀ NĂM
    // ========================================================

    if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12 ||
        !Number.isInteger(year) ||
        year < 2000
    ) {
        throw new Error(
            "Tháng hoặc năm lập hóa đơn không hợp lệ."
        );
    }

    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    const kyBatDau = new Date(Date.UTC(year, month - 1, 1));
    const kyKetThuc = new Date(Date.UTC(year, month, 1));

    let transactionStarted = false;

    // Danh sách tài khoản nhận thông báo realtime.
    const recipients = new Set();

    // Số lượng thông báo đã tạo.
    let totalNotifications = 0;

    try {

        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        transactionStarted = true;

        const request = new sql.Request(transaction);

        request.input("Thang", sql.Int, month);
        request.input("Nam", sql.Int, year);
        request.input("KyBatDau", sql.Date, kyBatDau);
        request.input("KyKetThuc", sql.Date, kyKetThuc);

        // =====================================================
        // 2. KIỂM TRA ADMIN GỬI THÔNG BÁO
        // =====================================================

        const adminResult = await request.query(`
            SELECT TOP 1 MaTaiKhoan
            FROM TaiKhoan
            WHERE MaVaiTro = 4
              AND TrangThai = 1
            ORDER BY MaTaiKhoan;
        `);

        if (!adminResult.recordset.length) {
            throw new Error(
                "Không tìm thấy tài khoản Admin đang hoạt động."
            );
        }

        const adminId = adminResult.recordset[0].MaTaiKhoan;

        // =====================================================
        // 3. KIỂM TRA DỮ LIỆU ĐIỆN NƯỚC ĐÃ TẠO THÀNH CÔNG
        // =====================================================

        const utilityResult = await request.query(`
            SELECT TrangThai
            FROM LichSuTaoDuLieuDienNuoc
            WHERE Thang = @Thang
              AND Nam = @Nam;
        `);

        if (
            !utilityResult.recordset.length ||
            utilityResult.recordset[0].TrangThai !== "THANH_CONG"
        ) {
            throw new Error(
                `Dữ liệu điện nước kỳ ${month}/${year} chưa hoàn thành.`
            );
        }

        // =====================================================
        // 4. TẠO BẢNG TẠM CHỨA HÓA ĐƠN MỚI
        // =====================================================

        await request.batch(`
            CREATE TABLE #NewInvoices (
                MaHoaDon INT NOT NULL,
                MaHopDong INT NOT NULL
            );
        `);

        // =====================================================
        // 5. TẠO HÓA ĐƠN CHO CÁC HỢP ĐỒNG ĐỦ ĐIỀU KIỆN
        // =====================================================

        await request.batch(`
            INSERT INTO HoaDon (
                MaHopDong,
                NgayLap,
                ThangThanhToan,
                HanThanhToan,
                TongTien,
                TrangThai,
                GhiChu
            )

            OUTPUT
                INSERTED.MaHoaDon,
                INSERTED.MaHopDong

            INTO #NewInvoices (
                MaHoaDon,
                MaHopDong
            )

            SELECT
                hd.MaHopDong,
                SYSDATETIME(),
                @KyBatDau,

                DATEADD(
                    DAY,
                    14,
                    DATEADD(MONTH, 1, @KyBatDau)
                ),

                0,
                'CHUA_THANH_TOAN',
                N'Hóa đơn tự động được tổng hợp hàng tháng.'

            FROM HopDong hd WITH (UPDLOCK, HOLDLOCK)

            WHERE hd.TrangThai <> 'DA_HUY'

              AND hd.NgayBatDau < @KyKetThuc
              AND hd.NgayKetThuc >= @KyBatDau

              AND NOT EXISTS (
                  SELECT 1
                  FROM HoaDon old
                  WHERE old.MaHopDong = hd.MaHopDong
                    AND old.ThangThanhToan = @KyBatDau
              );
        `);

        // =====================================================
        // 6. TẠO BẢNG TẠM LIÊN KẾT HÓA ĐƠN VÀ MẶT BẰNG
        // =====================================================

        await request.batch(`
            CREATE TABLE #InvoiceMap (
                MaHoaDon INT NOT NULL,
                MaHopDong INT NOT NULL,
                MaMatBang INT NOT NULL,
                UnitCode VARCHAR(20) NOT NULL
            );

            INSERT INTO #InvoiceMap (
                MaHoaDon,
                MaHopDong,
                MaMatBang,
                UnitCode
            )

            SELECT
                n.MaHoaDon,
                n.MaHopDong,
                hd.MaMatBang,
                mb.MaSo

            FROM #NewInvoices n

            INNER JOIN HopDong hd
                ON hd.MaHopDong = n.MaHopDong

            INNER JOIN MatBang mb
                ON mb.MaMatBang = hd.MaMatBang;
        `);

        // =====================================================
        // 7. TIỀN THUÊ MẶT BẰNG
        // =====================================================

        await request.batch(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )

            SELECT
                i.MaHoaDon,

                CONCAT(
                    N'Tiền thuê mặt bằng - ',
                    i.UnitCode
                ),

                1,
                hd.GiaThue,
                hd.GiaThue

            FROM #InvoiceMap i

            INNER JOIN HopDong hd
                ON hd.MaHopDong = i.MaHopDong;
        `);

        // =====================================================
        // 8. TIỀN ĐIỆN
        // =====================================================

        await request.batch(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                MaChiSoDienNuoc,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )

            SELECT
                i.MaHoaDon,
                cs.MaChiSo,

                CONCAT(
                    N'Tiền điện - ',
                    i.UnitCode
                ),

                cs.SoTieuThu,
                cs.DonGiaApDung,
                cs.ThanhTien

            FROM #InvoiceMap i

            INNER JOIN CongToDienNuoc ct
                ON ct.MaMatBang = i.MaMatBang
               AND ct.LoaiCongTo = 'DIEN'

            INNER JOIN ChiSoDienNuoc cs
                ON cs.MaCongTo = ct.MaCongTo
               AND cs.MaHopDong = i.MaHopDong
               AND cs.KyBatDau = @KyBatDau
               AND cs.KyKetThuc = @KyKetThuc;
        `);

        // =====================================================
        // 9. TIỀN NƯỚC
        // =====================================================

        await request.batch(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                MaChiSoDienNuoc,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )

            SELECT
                i.MaHoaDon,
                cs.MaChiSo,

                CONCAT(
                    N'Tiền nước - ',
                    i.UnitCode
                ),

                cs.SoTieuThu,
                cs.DonGiaApDung,
                cs.ThanhTien

            FROM #InvoiceMap i

            INNER JOIN CongToDienNuoc ct
                ON ct.MaMatBang = i.MaMatBang
               AND ct.LoaiCongTo = 'NUOC'

            INNER JOIN ChiSoDienNuoc cs
                ON cs.MaCongTo = ct.MaCongTo
               AND cs.MaHopDong = i.MaHopDong
               AND cs.KyBatDau = @KyBatDau
               AND cs.KyKetThuc = @KyKetThuc;
        `);

        // =====================================================
        // 10. CÁC DỊCH VỤ ĐÃ ĐĂNG KÝ VÀ ĐƯỢC DUYỆT
        // =====================================================

        await request.batch(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                MaDangKyDichVu,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )

            SELECT
                i.MaHoaDon,
                dk.MaDangKy,

                CONCAT(
                    dv.TenDichVu,
                    N' - ',
                    i.UnitCode
                ),

                dk.SoLuong,
                dk.DonGia,
                dk.SoLuong * dk.DonGia

            FROM #InvoiceMap i

            INNER JOIN DangKyDichVu dk
                ON dk.MaHopDong = i.MaHopDong
               AND dk.TrangThai = 'DA_DUYET'

            INNER JOIN DichVu dv
                ON dv.MaDichVu = dk.MaDichVu

            WHERE dk.NgayBatDau <= @KyBatDau

              AND (
                  dk.NgayKetThuc IS NULL
                  OR dk.NgayKetThuc >= @KyBatDau
              );
        `);

        // =====================================================
        // 11. PHÍ GỬI XE
        // =====================================================

        await request.batch(`
            INSERT INTO ChiTietHoaDon (
                MaHoaDon,
                MaDangKyGuiXe,
                TenKhoanThu,
                SoLuong,
                DonGia,
                ThanhTien
            )

            SELECT
                i.MaHoaDon,
                gx.MaDangKyGuiXe,

                CONCAT(
                    N'Phí gửi ',
                    CASE
                        WHEN pt.LoaiPhuongTien = 'XE_MAY'
                            THEN N'xe máy'
                        ELSE N'ô tô'
                    END,
                    N' - ',
                    i.UnitCode
                ),

                1,
                gx.DonGiaThang,
                gx.DonGiaThang

            FROM #InvoiceMap i

            INNER JOIN DangKyGuiXe gx
                ON gx.MaHopDong = i.MaHopDong
               AND gx.TrangThai = 'DANG_GUI'

            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = gx.MaPhuongTien

            WHERE gx.NgayBatDau <= @KyBatDau

              AND (
                  gx.NgayKetThuc IS NULL
                  OR gx.NgayKetThuc >= @KyBatDau
              );
        `);

        // =====================================================
        // 12. CẬP NHẬT TỔNG TIỀN HÓA ĐƠN
        // =====================================================

        await request.batch(`
            UPDATE hd

            SET hd.TongTien = ISNULL(x.TongTien, 0)

            FROM HoaDon hd

            INNER JOIN #NewInvoices i
                ON i.MaHoaDon = hd.MaHoaDon

            OUTER APPLY (
                SELECT SUM(ct.ThanhTien) AS TongTien

                FROM ChiTietHoaDon ct

                WHERE ct.MaHoaDon = hd.MaHoaDon
            ) x;
        `);

        // =====================================================
        // 13. LẤY DANH SÁCH HÓA ĐƠN MỚI
        // =====================================================

        const invoiceRows = await request.batch(`
            SELECT
                i.MaHoaDon,
                i.MaHopDong,
                hd.TongTien,
                mb.MaSo,
                h.MaCuDan,
                h.MaCongTy

            FROM #NewInvoices i

            INNER JOIN HoaDon hd
                ON hd.MaHoaDon = i.MaHoaDon

            INNER JOIN HopDong h
                ON h.MaHopDong = i.MaHopDong

            INNER JOIN MatBang mb
                ON mb.MaMatBang = h.MaMatBang;
        `);

        // =====================================================
        // 14. TẠO THÔNG BÁO WEBSITE CHO TỪNG HÓA ĐƠN
        // =====================================================

        for (const invoice of invoiceRows.recordset) {

            // -------------------------------------------------
            // 14.1. TÌM TÀI KHOẢN NHẬN THÔNG BÁO
            // -------------------------------------------------

            const recipientRequest = new sql.Request(transaction);

            recipientRequest.input(
                "MaCuDan",
                sql.Int,
                invoice.MaCuDan ?? null
            );

            recipientRequest.input(
                "MaCongTy",
                sql.Int,
                invoice.MaCongTy ?? null
            );

            const recipientResult = await recipientRequest.query(`
                SELECT DISTINCT tk.MaTaiKhoan

                FROM TaiKhoan tk

                WHERE tk.TrangThai = 1

                  AND (
                      (
                          @MaCuDan IS NOT NULL
                          AND tk.MaCuDan = @MaCuDan
                      )

                      OR

                      (
                          @MaCongTy IS NOT NULL
                          AND tk.MaCongTy = @MaCongTy
                      )
                  );
            `);

            if (!recipientResult.recordset.length) {

                console.warn(
                    `[INVOICE] Hóa đơn ${invoice.MaHoaDon} chưa có tài khoản nhận thông báo.`
                );

                continue;
            }

            // -------------------------------------------------
            // 14.2. TẠO THÔNG BÁO
            // -------------------------------------------------

            const notificationRequest =
                new sql.Request(transaction);

            notificationRequest.input(
                "AdminId",
                sql.Int,
                adminId
            );

            notificationRequest.input(
                "TieuDe",
                sql.NVarChar(200),
                "Hóa đơn mới đã được tạo"
            );

            notificationRequest.input(
                "NoiDung",
                sql.NVarChar(sql.MAX),
                `Hóa đơn tháng ${String(month).padStart(2, "0")}/${year} cho mặt bằng ${invoice.MaSo} đã được lập. Tổng tiền: ${Number(invoice.TongTien).toLocaleString("vi-VN")} VNĐ. Vui lòng đăng nhập để xem chi tiết.`
            );

            notificationRequest.input(
                "LoaiThongBao",
                sql.VarChar(30),
                "HOA_DON"
            );

            const notificationResult =
                await notificationRequest.query(`
                    INSERT INTO ThongBao (
                        MaTaiKhoanNguoiGui,
                        TieuDe,
                        NoiDung,
                        LoaiThongBao
                    )

                    OUTPUT INSERTED.MaThongBao

                    VALUES (
                        @AdminId,
                        @TieuDe,
                        @NoiDung,
                        @LoaiThongBao
                    );
                `);

            const maThongBao =
                notificationResult.recordset[0].MaThongBao;

            // -------------------------------------------------
            // 14.3. THÊM NGƯỜI NHẬN THÔNG BÁO
            // -------------------------------------------------

            for (const recipient of recipientResult.recordset) {

                recipients.add(recipient.MaTaiKhoan);

                const receiverRequest =
                    new sql.Request(transaction);

                receiverRequest.input(
                    "MaThongBao",
                    sql.Int,
                    maThongBao
                );

                receiverRequest.input(
                    "MaTaiKhoan",
                    sql.Int,
                    recipient.MaTaiKhoan
                );

                await receiverRequest.query(`
                    INSERT INTO NguoiNhanThongBao (
                        MaThongBao,
                        MaTaiKhoan
                    )

                    VALUES (
                        @MaThongBao,
                        @MaTaiKhoan
                    );
                `);

                totalNotifications++;
            }
        }

        // =====================================================
        // 15. THỐNG KÊ HÓA ĐƠN
        // =====================================================

        const summaryResult = await request.batch(`
            SELECT
                COUNT(*) AS TotalInvoices,

                ISNULL(
                    SUM(hd.TongTien),
                    0
                ) AS TotalAmount

            FROM #NewInvoices i

            INNER JOIN HoaDon hd
                ON hd.MaHoaDon = i.MaHoaDon;
        `);

        const summary = summaryResult.recordset[0];

        // =====================================================
        // 16. COMMIT TRANSACTION
        // =====================================================

        await transaction.commit();
        transactionStarted = false;

        console.log(
            `[INVOICE] Đã tạo ${summary.TotalInvoices} hóa đơn kỳ ${month}/${year}.`
        );

        // =====================================================
        // 17. TRẢ KẾT QUẢ
        // =====================================================

        return {
            success: true,

            month,
            year,

            total: Number(summary.TotalInvoices || 0),

            totalAmount: Number(summary.TotalAmount || 0),

            notifications: totalNotifications,

            recipients: [...recipients],

            message: "Tổng hợp hóa đơn thành công."
        };

    } catch (error) {

        // =====================================================
        // ROLLBACK NẾU CÓ LỖI
        // =====================================================

        if (transactionStarted) {

            try {
                await transaction.rollback();

            } catch (rollbackError) {
                console.error(
                    "[INVOICE] Lỗi rollback:",
                    rollbackError
                );
            }
        }

        console.error(
            "[INVOICE] Lỗi tổng hợp hóa đơn:",
            error
        );

        throw error;
    }
};