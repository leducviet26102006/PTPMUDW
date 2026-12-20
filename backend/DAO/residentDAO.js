
import { connectDB } from "../config/database.js";
import sql from "mssql";
import bcrypt from "bcrypt";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

/* =====================================================
   CONFIG
   ===================================================== */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const departureFile = path.join(
    __dirname,
    "../dataLog/resident_departure.json"
);

const DEFAULT_PASSWORD = "123456789";
const ACTIVE_RESIDENT = "HOAT_DONG";
const TEMP_LOCKED_RESIDENT = "TAM_KHOA";
const INACTIVE_RESIDENT = "NGUNG";
const ACTIVE_CONTRACT_STATUSES = [
    "CHO_HIEU_LUC",
    "HIEU_LUC"
];

const ACTIVE_SERVICE_STATUSES = [
    "CHO_DUYET",
    "DA_DUYET",
    "DANG_SU_DUNG"
];

/* =====================================================
   COMMON HELPERS
   ===================================================== */

const getToday = async (transaction) => {
    const result = await new sql.Request(transaction).query(`
        SELECT CONVERT(DATE, GETDATE()) AS NgayHienTai;
    `);

    return result.recordset[0].NgayHienTai;
};

const validateRole = (vaiTro) => {
    if (!["CHU_HO", "THANH_VIEN"].includes(vaiTro)) {
        throw new Error("Vai trò cư dân không hợp lệ");
    }

    return vaiTro;
};

const validateApartment = async (transaction, maMatBang) => {
    const id = Number(maMatBang);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error("Vui lòng chọn mặt bằng hợp lệ");
    }

    const result = await new sql.Request(transaction)
        .input("MaMatBang", sql.Int, id)
        .query(`
            SELECT
                MaMatBang,
                MaSo,
                LoaiMatBang,
                GiaThue,
                TrangThai
            FROM MatBang
            WHERE MaMatBang = @MaMatBang;
        `);

    const apartment = result.recordset[0];

    if (!apartment) {
        throw new Error("Không tìm thấy mặt bằng");
    }

    if (apartment.TrangThai === "BAO_TRI") {
        throw new Error("Mặt bằng đang bảo trì");
    }

    return apartment;
};

const refreshApartmentStatus = async (
    transaction,
    maMatBang
) => {
    if (!maMatBang) return;

    await new sql.Request(transaction)
        .input("MaMatBang", sql.Int, maMatBang)
        .query(`
            UPDATE MatBang
            SET TrangThai =
                CASE
                    WHEN EXISTS (
                        SELECT 1
                        FROM CuDanMatBang cdm
                        INNER JOIN CuDan cd
                            ON cd.MaCuDan = cdm.MaCuDan
                        WHERE cdm.MaMatBang = @MaMatBang
                          AND cdm.NgayKetThuc IS NULL
                          AND cd.TrangThai = 'HOAT_DONG'
                    )
                    THEN 'DANG_THUE'
                    ELSE 'TRONG'
                END
            WHERE MaMatBang = @MaMatBang
              AND TrangThai <> 'BAO_TRI';
        `);
};

const rollbackTransaction = async (transaction) => {
    try {
        await transaction.rollback();
    } catch (error) {
        console.error("Lỗi rollback:", error);
    }
};

/* =====================================================
   CONTRACT MANAGEMENT
   Chỉ áp dụng cho CHU_HO
   ===================================================== */

/**
 * Tạo hợp đồng mới cho chủ hộ.
 *
 * Quy tắc:
 * - Chỉ áp dụng với căn hộ.
 * - Giá thuê lấy từ MatBang.GiaThue.
 * - Thời hạn mặc định 12 tháng.
 * - Tiền cọc mặc định 0.
 * - Không cho tạo nếu mặt bằng đã có hợp đồng đang hoạt động.
 */
