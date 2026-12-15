
import { connectDB } from "../config/database.js";
import sql from "mssql";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

/* =====================================================
   1. LẤY DANH SÁCH TẤT CẢ CƯ DÂN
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

        LEFT JOIN CuDanMatBang cdm
            ON cd.MaCuDan = cdm.MaCuDan
            AND cdm.NgayKetThuc IS NULL

        LEFT JOIN MatBang mb
            ON cdm.MaMatBang = mb.MaMatBang

        LEFT JOIN Tang t
            ON mb.MaTang = t.MaTang

        ORDER BY cd.MaCuDan DESC;
    `);

  return result.recordset;
};

/* =====================================================
   2. LẤY CƯ DÂN THEO MÃ CƯ DÂN
   ===================================================== */

export const getResidentById = async (maCuDan) => {
  const db = await connectDB();

  const result = await db.request().input("MaCuDan", sql.Int, maCuDan).query(`
            SELECT
                cd.MaCuDan,
                cd.HoTen,
                cd.NgaySinh,
                cd.GioiTinh,
                cd.CCCD,
                cd.SDT,
                cd.Email,
                cd.NgayDangKy,
                cd.TrangThai
            FROM CuDan cd
            WHERE cd.MaCuDan = @MaCuDan
        `);

  if (!result.recordset[0]) return null;

  const resident = result.recordset[0];

  const apartmentResult = await db.request().input("MaCuDan", sql.Int, maCuDan)
    .query(`
            SELECT
                cdm.MaCuDanMatBang,
                cdm.MaMatBang,
                mb.MaSo AS CanHo,
                t.SoTang,
                cdm.VaiTro,
                cdm.NgayBatDau,
                cdm.NgayKetThuc
            FROM CuDanMatBang cdm
            JOIN MatBang mb
                ON cdm.MaMatBang = mb.MaMatBang
            JOIN Tang t
                ON mb.MaTang = t.MaTang
            WHERE cdm.MaCuDan = @MaCuDan
            ORDER BY cdm.NgayBatDau DESC
        `);

  return {
    ...resident,
    LichSuCanHo: apartmentResult.recordset,
  };
};

/* =====================================================
   3. TÌM CƯ DÂN THEO CCCD
   ===================================================== */

export const getResidentByCCCD = async (cccd) => {
  const db = await connectDB();

  const result = await db.request().input("CCCD", sql.VarChar(20), cccd).query(`
            SELECT *
            FROM CuDan
            WHERE CCCD = @CCCD
        `);

  return result.recordset[0] || null;
};

/* =====================================================
   4. THÊM CƯ DÂN
   ===================================================== */

