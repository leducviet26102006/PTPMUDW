import { connectDB } from "../config/database.js";
import sql from "mssql";

// =====================================================
// CẤU HÌNH
// =====================================================

const CONTRACT_STATUSES = ["CHO_HIEU_LUC", "HIEU_LUC", "HET_HAN", "DA_HUY"];

const CONTRACT_SELECT = `
    SELECT
        hd.MaHopDong,
        hd.MaMatBang,
        mb.MaSo,
        mb.LoaiMatBang,
        mb.ViTri,
        t.SoTang,

        hd.MaCuDan,
        hd.MaCongTy,

        cd.HoTen AS TenCuDan,
        ct.TenCongTy,

        COALESCE(cd.HoTen, ct.TenCongTy) AS TenNguoiThue,

        CASE
            WHEN hd.MaCuDan IS NOT NULL THEN 'CUDAN'
            WHEN hd.MaCongTy IS NOT NULL THEN 'CONGTY'
        END AS LoaiKhachThue,

        hd.NgayKy,
        hd.NgayBatDau,
        hd.NgayKetThuc,
        hd.GiaThue,
        hd.TienCoc,
        hd.TrangThai,
        hd.GhiChu

    FROM HopDong hd
    INNER JOIN MatBang mb
        ON hd.MaMatBang = mb.MaMatBang
    INNER JOIN Tang t
        ON mb.MaTang = t.MaTang
    LEFT JOIN CuDan cd
        ON hd.MaCuDan = cd.MaCuDan
    LEFT JOIN CongTy ct
        ON hd.MaCongTy = ct.MaCongTy
`;

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const validateContract = (contract) => {
  if (!contract) {
    throw new Error("Dữ liệu hợp đồng không hợp lệ.");
  }

  const hasResident = contract.MaCuDan != null;
  const hasCompany = contract.MaCongTy != null;

  if (hasResident === hasCompany) {
    throw new Error(
      "Hợp đồng phải có đúng một bên thuê là cư dân hoặc công ty.",
    );
  }

  if (!contract.MaMatBang) {
    throw new Error("Vui lòng chọn mặt bằng.");
  }

  if (!contract.NgayKy || !contract.NgayBatDau || !contract.NgayKetThuc) {
    throw new Error("Vui lòng nhập đầy đủ ngày ký và thời hạn hợp đồng.");
  }

  const startDate = new Date(contract.NgayBatDau);
  const endDate = new Date(contract.NgayKetThuc);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error("Ngày hợp đồng không hợp lệ.");
  }

  if (endDate < startDate) {
    throw new Error("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.");
  }

  if (
    Number(contract.GiaThue) < 0 ||
    !Number.isFinite(Number(contract.GiaThue))
  ) {
    throw new Error("Giá thuê không hợp lệ.");
  }

  if (
    contract.TienCoc != null &&
    (Number(contract.TienCoc) < 0 || !Number.isFinite(Number(contract.TienCoc)))
  ) {
    throw new Error("Tiền cọc không hợp lệ.");
  }

  if (contract.TrangThai && !CONTRACT_STATUSES.includes(contract.TrangThai)) {
    throw new Error("Trạng thái hợp đồng không hợp lệ.");
  }
};

const bindContractParams = (request, contract) => {
  request
    .input("MaMatBang", sql.Int, contract.MaMatBang)
    .input("MaCuDan", sql.Int, contract.MaCuDan ?? null)
    .input("MaCongTy", sql.Int, contract.MaCongTy ?? null)
    .input("NgayKy", sql.Date, contract.NgayKy)
    .input("NgayBatDau", sql.Date, contract.NgayBatDau)
    .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
    .input("GiaThue", sql.Decimal(18, 2), contract.GiaThue)
    .input("TienCoc", sql.Decimal(18, 2), contract.TienCoc ?? 0)
    .input("TrangThai", sql.VarChar(20), contract.TrangThai ?? "CHO_HIEU_LUC")
    .input("GhiChu", sql.NVarChar(500), contract.GhiChu ?? null);

  return request;
};

// =====================================================
// 1. LẤY TOÀN BỘ HỢP ĐỒNG
// =====================================================