const createHouseholdContract = async (
    transaction,
    {
        maCuDan,
        maMatBang,
        resident = {}
    }
) => {
    const apartment = await validateApartment(
        transaction,
        maMatBang
    );

    if (apartment.LoaiMatBang !== "CAN_HO") {
        throw new Error(
            "Chỉ chủ hộ căn hộ mới được tạo hợp đồng cư dân"
        );
    }

    if (
        apartment.GiaThue === null ||
        apartment.GiaThue === undefined ||
        Number(apartment.GiaThue) < 0
    ) {
        throw new Error(
            "Mặt bằng chưa được thiết lập giá thuê hợp lệ"
        );
    }

    const today = await getToday(transaction);

    // Không cho tạo hợp đồng mới nếu mặt bằng đã có
    // hợp đồng đang chờ hiệu lực hoặc đang hiệu lực.
    const existingContract = await new sql.Request(transaction)
        .input("MaMatBang", sql.Int, maMatBang)
        .input("Today", sql.Date, today)
        .query(`
            SELECT TOP 1 MaHopDong
            FROM HopDong
            WHERE MaMatBang = @MaMatBang
              AND TrangThai IN (
                  'CHO_HIEU_LUC',
                  'HIEU_LUC'
              )
              AND NgayKetThuc >= @Today;
        `);

    if (existingContract.recordset.length) {
        throw new Error(
            "Mặt bằng đã có hợp đồng đang hoạt động. Không thể tạo thêm hợp đồng."
        );
    }

    const ngayBatDau = resident.NgayBatDauHopDong
        ? new Date(resident.NgayBatDauHopDong)
        : today;

    const ngayKetThuc = resident.NgayKetThucHopDong
        ? new Date(resident.NgayKetThucHopDong)
        : null;

    const tienCoc = Number(resident.TienCoc ?? 0);

    if (!Number.isFinite(tienCoc) || tienCoc < 0) {
        throw new Error("Tiền cọc không hợp lệ");
    }

    if (
        ngayKetThuc &&
        ngayKetThuc <= ngayBatDau
    ) {
        throw new Error(
            "Ngày kết thúc hợp đồng phải sau ngày bắt đầu"
        );
    }

    // Nếu không truyền ngày kết thúc thì mặc định 12 tháng.
    const result = await new sql.Request(transaction)
        .input("MaMatBang", sql.Int, maMatBang)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("NgayKy", sql.Date, today)
        .input("NgayBatDau", sql.Date, ngayBatDau)
        .input("NgayKetThuc", sql.Date, ngayKetThuc)
        .input("GiaThue", sql.Decimal(18, 2), apartment.GiaThue)
        .input("TienCoc", sql.Decimal(18, 2), tienCoc)
        .input(
            "GhiChu",
            sql.NVarChar(500),
            resident.GhiChuHopDong || null
        )
        .query(`
            INSERT INTO HopDong (
                MaMatBang,
                MaCuDan,
                MaCongTy,
                NgayKy,
                NgayBatDau,
                NgayKetThuc,
                GiaThue,
                TienCoc,
                TrangThai,
                GhiChu
            )
            OUTPUT INSERTED.MaHopDong
            VALUES (
                @MaMatBang,
                @MaCuDan,
                NULL,
                @NgayKy,
                @NgayBatDau,
                COALESCE(
                    @NgayKetThuc,
                    DATEADD(YEAR, 1, @NgayBatDau)
                ),
                @GiaThue,
                @TienCoc,
                'HIEU_LUC',
                @GhiChu
            );
        `);

    return result.recordset[0].MaHopDong;
};

/**
 * Kết thúc hợp đồng và các dịch vụ thuộc hợp đồng.
 *
 * Hợp đồng:
 * - HIEU_LUC / CHO_HIEU_LUC -> DA_HUY.
 *
 * Dịch vụ:
 * - CHO_DUYET / DA_DUYET / DANG_SU_DUNG -> DA_HUY.
 *
 * Giữ nguyên lịch sử hóa đơn, chi tiết hóa đơn và thanh toán.
 */
const terminateHouseholdContracts = async (
    transaction,
    maCuDan
) => {
    const today = await getToday(transaction);

    // Lấy hợp đồng còn hoạt động của chủ hộ.
    const contractResult = await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("Today", sql.Date, today)
        .query(`
            SELECT MaHopDong
            FROM HopDong
            WHERE MaCuDan = @MaCuDan
              AND TrangThai IN (
                  'CHO_HIEU_LUC',
                  'HIEU_LUC'
              )
              AND NgayKetThuc >= @Today;
        `);

    const contractIds = contractResult.recordset.map(
        item => item.MaHopDong
    );

    if (!contractIds.length) {
        return 0;
    }

    // Ngừng dịch vụ trước khi kết thúc hợp đồng.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("Today", sql.Date, today)
        .query(`
            UPDATE ddv
            SET
                TrangThai = 'DA_HUY',
                NgayKetThuc =
                    CASE
                        WHEN ddv.NgayBatDau IS NULL
                            THEN @Today
                        WHEN ddv.NgayBatDau > @Today
                            THEN ddv.NgayBatDau
                        ELSE @Today
                    END
            FROM DangKyDichVu ddv
            INNER JOIN HopDong hd
                ON hd.MaHopDong = ddv.MaHopDong
            WHERE hd.MaCuDan = @MaCuDan
              AND hd.TrangThai IN (
                  'CHO_HIEU_LUC',
                  'HIEU_LUC'
              )
              AND hd.NgayKetThuc >= @Today
              AND ddv.TrangThai IN (
                  'CHO_DUYET',
                  'DA_DUYET',
                  'DANG_SU_DUNG'
              );
        `);

    // Kết thúc hợp đồng.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("Today", sql.Date, today)
        .query(`
            UPDATE HopDong
            SET
                TrangThai = 'DA_HUY',
                NgayKetThuc =
                    CASE
                        WHEN NgayBatDau > @Today
                            THEN NgayBatDau
                        ELSE @Today
                    END
            WHERE MaCuDan = @MaCuDan
              AND TrangThai IN (
                  'CHO_HIEU_LUC',
                  'HIEU_LUC'
              )
              AND NgayKetThuc >= @Today;
        `);

    return contractIds.length;
};

/**
 * Kiểm tra cư dân có đang là chủ hộ hay không.
 */
