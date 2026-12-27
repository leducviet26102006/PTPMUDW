import { connectDB, sql } from "../config/database.js";

export const createCompanyWithContractDAO = async ({ company, contract }) => {
    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);
    let transactionStarted = false;

    try {
        // SERIALIZABLE + UPDLOCK/HOLDLOCK giúp tránh hai admin cùng lấy một mặt bằng.
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        transactionStarted = true;

        // 1. Khóa và kiểm tra mặt bằng ngay trong transaction.
        const floorResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .query(`
                SELECT TOP 1
                    MaMatBang,
                    MaSo,
                    LoaiMatBang,
                    DienTich,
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
            const error = new Error("Doanh nghiệp chỉ được chọn mặt bằng văn phòng.");
            error.statusCode = 400;
            throw error;
        }

        if (floor.TrangThai !== "TRONG") {
            const error = new Error("Mặt bằng vừa được sử dụng hoặc không còn trống. Vui lòng chọn mặt bằng khác.");
            error.statusCode = 409;
            throw error;
        }

        // 2. Kiểm tra trùng thời hạn thuê. Giữ khóa dải dữ liệu đến khi transaction kết thúc.
        const overlapResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .input("NgayBatDau", sql.Date, contract.NgayBatDau)
            .input("NgayKetThuc", sql.Date, contract.NgayKetThuc)
            .query(`
                SELECT TOP 1 MaHopDong
                FROM HopDong WITH (UPDLOCK, HOLDLOCK)
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai <> 'DA_HUY'
                  AND NgayBatDau < @NgayKetThuc
                  AND NgayKetThuc > @NgayBatDau;
            `);

        if (overlapResult.recordset.length > 0) {
            const error = new Error("Mặt bằng đã có hợp đồng trong khoảng thời gian bạn chọn.");
            error.statusCode = 409;
            throw error;
        }

        // 3. Giá thuê lấy từ popup hợp đồng; nếu không gửi thì dùng giá niêm yết của mặt bằng.
        const giaThue = contract.GiaThue ?? floor.GiaThue;
        if (giaThue === null || giaThue === undefined || !Number.isFinite(Number(giaThue)) || Number(giaThue) < 0) {
            const error = new Error("Mặt bằng chưa có giá thuê hợp lệ. Vui lòng nhập giá thuê trong hợp đồng.");
            error.statusCode = 400;
            throw error;
        }

        // 4. Tạo hồ sơ doanh nghiệp.
        const companyResult = await new sql.Request(transaction)
            .input("TenCongTy", sql.NVarChar(200), company.TenCongTy)
            .input("MaSoThue", sql.VarChar(30), company.MaSoThue || null)
            .input("NguoiDaiDien", sql.NVarChar(100), company.NguoiDaiDien)
            .input("SDT", sql.VarChar(15), company.SDT || null)
            .input("Email", sql.VarChar(100), company.Email || null)
            .input("DiaChi", sql.NVarChar(255), company.DiaChi || null)
            .query(`
                INSERT INTO CongTy (
                    TenCongTy, MaSoThue, NguoiDaiDien, SDT, Email, DiaChi
                )
                OUTPUT INSERTED.MaCongTy, INSERTED.TenCongTy
                VALUES (
                    @TenCongTy, @MaSoThue, @NguoiDaiDien, @SDT, @Email, @DiaChi
                );
            `);

        const createdCompany = companyResult.recordset[0];
        if (!createdCompany?.MaCongTy) {
            throw new Error("Không lấy được mã doanh nghiệp sau khi tạo.");
        }

        // 5. Tạo hợp đồng cho chính doanh nghiệp vừa tạo.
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
                    MaCuDan,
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
                OUTPUT INSERTED.MaHopDong, INSERTED.TrangThai
                VALUES (
                    @MaMatBang,
                    NULL,
                    @MaCongTy,
                    @TenNguoiDaiDien,
                    @SDTNguoiDaiDien,
                    CONVERT(DATE, GETDATE()),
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
            throw new Error("Không tạo được hợp đồng.");
        }

        // 6. Đánh dấu mặt bằng đã thuê. Nếu update không thành công thì cũng rollback.
        const updateFloorResult = await new sql.Request(transaction)
            .input("MaMatBang", sql.Int, contract.MaMatBang)
            .query(`
                UPDATE MatBang
                SET TrangThai = 'DANG_THUE'
                WHERE MaMatBang = @MaMatBang
                  AND TrangThai = 'TRONG';
            `);

        if (updateFloorResult.rowsAffected[0] !== 1) {
            const error = new Error("Không thể cập nhật trạng thái mặt bằng. Giao dịch đã bị hủy.");
            error.statusCode = 409;
            throw error;
        }

        // Chỉ tại đây cả doanh nghiệp, hợp đồng và mặt bằng mới được lưu chính thức.
        await transaction.commit();
        transactionStarted = false;

        return {
            company: createdCompany,
            contract: {
                MaHopDong: createdContract.MaHopDong,
                TrangThai: createdContract.TrangThai,
                MaMatBang: contract.MaMatBang,
                MaSo: floor.MaSo,
                GiaThue: giaThue,
                TienCoc: contract.TienCoc ?? 0,
                NgayBatDau: contract.NgayBatDau,
                NgayKetThuc: contract.NgayKetThuc
            }
        };
    } catch (error) {
        if (transactionStarted) {
            try {
                await transaction.rollback();
            } catch (rollbackError) {
                console.error("Company registration rollback error:", rollbackError);
            }
        }

        // Chuẩn hóa lỗi unique key để controller trả 409.
        if (error.number === 2627 || error.number === 2601) {
            error.statusCode = 409;
            error.message = "Mã số thuế đã tồn tại hoặc dữ liệu bị trùng.";
        }

        throw error;
    }
};


/** Danh sách mặt bằng văn phòng thực sự còn trống để doanh nghiệp chọn. */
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
        INNER JOIN Tang t ON t.MaTang = mb.MaTang
        WHERE mb.LoaiMatBang = 'VAN_PHONG'
          AND mb.TrangThai = 'TRONG'
        ORDER BY t.SoTang, mb.MaSo;
    `);
    return result.recordset;
};
