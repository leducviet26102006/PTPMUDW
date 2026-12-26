import sql from "mssql";
import { connectDB } from "../config/database.js";

const pool = async () => connectDB();
const pageArgs = (page, limit) => ({
  page: Math.max(1, Number(page) || 1),
  limit: Math.min(100, Math.max(1, Number(limit) || 10)),
});

const REQUEST_SELECT = `
SELECT d.MaDangKyGuiXe, d.MaPhuongTien, d.MaChoDo, d.MaChoDoDeXuat,
       d.MaBangGia, d.NgayBatDau, d.NgayKetThuc, d.DonGiaThang,
       d.TrangThai, d.GhiChu, d.NgayTao,
       p.BienSo, p.LoaiPhuongTien, p.NhanHieu, p.MauSac,
       COALESCE(cd.HoTen, ct.TenCongTy, N'Không rõ') AS TenChuSoHuu,
       mb.MaSo AS MaMatBang,
       deXuat.MaSoCho AS MaSoChoDeXuat,
       khuDeXuat.TenKhuVuc AS TenKhuVucDeXuat,
       khuDeXuat.ViTri AS ViTriKhuVucDeXuat,
       choChinhThuc.MaSoCho,
       khuChinhThuc.TenKhuVuc,
       COALESCE(tkCuDan.MaTaiKhoan, tkCongTy.MaTaiKhoan) AS MaTaiKhoanChuSoHuu
FROM DangKyGuiXe d
JOIN PhuongTien p ON p.MaPhuongTien = d.MaPhuongTien
LEFT JOIN CuDan cd ON cd.MaCuDan = p.MaCuDan
LEFT JOIN CongTy ct ON ct.MaCongTy = p.MaCongTy
LEFT JOIN CuDanMatBang cdm ON cdm.MaCuDan = p.MaCuDan AND cdm.NgayKetThuc IS NULL
LEFT JOIN MatBang mb ON mb.MaMatBang = cdm.MaMatBang
LEFT JOIN ChoDoXe deXuat ON deXuat.MaChoDo = d.MaChoDoDeXuat
LEFT JOIN KhuVucGuiXe khuDeXuat ON khuDeXuat.MaKhuVuc = deXuat.MaKhuVuc
LEFT JOIN ChoDoXe choChinhThuc ON choChinhThuc.MaChoDo = d.MaChoDo
LEFT JOIN KhuVucGuiXe khuChinhThuc ON khuChinhThuc.MaKhuVuc = choChinhThuc.MaKhuVuc
LEFT JOIN TaiKhoan tkCuDan ON tkCuDan.MaCuDan = p.MaCuDan AND tkCuDan.TrangThai = 1
LEFT JOIN TaiKhoan tkCongTy ON tkCongTy.MaCongTy = p.MaCongTy AND tkCongTy.TrangThai = 1
`;