const getCurrentResidentRelation = async (
    transaction,
    maCuDan
) => {
    const result = await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT TOP 1
                MaCuDanMatBang,
                MaMatBang,
                VaiTro
            FROM CuDanMatBang
            WHERE MaCuDan = @MaCuDan
              AND NgayKetThuc IS NULL
            ORDER BY NgayBatDau DESC,
                     MaCuDanMatBang DESC;
        `);

    return result.recordset[0] || null;
};

/* =====================================================
   NOTIFICATION CLEANUP
   ===================================================== */

const deleteAccountNotifications = async (
    transaction,
    maTaiKhoan
) => {
    if (!maTaiKhoan) return;

    await new sql.Request(transaction)
        .input("MaTaiKhoan", sql.Int, maTaiKhoan)
        .query(`
            DELETE nnt
            FROM NguoiNhanThongBao nnt
            WHERE nnt.MaTaiKhoan = @MaTaiKhoan
               OR nnt.MaThongBao IN (
                    SELECT tb.MaThongBao
                    FROM ThongBao tb
                    WHERE tb.MaTaiKhoanNguoiGui = @MaTaiKhoan
               );
        `);

    await new sql.Request(transaction)
        .input("MaTaiKhoan", sql.Int, maTaiKhoan)
        .query(`
            DELETE FROM ThongBao
            WHERE MaTaiKhoanNguoiGui = @MaTaiKhoan;
        `);
};

const deleteResidentAccount = async (
    transaction,
    maCuDan
) => {
    const result = await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT MaTaiKhoan
            FROM TaiKhoan
            WHERE MaCuDan = @MaCuDan;
        `);

    for (const item of result.recordset) {
        await deleteAccountNotifications(
            transaction,
            item.MaTaiKhoan
        );
    }

    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE FROM TaiKhoan
            WHERE MaCuDan = @MaCuDan;
        `);
};

/* =====================================================
   OPERATIONAL DATA CLEANUP
   Không tự ý kết thúc hợp đồng/dịch vụ ở đây.
   Việc đó chỉ được xử lý riêng khi là CHU_HO.
   ===================================================== */

const deleteResidentOperationalData = async (
    transaction,
    maCuDan
) => {
    // Xóa phân công kỹ thuật.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE pc
            FROM PhanCongKyThuat pc
            INNER JOIN YeuCauSuaChua yc
                ON yc.MaYeuCau = pc.MaYeuCau
            WHERE yc.MaCuDan = @MaCuDan;
        `);

    // Xóa yêu cầu sửa chữa.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE FROM YeuCauSuaChua
            WHERE MaCuDan = @MaCuDan;
        `);
};

/* =====================================================
   VEHICLE CLEANUP
   ===================================================== */

const cleanupResidentVehicles = async (
    transaction,
    maCuDan,
    ngayRoiDi
) => {
    // Kết thúc đăng ký gửi xe đang hoạt động.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("NgayRoiDi", sql.Date, ngayRoiDi)
        .query(`
            UPDATE dkgx
            SET
                TrangThai = 'DA_KET_THUC',
                NgayKetThuc =
                    CASE
                        WHEN dkgx.NgayBatDau IS NULL
                            THEN @NgayRoiDi
                        WHEN dkgx.NgayBatDau > @NgayRoiDi
                            THEN dkgx.NgayBatDau
                        ELSE @NgayRoiDi
                    END
            FROM DangKyGuiXe dkgx
            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dkgx.MaPhuongTien
            WHERE pt.MaCuDan = @MaCuDan
              AND dkgx.TrangThai IN (
                  'CHO_DUYET',
                  'DANG_GUI'
              );
        `);

    // Chỉ xóa đăng ký gửi xe không được hóa đơn tham chiếu.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE dkgx
            FROM DangKyGuiXe dkgx
            INNER JOIN PhuongTien pt
                ON pt.MaPhuongTien = dkgx.MaPhuongTien
            WHERE pt.MaCuDan = @MaCuDan
              AND NOT EXISTS (
                  SELECT 1
                  FROM ChiTietHoaDon cthd
                  WHERE cthd.MaDangKyGuiXe = dkgx.MaDangKyGuiXe
              );
        `);

    // Chỉ xóa phương tiện không còn đăng ký gửi xe tham chiếu.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE pt
            FROM PhuongTien pt
            WHERE pt.MaCuDan = @MaCuDan
              AND NOT EXISTS (
                  SELECT 1
                  FROM DangKyGuiXe dkgx
                  WHERE dkgx.MaPhuongTien = pt.MaPhuongTien
              );
        `);
};

/* =====================================================
   CLOSE RESIDENT - APARTMENT RELATION
   ===================================================== */

const closeResidentApartment = async (
    transaction,
    maCuDan
) => {
    const result = await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            DELETE FROM CuDanMatBang
            OUTPUT DELETED.MaMatBang
            WHERE MaCuDan = @MaCuDan;
        `);

    return [
        ...new Set(
            result.recordset.map(item => item.MaMatBang)
        )
    ];
};

/* =====================================================
   DEACTIVATE RESIDENT
   ===================================================== */