export const getAllContracts = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        ${CONTRACT_SELECT}
        ORDER BY hd.MaHopDong DESC
    `);

  return result.recordset;
};

// =====================================================
// 2. LẤY HỢP ĐỒNG THEO MÃ
// =====================================================

export const getContractById = async (maHopDong) => {
  const db = await connectDB();

  const result = await db.request().input("MaHopDong", sql.Int, maHopDong)
    .query(`
            ${CONTRACT_SELECT}
            WHERE hd.MaHopDong = @MaHopDong
        `);

  return result.recordset[0] ?? null;
};

// =====================================================
// 3. LẤY HỢP ĐỒNG THEO TRẠNG THÁI
// =====================================================

export const getContractsByStatus = async (trangThai) => {
  if (!CONTRACT_STATUSES.includes(trangThai)) {
    throw new Error("Trạng thái hợp đồng không hợp lệ.");
  }

  const db = await connectDB();

  const result = await db
    .request()
    .input("TrangThai", sql.VarChar(20), trangThai).query(`
            ${CONTRACT_SELECT}
            WHERE hd.TrangThai = @TrangThai
            ORDER BY hd.MaHopDong DESC
        `);

  return result.recordset;
};

// =====================================================
// 4. LẤY HỢP ĐỒNG THEO MẶT BẰNG
// =====================================================

export const getContractsByApartment = async (maMatBang) => {
  const db = await connectDB();

  const result = await db.request().input("MaMatBang", sql.Int, maMatBang)
    .query(`
            ${CONTRACT_SELECT}
            WHERE hd.MaMatBang = @MaMatBang
            ORDER BY hd.NgayBatDau DESC
        `);

  return result.recordset;
};

// =====================================================
// 5. LẤY HỢP ĐỒNG THEO CƯ DÂN
// =====================================================

export const getContractsByResident = async (maCuDan) => {
  const db = await connectDB();

  const result = await db.request().input("MaCuDan", sql.Int, maCuDan).query(`
            ${CONTRACT_SELECT}
            WHERE hd.MaCuDan = @MaCuDan
            ORDER BY hd.MaHopDong DESC
        `);

  return result.recordset;
};

// =====================================================
// 6. LẤY HỢP ĐỒNG THEO CÔNG TY
// =====================================================

export const getContractsByCompany = async (maCongTy) => {
  const db = await connectDB();

  const result = await db.request().input("MaCongTy", sql.Int, maCongTy).query(`
            ${CONTRACT_SELECT}
            WHERE hd.MaCongTy = @MaCongTy
            ORDER BY hd.MaHopDong DESC
        `);

  return result.recordset;
};

// =====================================================
// 7. KIỂM TRA MẶT BẰNG CÓ BỊ TRÙNG HỢP ĐỒNG KHÔNG
// =====================================================

export const checkContractOverlap = async (
  maMatBang,
  ngayBatDau,
  ngayKetThuc,
  excludeId = null,
) => {
  const db = await connectDB();

  const request = db
    .request()
    .input("MaMatBang", sql.Int, maMatBang)
    .input("NgayBatDau", sql.Date, ngayBatDau)
    .input("NgayKetThuc", sql.Date, ngayKetThuc);

  let excludeCondition = "";

  if (excludeId != null) {
    request.input("MaHopDong", sql.Int, excludeId);
    excludeCondition = "AND MaHopDong <> @MaHopDong";
  }

  const result = await request.query(`
        SELECT TOP 1 MaHopDong
        FROM HopDong
        WHERE MaMatBang = @MaMatBang
          AND TrangThai <> 'DA_HUY'
          AND NgayBatDau <= @NgayKetThuc
          AND NgayKetThuc >= @NgayBatDau
          ${excludeCondition}
    `);

  return result.recordset.length > 0;
};

// =====================================================
// 8. THÊM HỢP ĐỒNG
// =====================================================

export const insertContract = async (contract) => {
  validateContract(contract);

  const db = await connectDB();

  const isOverlap = await checkContractOverlap(
    contract.MaMatBang,
    contract.NgayBatDau,
    contract.NgayKetThuc,
  );

  if (isOverlap) {
    throw new Error("Mặt bằng đã có hợp đồng trong khoảng thời gian này.");
  }

  const request = bindContractParams(db.request(), contract);

  const result = await request.query(`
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
            @MaCongTy,
            @NgayKy,
            @NgayBatDau,
            @NgayKetThuc,
            @GiaThue,
            @TienCoc,
            @TrangThai,
            @GhiChu
        );
    `);

  return result.recordset[0].MaHopDong;
};

// =====================================================
// 9. CẬP NHẬT HỢP ĐỒNG
// =====================================================

export const updateContract = async (maHopDong, contract) => {
  validateContract(contract);

  const db = await connectDB();

  const existing = await getContractById(maHopDong);

  if (!existing) {
    return 0;
  }

  if (existing.TrangThai === "DA_HUY") {
    throw new Error("Không thể cập nhật hợp đồng đã hủy.");
  }

  const isOverlap = await checkContractOverlap(
    contract.MaMatBang,
    contract.NgayBatDau,
    contract.NgayKetThuc,
    maHopDong,
  );

  if (isOverlap) {
    throw new Error("Mặt bằng đã có hợp đồng trong khoảng thời gian này.");
  }

  const request = bindContractParams(db.request(), contract);

  request.input("MaHopDong", sql.Int, maHopDong);

  const result = await request.query(`
        UPDATE HopDong
        SET
            MaMatBang = @MaMatBang,
            MaCuDan = @MaCuDan,
            MaCongTy = @MaCongTy,
            NgayKy = @NgayKy,
            NgayBatDau = @NgayBatDau,
            NgayKetThuc = @NgayKetThuc,
            GiaThue = @GiaThue,
            TienCoc = @TienCoc,
            TrangThai = @TrangThai,
            GhiChu = @GhiChu
        WHERE MaHopDong = @MaHopDong
          AND TrangThai <> 'DA_HUY'
    `);

  return result.rowsAffected[0];
};

// =====================================================
// 10. CẬP NHẬT TRẠNG THÁI HỢP ĐỒNG
// =====================================================

export const updateContractStatus = async (maHopDong, trangThai) => {
  if (!CONTRACT_STATUSES.includes(trangThai)) {
    throw new Error("Trạng thái hợp đồng không hợp lệ.");
  }

  const db = await connectDB();

  const result = await db
    .request()
    .input("MaHopDong", sql.Int, maHopDong)
    .input("TrangThai", sql.VarChar(20), trangThai).query(`
            UPDATE HopDong
            SET TrangThai = @TrangThai
            WHERE MaHopDong = @MaHopDong
        `);

  return result.rowsAffected[0];
};

// =====================================================
// 11. HỦY HỢP ĐỒNG
// Không xóa cứng để giữ lịch sử hợp đồng
// =====================================================

export const deleteContract = async (maHopDong) => {
  const db = await connectDB();

  const result = await db.request().input("MaHopDong", sql.Int, maHopDong)
    .query(`
            UPDATE HopDong
            SET TrangThai = 'DA_HUY'
            WHERE MaHopDong = @MaHopDong
              AND TrangThai <> 'DA_HUY'
        `);

  return result.rowsAffected[0];
};

// =====================================================
// 12. TÌM KIẾM HỢP ĐỒNG
// =====================================================

export const searchContracts = async (keyword) => {
  const db = await connectDB();

  const result = await db
    .request()
    .input("Keyword", sql.NVarChar(100), `%${keyword ?? ""}%`).query(`
            ${CONTRACT_SELECT}
            WHERE
                CAST(hd.MaHopDong AS NVARCHAR(20)) LIKE @Keyword
                OR mb.MaSo LIKE @Keyword
                OR cd.HoTen LIKE @Keyword
                OR ct.TenCongTy LIKE @Keyword
            ORDER BY hd.MaHopDong DESC
        `);

  return result.recordset;
};

// =====================================================
// 13. THỐNG KÊ SỐ LƯỢNG HỢP ĐỒNG THEO TRẠNG THÁI
// =====================================================

export const countContractsByStatus = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        SELECT
            TrangThai,
            COUNT(*) AS SoLuong
        FROM HopDong
        GROUP BY TrangThai
        ORDER BY TrangThai
    `);

  return result.recordset;
};