export const vehicleDao = {
  async getSummary() {
    const db = await pool();
    const result = await db.request().query(`
            SELECT COUNT(*) AS totalSlots,
                   SUM(CASE WHEN c.TrangThai = 'HOAT_DONG' AND active.MaDangKyGuiXe IS NULL THEN 1 ELSE 0 END) AS emptySlots,
                   SUM(CASE WHEN active.MaDangKyGuiXe IS NOT NULL THEN 1 ELSE 0 END) AS usedSlots,
                   (SELECT COUNT(*) FROM DangKyGuiXe WHERE TrangThai = 'DANG_GUI') AS activeCount
            FROM ChoDoXe c
            OUTER APPLY (
                SELECT TOP 1 d.MaDangKyGuiXe
                FROM DangKyGuiXe d
                WHERE d.MaChoDo = c.MaChoDo AND d.TrangThai = 'DANG_GUI' AND d.NgayKetThuc IS NULL
            ) active;
        `);
    const row = result.recordset[0] || {};
    return {
      totalSlots: Number(row.totalSlots || 0),
      usedSlots: Number(row.usedSlots || 0),
      emptySlots: Number(row.emptySlots || 0),
      activeCount: Number(row.activeCount || 0),
    };
  },

  async listRequests({ page, limit, keyword = "", status = "CHO_DUYET" }) {
    const db = await pool();
    const p = pageArgs(page, limit);
    const request = db
      .request()
      .input("offset", sql.Int, (p.page - 1) * p.limit)
      .input("limit", sql.Int, p.limit)
      .input("keyword", sql.NVarChar(150), `%${keyword}%`)
      .input("status", sql.VarChar(20), status || "CHO_DUYET");
    const where = `WHERE d.TrangThai = @status AND (@keyword = '%%' OR p.BienSo LIKE @keyword OR cd.HoTen LIKE @keyword OR ct.TenCongTy LIKE @keyword OR mb.MaSo LIKE @keyword)`;
    const [rows, count] = await Promise.all([
      request.query(
        `${REQUEST_SELECT} ${where} ORDER BY d.NgayTao DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;`,
      ),
      db
        .request()
        .input("keyword", sql.NVarChar(150), `%${keyword}%`)
        .input("status", sql.VarChar(20), status || "CHO_DUYET")
        .query(
          `SELECT COUNT(*) AS total FROM DangKyGuiXe d JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien LEFT JOIN CuDan cd ON cd.MaCuDan=p.MaCuDan LEFT JOIN CongTy ct ON ct.MaCongTy=p.MaCongTy LEFT JOIN CuDanMatBang cdm ON cdm.MaCuDan=p.MaCuDan AND cdm.NgayKetThuc IS NULL LEFT JOIN MatBang mb ON mb.MaMatBang=cdm.MaMatBang ${where}`,
        ),
    ]);
    const total = Number(count.recordset[0]?.total || 0);
    return {
      items: rows.recordset,
      total,
      page: p.page,
      limit: p.limit,
      totalPages: Math.max(1, Math.ceil(total / p.limit)),
    };
  },

  async getRequestById(id) {
    const db = await pool();
    const result = await db
      .request()
      .input("id", sql.Int, id)
      .query(`${REQUEST_SELECT} WHERE d.MaDangKyGuiXe = @id;`);
    return result.recordset[0] || null;
  },

  async getParkingMap(zone) {
    const db = await pool();
    const request = db.request().input("zone", sql.NVarChar(100), `%${zone}%`);
    const result = await request.query(`
            SELECT c.MaChoDo, c.MaSoCho, c.MaKhuVuc, c.LoaiPhuongTien,
                   c.TrangThai AS TrangThaiCho, k.TenKhuVuc, k.ViTri,
                   CASE WHEN d.MaDangKyGuiXe IS NULL THEN NULL ELSE 'DANG_GUI' END AS TrangThaiSuDung,
                   d.MaDangKyGuiXe, p.BienSo
            FROM ChoDoXe c
            JOIN KhuVucGuiXe k ON k.MaKhuVuc=c.MaKhuVuc
            OUTER APPLY (
                SELECT TOP 1 dg.MaDangKyGuiXe, dg.MaPhuongTien
                FROM DangKyGuiXe dg
                WHERE dg.MaChoDo=c.MaChoDo AND dg.TrangThai='DANG_GUI' AND dg.NgayKetThuc IS NULL
            ) d
            LEFT JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien
            WHERE k.TenKhuVuc LIKE @zone OR k.ViTri LIKE @zone
            ORDER BY c.MaSoCho;
        `);
    return result.recordset;
  },

  async getAvailableSlots(type) {
    const db = await pool();
    const result = await db.request().input("type", sql.VarChar(20), type)
      .query(`
            SELECT c.MaChoDo, c.MaSoCho, c.MaKhuVuc, c.LoaiPhuongTien,
                   c.TrangThai AS TrangThaiCho, k.TenKhuVuc, k.ViTri,
                   'AVAILABLE' AS TrangThaiSuDung
            FROM ChoDoXe c
            JOIN KhuVucGuiXe k ON k.MaKhuVuc=c.MaKhuVuc
            WHERE c.LoaiPhuongTien=@type AND c.TrangThai='HOAT_DONG'
              AND k.TrangThai='HOAT_DONG'
              AND NOT EXISTS (
                  SELECT 1 FROM DangKyGuiXe d
                  WHERE d.MaChoDo=c.MaChoDo AND d.TrangThai='DANG_GUI' AND d.NgayKetThuc IS NULL
              )
            ORDER BY k.MaKhuVuc, c.MaSoCho;
        `);
    return result.recordset;
  },

  async listActive({ page, limit, keyword = "" }) {
    const db = await pool();
    const p = pageArgs(page, limit);
    const where = `WHERE d.TrangThai='DANG_GUI' AND (@keyword='%%' OR p.BienSo LIKE @keyword OR cd.HoTen LIKE @keyword OR ct.TenCongTy LIKE @keyword OR mb.MaSo LIKE @keyword)`;
    const rows = await db
      .request()
      .input("offset", sql.Int, (p.page - 1) * p.limit)
      .input("limit", sql.Int, p.limit)
      .input("keyword", sql.NVarChar(150), `%${keyword}%`)
      .query(
        `${REQUEST_SELECT} ${where} ORDER BY d.NgayTao DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;`,
      );
    const count = await db
      .request()
      .input("keyword", sql.NVarChar(150), `%${keyword}%`)
      .query(
        `SELECT COUNT(*) AS total FROM DangKyGuiXe d JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien LEFT JOIN CuDan cd ON cd.MaCuDan=p.MaCuDan LEFT JOIN CongTy ct ON ct.MaCongTy=p.MaCongTy LEFT JOIN CuDanMatBang cdm ON cdm.MaCuDan=p.MaCuDan AND cdm.NgayKetThuc IS NULL LEFT JOIN MatBang mb ON mb.MaMatBang=cdm.MaMatBang ${where}`,
      );
    const total = Number(count.recordset[0]?.total || 0);
    return {
      items: rows.recordset,
      total,
      page: p.page,
      limit: p.limit,
      totalPages: Math.max(1, Math.ceil(total / p.limit)),
    };
  },

  async approveRequest(id, selectedSlotId, adminAccountId) {
    const db = await pool();
    const tx = new sql.Transaction(db);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const req = new sql.Request(tx);
      const requestResult = await req.input("id", sql.Int, id).query(`
                SELECT TOP 1 d.MaDangKyGuiXe, d.MaChoDoDeXuat, d.TrangThai,
                       p.LoaiPhuongTien, p.MaCuDan, p.MaCongTy,
                       COALESCE(tk1.MaTaiKhoan, tk2.MaTaiKhoan) AS MaTaiKhoanChuSoHuu
                FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)
                JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien
                LEFT JOIN TaiKhoan tk1 ON tk1.MaCuDan=p.MaCuDan AND tk1.TrangThai=1
                LEFT JOIN TaiKhoan tk2 ON tk2.MaCongTy=p.MaCongTy AND tk2.TrangThai=1
                WHERE d.MaDangKyGuiXe=@id;
            `);
      const item = requestResult.recordset[0];
      if (!item)
        throw Object.assign(new Error("Không tìm thấy yêu cầu."), {
          status: 404,
        });
      if (item.TrangThai !== "CHO_DUYET")
        throw Object.assign(new Error("Yêu cầu đã được xử lý trước đó."), {
          status: 409,
        });
      if (
        item.LoaiPhuongTien === "XE_MAY" &&
        Number(selectedSlotId) !== Number(item.MaChoDoDeXuat)
      ) {
        throw Object.assign(
          new Error("Xe máy chỉ được duyệt đúng vị trí cư dân đề xuất."),
          { status: 400 },
        );
      }
      const slotResult = await new sql.Request(tx).input(
        "slotId",
        sql.Int,
        selectedSlotId,
      ).query(`
                SELECT c.MaChoDo, c.LoaiPhuongTien, c.TrangThai, k.TrangThai AS TrangThaiKhuVuc
                FROM ChoDoXe c WITH (UPDLOCK, HOLDLOCK)
                JOIN KhuVucGuiXe k ON k.MaKhuVuc=c.MaKhuVuc
                WHERE c.MaChoDo=@slotId;
            `);
      const slot = slotResult.recordset[0];
      if (
        !slot ||
        slot.TrangThai !== "HOAT_DONG" ||
        slot.TrangThaiKhuVuc !== "HOAT_DONG"
      ) {
        throw Object.assign(
          new Error("Vị trí không tồn tại hoặc không hoạt động."),
          { status: 400 },
        );
      }
      if (slot.LoaiPhuongTien !== item.LoaiPhuongTien) {
        throw Object.assign(
          new Error("Loại vị trí không phù hợp với phương tiện."),
          { status: 400 },
        );
      }
      const occupied = await new sql.Request(tx).input(
        "slotId",
        sql.Int,
        selectedSlotId,
      ).query(`
                SELECT TOP 1 MaDangKyGuiXe FROM DangKyGuiXe WITH (UPDLOCK, HOLDLOCK)
                WHERE MaChoDo=@slotId AND TrangThai='DANG_GUI' AND NgayKetThuc IS NULL;
            `);
      if (occupied.recordset.length)
        throw Object.assign(
          new Error("Vị trí vừa được phương tiện khác sử dụng."),
          { status: 409 },
        );

      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("slotId", sql.Int, selectedSlotId)
        .input("adminId", sql.Int, adminAccountId || null).query(`
                    UPDATE DangKyGuiXe
                    SET MaChoDo=@slotId, TrangThai='DANG_GUI'
                    WHERE MaDangKyGuiXe=@id AND TrangThai='CHO_DUYET';
                    IF @@ROWCOUNT=0 THROW 51001, 'Yêu cầu đã được xử lý.', 1;
                `);
      await tx.commit();
      return {
        MaDangKyGuiXe: id,
        MaChoDo: selectedSlotId,
        MaTaiKhoanChuSoHuu: item.MaTaiKhoanChuSoHuu,
        TrangThai: "DANG_GUI",
      };
    } catch (error) {
      if (tx._aborted !== true) {
        try {
          await tx.rollback();
        } catch {}
      }
      throw error;
    }
  },

  async rejectRequest(id, reason) {
    const db = await pool();
    const tx = new sql.Transaction(db);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const result = await new sql.Request(tx).input("id", sql.Int, id).query(`
                SELECT TOP 1 d.MaDangKyGuiXe, d.TrangThai, p.MaCuDan, p.MaCongTy,
                       COALESCE(tk1.MaTaiKhoan, tk2.MaTaiKhoan) AS MaTaiKhoanChuSoHuu
                FROM DangKyGuiXe d WITH (UPDLOCK, HOLDLOCK)
                JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien
                LEFT JOIN TaiKhoan tk1 ON tk1.MaCuDan=p.MaCuDan AND tk1.TrangThai=1
                LEFT JOIN TaiKhoan tk2 ON tk2.MaCongTy=p.MaCongTy AND tk2.TrangThai=1
                WHERE d.MaDangKyGuiXe=@id;
            `);
      const item = result.recordset[0];
      if (!item)
        throw Object.assign(new Error("Không tìm thấy yêu cầu."), {
          status: 404,
        });
      if (item.TrangThai !== "CHO_DUYET")
        throw Object.assign(new Error("Yêu cầu đã được xử lý trước đó."), {
          status: 409,
        });
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("reason", sql.NVarChar(500), reason)
        .query(
          `UPDATE DangKyGuiXe SET TrangThai='TU_CHOI', GhiChu=CASE WHEN NULLIF(LTRIM(RTRIM(GhiChu)),N'') IS NULL THEN CONCAT(N'Lý do từ chối: ',@reason) ELSE CONCAT(GhiChu,N' | Lý do từ chối: ',@reason) END WHERE MaDangKyGuiXe=@id AND TrangThai='CHO_DUYET'; IF @@ROWCOUNT=0 THROW 51002, 'Yêu cầu đã được xử lý.', 1;`,
        );
      await tx.commit();
      return {
        MaDangKyGuiXe: id,
        MaTaiKhoanChuSoHuu: item.MaTaiKhoanChuSoHuu,
        TrangThai: "TU_CHOI",
        LyDo: reason,
      };
    } catch (error) {
      try {
        await tx.rollback();
      } catch {}
      throw error;
    }
  },

  async revokeVehicle(id, reason) {
    const db = await pool();
    const tx = new sql.Transaction(db);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const result = await new sql.Request(tx).input("id", sql.Int, id).query(`
                SELECT TOP 1 d.TrangThai, p.BienSo, COALESCE(tk1.MaTaiKhoan,tk2.MaTaiKhoan) AS MaTaiKhoanChuSoHuu
                FROM DangKyGuiXe d WITH (UPDLOCK,HOLDLOCK)
                JOIN PhuongTien p ON p.MaPhuongTien=d.MaPhuongTien
                LEFT JOIN TaiKhoan tk1 ON tk1.MaCuDan=p.MaCuDan AND tk1.TrangThai=1
                LEFT JOIN TaiKhoan tk2 ON tk2.MaCongTy=p.MaCongTy AND tk2.TrangThai=1
                WHERE d.MaDangKyGuiXe=@id;
            `);
      const item = result.recordset[0];
      if (!item)
        throw Object.assign(new Error("Không tìm thấy lượt gửi xe."), {
          status: 404,
        });
      if (item.TrangThai !== "DANG_GUI")
        throw Object.assign(new Error("Lượt gửi xe không còn hoạt động."), {
          status: 409,
        });
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("reason", sql.NVarChar(500), reason)
        .query(
          `UPDATE DangKyGuiXe SET TrangThai='DA_KET_THUC', NgayKetThuc=CONVERT(date,GETDATE()), GhiChu=CONCAT(COALESCE(GhiChu+N' | ',N''),N'Thu hồi: ',@reason) WHERE MaDangKyGuiXe=@id AND TrangThai='DANG_GUI';`,
        );
      await tx.commit();
      return {
        MaDangKyGuiXe: id,
        BienSo: item.BienSo,
        MaTaiKhoanChuSoHuu: item.MaTaiKhoanChuSoHuu,
        TrangThai: "DA_KET_THUC",
        LyDo: reason,
      };
    } catch (error) {
      try {
        await tx.rollback();
      } catch {}
      throw error;
    }
  },
};
