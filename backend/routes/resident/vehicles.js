import { Router } from "express";
import { connectDB } from "../../config/database.js";
import sql from "mssql";
import { emitToAdmins } from "../../socket/socket.js";

const router = Router();


// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

// Chuẩn hóa biển số xe.
function normalizePlate(value) {
    return String(value || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
}


// Kiểm tra ID hợp lệ.
function isValidId(value) {
    const id = Number(value);

    return Number.isInteger(id) && id > 0;
}


// Lấy mã tài khoản từ JWT.
function getMaTaiKhoan(req) {
    const value =
        req.user?.id ??
        req.user?.MaTaiKhoan ??
        req.user?.maTaiKhoan;

    return isValidId(value) ? Number(value) : null;
}


// Rollback transaction khi xảy ra lỗi.
async function rollbackTransaction(transaction, started) {
    if (!started || !transaction) return;

    try {
        await transaction.rollback();
    } catch (error) {
        console.error("Lỗi rollback transaction:", error);
    }
}


// =====================================================
// 2. API LẤY DANH SÁCH PHƯƠNG TIỆN
// GET /api/resident/vehicles
// =====================================================

router.get("/vehicles", async (req, res) => {
    try {
        const maCuDan = Number(req.user?.maCuDan);

        if (!isValidId(maCuDan)) {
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
                    -- THÔNG TIN PHƯƠNG TIỆN
                    pt.MaPhuongTien,
                    pt.MaCuDan,
                    pt.BienSo,
                    pt.LoaiPhuongTien,
                    pt.NhanHieu,
                    pt.MauSac,
                    pt.MoTa,
                    pt.TrangThai AS TrangThaiPhuongTien,
                    pt.NgayTao,

                    -- THÔNG TIN ĐĂNG KÝ GỬI XE GẦN NHẤT
                    dk.MaDangKyGuiXe AS MaDangKy,
                    dk.MaBangGia,
                    dk.NgayBatDau,
                    dk.NgayKetThuc,
                    dk.DonGiaThang AS DonGia,
                    dk.TrangThai,
                    dk.GhiChu,
                    dk.NgayTao AS NgayDangKy,

                    -- VỊ TRÍ CHÍNH THỨC
                    dk.MaChoDo,

                    -- VỊ TRÍ ĐỀ XUẤT
                    dk.MaChoDoDeXuat,

                    -- MÃ SỐ CHỖ ĐỖ
                    COALESCE(
                        cho.MaSoCho,
                        deXuat.MaSoCho
                    ) AS MaSoCho,

                    -- TÊN KHU VỰC
                    COALESCE(
                        kv.TenKhuVuc,
                        kvDeXuat.TenKhuVuc
                    ) AS TenKhuVuc,

                    -- TÊN DỊCH VỤ
                    CASE
                        WHEN pt.LoaiPhuongTien = 'O_TO'
                            THEN N'Gửi ô tô'

                        WHEN pt.LoaiPhuongTien = 'XE_MAY'
                            THEN N'Gửi xe máy'

                        ELSE N'Phương tiện khác'
                    END AS TenDichVu,

                    -- TRẠNG THÁI HIỂN THỊ
                    CASE
                        WHEN dk.TrangThai = 'CHO_DUYET'
                            THEN N'Đang chờ duyệt'

                        WHEN dk.TrangThai = 'DANG_GUI'
                            THEN N'Đang gửi'

                        WHEN dk.TrangThai = 'DA_KET_THUC'
                            THEN N'Đã kết thúc'

                        WHEN dk.TrangThai = 'TU_CHOI'
                            THEN N'Bị từ chối'

                        ELSE N'Chưa đăng ký gửi'
                    END AS TrangThaiHienThi

                FROM PhuongTien pt

                OUTER APPLY (
                    SELECT TOP 1
                        d.MaDangKyGuiXe,
                        d.MaBangGia,
                        d.NgayBatDau,
                        d.NgayKetThuc,
                        d.DonGiaThang,
                        d.TrangThai,
                        d.GhiChu,
                        d.NgayTao,
                        d.MaChoDo,
                        d.MaChoDoDeXuat

                    FROM DangKyGuiXe d

                    WHERE d.MaPhuongTien = pt.MaPhuongTien

                    ORDER BY
                        d.NgayTao DESC,
                        d.MaDangKyGuiXe DESC
                ) dk

                -- VỊ TRÍ CHÍNH THỨC ĐÃ ĐƯỢC DUYỆT
                LEFT JOIN ChoDoXe cho
                    ON dk.MaChoDo = cho.MaChoDo

                LEFT JOIN KhuVucGuiXe kv
                    ON cho.MaKhuVuc = kv.MaKhuVuc

                -- VỊ TRÍ CƯ DÂN ĐỀ XUẤT
                LEFT JOIN ChoDoXe deXuat
                    ON dk.MaChoDoDeXuat = deXuat.MaChoDo

                LEFT JOIN KhuVucGuiXe kvDeXuat
                    ON deXuat.MaKhuVuc = kvDeXuat.MaKhuVuc

                WHERE pt.MaCuDan = @maCuDan

                ORDER BY
                    pt.NgayTao DESC,
                    pt.MaPhuongTien DESC
            `);

        return res.status(200).json({
            success: true,
            data: result.recordset
        });

    } catch (error) {
        console.error("Lỗi lấy danh sách phương tiện:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy danh sách phương tiện."
        });
    }
});


// =====================================================
// 3. API LẤY DANH SÁCH CHỖ ĐỖ CÒN TRỐNG
// GET /api/resident/vehicles/parking-options
//
// QUY TẮC:
// - CHO_DUYET không chiếm chỗ.
// - DANG_GUI mới chiếm chỗ.
// - DA_KET_THUC và TU_CHOI không chiếm chỗ.
// =====================================================

router.get("/vehicles/parking-options", async (req, res) => {
    try {
        const maCuDan = Number(req.user?.maCuDan);

        if (!isValidId(maCuDan)) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }

        const pool = await connectDB();


        // -------------------------------------------------
        // 3.1. LẤY SLOT Ô TÔ CÒN TRỐNG
        // -------------------------------------------------

        // Chỉ đăng ký DANG_GUI mới làm slot hết chỗ.
        // CHO_DUYET không được đưa vào điều kiện loại trừ.

        const carSlotsResult = await pool.request()
            .query(`
                SELECT
                    cd.MaChoDo,
                    cd.MaKhuVuc,
                    cd.MaSoCho,
                    cd.LoaiPhuongTien,
                    kv.TenKhuVuc,
                    kv.ViTri

                FROM ChoDoXe cd

                INNER JOIN KhuVucGuiXe kv
                    ON cd.MaKhuVuc = kv.MaKhuVuc

                WHERE cd.LoaiPhuongTien = 'O_TO'

                  AND cd.TrangThai = 'HOAT_DONG'

                  AND kv.TrangThai = 'HOAT_DONG'

                  AND NOT EXISTS (
                      SELECT 1

                      FROM DangKyGuiXe dk

                      WHERE dk.TrangThai = 'DANG_GUI'

                        AND dk.NgayKetThuc IS NULL

                        AND dk.MaChoDo = cd.MaChoDo
                  )

                ORDER BY
                    kv.TenKhuVuc,
                    cd.MaSoCho
            `);


        // -------------------------------------------------
        // 3.2. LẤY ZONE XE MÁY VÀ SỐ CHỖ CÒN TRỐNG
        // -------------------------------------------------

        // COUNT chỉ tính các slot chưa được sử dụng thực tế.
        // Đăng ký CHO_DUYET không làm giảm SoChoTrong.

        const motorcycleZonesResult = await pool.request()
            .query(`
                SELECT
                    kv.MaKhuVuc,
                    kv.TenKhuVuc,
                    kv.ViTri,

                    COUNT(cd.MaChoDo) AS SoChoTrong

                FROM KhuVucGuiXe kv

                LEFT JOIN ChoDoXe cd
                    ON cd.MaKhuVuc = kv.MaKhuVuc

                    AND cd.LoaiPhuongTien = 'XE_MAY'

                    AND cd.TrangThai = 'HOAT_DONG'

                    AND NOT EXISTS (
                        SELECT 1

                        FROM DangKyGuiXe dk

                        WHERE dk.TrangThai = 'DANG_GUI'

                          AND dk.NgayKetThuc IS NULL

                          AND dk.MaChoDo = cd.MaChoDo
                    )

                WHERE kv.TrangThai = 'HOAT_DONG'

                  AND EXISTS (
                      SELECT 1

                      FROM ChoDoXe cd2

                      WHERE cd2.MaKhuVuc = kv.MaKhuVuc
                        AND cd2.LoaiPhuongTien = 'XE_MAY'
                        AND cd2.TrangThai = 'HOAT_DONG'
                  )

                GROUP BY
                    kv.MaKhuVuc,
                    kv.TenKhuVuc,
                    kv.ViTri

                ORDER BY
                    kv.TenKhuVuc
            `);


        return res.status(200).json({
            success: true,
            data: {
                otoSlots: carSlotsResult.recordset,
                motorcycleZones: motorcycleZonesResult.recordset
            }
        });

    } catch (error) {
        console.error(
            "LỖI SQL API PARKING OPTIONS:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Lỗi lấy thông tin slot và khu vực gửi xe."
        });
    }
});


// =====================================================
// 4. API ĐĂNG KÝ PHƯƠNG TIỆN VÀ GỬI YÊU CẦU GỬI XE
// POST /api/resident/vehicles
//
// QUY TẮC:
// - Chỉ kiểm tra vị trí đang trống.
// - Không giữ chỗ khi đăng ký.
// - MaChoDo = NULL khi CHO_DUYET.
// - MaChoDoDeXuat lưu vị trí cư dân đề xuất.
// - Admin duyệt thành công mới gán MaChoDo.
// =====================================================

router.post("/vehicles", async (req, res) => {
    let transaction;
    let transactionStarted = false;

    try {

        // -------------------------------------------------
        // 4.1. XÁC ĐỊNH CƯ DÂN
        // -------------------------------------------------

        const maCuDan = Number(req.user?.maCuDan);
        const maTaiKhoanNguoiGui = getMaTaiKhoan(req);

        if (!isValidId(maCuDan)) {
            return res.status(401).json({
                success: false,
                message: "Không tìm thấy thông tin cư dân."
            });
        }


        // -------------------------------------------------
        // 4.2. NHẬN VÀ KIỂM TRA DỮ LIỆU
        // -------------------------------------------------

        const {
            tenPhuongTien,
            loaiPhuongTien,
            bienSo,
            hangXe,
            maChoDo,
            maKhuVuc,
            mauSac
        } = req.body || {};


        const tenValue =
            typeof tenPhuongTien === "string"
                ? tenPhuongTien.trim()
                : "";

        const hangValue =
            typeof hangXe === "string"
                ? hangXe.trim()
                : "";

        const plateValue = normalizePlate(bienSo);

        const typeValue =
            String(loaiPhuongTien || "")
                .trim()
                .toUpperCase();

        const mauSacValue =
            typeof mauSac === "string" && mauSac.trim()
                ? mauSac.trim()
                : null;


        if (
            !tenValue ||
            !hangValue ||
            !plateValue ||
            !typeValue
        ) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập đầy đủ thông tin phương tiện."
            });
        }


        if (
            tenValue.length > 100 ||
            hangValue.length > 100 ||
            plateValue.length > 20 ||
            (mauSacValue && mauSacValue.length > 50)
        ) {
            return res.status(400).json({
                success: false,
                message: "Thông tin phương tiện vượt quá độ dài cho phép."
            });
        }


        if (!["XE_MAY", "O_TO"].includes(typeValue)) {
            return res.status(400).json({
                success: false,
                message: "Loại phương tiện không hợp lệ."
            });
        }


        // -------------------------------------------------
        // 4.3. KIỂM TRA SLOT / ZONE ĐƯỢC CHỌN
        // -------------------------------------------------

        if (typeValue === "O_TO" && !isValidId(maChoDo)) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng chọn một slot ô tô."
            });
        }

        if (typeValue === "XE_MAY" && !isValidId(maKhuVuc)) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng chọn khu vực gửi xe máy."
            });
        }


        // -------------------------------------------------
        // 4.4. KHỞI TẠO TRANSACTION
        // -------------------------------------------------

        const pool = await connectDB();

        transaction = new sql.Transaction(pool);

        await transaction.begin(
            sql.ISOLATION_LEVEL.SERIALIZABLE
        );

        transactionStarted = true;


        // -------------------------------------------------
        // 4.5. KIỂM TRA CƯ DÂN
        // -------------------------------------------------

        const residentResult = await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .query(`
                SELECT TOP 1
                    MaCuDan,
                    HoTen

                FROM CuDan

                WHERE MaCuDan = @MaCuDan
                  AND TrangThai = 'HOAT_DONG'
            `);


        if (residentResult.recordset.length === 0) {
            await rollbackTransaction(transaction, transactionStarted);
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Không tìm thấy cư dân hoặc tài khoản cư dân không hoạt động."
            });
        }


        // -------------------------------------------------
        // 4.6. KIỂM TRA BIỂN SỐ ĐÃ TỒN TẠI
        // -------------------------------------------------

        const duplicateResult = await new sql.Request(transaction)
            .input("BienSo", sql.VarChar(20), plateValue)
            .query(`
                SELECT TOP 1
                    MaPhuongTien,
                    MaCuDan,
                    MaCongTy,
                    BienSo

                FROM PhuongTien WITH (UPDLOCK, HOLDLOCK)

                WHERE UPPER(
                    REPLACE(BienSo, ' ', '')
                ) = @BienSo
            `);


        if (duplicateResult.recordset.length > 0) {
            await rollbackTransaction(transaction, transactionStarted);
            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: "Biển số phương tiện này đã được đăng ký trong hệ thống."
            });
        }


        // -------------------------------------------------
        // 4.7. LẤY BẢNG GIÁ GỬI XE ĐANG HIỆU LỰC
        // -------------------------------------------------

        const priceResult = await new sql.Request(transaction)
            .query(`
                SELECT TOP 1
                    bg.MaBangGia,
                    bg.MaDichVu,
                    bg.DonGia,
                    bg.DonViTinh,
                    bg.NgayHieuLuc,
                    bg.NgayHetHieuLuc,

                    dv.TenDichVu

                FROM BangGiaDichVu bg

                INNER JOIN DichVu dv
                    ON bg.MaDichVu = dv.MaDichVu

                WHERE dv.LoaiDichVu = 'GUI_XE'

                  AND dv.TrangThai = 'HOAT_DONG'

                  AND bg.TrangThai = 'HOAT_DONG'

                  AND bg.NgayHieuLuc <= CAST(GETDATE() AS DATE)

                  AND (
                      bg.NgayHetHieuLuc IS NULL
                      OR bg.NgayHetHieuLuc >= CAST(GETDATE() AS DATE)
                  )

                ORDER BY
                    bg.NgayHieuLuc DESC,
                    bg.MaBangGia DESC
            `);


        if (priceResult.recordset.length === 0) {
            await rollbackTransaction(transaction, transactionStarted);
            transactionStarted = false;

            return res.status(404).json({
                success: false,
                message: "Chưa có bảng giá gửi xe đang có hiệu lực."
            });
        }

        const bangGia = priceResult.recordset[0];


        // -------------------------------------------------
        // 4.8. KIỂM TRA VỊ TRÍ ĐỀ XUẤT
        // -------------------------------------------------
        //
        // QUAN TRỌNG:
        // Chỉ loại trừ đăng ký DANG_GUI.
        // Không loại trừ CHO_DUYET.
        //
        // Vì vậy nhiều cư dân có thể đề xuất cùng một vị trí
        // khi vị trí đó chưa được Admin duyệt sử dụng.
        // -------------------------------------------------

        let selectedSlot = null;


        if (typeValue === "O_TO") {

            // Ô TÔ: CƯ DÂN TỰ CHỌN SLOT.

            const slotResult = await new sql.Request(transaction)
                .input("MaChoDo", sql.Int, Number(maChoDo))
                .query(`
                    SELECT TOP 1
                        cd.MaChoDo,
                        cd.MaKhuVuc,
                        cd.MaSoCho,
                        cd.LoaiPhuongTien,

                        kv.TenKhuVuc,
                        kv.ViTri

                    FROM ChoDoXe cd WITH (UPDLOCK, HOLDLOCK)

                    INNER JOIN KhuVucGuiXe kv
                        ON cd.MaKhuVuc = kv.MaKhuVuc

                    WHERE cd.MaChoDo = @MaChoDo

                      AND cd.LoaiPhuongTien = 'O_TO'

                      AND cd.TrangThai = 'HOAT_DONG'

                      AND kv.TrangThai = 'HOAT_DONG'

                      AND NOT EXISTS (
                          SELECT 1

                          FROM DangKyGuiXe dk

                          WHERE dk.TrangThai = 'DANG_GUI'

                            AND dk.NgayKetThuc IS NULL

                            AND dk.MaChoDo = cd.MaChoDo
                      )
                `);


            selectedSlot = slotResult.recordset[0] || null;


            if (!selectedSlot) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Slot ô tô này hiện đã được sử dụng hoặc không hoạt động. Vui lòng chọn slot khác."
                });
            }

        } else {

            // XE MÁY: CƯ DÂN CHỌN ZONE.
            // Backend tìm một slot còn trống trong Zone.
            // Slot này mới là vị trí đề xuất, chưa bị giữ chỗ.

            const slotResult = await new sql.Request(transaction)
                .input("MaKhuVuc", sql.Int, Number(maKhuVuc))
                .query(`
                    SELECT TOP 1
                        cd.MaChoDo,
                        cd.MaKhuVuc,
                        cd.MaSoCho,
                        cd.LoaiPhuongTien,

                        kv.TenKhuVuc,
                        kv.ViTri

                    FROM ChoDoXe cd WITH (UPDLOCK, HOLDLOCK)

                    INNER JOIN KhuVucGuiXe kv
                        ON cd.MaKhuVuc = kv.MaKhuVuc

                    WHERE cd.MaKhuVuc = @MaKhuVuc

                      AND cd.LoaiPhuongTien = 'XE_MAY'

                      AND cd.TrangThai = 'HOAT_DONG'

                      AND kv.TrangThai = 'HOAT_DONG'

                      AND NOT EXISTS (
                          SELECT 1

                          FROM DangKyGuiXe dk

                          WHERE dk.TrangThai = 'DANG_GUI'

                            AND dk.NgayKetThuc IS NULL

                            AND dk.MaChoDo = cd.MaChoDo
                      )

                    ORDER BY cd.MaSoCho
                `);


            selectedSlot = slotResult.recordset[0] || null;


            if (!selectedSlot) {
                await rollbackTransaction(transaction, transactionStarted);
                transactionStarted = false;

                return res.status(409).json({
                    success: false,
                    message: "Khu vực này hiện không còn chỗ đang trống."
                });
            }
        }


        // -------------------------------------------------
        // 4.9. TẠO PHƯƠNG TIỆN
        // -------------------------------------------------

        const vehicleDescription =
            `Tên phương tiện: ${tenValue}; ` +
            `Hãng xe: ${hangValue}; ` +
            `Biển số: ${plateValue}`;


        const vehicleResult = await new sql.Request(transaction)

            .input("MaCuDan", sql.Int, maCuDan)

            .input("BienSo", sql.VarChar(20), plateValue)

            .input("LoaiPhuongTien", sql.VarChar(20), typeValue)

            .input("NhanHieu", sql.NVarChar(100), hangValue)

            .input("MauSac", sql.NVarChar(50), mauSacValue)

            .input("MoTa", sql.NVarChar(500), vehicleDescription)

            .query(`
                INSERT INTO PhuongTien (
                    MaCuDan,
                    BienSo,
                    LoaiPhuongTien,
                    NhanHieu,
                    MauSac,
                    MoTa
                )

                OUTPUT INSERTED.MaPhuongTien

                VALUES (
                    @MaCuDan,
                    @BienSo,
                    @LoaiPhuongTien,
                    @NhanHieu,
                    @MauSac,
                    @MoTa
                )
            `);


        const maPhuongTien =
            vehicleResult.recordset[0].MaPhuongTien;


        // -------------------------------------------------
        // 4.10. TẠO ĐĂNG KÝ GỬI XE
        // -------------------------------------------------
        //
        // MaChoDo = NULL:
        // Chưa chiếm chỗ chính thức.
        //
        // MaChoDoDeXuat:
        // Lưu slot đề xuất để Admin xem xét.
        //
        // TrangThai = CHO_DUYET:
        // Chờ Admin duyệt.
        //
        // CHO_DUYET KHÔNG LÀM GIẢM SỐ CHỖ TRỐNG.
        // -------------------------------------------------

        const ghiChu =
            typeValue === "O_TO"
                ? `Đăng ký gửi ô tô. Slot đề xuất: ${selectedSlot.MaSoCho}. ${vehicleDescription}`
                : `Đăng ký gửi xe máy. Khu vực: ${selectedSlot.TenKhuVuc}. Slot đề xuất: ${selectedSlot.MaSoCho}. ${vehicleDescription}`;


        const registrationResult =
            await new sql.Request(transaction)

                .input("MaPhuongTien", sql.Int, maPhuongTien)

                .input("MaChoDoDeXuat", sql.Int, selectedSlot.MaChoDo)

                .input("MaBangGia", sql.Int, bangGia.MaBangGia)

                .input("DonGiaThang", sql.Decimal(18, 2), bangGia.DonGia)

                .input("GhiChu", sql.NVarChar(500), ghiChu)

                .query(`
                    INSERT INTO DangKyGuiXe (
                        MaPhuongTien,
                        MaChoDo,
                        MaChoDoDeXuat,
                        MaBangGia,
                        NgayBatDau,
                        NgayKetThuc,
                        DonGiaThang,
                        TrangThai,
                        GhiChu
                    )

                    OUTPUT INSERTED.MaDangKyGuiXe

                    VALUES (
                        @MaPhuongTien,
                        NULL,
                        @MaChoDoDeXuat,
                        @MaBangGia,
                        CAST(GETDATE() AS DATE),
                        NULL,
                        @DonGiaThang,
                        'CHO_DUYET',
                        @GhiChu
                    )
                `);


        const maDangKyGuiXe =
            registrationResult.recordset[0].MaDangKyGuiXe;


        // -------------------------------------------------
        // 4.11. CHUẨN BỊ THÔNG BÁO CHO ADMIN
        // -------------------------------------------------

        const tieuDeThongBao = "Đăng ký gửi xe mới";

        const noiDungThongBao =
            `Cư dân vừa đăng ký ${tenValue} ` +
            `- Biển số: ${plateValue}. ` +
            `Khu vực: ${selectedSlot.TenKhuVuc}. ` +
            `Slot đề xuất: ${selectedSlot.MaSoCho}.`;

        let maThongBao = null;


        // -------------------------------------------------
        // 4.12. COMMIT TRANSACTION
        // -------------------------------------------------

        await transaction.commit();

        transactionStarted = false;


        // -------------------------------------------------
        // 4.13. GỬI THÔNG BÁO REALTIME ĐẾN ADMIN
        // -------------------------------------------------

        try {
            emitToAdmins("notification:new", {
                LoaiThongBao: "DANG_KY_DICH_VU",

                TieuDe: tieuDeThongBao,

                NoiDung: noiDungThongBao,

                MaDoiTuong: maDangKyGuiXe,

                MaCuDan: maCuDan,

                MaDangKy: maDangKyGuiXe,

                MaDangKyGuiXe: maDangKyGuiXe,

                MaPhuongTien: maPhuongTien,

                BienSo: plateValue,

                LoaiPhuongTien: typeValue,

                MaChoDoDeXuat: selectedSlot.MaChoDo,

                MaKhuVuc: selectedSlot.MaKhuVuc,

                MaSoCho: selectedSlot.MaSoCho,

                TenKhuVuc: selectedSlot.TenKhuVuc
            });

        } catch (socketError) {
            console.error(
                "Lỗi gửi thông báo đăng ký gửi xe:",
                socketError
            );
        }


        // -------------------------------------------------
        // 4.14. TRẢ KẾT QUẢ CHO FRONTEND
        // -------------------------------------------------

        return res.status(201).json({
            success: true,

            message:
                "Đăng ký gửi xe thành công. Vị trí mới chỉ là đề xuất và chưa được giữ chỗ. Vui lòng chờ Admin xét duyệt.",

            data: {
                MaPhuongTien: maPhuongTien,

                MaDangKyGuiXe: maDangKyGuiXe,

                MaThongBao: maThongBao,

                BienSo: plateValue,

                LoaiPhuongTien: typeValue,

                MaBangGia: bangGia.MaBangGia,

                DonGiaThang: bangGia.DonGia,

                // MaChoDo chưa được gán.
                MaChoDo: null,

                // Vị trí đề xuất.
                MaChoDoDeXuat: selectedSlot.MaChoDo,

                MaSoCho: selectedSlot.MaSoCho,

                MaKhuVuc: selectedSlot.MaKhuVuc,

                TenKhuVuc: selectedSlot.TenKhuVuc,

                TrangThai: "CHO_DUYET"
            }
        });


    } catch (error) {

        // -------------------------------------------------
        // 4.15. XỬ LÝ LỖI
        // -------------------------------------------------

        await rollbackTransaction(
            transaction,
            transactionStarted
        );

        console.error(
            "Lỗi đăng ký phương tiện:",
            error
        );


        const errorNumber = Number(
            error.number ||
            error.originalError?.info?.number
        );


        if (
            errorNumber === 2627 ||
            errorNumber === 2601
        ) {
            return res.status(409).json({
                success: false,
                message: "Biển số phương tiện đã tồn tại trong hệ thống."
            });
        }


        return res.status(500).json({
            success: false,
            message:
                error.message || "Lỗi đăng ký phương tiện."
        });
    }
});


// =====================================================
// 5. EXPORT ROUTER
// =====================================================

export default router;