import { connectDB } from "../config/database.js";
import sql from "mssql";

/* =====================================================
   1. LẤY TOÀN BỘ CHI TIẾT MẶT BẰNG
   ===================================================== */

export const getFloorPlanDetailDAO = async (maMatBang) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`

            /* =========================================
               1. THÔNG TIN MẶT BẰNG
               ========================================= */

            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                mb.DienTich,
                mb.GiaThue,
                mb.TrangThai,
                mb.GhiChu,

                t.MaTang,
                t.SoTang,

                tn.MaToaNha,
                tn.TenToaNha,
                tn.DiaChi

            FROM MatBang mb

            INNER JOIN Tang t
                ON t.MaTang = mb.MaTang

            INNER JOIN ToaNha tn
                ON tn.MaToaNha = t.MaToaNha

            WHERE mb.MaMatBang = @MaMatBang;


            /* =========================================
               2. DANH SÁCH CƯ DÂN
               ========================================= */

            SELECT
                cdmb.MaCuDanMatBang,
                cd.MaCuDan,
                cd.HoTen,
                cd.SDT,
                cd.Email,
                cd.GioiTinh,

                cdmb.VaiTro,
                cdmb.NgayBatDau

            FROM CuDanMatBang cdmb

            INNER JOIN CuDan cd
                ON cd.MaCuDan = cdmb.MaCuDan

            WHERE cdmb.MaMatBang = @MaMatBang
                AND cdmb.NgayKetThuc IS NULL

            ORDER BY
                CASE
                    WHEN cdmb.VaiTro = N'CHU_HO' THEN 0
                    ELSE 1
                END,
                cd.HoTen;


            /* =========================================
               3. DANH SÁCH HỢP ĐỒNG
               ========================================= */

            SELECT
                hd.MaHopDong,
                hd.MaMatBang,
                hd.MaCuDan,
                hd.MaCongTy,

                hd.TenNguoiDaiDien,
                hd.SDTNguoiDaiDien,

                hd.NgayKy,
                hd.NgayBatDau,
                hd.NgayKetThuc,

                hd.GiaThue,
                hd.TienCoc,
                hd.TrangThai,

                cd.HoTen AS TenCuDan,
                ct.TenCongTy

            FROM HopDong hd

            LEFT JOIN CuDan cd
                ON cd.MaCuDan = hd.MaCuDan

            LEFT JOIN CongTy ct
                ON ct.MaCongTy = hd.MaCongTy

            WHERE hd.MaMatBang = @MaMatBang

            ORDER BY hd.MaHopDong DESC;


            /* =========================================
               4. DỊCH VỤ ĐÃ ĐĂNG KÝ
               ========================================= */

            SELECT
                dkdv.MaDangKy,
                dkdv.MaDichVu,

                dv.TenDichVu,
                dv.LoaiDichVu,
                dv.DonViTinh,

                dkdv.MaTaiKhoanNguoiDangKy,

                tk.HoTen AS NguoiDangKy,

                cd.HoTen AS TenCuDan,
                ct.TenCongTy,

                dkdv.MaHopDong,
                dkdv.NgayDangKy,
                dkdv.NgayBatDau,
                dkdv.NgayKetThuc,

                dkdv.SoLuong,
                dkdv.DonGia,
                dkdv.TrangThai,
                dkdv.GhiChu

            FROM DangKyDichVu dkdv

            INNER JOIN DichVu dv
                ON dv.MaDichVu = dkdv.MaDichVu

            LEFT JOIN TaiKhoan tk
                ON tk.MaTaiKhoan = dkdv.MaTaiKhoanNguoiDangKy

            LEFT JOIN CuDan cd
                ON cd.MaCuDan = tk.MaCuDan

            LEFT JOIN CongTy ct
                ON ct.MaCongTy = tk.MaCongTy

            WHERE dkdv.MaMatBang = @MaMatBang

            ORDER BY dkdv.NgayDangKy DESC;


            /* =========================================
               5. PHƯƠNG TIỆN VÀ CHỖ GỬI XE
               ========================================= */

            SELECT
                dkx.MaDangKyGuiXe,

                pt.MaPhuongTien,
                pt.BienSo,
                pt.LoaiPhuongTien,
                pt.NhanHieu,
                pt.MauSac,
                pt.TrangThai AS TrangThaiPhuongTien,

                dkx.MaHopDong,
                dkx.NgayBatDau,
                dkx.NgayKetThuc,
                dkx.DonGiaThang,
                dkx.TrangThai AS TrangThaiGuiXe,

                cd.HoTen AS ChuSoHuuCuDan,
                ct.TenCongTy AS ChuSoHuuCongTy,

                cdxe.MaChoDo,
                cdxe.MaSoCho,

                kv.MaKhuVuc,
                kv.TenKhuVuc

            FROM DangKyGuiXe dkx

            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dkx.MaPhuongTien

            LEFT JOIN ChoDoXe cdxe
                ON cdxe.MaChoDo = dkx.MaChoDo

            LEFT JOIN KhuVucGuiXe kv
                ON kv.MaKhuVuc = cdxe.MaKhuVuc

            LEFT JOIN CuDan cd
                ON cd.MaCuDan = pt.MaCuDan

            LEFT JOIN CongTy ct
                ON ct.MaCongTy = pt.MaCongTy

            LEFT JOIN HopDong hd
                ON hd.MaHopDong = dkx.MaHopDong

            WHERE hd.MaMatBang = @MaMatBang
               OR (
                    dkx.MaHopDong IS NULL
                    AND (
                        cd.MaCuDan IN (
                            SELECT MaCuDan
                            FROM CuDanMatBang
                            WHERE MaMatBang = @MaMatBang
                              AND NgayKetThuc IS NULL
                        )
                        OR EXISTS (
                            SELECT 1
                            FROM HopDong hd2
                            WHERE hd2.MaMatBang = @MaMatBang
                              AND hd2.MaCongTy = pt.MaCongTy
                        )
                    )
               )

            ORDER BY dkx.NgayBatDau DESC;


            /* =========================================
               6. CHỈ SỐ ĐIỆN VÀ NƯỚC
               ========================================= */

            SELECT
                ctdn.MaCongTo,
                ctdn.MaSoCongTo,
                ctdn.LoaiCongTo,
                ctdn.NgayLapDat,

                ctdn.TrangThai AS TrangThaiCongTo,

                cs.MaChiSo,
                cs.MaHopDong,

                cs.KyBatDau,
                cs.KyKetThuc,
                cs.NgayGhi,

                cs.ChiSoCu,
                cs.ChiSoMoi,

                cs.SoTieuThu,
                cs.DonGiaApDung,
                cs.ThanhTien

            FROM CongToDienNuoc ctdn

            OUTER APPLY (
                SELECT TOP 1
                    cs1.*

                FROM ChiSoDienNuoc cs1

                WHERE cs1.MaCongTo = ctdn.MaCongTo

                ORDER BY
                    cs1.KyKetThuc DESC,
                    cs1.MaChiSo DESC

            ) cs

            WHERE ctdn.MaMatBang = @MaMatBang

            ORDER BY ctdn.LoaiCongTo;


            /* =========================================
               7. HÓA ĐƠN VÀ THANH TOÁN
               ========================================= */

            SELECT
                hd.MaHopDong,
                hd.MaCuDan,
                hd.MaCongTy,

                h.MaHoaDon,
                h.NgayLap,
                h.ThangThanhToan,
                h.HanThanhToan,

                h.TongTien,
                h.TrangThai,

                ISNULL(tt.DaThanhToan, 0) AS DaThanhToan,

                CASE

                    WHEN h.TrangThai = 'DA_HUY'
                        THEN 'DA_HUY'

                    WHEN ISNULL(tt.DaThanhToan, 0) >= h.TongTien
                        THEN 'DA_THANH_TOAN'

                    WHEN ISNULL(tt.DaThanhToan, 0) > 0
                        THEN 'THANH_TOAN_MOT_PHAN'

                    WHEN h.HanThanhToan < CAST(GETDATE() AS DATE)
                        THEN 'QUA_HAN'

                    ELSE 'CHUA_THANH_TOAN'

                END AS TrangThaiThanhToan

            FROM HoaDon h

            INNER JOIN HopDong hd
                ON hd.MaHopDong = h.MaHopDong

            OUTER APPLY (

                SELECT
                    SUM(t.SoTien) AS DaThanhToan

                FROM ThanhToan t

                WHERE t.MaHoaDon = h.MaHoaDon
                    AND t.TrangThai = 'THANH_CONG'

            ) tt

            WHERE hd.MaMatBang = @MaMatBang

            ORDER BY
                h.ThangThanhToan DESC,
                h.MaHoaDon DESC;

        `);

    const sets = result.recordsets ?? [];

    return {
        matBang: sets[0]?.[0] ?? null,

        thanhVien: sets[1] ?? [],

        hopDong: sets[2] ?? [],

        dichVu: sets[3] ?? [],

        phuongTien: sets[4] ?? [],

        dienNuoc: {
            dien: (sets[5] ?? []).find(
                x => x.LoaiCongTo === "DIEN"
            ) ?? null,

            nuoc: (sets[5] ?? []).find(
                x => x.LoaiCongTo === "NUOC"
            ) ?? null
        },

        hoaDon: sets[6] ?? []
    };
};