/**
 * Ngừng cư dân.
 *
 * Nếu là CHU_HO:
 * - Kết thúc hợp đồng.
 * - Ngừng dịch vụ của hợp đồng.
 *
 * Nếu là THANH_VIEN:
 * - Không tác động hợp đồng.
 * - Không tác động dịch vụ.
 *
 * Tất cả chạy trong transaction của hàm gọi.
 */
const deactivateResidentInTransaction = async (
    transaction,
    maCuDan,
    ngayRoiDi,
    isHouseholdOwner
) => {
    const apartmentResult = await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT DISTINCT MaMatBang
            FROM CuDanMatBang
            WHERE MaCuDan = @MaCuDan;
        `);

    const affectedApartments = apartmentResult.recordset.map(
        item => item.MaMatBang
    );

    // Chỉ chủ hộ mới được kết thúc hợp đồng và dịch vụ.
    if (isHouseholdOwner) {
        await terminateHouseholdContracts(
            transaction,
            maCuDan
        );
    }

    // Xóa dữ liệu hoạt động.
    await deleteResidentOperationalData(
        transaction,
        maCuDan
    );

    await cleanupResidentVehicles(
        transaction,
        maCuDan,
        ngayRoiDi
    );

    await closeResidentApartment(
        transaction,
        maCuDan
    );

    await deleteResidentAccount(
        transaction,
        maCuDan
    );

    // Giữ lại MaCuDan và HoTen để bảo toàn liên kết tài chính.
    await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            UPDATE CuDan
            SET
                NgaySinh = NULL,
                GioiTinh = NULL,
                CCCD = NULL,
                SDT = NULL,
                Email = NULL,
                TrangThai = 'NGUNG'
            WHERE MaCuDan = @MaCuDan;
        `);

    for (const maMatBang of affectedApartments) {
        await refreshApartmentStatus(
            transaction,
            maMatBang
        );
    }

    return affectedApartments;
};

/* =====================================================
   1. GET ALL RESIDENTS
   ===================================================== */

export const getAllResidents = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            cd.MaCuDan,
            cd.HoTen,
            cd.NgaySinh,
            cd.GioiTinh,
            cd.CCCD,
            cd.SDT,
            cd.Email,
            cd.TrangThai,
            cd.NgayDangKy,

            cdm.MaMatBang,
            mb.MaSo AS CanHo,
            t.SoTang,

            cdm.VaiTro,
            cdm.NgayBatDau,
            cdm.NgayKetThuc AS NgayRoiDi

        FROM CuDan cd

        OUTER APPLY (
            SELECT TOP 1 *
            FROM CuDanMatBang c
            WHERE c.MaCuDan = cd.MaCuDan
              AND c.NgayKetThuc IS NULL
            ORDER BY c.NgayBatDau DESC,
                     c.MaCuDanMatBang DESC
        ) cdm

        LEFT JOIN MatBang mb
            ON cdm.MaMatBang = mb.MaMatBang

        LEFT JOIN Tang t
            ON mb.MaTang = t.MaTang

        ORDER BY cd.MaCuDan DESC;
    `);

    return result.recordset;
};

/* =====================================================
   2. GET RESIDENT BY ID
   ===================================================== */

export const getResidentById = async (maCuDan) => {
    const db = await connectDB();

    const result = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT
                MaCuDan,
                HoTen,
                NgaySinh,
                GioiTinh,
                CCCD,
                SDT,
                Email,
                NgayDangKy,
                TrangThai
            FROM CuDan
            WHERE MaCuDan = @MaCuDan;
        `);

    if (!result.recordset.length) return null;

    const resident = result.recordset[0];

    const apartmentResult = await db.request()
        .input("MaCuDan", sql.Int, maCuDan)
        .query(`
            SELECT
                cdm.MaCuDanMatBang,
                cdm.MaMatBang,
                mb.MaSo AS CanHo,
                mb.LoaiMatBang,
                t.SoTang,
                cdm.VaiTro,
                cdm.NgayBatDau,
                cdm.NgayKetThuc
            FROM CuDanMatBang cdm
            INNER JOIN MatBang mb
                ON cdm.MaMatBang = mb.MaMatBang
            INNER JOIN Tang t
                ON mb.MaTang = t.MaTang
            WHERE cdm.MaCuDan = @MaCuDan
            ORDER BY cdm.NgayBatDau DESC;
        `);

    return {
        ...resident,
        LichSuCanHo: apartmentResult.recordset
    };
};

/* =====================================================
   3. GET RESIDENT BY CCCD
   ===================================================== */

export const getResidentByCCCD = async (cccd) => {
    const db = await connectDB();

    const result = await db.request()
        .input("CCCD", sql.VarChar(20), cccd)
        .query(`
            SELECT *
            FROM CuDan
            WHERE CCCD = @CCCD;
        `);

    return result.recordset[0] || null;
};

/* =====================================================
   4. INSERT RESIDENT
   ===================================================== */