export const insertResident = async (resident) => {
  const db = await connectDB();
  const transaction = new sql.Transaction(db);

  try {
    await transaction.begin();

    // Kiểm tra email
    if (!resident.Email) {
      throw new Error("Email cư dân không được để trống");
    }

    // 1. Lấy mã vai trò CUDAN
    const roleResult = await new sql.Request(transaction).query(`
                SELECT MaVaiTro
                FROM VaiTro
                WHERE TenVaiTro = 'CUDAN';
            `);

    if (roleResult.recordset.length === 0) {
      throw new Error("Không tìm thấy vai trò cư dân");
    }

    const maVaiTro = roleResult.recordset[0].MaVaiTro;

    // 2. Thêm thông tin cá nhân
    const residentResult = await new sql.Request(transaction)
      .input("HoTen", sql.NVarChar(100), resident.HoTen)
      .input("NgaySinh", sql.Date, resident.NgaySinh ?? null)
      .input("GioiTinh", sql.NVarChar(10), resident.GioiTinh ?? null)
      .input("CCCD", sql.VarChar(20), resident.CCCD ?? null)
      .input("SDT", sql.VarChar(15), resident.SDT ?? null)
      .input("Email", sql.VarChar(100), resident.Email)
      .input("TrangThai", sql.VarChar(20), resident.TrangThai ?? "HOAT_DONG")
      .query(`
                INSERT INTO CuDan (
                    HoTen, NgaySinh, GioiTinh,
                    CCCD, SDT, Email, TrangThai
                )
                OUTPUT INSERTED.MaCuDan
                VALUES (
                    @HoTen, @NgaySinh, @GioiTinh,
                    @CCCD, @SDT, @Email, @TrangThai
                );
            `);

    const maCuDan = residentResult.recordset[0].MaCuDan;

    // 3. Liên kết cư dân với căn hộ
    await new sql.Request(transaction)
      .input("MaCuDan", sql.Int, maCuDan)
      .input("MaMatBang", sql.Int, resident.MaMatBang)
      .input("VaiTro", sql.NVarChar(30), resident.VaiTro ?? "THANH_VIEN")
      .query(`
                INSERT INTO CuDanMatBang (
                    MaCuDan, MaMatBang, VaiTro
                )
                VALUES (
                    @MaCuDan, @MaMatBang, @VaiTro
                );
            `);

    // 4. Tạo mật khẩu mặc định
    const defaultPassword = "123456789";

    // 5. Tạo tài khoản đăng nhập
    await new sql.Request(transaction)
      .input("MaVaiTro", sql.Int, maVaiTro)
      .input("MaCuDan", sql.Int, maCuDan)
      .input("TenDangNhap", sql.VarChar(100), resident.Email)
      .input("MatKhau", sql.VarChar(255), defaultPassword)
      .input("Email", sql.VarChar(100), resident.Email).query(`
        INSERT INTO TaiKhoan (
            MaVaiTro,
            MaCuDan,
            TenDangNhap,
            MatKhau,
            Email,
            NgayTao,
            TrangThai
        )
        VALUES (
            @MaVaiTro,
            @MaCuDan,
            @TenDangNhap,
            @MatKhau,
            @Email,
            GETDATE(),
            1
        );
    `);
    // 6. Cập nhật trạng thái căn hộ
    await new sql.Request(transaction).input(
      "MaMatBang",
      sql.Int,
      resident.MaMatBang,
    ).query(`
                UPDATE MatBang
                SET TrangThai = 'DANG_THUE'
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai = 'TRONG';
            `);

    await transaction.commit();

    return maCuDan;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error("Lỗi rollback:", rollbackError);
    }

    throw error;
  }
};

/* =====================================================
   6. CẬP NHẬT TRẠNG THÁI CƯ DÂN
   ===================================================== */