// =====================================================
// 14. ĐẾM HỢP ĐỒNG ĐANG HIỆU LỰC
// =====================================================

export const countActiveContracts = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
        SELECT COUNT(*) AS SoLuong
        FROM HopDong
        WHERE TrangThai = 'HIEU_LUC'
    `);

  return result.recordset[0].SoLuong;
};

// =====================================================
// 15. THỐNG KÊ TỔNG QUAN HỢP ĐỒNG
// Dùng cho các thẻ thống kê trên giao diện
// =====================================================


export const getContractSummary = async () => {
  const db = await connectDB();

  const result = await db.request().query(`
    SELECT
        -- Tổng số hợp đồng (không tính đã hủy)
        COUNT(CASE
            WHEN hd.TrangThai <> 'DA_HUY' THEN 1
        END) AS TongHopDong,

        -- Tổng hợp đồng đang hiệu lực
        COUNT(CASE
            WHEN hd.TrangThai = 'HIEU_LUC' THEN 1
        END) AS HopDongHieuLuc,

        -- Tổng hợp đồng sắp hết hạn trong 30 ngày
        COUNT(CASE
            WHEN hd.TrangThai = 'HIEU_LUC'
             AND hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
             AND hd.NgayKetThuc <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
            THEN 1
        END) AS HopDongSapHetHan,

        -- Tổng hợp đồng đã hết hạn
        COUNT(CASE
            WHEN hd.TrangThai = 'HET_HAN' THEN 1
        END) AS HopDongHetHan,

        -- Tổng hợp đồng chờ hiệu lực
        COUNT(CASE
            WHEN hd.TrangThai = 'CHO_HIEU_LUC' THEN 1
        END) AS HopDongChoHieuLuc,

        -- Tổng hợp đồng căn hộ
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'CAN_HO'
             AND hd.TrangThai <> 'DA_HUY'
            THEN 1
        END) AS HopDongCanHo,

        -- Tổng hợp đồng văn phòng
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'VAN_PHONG'
             AND hd.TrangThai <> 'DA_HUY'
            THEN 1
        END) AS HopDongVanPhong,

        -- Căn hộ đang hiệu lực
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'CAN_HO'
             AND hd.TrangThai = 'HIEU_LUC'
            THEN 1
        END) AS CanHoHieuLuc,

        -- Văn phòng đang hiệu lực
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'VAN_PHONG'
             AND hd.TrangThai = 'HIEU_LUC'
            THEN 1
        END) AS VanPhongHieuLuc,

        -- Hợp đồng căn hộ sắp hết hạn
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'CAN_HO'
             AND hd.TrangThai = 'HIEU_LUC'
             AND hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
             AND hd.NgayKetThuc <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
            THEN 1
        END) AS CanHoSapHetHan,

        -- Hợp đồng văn phòng sắp hết hạn
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'VAN_PHONG'
             AND hd.TrangThai = 'HIEU_LUC'
             AND hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
             AND hd.NgayKetThuc <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
            THEN 1
        END) AS VanPhongSapHetHan,

        -- Hợp đồng căn hộ đã hết hạn
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'CAN_HO'
             AND hd.TrangThai = 'HET_HAN'
            THEN 1
        END) AS CanHoHetHan,

        -- Hợp đồng văn phòng đã hết hạn
        COUNT(CASE
            WHEN mb.LoaiMatBang = 'VAN_PHONG'
             AND hd.TrangThai = 'HET_HAN'
            THEN 1
        END) AS VanPhongHetHan

    FROM HopDong hd
    INNER JOIN MatBang mb
        ON hd.MaMatBang = mb.MaMatBang
  `);

  return result.recordset[0];
};


// =====================================================
// 16. LẤY DANH SÁCH HỢP ĐỒNG SẮP HẾT HẠN
// =====================================================

export const getExpiringContracts = async (days = 30) => {
  const db = await connectDB();

  const result = await db.request().input("Days", sql.Int, days).query(`
            ${CONTRACT_SELECT}
            WHERE hd.TrangThai = 'HIEU_LUC'
              AND hd.NgayKetThuc >= CAST(GETDATE() AS DATE)
              AND hd.NgayKetThuc <= DATEADD(
                    DAY,
                    @Days,
                    CAST(GETDATE() AS DATE)
              )
            ORDER BY hd.NgayKetThuc ASC
        `);

  return result.recordset;
};

export const getContractOptions = async () => {
  const db = await connectDB();

  const [residents, companies, spaces] = await Promise.all([
    db.request().query(`
            SELECT MaCuDan, HoTen
            FROM CuDan
            WHERE TrangThai = 'HOAT_DONG'
            ORDER BY HoTen
        `),

    db.request().query(`
            SELECT MaCongTy, TenCongTy
            FROM CongTy
            WHERE TrangThai = 'HOAT_DONG'
            ORDER BY TenCongTy
        `),

    db.request().query(`
            SELECT
                mb.MaMatBang,
                mb.MaSo,
                mb.LoaiMatBang,
                mb.ViTri,
                t.SoTang,
                mb.DienTich,
                mb.GiaThue
            FROM MatBang mb
            INNER JOIN Tang t ON mb.MaTang = t.MaTang
            WHERE mb.TrangThai <> 'BAO_TRI'
            ORDER BY t.SoTang, mb.MaSo
        `),
  ]);

  return {
    residents: residents.recordset,
    companies: companies.recordset,
    spaces: spaces.recordset,
  };
};