export const insertResident = async (resident) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        if (!resident.HoTen?.trim()) {
            throw new Error("Họ tên cư dân không được để trống");
        }

        if (!resident.Email?.trim()) {
            throw new Error("Email cư dân không được để trống");
        }

        if (!resident.MaMatBang) {
            throw new Error("Vui lòng chọn mặt bằng");
        }

        if (
            resident.TrangThai &&
            resident.TrangThai !== ACTIVE_RESIDENT
        ) {
            throw new Error(
                "Cư dân mới phải được tạo ở trạng thái HOAT_DONG"
            );
        }

        const email = resident.Email.trim();
        const vaiTro = validateRole(
            resident.VaiTro || "THANH_VIEN"
        );

        const apartment = await validateApartment(
            transaction,
            resident.MaMatBang
        );

        // Kiểm tra CCCD.
        if (resident.CCCD?.trim()) {
            const cccdCheck = await new sql.Request(transaction)
                .input(
                    "CCCD",
                    sql.VarChar(20),
                    resident.CCCD.trim()
                )
                .query(`
                    SELECT MaCuDan
                    FROM CuDan
                    WHERE CCCD = @CCCD;
                `);

            if (cccdCheck.recordset.length) {
                throw new Error("Số CCCD này đã được sử dụng");
            }
        }

        // Kiểm tra email/tên đăng nhập.
        const accountCheck = await new sql.Request(transaction)
            .input("Email", sql.VarChar(100), email)
            .query(`
                SELECT MaTaiKhoan
                FROM TaiKhoan
                WHERE TenDangNhap = @Email
                   OR Email = @Email;
            `);

        if (accountCheck.recordset.length) {
            throw new Error(
                "Email hoặc tên đăng nhập đã tồn tại"
            );
        }

        // Kiểm tra vai trò CUDAN.
        const roleResult = await new sql.Request(transaction)
            .query(`
                SELECT MaVaiTro
                FROM VaiTro
                WHERE TenVaiTro = 'CUDAN';
            `);

        if (!roleResult.recordset.length) {
            throw new Error("Không tìm thấy vai trò CUDAN");
        }

        const maVaiTro = roleResult.recordset[0].MaVaiTro;

        const hashedPassword = await bcrypt.hash(
            DEFAULT_PASSWORD,
            10
        );

        // 1. Thêm cư dân.
        const residentResult = await new sql.Request(transaction)
            .input(
                "HoTen",
                sql.NVarChar(100),
                resident.HoTen.trim()
            )
            .input(
                "NgaySinh",
                sql.Date,
                resident.NgaySinh || null
            )
            .input(
                "GioiTinh",
                sql.NVarChar(10),
                resident.GioiTinh || null
            )
            .input(
                "CCCD",
                sql.VarChar(20),
                resident.CCCD?.trim() || null
            )
            .input(
                "SDT",
                sql.VarChar(15),
                resident.SDT || null
            )
            .input(
                "Email",
                sql.VarChar(100),
                email
            )
            .query(`
                INSERT INTO CuDan (
                    HoTen,
                    NgaySinh,
                    GioiTinh,
                    CCCD,
                    SDT,
                    Email,
                    TrangThai
                )
                OUTPUT INSERTED.MaCuDan
                VALUES (
                    @HoTen,
                    @NgaySinh,
                    @GioiTinh,
                    @CCCD,
                    @SDT,
                    @Email,
                    'HOAT_DONG'
                );
            `);

        const maCuDan = residentResult.recordset[0].MaCuDan;

        // 2. Tạo quan hệ cư dân - mặt bằng.
        await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .input(
                "MaMatBang",
                sql.Int,
                resident.MaMatBang
            )
            .input(
                "VaiTro",
                sql.NVarChar(30),
                vaiTro
            )
            .query(`
                INSERT INTO CuDanMatBang (
                    MaCuDan,
                    MaMatBang,
                    VaiTro
                )
                VALUES (
                    @MaCuDan,
                    @MaMatBang,
                    @VaiTro
                );
            `);

        // 3. Tạo tài khoản.
        await new sql.Request(transaction)
            .input("MaVaiTro", sql.Int, maVaiTro)
            .input("MaCuDan", sql.Int, maCuDan)
            .input("TenDangNhap", sql.VarChar(50), email)
            .input(
                "MatKhau",
                sql.VarChar(255),
                hashedPassword
            )
            .input(
                "HoTen",
                sql.NVarChar(100),
                resident.HoTen.trim()
            )
            .input(
                "SDT",
                sql.VarChar(15),
                resident.SDT || null
            )
            .input(
                "Email",
                sql.VarChar(100),
                email
            )
            .query(`
                INSERT INTO TaiKhoan (
                    MaVaiTro,
                    MaCuDan,
                    TenDangNhap,
                    MatKhau,
                    HoTen,
                    SDT,
                    Email,
                    TrangThai
                )
                VALUES (
                    @MaVaiTro,
                    @MaCuDan,
                    @TenDangNhap,
                    @MatKhau,
                    @HoTen,
                    @SDT,
                    @Email,
                    1
                );
            `);

        // 4. Nếu là chủ hộ thì bắt buộc tạo hợp đồng.
        // Nếu tạo hợp đồng lỗi, cư dân và tài khoản cũng rollback.
        if (vaiTro === "CHU_HO") {
            await createHouseholdContract(
                transaction,
                {
                    maCuDan,
                    maMatBang: resident.MaMatBang,
                    resident
                }
            );
        }

        // 5. Cập nhật trạng thái mặt bằng.
        await refreshApartmentStatus(
            transaction,
            resident.MaMatBang
        );

        await transaction.commit();

        return maCuDan;

    } catch (error) {
        await rollbackTransaction(transaction);
        throw error;
    }
};

