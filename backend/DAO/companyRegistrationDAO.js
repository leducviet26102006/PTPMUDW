
import { connectDB, sql } from "../config/database.js";

// ==========================================
// 1. TẠO DOANH NGHIỆP KÈM HỢP ĐỒNG
// POST /api/admin/companies/with-contract
// ==========================================

export const createCompanyWithContractDAO = async ({
    company,
    contract
}) => {
    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        // --------------------------------------
        // BƯỚC 1: Kiểm tra và khóa mặt bằng
        // --------------------------------------

        const floorResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .query(`
                SELECT
                    MaMatBang,
                    MaSo,
                    LoaiMatBang,
                    GiaThue,
                    TrangThai
                FROM MatBang WITH (UPDLOCK, HOLDLOCK)
                WHERE MaMatBang = @MaMatBang;
            `);

        const floor = floorResult.recordset[0];

        if (!floor) {
            const error = new Error("Mặt bằng không tồn tại.");
            error.statusCode = 404;
            throw error;
        }

        if (floor.LoaiMatBang !== "VAN_PHONG") {
            const error = new Error(
                "Chỉ được phép thuê mặt bằng loại văn phòng."
            );
            error.statusCode = 400;
            throw error;
        }

        if (floor.TrangThai !== "TRONG") {
            const error = new Error(
                "Mặt bằng này hiện không còn trống."
            );
            error.statusCode = 409;
            throw error;
        }

        // --------------------------------------
        // BƯỚC 2: Kiểm tra hợp đồng bị trùng
        // --------------------------------------

        const overlapResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .input("NgayBatDau", sql.Date, contract.NgayBatDau)
            .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
            .query(`
                SELECT TOP 1 MaHopDong
                FROM HopDong WITH (UPDLOCK, HOLDLOCK)
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai <> 'DA_HUY'
                  AND NgayBatDau <= @NgayKetThuc
                  AND NgayKetThuc >= @NgayBatDau;
            `);

        if (overlapResult.recordset.length > 0) {
            const error = new Error(
                "Mặt bằng đã có hợp đồng trong khoảng thời gian này."
            );
            error.statusCode = 409;
            throw error;
        }

        // --------------------------------------
        // BƯỚC 3: Xác định giá thuê
        // --------------------------------------

        const giaThue =
            contract.GiaThue !== null &&
            contract.GiaThue !== undefined
                ? contract.GiaThue
                : floor.GiaThue;

        if (
            giaThue === null ||
            giaThue === undefined ||
            !Number.isFinite(Number(giaThue)) ||
            Number(giaThue) < 0
        ) {
            const error = new Error("Giá thuê mặt bằng không hợp lệ.");
            error.statusCode = 400;
            throw error;
        }

        // --------------------------------------
        // BƯỚC 4: Tạo doanh nghiệp
        // --------------------------------------

        const companyResult = await new sql.Request(transaction)
            .input("TenCongTy", sql.NVarChar(200), company.TenCongTy)
            .input("MaSoThue", sql.VarChar(30), company.MaSoThue || null)
            .input("NguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien)
            .input("SDT", sql.VarChar(15), company.SDT || null)
            .input("Email", sql.VarChar(100), company.Email || null)
            .input("DiaChi", sql.NVarChar(255), company.DiaChi || null)
            .query(`
                INSERT INTO CongTy (
                    TenCongTy,
                    MaSoThue,
                    NguoiDaiDien,
                    SDT,
                    Email,
                    DiaChi
                )
                OUTPUT
                    INSERTED.MaCongTy,
                    INSERTED.TenCongTy,
                    INSERTED.MaSoThue,
                    INSERTED.NguoiDaiDien,
                    INSERTED.SDT,
                    INSERTED.Email,
                    INSERTED.DiaChi
                VALUES (
                    @TenCongTy,
                    @MaSoThue,
                    @NguoiDaiDien,
                    @SDT,
                    @Email,
                    @DiaChi
                );
            `);

        const createdCompany = companyResult.recordset[0];

        if (!createdCompany?.MaCongTy) {
            throw new Error("Không lấy được mã doanh nghiệp sau khi tạo.");
        }

        // --------------------------------------
        // BƯỚC 5: Tạo hợp đồng
        // --------------------------------------

        const contractResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .input("MaCongTy", sql.Int, createdCompany.MaCongTy)
            .input("TenNguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien)
            .input("SDTNguoiDaiDien", sql.VarChar(15), company.SDT || null)
            .input("NgayBatDau", sql.Date, contract.NgayBatDau)
            .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
            .input("GiaThue", sql.Decimal(18, 2), giaThue)
            .input("TienCoc", sql.Decimal(18, 2), contract.TienCoc ?? 0)
            .input("GhiChu", sql.NVarChar(500), contract.GhiChu || null)
            .query(`
                INSERT INTO HopDong (
                    MaMatBang,
                    MaCongTy,
                    TenNguoiDaiDien,
                    SDTNguoiDaiDien,
                    NgayKy,
                    NgayBatDau,
                    NgayKetThuc,
                    GiaThue,
                    TienCoc,
                    TrangThai,
                    GhiChu
                )
                OUTPUT
                    INSERTED.MaHopDong,
                    INSERTED.MaMatBang,
                    INSERTED.MaCongTy,
                    INSERTED.NgayBatDau,
                    INSERTED.NgayKetThuc,
                    INSERTED.GiaThue,
                    INSERTED.TienCoc,
                    INSERTED.TrangThai
                VALUES (
                    @MaMatBang,
                    @MaCongTy,
                    @TenNguoiDaiDien,
                    @SDTNguoiDaiDien,
                    GETDATE(),
                    @NgayBatDau,
                    @NgayKetThuc,
                    @GiaThue,
                    @TienCoc,
                    'HIEU_LUC',
                    @GhiChu
                );
            `);

        const createdContract = contractResult.recordset[0];

        if (!createdContract?.MaHopDong) {
            throw new Error("Không thể tạo hợp đồng doanh nghiệp.");
        }

        // --------------------------------------
        // BƯỚC 6: Cập nhật trạng thái mặt bằng
        // --------------------------------------

        const updateFloorResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .query(`
                UPDATE MatBang
                SET TrangThai = 'DANG_THUE'
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai = 'TRONG';
            `);

        if (updateFloorResult.rowsAffected[0] !== 1) {
            const error = new Error(
                "Không thể cập nhật trạng thái mặt bằng."
            );
            error.statusCode = 409;
            throw error;
        }

        // --------------------------------------
        // BƯỚC 7: Hoàn tất giao dịch
        // --------------------------------------

        await transaction.commit();

        return {
            company: createdCompany,
            contract: {
                ...createdContract,
                MaSo: floor.MaSo
            }
        };

    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            console.error("Rollback transaction:", rollbackError);
        }

        if (error.number === 2627 || error.number === 2601) {
            error.statusCode = 409;
            error.message = "Mã số thuế doanh nghiệp đã tồn tại.";
        }

        throw error;
    }
};


