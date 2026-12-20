
import { Router } from "express";
import { connectDB } from "../../config/database.js";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();

// =====================================================
// 1. API LẤY DANH SÁCH ĐĂNG KÝ GỬI XE CỦA CƯ DÂN
// =====================================================
router.get("/vehicles", async (req, res) => {
    try {
        // Lấy mã cư dân từ thông tin JWT đã được giải mã
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

        // Chỉ lấy đăng ký dịch vụ gửi xe của cư dân hiện tại
        const result = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    dk.MaDangKy,
                    dv.TenDichVu,
                    dk.NgayDangKy,
                    dk.TrangThai,
                    dk.SoLuong,
                    dk.DonGia,
                    dk.GhiChu
                FROM DangKyDichVu dk
                INNER JOIN DichVu dv
                    ON dk.MaDichVu = dv.MaDichVu
                WHERE dk.MaCuDan = @maCuDan
                    AND dv.LoaiDichVu = 'GUI_XE'
                ORDER BY dk.NgayDangKy DESC
            `);

        return res.status(200).json({
            success: true,
            data: result.recordset
        });

    } catch (error) {
        console.error("Lỗi lấy danh sách đăng ký gửi xe:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy danh sách phương tiện"
        });
    }
});


// =====================================================
// 2. API ĐĂNG KÝ DỊCH VỤ GỬI XE
// =====================================================

router.post("/vehicles", async (req, res) => {
    try {
        // Lấy mã cư dân từ JWT
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        // Nhận dữ liệu từ frontend
        const {
            tenPhuongTien,
            loaiPhuongTien,
            bienSo,
            hangXe
        } = req.body;

        if (!tenPhuongTien || !loaiPhuongTien || !bienSo || !hangXe) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ thông tin phương tiện"
            });
        }

        // Xác định dịch vụ
        let tenDichVu;

        if (loaiPhuongTien === "XE_MAY") {
            tenDichVu = "Gửi xe máy";
        } else if (loaiPhuongTien === "O_TO") {
            tenDichVu = "Gửi ô tô";
        } else {
            return res.status(400).json({
                success: false,
                message: "Loại phương tiện không được hỗ trợ"
            });
        }

        const pool = await connectDB();

        // Tìm dịch vụ gửi xe
        const serviceResult = await pool.request()
            .input("tenDichVu", tenDichVu)
            .query(`
                SELECT TOP 1
                    MaDichVu,
                    DonGia
                FROM DichVu
                WHERE TenDichVu = @tenDichVu
                    AND LoaiDichVu = 'GUI_XE'
                    AND TrangThai = 'HOAT_DONG'
            `);

        if (serviceResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy dịch vụ gửi xe phù hợp"
            });
        }

        const dichVu = serviceResult.recordset[0];

        // Lưu thông tin phương tiện
        const ghiChu = `Tên phương tiện: ${tenPhuongTien};
Hãng xe: ${hangXe};
Biển số: ${bienSo}`;

        // Tạo đăng ký và lấy mã vừa tạo
        const insertResult = await pool.request()
            .input("maDichVu", dichVu.MaDichVu)
            .input("maCuDan", maCuDan)
            .input("donGia", dichVu.DonGia)
            .input("ghiChu", ghiChu)
            .query(`
                INSERT INTO DangKyDichVu (
                    MaDichVu,
                    MaCuDan,
                    NgayBatDau,
                    SoLuong,
                    DonGia,
                    TrangThai,
                    GhiChu
                )
                OUTPUT INSERTED.MaDangKy
                VALUES (
                    @maDichVu,
                    @maCuDan,
                    CAST(GETDATE() AS DATE),
                    1,
                    @donGia,
                    'CHO_DUYET',
                    @ghiChu
                )
            `);

        const maDangKy = insertResult.recordset[0].MaDangKy;

        // Phát thông báo realtime đến tất cả Admin
        emitToAdmins("notification:new", {
    LoaiThongBao: "DANG_KY_DICH_VU",
    TieuDe: "Đăng ký gửi xe mới",
    NoiDung: `Cư dân vừa đăng ký ${tenPhuongTien} - Biển số: ${bienSo}`,
    MaDoiTuong: maDangKy,
    MaCuDan: maCuDan,
    MaDangKy: maDangKy
});

        return res.status(201).json({
            success: true,
            message: "Đăng ký gửi xe thành công. Vui lòng chờ ban quản lý xét duyệt.",
            data: {
                maDangKy
            }
        });

    } catch (error) {
        console.error("Lỗi đăng ký gửi xe:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi đăng ký phương tiện"
        });
    }
});


export default router;