/* =====================================================
   5. UPDATE RESIDENT
   ===================================================== */


export const updateResident = async (maCuDan, resident) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    try {
        await transaction.begin();

        // 1. Kiểm tra cư dân tồn tại
        const currentResult = await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .query(`
                SELECT *
                FROM CuDan
                WHERE MaCuDan = @MaCuDan;
            `);

        if (!currentResult.recordset.length) {
            throw new Error("Không tìm thấy cư dân");
        }

        const currentResident = currentResult.recordset[0];

        // 2. Không cho chỉnh sửa cư dân đã NGUNG
        if (currentResident.TrangThai === INACTIVE_RESIDENT) {
            throw new Error(
                "Cư dân đã ngừng hoạt động, không thể chỉnh sửa"
            );
        }

        if (!resident.HoTen?.trim()) {
            throw new Error("Họ tên cư dân không được để trống");
        }

        // 3. Chỉ chấp nhận HOAT_DONG và TAM_KHOA
        const newStatus = resident.TrangThai ??
            currentResident.TrangThai;

        if (
            ![
                ACTIVE_RESIDENT,
                TEMP_LOCKED_RESIDENT
            ].includes(newStatus)
        ) {
            throw new Error(
                "Trạng thái cư dân không hợp lệ. Chỉ chấp nhận HOAT_DONG hoặc TAM_KHOA"
            );
        }

        // 4. Kiểm tra CCCD trùng với cư dân khác
        if (resident.CCCD?.trim()) {
            const cccdCheck = await new sql.Request(transaction)
                .input(
                    "CCCD",
                    sql.VarChar(20),
                    resident.CCCD.trim()
                )
                .input("MaCuDan", sql.Int, maCuDan)
                .query(`
                    SELECT MaCuDan
                    FROM CuDan
                    WHERE CCCD = @CCCD
                      AND MaCuDan <> @MaCuDan;
                `);

            if (cccdCheck.recordset.length) {
                throw new Error("Số CCCD này đã được sử dụng");
            }
        }

        // 5. Lấy quan hệ cư dân hiện tại
        const currentRelation = await getCurrentResidentRelation(
            transaction,
            maCuDan
        );

        const oldRole = currentRelation?.VaiTro || null;

        const oldApartment = currentRelation
            ? Number(currentRelation.MaMatBang)
            : null;

        // 6. Cập nhật thông tin cư dân và trạng thái
        await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .input(
                "HoTen",
                sql.NVarChar(100),
                resident.HoTen.trim()
            )
            .input(
                "NgaySinh",
                sql.Date,
                resident.NgaySinh || null
            )
            .input(
                "GioiTinh",
                sql.NVarChar(10),
                resident.GioiTinh || null
            )
            .input(
                "CCCD",
                sql.VarChar(20),
                resident.CCCD?.trim() || null
            )
            .input(
                "SDT",
                sql.VarChar(15),
                resident.SDT || null
            )
            .input(
                "Email",
                sql.VarChar(100),
                resident.Email || null
            )
            .input(
                "TrangThai",
                sql.VarChar(20),
                newStatus
            )
            .query(`
                UPDATE CuDan
                SET
                    HoTen = @HoTen,
                    NgaySinh = @NgaySinh,
                    GioiTinh = @GioiTinh,
                    CCCD = @CCCD,
                    SDT = @SDT,
                    Email = @Email,
                    TrangThai = @TrangThai
                WHERE MaCuDan = @MaCuDan;
            `);

        // 7. Đồng bộ thông tin và trạng thái tài khoản
        await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .input(
                "HoTen",
                sql.NVarChar(100),
                resident.HoTen.trim()
            )
            .input(
                "SDT",
                sql.VarChar(15),
                resident.SDT || null
            )
            .input(
                "Email",
                sql.VarChar(100),
                resident.Email || null
            )
            .input(
                "TrangThai",
                sql.Bit,
                newStatus === ACTIVE_RESIDENT ? 1 : 0
            )
            .query(`
                UPDATE TaiKhoan
                SET
                    HoTen = @HoTen,
                    SDT = @SDT,
                    Email = @Email,
                    TrangThai = @TrangThai
                WHERE MaCuDan = @MaCuDan;
            `);

        // 8. Xác định vai trò và mặt bằng mới
        const newRole = validateRole(
            resident.VaiTro ?? oldRole ?? "THANH_VIEN"
        );

        const newApartment =
            resident.MaMatBang === undefined ||
            resident.MaMatBang === null ||
            resident.MaMatBang === ""
                ? oldApartment
                : Number(resident.MaMatBang);

        if (!newApartment) {
            throw new Error("Vui lòng chọn mặt bằng");
        }

        await validateApartment(
            transaction,
            newApartment
        );

        const apartmentChanged =
            oldApartment !== newApartment;

        const roleChanged =
            oldRole !== newRole;

        // 9. Nếu chủ hộ đổi mặt bằng hoặc vai trò,
        // kết thúc hợp đồng và dịch vụ cũ
        if (
            oldRole === "CHU_HO" &&
            (apartmentChanged || roleChanged)
        ) {
            await terminateHouseholdContracts(
                transaction,
                maCuDan
            );
        }

        // 10. Cập nhật quan hệ cư dân - mặt bằng
        if (!currentRelation) {
            await new sql.Request(transaction)
                .input("MaCuDan", sql.Int, maCuDan)
                .input("MaMatBang", sql.Int, newApartment)
                .input("VaiTro", sql.NVarChar(30), newRole)
                .query(`
                    INSERT INTO CuDanMatBang (
                        MaCuDan,
                        MaMatBang,
                        VaiTro
                    )
                    VALUES (
                        @MaCuDan,
                        @MaMatBang,
                        @VaiTro
                    );
                `);

        } else if (apartmentChanged) {
            const today = await getToday(transaction);

            await new sql.Request(transaction)
                .input(
                    "MaCuDanMatBang",
                    sql.Int,
                    currentRelation.MaCuDanMatBang
                )
                .input("Today", sql.Date, today)
                .query(`
                    UPDATE CuDanMatBang
                    SET NgayKetThuc =
                        CASE
                            WHEN NgayBatDau > @Today
                                THEN NgayBatDau
                            ELSE @Today
                        END
                    WHERE MaCuDanMatBang = @MaCuDanMatBang
                      AND NgayKetThuc IS NULL;
                `);

            await new sql.Request(transaction)
                .input("MaCuDan", sql.Int, maCuDan)
                .input("MaMatBang", sql.Int, newApartment)
                .input("VaiTro", sql.NVarChar(30), newRole)
                .query(`
                    INSERT INTO CuDanMatBang (
                        MaCuDan,
                        MaMatBang,
                        VaiTro
                    )
                    VALUES (
                        @MaCuDan,
                        @MaMatBang,
                        @VaiTro
                    );
                `);

        } else {
            await new sql.Request(transaction)
                .input(
                    "MaCuDanMatBang",
                    sql.Int,
                    currentRelation.MaCuDanMatBang
                )
                .input("VaiTro", sql.NVarChar(30), newRole)
                .query(`
                    UPDATE CuDanMatBang
                    SET VaiTro = @VaiTro
                    WHERE MaCuDanMatBang = @MaCuDanMatBang;
                `);
        }

        // 11. Nếu trở thành chủ hộ hoặc chuyển căn hộ,
        // tạo hợp đồng mới
        const needsNewContract =
            newRole === "CHU_HO" &&
            (
                oldRole !== "CHU_HO" ||
                apartmentChanged
            );

        if (needsNewContract) {
            await createHouseholdContract(
                transaction,
                {
                    maCuDan,
                    maMatBang: newApartment,
                    resident
                }
            );
        }

        // 12. Cập nhật trạng thái mặt bằng
        if (oldApartment && apartmentChanged) {
            await refreshApartmentStatus(
                transaction,
                oldApartment
            );
        }

        await refreshApartmentStatus(
            transaction,
            newApartment
        );

        await transaction.commit();

        return 1;

    } catch (error) {
        await rollbackTransaction(transaction);
        throw error;
    }
};