/* =====================================================
   2. NHẮC NHỞ THANH TOÁN
   ===================================================== */


export const remindPaymentDAO = async (maMatBang) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    let transactionStarted = false;

    try {
        // Bắt đầu transaction
        await transaction.begin();
        transactionStarted = true;

        const request = new sql.Request(transaction);

        request.input("MaMatBang", sql.Int, maMatBang);

        const data = await request.query(`
            SELECT DISTINCT
                hd.MaHopDong,
                hd.MaCuDan,
                hd.MaCongTy,
                tk.MaTaiKhoan,
                h.MaHoaDon,
                h.ThangThanhToan,
                h.TongTien,
                ISNULL(tt.DaThanhToan, 0) AS DaThanhToan

            FROM HopDong hd

            INNER JOIN HoaDon h
                ON h.MaHopDong = hd.MaHopDong

            OUTER APPLY (
                SELECT SUM(t.SoTien) AS DaThanhToan
                FROM ThanhToan t
                WHERE t.MaHoaDon = h.MaHoaDon
                    AND t.TrangThai = 'THANH_CONG'
            ) tt

            LEFT JOIN TaiKhoan tk
                ON (
                    hd.MaCuDan IS NOT NULL
                    AND tk.MaCuDan = hd.MaCuDan
                )
                OR (
                    hd.MaCongTy IS NOT NULL
                    AND tk.MaCongTy = hd.MaCongTy
                )

            WHERE hd.MaMatBang = @MaMatBang
                AND h.TrangThai <> 'DA_HUY'
                AND ISNULL(tt.DaThanhToan, 0) < h.TongTien;
        `);

        const rows = data.recordset ?? [];

        const accountIds = [
            ...new Set(
                rows
                    .map(x => x.MaTaiKhoan)
                    .filter(id => id !== null && id !== undefined)
            )
        ];

        // Không có hóa đơn chưa thanh toán
        if (rows.length === 0) {
            await transaction.rollback();
            transactionStarted = false;

            return {
                success: false,
                reason: "NO_UNPAID_INVOICE",
                message: "Mặt bằng này không có hóa đơn cần nhắc thanh toán."
            };
        }

        // Không tìm thấy tài khoản người nhận
        if (accountIds.length === 0) {
            await transaction.rollback();
            transactionStarted = false;

            return {
                success: false,
                reason: "NO_ACCOUNT",
                message: "Không tìm thấy tài khoản của người đứng tên hợp đồng."
            };
        }

        // Lấy danh sách hóa đơn
        const hoaDonIds = [
            ...new Set(rows.map(x => x.MaHoaDon))
        ];

        const thang = [
            ...new Set(
                rows.map(x =>
                    new Date(x.ThangThanhToan).toLocaleDateString(
                        "vi-VN",
                        {
                            month: "2-digit",
                            year: "numeric"
                        }
                    )
                )
            )
        ];

        const title = "Nhắc nhở thanh toán hóa đơn";

        const content =
            `Mặt bằng có ${hoaDonIds.length} hóa đơn chưa được thanh toán đủ. ` +
            `Vui lòng kiểm tra và hoàn tất thanh toán. ` +
            `Kỳ hóa đơn: ${thang.join(", ")}.`;

        // Tạo thông báo
        const notice = await new sql.Request(transaction)
            .input("TieuDe", sql.NVarChar(200), title)
            .input("NoiDung", sql.NVarChar(sql.MAX), content)
            .query(`
                INSERT INTO ThongBao (
                    MaTaiKhoanNguoiGui,
                    TieuDe,
                    NoiDung,
                    LoaiThongBao
                )
                OUTPUT INSERTED.MaThongBao
                VALUES (
                    NULL,
                    @TieuDe,
                    @NoiDung,
                    'THANH_TOAN'
                );
            `);

        const maThongBao = notice.recordset[0].MaThongBao;

        // Thêm người nhận thông báo
        for (const maTaiKhoan of accountIds) {
            await new sql.Request(transaction)
                .input("MaThongBao", sql.Int, maThongBao)
                .input("MaTaiKhoan", sql.Int, maTaiKhoan)
                .query(`
                    INSERT INTO NguoiNhanThongBao (
                        MaThongBao,
                        MaTaiKhoan
                    )
                    VALUES (
                        @MaThongBao,
                        @MaTaiKhoan
                    );
                `);
        }

        // Hoàn tất transaction
        await transaction.commit();
        transactionStarted = false;

        return {
            success: true,
            message: "Tạo thông báo thành công",
            maThongBao,
            accountIds,
            title,
            content,
            soNguoiNhan: accountIds.length,
            soHoaDon: hoaDonIds.length
        };

    } catch (error) {
        // Chỉ rollback nếu transaction vẫn đang hoạt động
        if (transactionStarted) {
            try {
                await transaction.rollback();
                transactionStarted = false;
            } catch (rollbackError) {
                console.error("Lỗi rollback:", rollbackError);
            }
        }

        console.error("Lỗi remindPaymentDAO:", error);
        throw error;
    }
};