export const updateResident = async (maCuDan, resident) => {
  const db = await connectDB();
  const transaction = new sql.Transaction(db);

  try {
    await transaction.begin();

    // 1. Cập nhật thông tin cá nhân
    const residentResult = await new sql.Request(transaction)
      .input("MaCuDan", sql.Int, maCuDan)
      .input("HoTen", sql.NVarChar(100), resident.HoTen)
      .input("NgaySinh", sql.Date, resident.NgaySinh ?? null)
      .input("GioiTinh", sql.NVarChar(10), resident.GioiTinh ?? null)
      .input("CCCD", sql.VarChar(20), resident.CCCD ?? null)
      .input("SDT", sql.VarChar(15), resident.SDT ?? null)
      .input("Email", sql.VarChar(100), resident.Email ?? null)
      .input("TrangThai", sql.VarChar(20), resident.TrangThai ?? "HOAT_DONG")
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

    if (residentResult.rowsAffected[0] === 0) {
      throw new Error("Không tìm thấy cư dân");
    }

    // 2. Xử lý trạng thái tài khoản
    if (resident.TrangThai === "NGUNG") {
      await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
        .query(`
                    UPDATE TaiKhoan
                    SET TrangThai = 0
                    WHERE MaCuDan = @MaCuDan;
                `);
    } else if (resident.TrangThai === "HOAT_DONG") {
      await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
        .query(`
                    UPDATE TaiKhoan
                    SET TrangThai = 1
                    WHERE MaCuDan = @MaCuDan;
                `);
    }

    // 3. Lấy quan hệ căn hộ hiện tại
    const relationResult = await new sql.Request(transaction).input(
      "MaCuDan",
      sql.Int,
      maCuDan,
    ).query(`
                SELECT TOP 1 MaMatBang
                FROM CuDanMatBang
                WHERE MaCuDan = @MaCuDan
                  AND NgayKetThuc IS NULL
                ORDER BY NgayBatDau DESC;
            `);

    const currentRelation = relationResult.recordset[0];

    const oldMaMatBang = currentRelation
      ? Number(currentRelation.MaMatBang)
      : null;

    const newMaMatBang = Number(resident.MaMatBang);
    const newVaiTro = resident.VaiTro ?? "THANH_VIEN";

    // 4. Cập nhật quan hệ cư dân - mặt bằng
    if (currentRelation) {
      if (oldMaMatBang === newMaMatBang) {
        // Vẫn ở căn hộ cũ: chỉ cập nhật vai trò
        await new sql.Request(transaction)
          .input("MaCuDan", sql.Int, maCuDan)
          .input("VaiTro", sql.NVarChar(30), newVaiTro).query(`
                        UPDATE CuDanMatBang
                        SET VaiTro = @VaiTro
                        WHERE MaCuDan = @MaCuDan
                          AND NgayKetThuc IS NULL;
                    `);
      } else {
        // Chuyển căn hộ: kết thúc quan hệ cũ
        await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
          .query(`
                        UPDATE CuDanMatBang
                        SET NgayKetThuc = CAST(GETDATE() AS DATE)
                        WHERE MaCuDan = @MaCuDan
                          AND NgayKetThuc IS NULL;
                    `);

        // Tạo quan hệ với căn hộ mới
        await new sql.Request(transaction)
          .input("MaCuDan", sql.Int, maCuDan)
          .input("MaMatBang", sql.Int, newMaMatBang)
          .input("VaiTro", sql.NVarChar(30), newVaiTro).query(`
                        INSERT INTO CuDanMatBang (
                            MaCuDan, MaMatBang, VaiTro
                        )
                        VALUES (
                            @MaCuDan, @MaMatBang, @VaiTro
                        );
                    `);
      }
    } else {
      // Chưa có quan hệ căn hộ đang hoạt động
      await new sql.Request(transaction)
        .input("MaCuDan", sql.Int, maCuDan)
        .input("MaMatBang", sql.Int, newMaMatBang)
        .input("VaiTro", sql.NVarChar(30), newVaiTro).query(`
                    INSERT INTO CuDanMatBang (
                        MaCuDan, MaMatBang, VaiTro
                    )
                    VALUES (
                        @MaCuDan, @MaMatBang, @VaiTro
                    );
                `);
    }

    // 5. Cập nhật trạng thái căn hộ cũ
    if (oldMaMatBang !== null && oldMaMatBang !== newMaMatBang) {
      await new sql.Request(transaction).input(
        "MaMatBang",
        sql.Int,
        oldMaMatBang,
      ).query(`
                    UPDATE MatBang
                    SET TrangThai = 'TRONG'
                    WHERE MaMatBang = @MaMatBang
                      AND TrangThai = 'DANG_THUE'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM CuDanMatBang
                          WHERE MaMatBang = @MaMatBang
                            AND NgayKetThuc IS NULL
                      );
                `);
    }

    // 6. Cập nhật trạng thái căn hộ mới
    await new sql.Request(transaction).input("MaMatBang", sql.Int, newMaMatBang)
      .query(`
                UPDATE MatBang
                SET TrangThai = 'DANG_THUE'
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai = 'TRONG';
            `);

    await transaction.commit();

    return residentResult.rowsAffected[0];
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error("Lỗi rollback:", rollbackError);
    }

    throw error;
  }
};

/* =====================================================
   7. XÓA CƯ DÂN
   ===================================================== */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const departureFile = path.join(
  __dirname,
  "../dataLog/resident_departure.json",
);