/* =====================================================
   6. DELETE RESIDENT
   XÓA MỀM / ẨN DANH
   ===================================================== */

export const deleteResident = async (maCuDan) => {
    const db = await connectDB();
    const transaction = new sql.Transaction(db);

    let residentHistory;

    try {
        await transaction.begin();

        const residentResult = await new sql.Request(transaction)
            .input("MaCuDan", sql.Int, maCuDan)
            .query(`
                SELECT
                    MaCuDan,
                    HoTen,
                    NgayDangKy,
                    TrangThai
                FROM CuDan
                WHERE MaCuDan = @MaCuDan;
            `);

        if (!residentResult.recordset.length) {
            throw new Error("Không tìm thấy cư dân");
        }

        const resident = residentResult.recordset[0];

        if (resident.TrangThai === INACTIVE_RESIDENT) {
            throw new Error("Cư dân này đã ngừng hoạt động");
        }

        const currentRelation = await getCurrentResidentRelation(
            transaction,
            maCuDan
        );

        const isHouseholdOwner =
            currentRelation?.VaiTro === "CHU_HO";

        const ngayRoiDi = await getToday(transaction);

        residentHistory = {
            MaCuDan: resident.MaCuDan,
            HoTen: resident.HoTen,
            NgayDangKy: resident.NgayDangKy,
            NgayRoiDi: ngayRoiDi
        };

        // Chủ hộ: kết thúc hợp đồng + dịch vụ.
        // Thành viên: không tác động hợp đồng + dịch vụ.
        await deactivateResidentInTransaction(
            transaction,
            maCuDan,
            ngayRoiDi,
            isHouseholdOwner
        );

        await transaction.commit();

    } catch (error) {
        await rollbackTransaction(transaction);
        throw error;
    }

    // Lưu file lịch sử sau khi SQL đã commit.
    try {
        await fs.mkdir(path.dirname(departureFile), {
            recursive: true
        });

        let history = [];

        try {
            const content = await fs.readFile(
                departureFile,
                "utf8"
            );

            if (content.trim()) {
                history = JSON.parse(content);
            }

            if (!Array.isArray(history)) {
                throw new Error(
                    "Dữ liệu lịch sử cư dân không hợp lệ"
                );
            }
        } catch (error) {
            if (error.code === "ENOENT") {
                history = [];
            } else {
                throw error;
            }
        }

        history.push(residentHistory);

        await fs.writeFile(
            departureFile,
            JSON.stringify(history, null, 4),
            "utf8"
        );

        return {
            success: true,
            archiveSaved: true,
            message:
                "Đã ngừng hoạt động cư dân và xử lý dữ liệu liên quan thành công"
        };

    } catch (error) {
        console.error("Lỗi lưu lịch sử cư dân:", error);

        return {
            success: true,
            archiveSaved: false,
            message:
                "Database đã cập nhật nhưng chưa lưu được file lịch sử"
        };
    }
};

