import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();


// =====================================================
// HÀM HỖ TRỢ
// =====================================================

function isValidId(value) {
    const id = Number(value);

    return Number.isInteger(id) && id > 0;
}


// =====================================================
// 1. API LẤY DANH SÁCH YÊU CẦU VÀ MẶT BẰNG CỦA CƯ DÂN
// GET /api/resident/maintenance
// =====================================================

router.get("/maintenance", async (req, res) => {
    try {
        // JWT:
        // req.user.id = MaTaiKhoan
        // req.user.maCuDan = MaCuDan

        const maCuDan = Number(req.user?.maCuDan);

        if (!isValidId(maCuDan)) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }

        const pool = await connectDB();

        // -------------------------------------------------
        // 1.1. LẤY DANH SÁCH YÊU CẦU SỬA CHỮA
        // -------------------------------------------------
        // Giữ cả yêu cầu cũ để cư dân xem lịch sử.
        // Không lọc theo hợp đồng vì yêu cầu được gắn
        // trực tiếp với MaCuDan.

        const requestResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    yc.MaYeuCau,
                    yc.MaMatBang,

                    yc.TieuDe,
                    yc.MoTa,
                    yc.LoaiSuCo,

                    yc.MucDoUuTien,
                    yc.DiemUuTienAI,

                    yc.NgayGui,
                    yc.TrangThai,

                    yc.NgayHoanThanh,
                    yc.KetQuaXuLy,
                    yc.LyDoTuChoi,

                    mb.MaSo,
                    mb.LoaiMatBang

                FROM YeuCauSuaChua yc

                LEFT JOIN MatBang mb
                    ON yc.MaMatBang = mb.MaMatBang

                WHERE yc.MaCuDan = @maCuDan

                ORDER BY
                    yc.NgayGui DESC,
                    yc.MaYeuCau DESC
            `);

        // -------------------------------------------------
        // 1.2. LẤY CÁC MẶT BẰNG CƯ DÂN ĐANG CƯ TRÚ
        // -------------------------------------------------
        // Sử dụng CuDanMatBang thay cho HopDong.
        // Chủ hộ và thành viên đều có thể gửi yêu cầu.

        const apartmentResult = await pool.request()
            .input("maCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    cdm.MaCuDanMatBang,

                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang,

                    mb.TrangThai AS TrangThaiMatBang,

                    tang.SoTang,
                    tn.TenToaNha,
                    tn.DiaChi,

                    cdm.VaiTro,
                    cdm.NgayBatDau,
                    cdm.NgayKetThuc

                FROM CuDanMatBang cdm

                INNER JOIN MatBang mb
                    ON cdm.MaMatBang = mb.MaMatBang

                INNER JOIN Tang tang
                    ON mb.MaTang = tang.MaTang

                INNER JOIN ToaNha tn
                    ON tang.MaToaNha = tn.MaToaNha

                WHERE cdm.MaCuDan = @maCuDan

                  AND cdm.NgayBatDau <= CAST(GETDATE() AS DATE)

                  AND (
                      cdm.NgayKetThuc IS NULL
                      OR cdm.NgayKetThuc >= CAST(GETDATE() AS DATE)
                  )

                ORDER BY
                    mb.MaSo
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
            message: "Lỗi lấy danh sách yêu cầu bảo trì."
        });
    }
});


// =====================================================
// 2. API GỬI YÊU CẦU BẢO TRÌ MỚI
// POST /api/resident/maintenance
// =====================================================

router.post("/maintenance", async (req, res) => {
    let transaction;
    let transactionStarted = false;

    try {
        // -------------------------------------------------
        // 2.1. LẤY THÔNG TIN CƯ DÂN TỪ JWT
        // -------------------------------------------------

        const maCuDan = Number(req.user?.maCuDan);

        if (!isValidId(maCuDan)) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }

        // -------------------------------------------------
        // 2.2. NHẬN DỮ LIỆU TỪ FRONTEND
        // -------------------------------------------------

        const {
            maMatBang,
            tieuDe,
            loaiSuCo,
            moTa
        } = req.body || {};

        const maMatBangNumber = Number(maMatBang);

        const tieuDeValue =
            typeof tieuDe === "string"
                ? tieuDe.trim()
                : "";

        const loaiSuCoValue =
            typeof loaiSuCo === "string"
                ? loaiSuCo.trim()
                : "";

        const moTaValue =
            typeof moTa === "string"
                ? moTa.trim()
                : "";

        if (
            !isValidId(maMatBangNumber) ||
            !tieuDeValue ||
            !loaiSuCoValue ||
            !moTaValue
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ thông tin yêu cầu."
            });
        }

        const pool = await connectDB();

        // =================================================
        // 2.3. BẮT ĐẦU TRANSACTION
        // =================================================

        transaction = new sql.Transaction(pool);

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        transactionStarted = true;

        // =================================================
        // 2.4. KIỂM TRA QUYỀN CƯ TRÚ TRÊN MẶT BẰNG
        // =================================================
        // Cư dân chỉ được gửi yêu cầu cho mặt bằng mà mình
        // đang cư trú trong CuDanMatBang.
        //
        // Không bắt buộc phải là người đứng tên HopDong.

        const apartmentResult = await new sql.Request(transaction)
            .input(
                "maMatBang",
                sql.Int,
                maMatBangNumber
            )
            .input(
                "maCuDan",
                sql.Int,
                maCuDan
            )
            .query(`
                SELECT TOP 1
                    cdm.MaCuDanMatBang,

                    cdm.VaiTro,

                    mb.MaMatBang,
                    mb.MaSo,
                    mb.LoaiMatBang

                FROM CuDanMatBang cdm WITH (UPDLOCK, HOLDLOCK)

                INNER JOIN MatBang mb
                    ON cdm.MaMatBang = mb.MaMatBang

                WHERE cdm.MaMatBang = @maMatBang
                  AND cdm.MaCuDan = @maCuDan

                  AND cdm.NgayBatDau <= CAST(GETDATE() AS DATE)

                  AND (
                      cdm.NgayKetThuc IS NULL
                      OR cdm.NgayKetThuc >= CAST(GETDATE() AS DATE)
                  )
            `);

        if (apartmentResult.recordset.length === 0) {
            await transaction.rollback();
            transactionStarted = false;

            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền gửi yêu cầu cho mặt bằng này hoặc thời gian cư trú đã kết thúc."
            });
        }

        const apartment =
            apartmentResult.recordset[0];

        // =================================================
        // 2.5. TẠO YÊU CẦU SỬA CHỮA
        // =================================================
        // MucDoUuTien mặc định: BINH_THUONG
        // TrangThai ban đầu: CHO_TIEP_NHAN
        //
        // MaCuDan được lấy từ JWT, không nhận từ frontend.

        const insertResult = await new sql.Request(transaction)
            .input(
                "maMatBang",
                sql.Int,
                maMatBangNumber
            )
            .input(
                "maCuDan",
                sql.Int,
                maCuDan
            )
            .input(
                "tieuDe",
                tieuDeValue
            )
            .input(
                "moTa",
                moTaValue
            )
            .input(
                "loaiSuCo",
                loaiSuCoValue
            )
            .query(`
                INSERT INTO YeuCauSuaChua (
                    MaMatBang,
                    MaCuDan,
                    MaCongTy,
                    TieuDe,
                    MoTa,
                    LoaiSuCo,
                    MucDoUuTien,
                    NgayGui,
                    TrangThai
                )

                OUTPUT
                    INSERTED.MaYeuCau,
                    INSERTED.NgayGui,
                    INSERTED.TrangThai

                VALUES (
                    @maMatBang,
                    @maCuDan,
                    NULL,
                    @tieuDe,
                    @moTa,
                    @loaiSuCo,
                    N'BINH_THUONG',
                    GETDATE(),
                    N'CHO_TIEP_NHAN'
                )
            `);

        const newRequest =
            insertResult.recordset[0];

        const maYeuCau =
            newRequest.MaYeuCau;

        // =================================================
        // 2.6. COMMIT
        // =================================================

        await transaction.commit();

        transactionStarted = false;

        // =================================================
        // 2.7. GỬI THÔNG BÁO REALTIME CHO ADMIN
        // =================================================
        // Chỉ gửi sau khi lưu yêu cầu thành công.

        try {
            emitToAdmins("notification:new", {
                LoaiThongBao: "YEU_CAU_SUA_CHUA",

                TieuDe: "Yêu cầu sửa chữa mới",

                NoiDung:
                    `Cư dân vừa gửi yêu cầu sửa chữa: ` +
                    `${tieuDeValue} - Mặt bằng ${apartment.MaSo}`,

                MaYeuCau: maYeuCau,
                MaCuDan: maCuDan,
                MaMatBang: maMatBangNumber,

                MaSo: apartment.MaSo,
                LoaiMatBang: apartment.LoaiMatBang,

                VaiTro: apartment.VaiTro,

                TrangThai: "CHO_TIEP_NHAN"
            });

        } catch (socketError) {
            console.error(
                "Lỗi gửi thông báo yêu cầu sửa chữa:",
                socketError
            );
        }

        // =================================================
        // 2.8. TRẢ KẾT QUẢ
        // =================================================

        return res.status(201).json({
            success: true,

            message: "Gửi yêu cầu bảo trì thành công. Vui lòng chờ tiếp nhận.",

            data: {
                maYeuCau,

                MaYeuCau: maYeuCau,

                MaMatBang: maMatBangNumber,

                MaSo: apartment.MaSo,

                VaiTro: apartment.VaiTro,

                NgayGui: newRequest.NgayGui,

                TrangThai: newRequest.TrangThai
            }
        });

    } catch (error) {

        // =================================================
        // 2.9. ROLLBACK KHI CÓ LỖI
        // =================================================

        if (transactionStarted && transaction) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error(
                    "Lỗi rollback yêu cầu bảo trì:",
                    rollbackError
                );
            }
        }

        console.error("Lỗi gửi yêu cầu bảo trì:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi gửi yêu cầu bảo trì."
        });
    }
});

export default router;