export const deleteResident = async (maCuDan) => {
  const db = await connectDB();
  const transaction = new sql.Transaction(db);

  let residentHistory;

  try {
    await transaction.begin();

    // 1. Lấy thông tin cư dân
    const residentResult = await new sql.Request(transaction).input(
      "MaCuDan",
      sql.Int,
      maCuDan,
    ).query(`
                SELECT *
                FROM CuDan
                WHERE MaCuDan = @MaCuDan;
            `);

    if (residentResult.recordset.length === 0) {
      throw new Error("Không tìm thấy cư dân");
    }

    const resident = residentResult.recordset[0];

    // 2. Lấy thông tin tài khoản (không lưu mật khẩu)
    const accountResult = await new sql.Request(transaction).input(
      "MaCuDan",
      sql.Int,
      maCuDan,
    ).query(`
                SELECT
                    MaTaiKhoan,
                    TenDangNhap,
                    Email,
                    NgayTao,
                    TrangThai
                FROM TaiKhoan
                WHERE MaCuDan = @MaCuDan;
            `);

    // 3. Lấy lịch sử căn hộ của cư dân
    const apartmentResult = await new sql.Request(transaction).input(
      "MaCuDan",
      sql.Int,
      maCuDan,
    ).query(`
                SELECT
                    mb.MaSo,
                    mb.LoaiMatBang,
                    cdm.VaiTro,
                    cdm.NgayBatDau,
                    cdm.NgayKetThuc
                FROM CuDanMatBang cdm
                INNER JOIN MatBang mb
                    ON cdm.MaMatBang = mb.MaMatBang
                WHERE cdm.MaCuDan = @MaCuDan;
            `);

    // 4. Tạo dữ liệu lịch sử rời đi
    residentHistory = {
      ...resident,
      NgayRoiDi: new Date().toISOString(),
      TaiKhoan: accountResult.recordset,
      LichSuCanHo: apartmentResult.recordset,
    };

    // 5. Xóa người nhận thông báo và các liên kết thông báo
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE nntb
                FROM NguoiNhanThongBao nntb
                WHERE nntb.MaTaiKhoan IN (
                    SELECT MaTaiKhoan
                    FROM TaiKhoan
                    WHERE MaCuDan = @MaCuDan
                )
                OR nntb.MaThongBao IN (
                    SELECT MaThongBao
                    FROM ThongBao
                    WHERE MaTaiKhoanNguoiGui IN (
                        SELECT MaTaiKhoan
                        FROM TaiKhoan
                        WHERE MaCuDan = @MaCuDan
                    )
                );
            `);

    // 6. Xóa thông báo do cư dân tạo
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM ThongBao
                WHERE MaTaiKhoanNguoiGui IN (
                    SELECT MaTaiKhoan
                    FROM TaiKhoan
                    WHERE MaCuDan = @MaCuDan
                );
            `);

    // 7. Xóa phân công kỹ thuật thuộc yêu cầu sửa chữa
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM PhanCongKyThuat
                WHERE MaYeuCau IN (
                    SELECT MaYeuCau
                    FROM YeuCauSuaChua
                    WHERE MaCuDan = @MaCuDan
                );
            `);

    // 8. Xóa chi tiết hóa đơn
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM ChiTietHoaDon
                WHERE MaHoaDon IN (
                    SELECT hd.MaHoaDon
                    FROM HoaDon hd
                    INNER JOIN HopDong h
                        ON hd.MaHopDong = h.MaHopDong
                    WHERE h.MaCuDan = @MaCuDan
                );
            `);

    // 9. Xóa giao dịch thanh toán
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM ThanhToan
                WHERE MaHoaDon IN (
                    SELECT hd.MaHoaDon
                    FROM HoaDon hd
                    INNER JOIN HopDong h
                        ON hd.MaHopDong = h.MaHopDong
                    WHERE h.MaCuDan = @MaCuDan
                );
            `);

    // 10. Xóa hóa đơn
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM HoaDon
                WHERE MaHopDong IN (
                    SELECT MaHopDong
                    FROM HopDong
                    WHERE MaCuDan = @MaCuDan
                );
            `);

    // 11. Xóa đăng ký dịch vụ của cư dân
    // Bao gồm đăng ký gắn trực tiếp với cư dân
    // hoặc gắn với hợp đồng đứng tên cư dân
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM DangKyDichVu
                WHERE MaCuDan = @MaCuDan
                   OR MaHopDong IN (
                        SELECT MaHopDong
                        FROM HopDong
                        WHERE MaCuDan = @MaCuDan
                   );
            `);

    // 12. Xóa yêu cầu sửa chữa
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM YeuCauSuaChua
                WHERE MaCuDan = @MaCuDan;
            `);

    // 13. Xóa lịch sử cư dân - mặt bằng
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM CuDanMatBang
                WHERE MaCuDan = @MaCuDan;
            `);

    // 14. Xóa tài khoản cư dân
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM TaiKhoan
                WHERE MaCuDan = @MaCuDan;
            `);

    // 15. Xóa hợp đồng đứng tên cư dân
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM HopDong
                WHERE MaCuDan = @MaCuDan;
            `);

    // 16. Xóa cư dân
    await new sql.Request(transaction).input("MaCuDan", sql.Int, maCuDan)
      .query(`
                DELETE FROM CuDan
                WHERE MaCuDan = @MaCuDan;
            `);

    // 17. Hoàn tất transaction
    await transaction.commit();
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error("Lỗi rollback:", rollbackError);
    }

    throw error;
  }

  // 18. Lưu lịch sử ra file JSON sau khi SQL commit thành công
  try {
    await fs.mkdir(path.dirname(departureFile), {
      recursive: true,
    });

    let history = [];

    try {
      const content = await fs.readFile(departureFile, "utf8");

      // File rỗng thì khởi tạo mảng mới
      if (content.trim() !== "") {
        history = JSON.parse(content);
      }

      // Đảm bảo dữ liệu phải là mảng
      if (!Array.isArray(history)) {
        throw new Error("Dữ liệu lịch sử cư dân không hợp lệ");
      }
    } catch (error) {
      if (error.code === "ENOENT") {
        history = [];
      } else {
        throw error;
      }
    }
    history.push(residentHistory);

    await fs.writeFile(departureFile, JSON.stringify(history, null, 4), "utf8");

    return {
      success: true,
      archiveSaved: true,
      message: "Xóa cư dân và lưu lịch sử thành công",
    };
  } catch (error) {
    console.error("Lỗi lưu lịch sử cư dân:", error);

    return {
      success: true,
      archiveSaved: false,
      message: "Đã xóa cư dân khỏi database nhưng chưa lưu được file lịch sử",
    };
  }
};

/* =====================================================
   8. TÌM KIẾM CƯ DÂN
   ===================================================== */

export const searchResidents = async (keyword) => {
  const db = await connectDB();

  const result = await db
    .request()
    .input("Keyword", sql.NVarChar(100), `%${keyword}%`).query(`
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

            LEFT JOIN CuDanMatBang cdm
                ON cd.MaCuDan = cdm.MaCuDan
                AND cdm.NgayKetThuc IS NULL

            LEFT JOIN MatBang mb
                ON cdm.MaMatBang = mb.MaMatBang

            LEFT JOIN Tang t
                ON mb.MaTang = t.MaTang

            WHERE cd.HoTen LIKE @Keyword
               OR cd.CCCD LIKE @Keyword
               OR cd.SDT LIKE @Keyword
               OR cd.Email LIKE @Keyword
               OR mb.MaSo LIKE @Keyword

            ORDER BY cd.MaCuDan DESC
        `);

  return result.recordset;
};

/* =====================================================
   9. ĐẾM TỔNG SỐ CƯ DÂN ĐANG HOẠT ĐỘNG
   ===================================================== */

export const countResidents = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        SELECT COUNT(*) AS TongSoCuDan
        FROM CuDan
        WHERE TrangThai = 'HOAT_DONG'
    `);

  return result.recordset[0].TongSoCuDan;
};