/* =====================================================
   7. SEARCH RESIDENTS
   ===================================================== */

export const searchResidents = async (keyword) => {
    const db = await connectDB();

    const result = await db.request()
        .input(
            "Keyword",
            sql.NVarChar(100),
            `%${keyword || ""}%`
        )
        .query(`
            SELECT
                cd.MaCuDan,
                cd.HoTen,
                cd.NgaySinh,
                cd.GioiTinh,
                cd.CCCD,
                cd.SDT,
                cd.Email,
                cd.NgayDangKy,
                cd.TrangThai,
                mb.MaSo AS CanHo,
                t.SoTang,
                cdm.VaiTro
            FROM CuDan cd

            OUTER APPLY (
                SELECT TOP 1 *
                FROM CuDanMatBang c
                WHERE c.MaCuDan = cd.MaCuDan
                  AND c.NgayKetThuc IS NULL
                ORDER BY c.NgayBatDau DESC,
                         c.MaCuDanMatBang DESC
            ) cdm

            LEFT JOIN MatBang mb
                ON cdm.MaMatBang = mb.MaMatBang

            LEFT JOIN Tang t
                ON mb.MaTang = t.MaTang

            WHERE cd.HoTen LIKE @Keyword
               OR cd.CCCD LIKE @Keyword
               OR cd.SDT LIKE @Keyword
               OR cd.Email LIKE @Keyword
               OR mb.MaSo LIKE @Keyword

            ORDER BY cd.MaCuDan DESC;
        `);

    return result.recordset;
};

/* =====================================================
   8. COUNT RESIDENTS
   ===================================================== */

export const countResidents = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS TongSoCuDan
        FROM CuDan
        WHERE TrangThai = 'HOAT_DONG';
    `);

    return result.recordset[0].TongSoCuDan;
};

/* =====================================================
   9. COUNT RESIDENTS BY STATUS
   ===================================================== */

export const countResidentsByStatus = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong
        FROM CuDan
        GROUP BY TrangThai;
    `);

    return result.recordset;
};

/* =====================================================
   10. RESIDENT TREND
   ===================================================== */

export const getResidentTrend = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        DECLARE @Today DATE = CAST(GETDATE() AS DATE);

        DECLARE @StartThisMonth DATE =
            DATEFROMPARTS(YEAR(@Today), MONTH(@Today), 1);

        DECLARE @StartLastMonth DATE =
            DATEADD(MONTH, -1, @StartThisMonth);

        DECLARE @SameDayLastMonth DATE =
            DATEADD(DAY, DAY(@Today) - 1, @StartLastMonth);

        SELECT
            COUNT(CASE
                WHEN NgayDangKy >= @StartThisMonth
                 AND NgayDangKy < DATEADD(DAY, 1, @Today)
                THEN 1
            END) AS ThisMonth,

            COUNT(CASE
                WHEN NgayDangKy >= @StartLastMonth
                 AND NgayDangKy < DATEADD(DAY, 1, @SameDayLastMonth)
                THEN 1
            END) AS LastMonth

        FROM CuDan
        WHERE TrangThai IN ('HOAT_DONG', 'TAM_KHOA');
    `);

    const data = result.recordset[0];

    return data.ThisMonth - data.LastMonth;
};

/* =====================================================
   11. COUNT RESIDENTS WHO LEFT
   ===================================================== */

export const countResidentsLeaves = async () => {
    const db = await connectDB();

    const result = await db.request().query(`
        SELECT COUNT(*) AS TongCuDanDaRoiDi
        FROM CuDan
        WHERE TrangThai = 'NGUNG';
    `);

    return result.recordset[0].TongCuDanDaRoiDi;
};
