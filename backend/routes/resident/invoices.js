import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const roundMoney = (value) =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

// Trạng thái phải khớp với CHECK constraint của HoaDon.
const INVOICE_STATUS = {
    UNPAID: "CHUA_THANH_TOAN",
    PARTIAL: "THANH_TOAN_MOT_PHAN",
    PAID: "DA_THANH_TOAN",
    OVERDUE: "QUA_HAN",
    CANCELLED: "DA_HUY"
};


// =====================================================
// API 1: LẤY DANH SÁCH HÓA ĐƠN CỦA CƯ DÂN
// GET /api/resident/invoices
// =====================================================

router.get("/invoices", async (req, res) => {
    try {
        const maCuDan = Number(req.user?.maCuDan);

        if (!Number.isInteger(maCuDan) || maCuDan <= 0) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    hd.MaHoaDon,
                    hd.MaHopDong,
                    hd.NgayLap,
                    hd.ThangThanhToan,
                    hd.HanThanhToan,
                    hd.TongTien,
                    hd.GhiChu,

                    ISNULL(tt.DaThanhToan, 0) AS DaThanhToan,

                    CASE
                        WHEN hd.TrangThai = N'DA_HUY'
                            THEN N'DA_HUY'

                        WHEN ISNULL(tt.DaThanhToan, 0) >= ISNULL(hd.TongTien, 0)
                            THEN N'DA_THANH_TOAN'

                        WHEN ISNULL(tt.DaThanhToan, 0) > 0
                            THEN N'THANH_TOAN_MOT_PHAN'

                        WHEN hd.HanThanhToan < CAST(GETDATE() AS DATE)
                            THEN N'QUA_HAN'

                        ELSE N'CHUA_THANH_TOAN'
                    END AS TrangThai,

                    CASE
                        WHEN hd.TrangThai = N'DA_HUY'
                            THEN 0

                        ELSE
                            CASE
                                WHEN ISNULL(hd.TongTien, 0)
                                     - ISNULL(tt.DaThanhToan, 0) < 0
                                    THEN 0

                                ELSE ISNULL(hd.TongTien, 0)
                                     - ISNULL(tt.DaThanhToan, 0)
                            END
                    END AS SoTienConLai

                FROM HoaDon hd

                INNER JOIN HopDong h
                    ON hd.MaHopDong = h.MaHopDong

                OUTER APPLY (
                    SELECT
                        CASE
                            -- Hỗ trợ hóa đơn cũ đã đánh dấu thanh toán
                            -- nhưng chưa có lịch sử giao dịch.
                            WHEN hd.TrangThai = N'DA_THANH_TOAN'
                                THEN ISNULL(hd.TongTien, 0)

                            ELSE ISNULL(SUM(t.SoTien), 0)
                        END AS DaThanhToan

                    FROM ThanhToan t

                    WHERE t.MaHoaDon = hd.MaHoaDon
                      AND t.TrangThai = N'THANH_CONG'
                ) tt

                WHERE h.MaCuDan = @maCuDan

                ORDER BY
                    hd.NgayLap DESC,
                    hd.MaHoaDon DESC
            `);

        return res.status(200).json({
            success: true,
            data: result.recordset
        });

    } catch (error) {
        console.error("Lỗi lấy hóa đơn cư dân:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy danh sách hóa đơn."
        });
    }
});


// =====================================================
// API 2: THANH TOÁN HÓA ĐƠN
// POST /api/resident/invoices/:maHoaDon/pay
// =====================================================

router.post("/invoices/:maHoaDon/pay", async (req, res) => {
    let transaction;
    let transactionStarted = false;

    try {

        // -------------------------------------------------
        // 1. XÁC ĐỊNH NGƯỜI THANH TOÁN
        // -------------------------------------------------

        const maCuDan = Number(req.user?.maCuDan);
        const maTaiKhoan = Number(req.user?.id);
        const maHoaDon = Number(req.params.maHoaDon);

        if (
            !Number.isInteger(maCuDan) ||
            maCuDan <= 0
        ) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }

        if (
            !Number.isInteger(maTaiKhoan) ||
            maTaiKhoan <= 0
        ) {
            return res.status(401).json({
                success: false,
                message: "Không xác định được tài khoản thanh toán."
            });
        }

        if (
            !Number.isInteger(maHoaDon) ||
            maHoaDon <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Mã hóa đơn không hợp lệ."
            });
        }

        const pool = await connectDB();

        transaction = new sql.Transaction(pool);


        // =================================================
        // 2. BẮT ĐẦU TRANSACTION
        // =================================================

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        transactionStarted = true;


        // =================================================
        // 3. LẤY HÓA ĐƠN VÀ KHÓA BẢN GHI
        // =================================================

        const invoiceResult = await new sql.Request(transaction)
            .input("MaHoaDon", sql.Int, maHoaDon)
            .input("MaCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    hd.MaHoaDon,
                    hd.MaHopDong,
                    hd.TongTien,
                    hd.TrangThai,

                    h.MaCuDan,

                    cd.HoTen AS TenCuDan,

                    ISNULL(tt.DaThanhToan, 0) AS DaThanhToan

                FROM HoaDon hd WITH (UPDLOCK, HOLDLOCK)

                INNER JOIN HopDong h
                    ON h.MaHopDong = hd.MaHopDong

                LEFT JOIN CuDan cd
                    ON cd.MaCuDan = h.MaCuDan

                OUTER APPLY (
                    SELECT
                        CASE
                            WHEN hd.TrangThai = N'DA_THANH_TOAN'
                                THEN ISNULL(hd.TongTien, 0)

                            ELSE ISNULL(SUM(t.SoTien), 0)
                        END AS DaThanhToan

                    FROM ThanhToan t

                    WHERE t.MaHoaDon = hd.MaHoaDon
                      AND t.TrangThai = N'THANH_CONG'
                ) tt

                WHERE hd.MaHoaDon = @MaHoaDon
                  AND h.MaCuDan = @MaCuDan
            `);

        const invoice = invoiceResult.recordset[0];

        if (!invoice) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hóa đơn của cư dân."
            });
        }


        // =================================================
        // 4. KIỂM TRA TRẠNG THÁI HÓA ĐƠN
        // =================================================

        if (
            String(invoice.TrangThai)
                .trim()
                .toUpperCase() === INVOICE_STATUS.CANCELLED
        ) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Không thể thanh toán hóa đơn đã bị hủy."
            });
        }

        const tongTien = roundMoney(invoice.TongTien);

        const daThanhToan = roundMoney(
            invoice.DaThanhToan
        );

        if (
            !Number.isFinite(tongTien) ||
            tongTien <= 0
        ) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Tổng tiền hóa đơn không hợp lệ."
            });
        }

        const soTienConLai = roundMoney(
            Math.max(0, tongTien - daThanhToan)
        );

        if (soTienConLai <= 0) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: "Hóa đơn này đã được thanh toán đầy đủ."
            });
        }


        // =================================================
        // 5. XÁC ĐỊNH SỐ TIỀN THANH TOÁN
        // =================================================

        const amountRaw =
            req.body?.soTien ??
            req.body?.SoTien ??
            req.body?.amount;

        const soTienThanhToan =
            amountRaw === undefined || amountRaw === null
                ? soTienConLai
                : roundMoney(amountRaw);

        if (
            !Number.isFinite(soTienThanhToan) ||
            soTienThanhToan <= 0
        ) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Số tiền thanh toán không hợp lệ."
            });
        }

        if (soTienThanhToan > soTienConLai) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Số tiền thanh toán vượt quá số tiền còn nợ.",
                data: {
                    soTienConLai
                }
            });
        }

        const phuongThuc =
            typeof req.body?.phuongThuc === "string" &&
            req.body.phuongThuc.trim()
                ? req.body.phuongThuc.trim()
                : "CHUYEN_KHOAN";

        if (phuongThuc.length > 30) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "Phương thức thanh toán quá dài."
            });
        }


        // =================================================
        // 6. LƯU GIAO DỊCH VÀO THANHTOAN
        // =================================================

        const paymentResult = await new sql.Request(transaction)
            .input("MaHoaDon", sql.Int, maHoaDon)
            .input(
                "SoTien",
                sql.Decimal(18, 2),
                soTienThanhToan
            )
            .input(
                "PhuongThuc",
                sql.VarChar(30),
                phuongThuc
            )
            .query(`
                INSERT INTO ThanhToan (
                    MaHoaDon,
                    NgayThanhToan,
                    SoTien,
                    PhuongThuc,
                    TrangThai
                )
                VALUES (
                    @MaHoaDon,
                    GETDATE(),
                    @SoTien,
                    @PhuongThuc,
                    'THANH_CONG'
                );

                SELECT CAST(SCOPE_IDENTITY() AS INT)
                    AS MaThanhToan;
            `);

        const maThanhToan =
            paymentResult.recordset[0]?.MaThanhToan ?? null;


        // =================================================
        // 7. TÍNH LẠI SỐ TIỀN THANH TOÁN
        // =================================================

        const tongDaThanhToanMoi = roundMoney(
            daThanhToan + soTienThanhToan
        );

        const conLaiMoi = roundMoney(
            Math.max(0, tongTien - tongDaThanhToanMoi)
        );

        // LƯU Ý: DA_THANH_TOAN (có chữ H).
        const trangThaiMoi =
            conLaiMoi <= 0
                ? INVOICE_STATUS.PAID
                : INVOICE_STATUS.PARTIAL;


        // =================================================
        // 8. CẬP NHẬT HÓA ĐƠN
        // =================================================

        await new sql.Request(transaction)
            .input("MaHoaDon", sql.Int, maHoaDon)
            .input(
                "TrangThai",
                sql.NVarChar(30),
                trangThaiMoi
            )
            .query(`
                UPDATE HoaDon
                SET TrangThai = @TrangThai
                WHERE MaHoaDon = @MaHoaDon
            `);


        // =================================================
        // 9. TẠO THÔNG BÁO PERSISTENT CHO ADMIN
        // =================================================

        const adminResult = await new sql.Request(transaction)
            .query(`
                SELECT MaTaiKhoan
                FROM TaiKhoan
                WHERE MaVaiTro = 4
                  AND TrangThai = 1
            `);

        const adminAccounts = adminResult.recordset || [];

        let maThongBao = null;
        let soAdminNhan = 0;

        const tenCuDan =
            invoice.TenCuDan || "Cư dân";

        const soTienFormat =
            soTienThanhToan.toLocaleString("vi-VN");

        const conLaiFormat =
            conLaiMoi.toLocaleString("vi-VN");

        const tieuDe =
            "Cư dân vừa thanh toán hóa đơn";

        const noiDung =
            `${tenCuDan} đã thanh toán ${soTienFormat} VNĐ ` +
            `cho hóa đơn #${maHoaDon}. ` +
            (
                conLaiMoi > 0
                    ? `Số tiền còn thiếu: ${conLaiFormat} VNĐ.`
                    : "Hóa đơn đã được thanh toán đầy đủ."
            );

        const ngayDang = new Date();

        if (adminAccounts.length > 0) {

            // 9.1. TẠO NỘI DUNG THÔNG BÁO

            const notificationResult =
                await new sql.Request(transaction)
                    .input(
                        "MaTaiKhoanNguoiGui",
                        sql.Int,
                        maTaiKhoan
                    )
                    .input(
                        "TieuDe",
                        sql.NVarChar(200),
                        tieuDe
                    )
                    .input(
                        "NoiDung",
                        sql.NVarChar(sql.MAX),
                        noiDung
                    )
                    .input(
                        "LoaiThongBao",
                        sql.VarChar(30),
                        "THANH_TOAN"
                    )
                    .query(`
                        INSERT INTO ThongBao (
                            MaTaiKhoanNguoiGui,
                            TieuDe,
                            NoiDung,
                            LoaiThongBao,
                            NgayDang,
                            TrangThai
                        )
                        VALUES (
                            @MaTaiKhoanNguoiGui,
                            @TieuDe,
                            @NoiDung,
                            @LoaiThongBao,
                            GETDATE(),
                            'HOAT_DONG'
                        );

                        SELECT CAST(SCOPE_IDENTITY() AS INT)
                            AS MaThongBao;
                    `);

            maThongBao =
                notificationResult.recordset[0]?.MaThongBao ?? null;


            // 9.2. GẮN THÔNG BÁO CHO ADMIN

            if (maThongBao) {
                const recipientResult =
                    await new sql.Request(transaction)
                        .input(
                            "MaThongBao",
                            sql.Int,
                            maThongBao
                        )
                        .query(`
                            INSERT INTO NguoiNhanThongBao (
                                MaThongBao,
                                MaTaiKhoan
                            )
                            SELECT
                                @MaThongBao,
                                MaTaiKhoan
                            FROM TaiKhoan
                            WHERE MaVaiTro = 4
                              AND TrangThai = 1;

                            SELECT @@ROWCOUNT AS SoNguoiNhan;
                        `);

                soAdminNhan =
                    Number(
                        recipientResult.recordset[0]?.SoNguoiNhan
                    ) || 0;
            }
        }


        // =================================================
        // 10. COMMIT TOÀN BỘ GIAO DỊCH
        // =================================================

        await transaction.commit();

        transactionStarted = false;


        // =================================================
        // 11. TẠO DỮ LIỆU SOCKET.IO
        // =================================================

        const notification = {
            MaThongBao: maThongBao,
            MaHoaDon: maHoaDon,
            MaThanhToan: maThanhToan,

            MaTaiKhoanNguoiGui: maTaiKhoan,

            TieuDe: tieuDe,
            NoiDung: noiDung,
            LoaiThongBao: "THANH_TOAN",

            NgayDang: ngayDang,
            TrangThai: "HOAT_DONG",
            daDoc: false,

            SoTienThanhToan: soTienThanhToan,
            DaThanhToan: tongDaThanhToanMoi,
            SoTienConLai: conLaiMoi,

            TrangThaiHoaDon: trangThaiMoi
        };

        const invoiceUpdated = {
            MaHoaDon: maHoaDon,
            MaHopDong: invoice.MaHopDong,

            TongTien: tongTien,
            DaThanhToan: tongDaThanhToanMoi,
            SoTienConLai: conLaiMoi,

            SoTienThanhToan: soTienThanhToan,

            TrangThai: trangThaiMoi,

            MaThanhToan: maThanhToan
        };


        // =================================================
        // 12. GỬI SOCKET.IO CHO ADMIN
        // =================================================

        try {
            emitToAdmins(
                "notification:new",
                notification
            );

            emitToAdmins(
                "invoice:updated",
                invoiceUpdated
            );

        } catch (socketError) {
            console.error(
                "Lỗi gửi Socket.IO đến Admin:",
                socketError
            );
        }


        // =================================================
        // 13. TRẢ KẾT QUẢ VỀ FRONTEND
        // =================================================

        return res.status(200).json({
            success: true,

            message:
                conLaiMoi > 0
                    ? "Thanh toán một phần thành công."
                    : "Thanh toán hóa đơn thành công.",

            data: {
                MaHoaDon: maHoaDon,
                MaThanhToan: maThanhToan,
                MaThongBao: maThongBao,

                TongTien: tongTien,
                DaThanhToan: tongDaThanhToanMoi,
                SoTienThanhToan: soTienThanhToan,
                SoTienConLai: conLaiMoi,

                TrangThai: trangThaiMoi,

                SoAdminNhanThongBao: soAdminNhan
            }
        });

    } catch (error) {

        // =================================================
        // 14. ROLLBACK NẾU CÓ LỖI
        // =================================================

        if (transactionStarted && transaction) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error(
                    "Lỗi rollback giao dịch:",
                    rollbackError
                );
            }
        }

        console.error(
            "Lỗi thanh toán hóa đơn cư dân:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Lỗi xử lý thanh toán hóa đơn."
        });
    }
});

export default router;