/* =====================================================
   10. THỐNG KÊ CƯ DÂN THEO TRẠNG THÁI
   ===================================================== */

export const countResidentsByStatus = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong
        FROM CuDan
        GROUP BY TrangThai
    `);

  return result.recordset;
};

/* =====================================================
   11. BIẾN ĐỘNG CƯ DÂN
   ===================================================== */

export const getResidentTrend = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        DECLARE @StartThisMonth DATE =
            DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1);

        DECLARE @StartLastMonth DATE =
            DATEADD(MONTH, -1, @StartThisMonth);

        SELECT
            COUNT(CASE
                WHEN NgayDangKy >= @StartThisMonth
                THEN 1
            END) AS ThisMonth,

            COUNT(CASE
                WHEN NgayDangKy >= @StartLastMonth
                 AND NgayDangKy < @StartThisMonth
                THEN 1
            END) AS LastMonth

        FROM CuDan
        WHERE TrangThai = 'HOAT_DONG';
    `);

  const data = result.recordset[0];
  return data.ThisMonth - data.LastMonth;
};

/* =====================================================
   10. THỐNG KÊ CƯ DÂN THEO TRẠNG THÁI
   ===================================================== */

export const countResidentsLeaves = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        SELECT COUNT(*) AS TongCuDanDaRoiDi
        FROM CuDan cd
        WHERE NOT EXISTS (
            SELECT 1
            FROM CuDanMatBang cmb
            WHERE cmb.MaCuDan = cd.MaCuDan
              AND cmb.NgayKetThuc IS NULL
        )
        AND EXISTS (
            SELECT 1
            FROM CuDanMatBang cmb
            WHERE cmb.MaCuDan = cd.MaCuDan
        );
    `);

  return result.recordset[0].TongCuDanDaRoiDi;
};
