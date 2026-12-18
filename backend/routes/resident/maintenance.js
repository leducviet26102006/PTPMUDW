
import { Router } from "express";
import { connectDB } from "../../config/database.js";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();

// =====================================================
// 1. API LẤY DANH SÁCH YÊU CẦU VÀ CĂN HỘ CỦA CƯ DÂN
// =====================================================
router.get("/maintenance", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const pool = await connectDB();

        // Lấy danh sách yêu cầu sửa chữa
        const requestResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT
                    yc.MaYeuCau,
                    yc.TieuDe,
                    yc.MoTa,
                    yc.LoaiSuCo,
                    yc.MucDoUuTien,
                    yc.NgayGui,
                    yc.TrangThai,
                    yc.NgayHoanThanh,
                    yc.KetQuaXuLy,
                    mb.MaSo
                FROM YeuCauSuaChua yc
                LEFT JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang
                WHERE yc.MaCuDan = @maCuDan
                ORDER BY yc.NgayGui DESC
            `);

        // Lấy các mặt bằng có hợp đồng còn hiệu lực
        const apartmentResult = await pool.request()
            .input("maCuDan", maCuDan)
            .query(`
                SELECT DISTINCT
                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang
                FROM HopDong hd
                INNER JOIN MatBang mb
                    ON hd.MaMatBang = mb.MaMatBang
                WHERE hd.MaCuDan = @maCuDan
                    AND hd.TrangThai = 'HIEU_LUC'
                    AND (
                        hd.NgayKetThuc IS NULL
                        OR hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
                    )
                ORDER BY mb.MaSo
            `);

        return res.status(200).json({
            success: true,
            data: {
                requests: requestResult.recordset,
                apartments: apartmentResult.recordset
            }
        });

    } catch (error) {
        console.error("Lỗi lấy yêu cầu bảo trì:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy danh sách yêu cầu bảo trì"
        });
    }
});


// =====================================================
// 2. API GỬI YÊU CẦU BẢO TRÌ MỚI + SOCKET.IO
// =====================================================
router.post("/maintenance", async (req, res) => {
    try {
        const maCuDan = req.user?.maCuDan;

        if (!maCuDan) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân"
            });
        }

        const {
            maMatBang,
            tieuDe,
            loaiSuCo,
            moTa
        } = req.body;

        // Kiểm tra dữ liệu đầu vào
        if (
            !maMatBang ||
            !tieuDe?.trim() ||
            !loaiSuCo?.trim() ||
            !moTa?.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ thông tin yêu cầu"
            });
        }

        const pool = await connectDB();

        // Kiểm tra mặt bằng có thuộc hợp đồng còn hiệu lực của cư dân không
        const apartmentResult = await pool.request()
            .input("maMatBang", maMatBang)
            .input("maCuDan", maCuDan)
            .query(`
                SELECT TOP 1
                    hd.MaMatBang,
                    mb.MaSo
                FROM HopDong hd
                INNER JOIN MatBang mb
                    ON hd.MaMatBang = mb.MaMatBang
                WHERE hd.MaMatBang = @maMatBang
                    AND hd.MaCuDan = @maCuDan
                    AND hd.TrangThai = 'HIEU_LUC'
                    AND (
                        hd.NgayKetThuc IS NULL
                        OR hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
                    )
            `);

        if (apartmentResult.recordset.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền gửi yêu cầu cho mặt bằng này"
            });
        }

        const maSoMatBang = apartmentResult.recordset[0].MaSo;

        // Tạo yêu cầu sửa chữa và lấy mã vừa tạo
        const insertResult = await pool.request()
            .input("maMatBang", maMatBang)
            .input("maCuDan", maCuDan)
            .input("tieuDe", tieuDe.trim())
            .input("moTa", moTa.trim())
            .input("loaiSuCo", loaiSuCo.trim())
            .query(`
                INSERT INTO YeuCauSuaChua (
                    MaMatBang,
                    MaCuDan,
                    TieuDe,
                    MoTa,
                    LoaiSuCo,
                    MucDoUuTien,
                    NgayGui,
                    TrangThai
                )
                OUTPUT INSERTED.MaYeuCau
                VALUES (
                    @maMatBang,
                    @maCuDan,
                    @tieuDe,
                    @moTa,
                    @loaiSuCo,
                    'BINH_THUONG',
                    GETDATE(),
                    'CHO_TIEP_NHAN'
                )
            `);

        const maYeuCau = insertResult.recordset[0].MaYeuCau;

        // Gửi thông báo realtime đến tất cả Admin đang online
        emitToAdmins("notification:new", {
            LoaiThongBao: "YEU_CAU_SUA_CHUA",
            TieuDe: "Yêu cầu sửa chữa mới",
            NoiDung: `Cư dân vừa gửi yêu cầu sửa chữa: ${tieuDe.trim()} - Mặt bằng ${maSoMatBang}`,
            MaYeuCau: maYeuCau,
            MaCuDan: maCuDan,
            MaMatBang: maMatBang,
            MaSo: maSoMatBang,
            TrangThai: "CHO_TIEP_NHAN"
        });

        return res.status(201).json({
            success: true,
            message: "Gửi yêu cầu bảo trì thành công",
            data: {
                maYeuCau
            }
        });

    } catch (error) {
        console.error("Lỗi gửi yêu cầu bảo trì:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi gửi yêu cầu bảo trì"
        });
    }
});

export default router;