// ==========================================
// 2. LẤY DANH SÁCH MẶT BẰNG VĂN PHÒNG TRỐNG
// GET /api/admin/companies/available-floors
// ==========================================

export const getAvailableCompanyFloorsDAO = async () => {
    const pool = await connectDB();

    const result = await pool.request().query(`
        SELECT
            mb.MaMatBang,
            mb.MaSo,
            mb.LoaiMatBang,
            mb.ViTri,
            mb.DienTich,
            mb.GiaThue,
            mb.TrangThai,
            t.SoTang
        FROM MatBang mb
        INNER JOIN Tang t
            ON t.MaTang = mb.MaTang
        WHERE mb.LoaiMatBang = 'VAN_PHONG'
          AND mb.TrangThai = 'TRONG'
        ORDER BY
            t.SoTang,
            mb.MaSo;
    `);

    return result.recordset;
};


// ==========================================
// 3. LẤY DANH SÁCH DOANH NGHIỆP
// ==========================================

export const getSummaryCompaniesDAO = async () => {
    const pool = await connectDB();

    const result = await pool.request().query(`
        SELECT
            ct.MaCongTy,
            ct.TenCongTy,
            ct.MaSoThue,
            ct.NguoiDaiDien,
            ct.SDT,
            ct.Email,
            ct.DiaChi,

            hd.MaHopDong,
            hd.MaMatBang,
            hd.NgayKy,
            hd.NgayBatDau,
            hd.NgayKetThuc,
            hd.GiaThue,
            hd.TienCoc,
            hd.TrangThai AS TrangThaiHopDong,

            mb.MaSo,
            mb.DienTich,
            mb.ViTri,
            mb.GiaThue AS GiaThueMatBang,
            t.SoTang

        FROM CongTy ct

        OUTER APPLY (
            SELECT TOP 1 *
            FROM HopDong h
            WHERE h.MaCongTy = ct.MaCongTy
            ORDER BY h.NgayKy DESC, h.MaHopDong DESC
        ) hd

        LEFT JOIN MatBang mb
            ON mb.MaMatBang = hd.MaMatBang

        LEFT JOIN Tang t
            ON t.MaTang = mb.MaTang

        ORDER BY ct.MaCongTy DESC;
    `);

    return result.recordset;
};


// ==========================================
// 4. CẬP NHẬT THÔNG TIN DOANH NGHIỆP
// PUT /api/admin/companies/:id
// ==========================================

export const updateInfoCompanyDAO = async (id, company) => {
    const pool = await connectDB();

    try {
        const result = await pool.request()
            .input("MaCongTy", sql.Int, id)
            .input("TenCongTy", sql.NVarChar(200), company.TenCongTy)
            .input("MaSoThue", sql.VarChar(30), company.MaSoThue || null)
            .input("NguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien || null)
            .input("SDT", sql.VarChar(15), company.SDT || null)
            .input("Email", sql.VarChar(100), company.Email || null)
            .input("DiaChi", sql.NVarChar(255), company.DiaChi || null)
            .query(`
                UPDATE CongTy
                SET
                    TenCongTy = @TenCongTy,
                    MaSoThue = @MaSoThue,
                    NguoiDaiDien = @NguoiDaiDien,
                    SDT = @SDT,
                    Email = @Email,
                    DiaChi = @DiaChi
                OUTPUT
                    INSERTED.MaCongTy,
                    INSERTED.TenCongTy,
                    INSERTED.MaSoThue,
                    INSERTED.NguoiDaiDien,
                    INSERTED.SDT,
                    INSERTED.Email,
                    INSERTED.DiaChi
                WHERE MaCongTy = @MaCongTy;
            `);

        return result.recordset[0] || null;

    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            error.statusCode = 409;
            error.message = "Mã số thuế doanh nghiệp đã tồn tại.";
        }

        throw error;
    }
};

