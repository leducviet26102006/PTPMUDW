
import sql from "mssql";
import { connectDB } from "../config/database.js";

// =====================================================
// HELPERS
// =====================================================

const getRoleId = async (transaction, role) => {
    const result = await new sql.Request(transaction)
        .input("role", sql.VarChar(20), role)
        .query(`
            SELECT MaVaiTro
            FROM VaiTro
            WHERE TenVaiTro = @role
        `);

    return result.recordset[0]?.MaVaiTro;
};

const isValidStatus = (status) =>
    ["ACTIVE", "INACTIVE"].includes(status);

const STAFF_QUERY = `
    SELECT
        tk.MaTaiKhoan,
        tk.TenDangNhap,
        tk.Email,
        tk.NgayTao,
        tk.TrangThai AS TaiKhoanTrangThai,

        vt.TenVaiTro,

        CASE
            WHEN vt.TenVaiTro = 'KYTHUAT'
                THEN CONCAT('KT', kt.MaKyThuat)
            ELSE CONCAT('AD', tk.MaTaiKhoan)
        END AS MaNhanVien,

        CASE
            WHEN vt.TenVaiTro = 'KYTHUAT'
                THEN kt.HoTen
            ELSE tk.HoTen
        END AS HoTen,

        CASE
            WHEN vt.TenVaiTro = 'KYTHUAT'
                THEN kt.SDT
            ELSE tk.SDT
        END AS SDT,

        CASE
            WHEN tk.TrangThai = 1 THEN 'ACTIVE'
            ELSE 'INACTIVE'
        END AS TrangThai

    FROM TaiKhoan tk

    INNER JOIN VaiTro vt
        ON tk.MaVaiTro = vt.MaVaiTro

    LEFT JOIN KyThuat kt
        ON tk.MaKyThuat = kt.MaKyThuat

    WHERE vt.TenVaiTro IN ('ADMIN', 'KYTHUAT')
`;

const STAFF_FILTER = `
    AND (
        @search = '%%'

        OR COALESCE(
            CASE
                WHEN vt.TenVaiTro = 'KYTHUAT'
                    THEN kt.HoTen
                ELSE tk.HoTen
            END, ''
        ) LIKE @search

        OR COALESCE(
            CASE
                WHEN vt.TenVaiTro = 'KYTHUAT'
                    THEN kt.SDT
                ELSE tk.SDT
            END, ''
        ) LIKE @search

        OR tk.TenDangNhap LIKE @search
        OR COALESCE(tk.Email, '') LIKE @search

        OR CONCAT(
            CASE
                WHEN vt.TenVaiTro = 'KYTHUAT'
                    THEN 'KT'
                ELSE 'AD'
            END,
            CASE
                WHEN vt.TenVaiTro = 'KYTHUAT'
                    THEN kt.MaKyThuat
                ELSE tk.MaTaiKhoan
            END
        ) LIKE @search
    )

    AND (
        @role IS NULL
        OR vt.TenVaiTro = @role
    )

    AND (
        @status IS NULL
        OR (@status = 'ACTIVE' AND tk.TrangThai = 1)
        OR (@status = 'INACTIVE' AND tk.TrangThai = 0)
    )
`;

const bindStaffFilters = (request, { search, role, status }) => {
    request.input(
        "search",
        sql.NVarChar(200),
        `%${search.trim()}%`
    );

    request.input(
        "role",
        sql.VarChar(20),
        role || null
    );

    request.input(
        "status",
        sql.VarChar(20),
        status || null
    );

    return request;
};

const rollbackTransaction = async (transaction) => {
    try {
        await transaction.rollback();
    } catch {
        // Transaction có thể đã được rollback hoặc kết thúc.
    }
};

// =====================================================
// 1. SUMMARY
// =====================================================

export const getStaffSummary = async () => {
    const pool = await connectDB();

    const result = await pool.request().query(`
        SELECT
            COUNT(*) AS TongNhanVien,

            SUM(CASE
                WHEN vt.TenVaiTro = 'ADMIN'
                THEN 1 ELSE 0
            END) AS TongAdmin,

            SUM(CASE
                WHEN vt.TenVaiTro = 'KYTHUAT'
                THEN 1 ELSE 0
            END) AS TongKyThuat,

            SUM(CASE
                WHEN tk.TrangThai = 1
                THEN 1 ELSE 0
            END) AS DangHoatDong

        FROM TaiKhoan tk

        INNER JOIN VaiTro vt
            ON tk.MaVaiTro = vt.MaVaiTro

        WHERE vt.TenVaiTro IN ('ADMIN', 'KYTHUAT')
    `);

    return result.recordset[0];
};

// =====================================================
// 2. GET STAFF LIST
// =====================================================

export const getStaffList = async ({
    page = 1,
    limit = 10,
    search = "",
    role = "",
    status = ""
} = {}) => {
    const pool = await connectDB();

    page = Math.max(1, parseInt(page) || 1);
    limit = Math.min(100, Math.max(1, parseInt(limit) || 10));

    const offset = (page - 1) * limit;

    const filters = {
        search: String(search || ""),
        role,
        status
    };

    // Đếm tổng số nhân viên
    const countRequest = bindStaffFilters(
        pool.request(),
        filters
    );

    const countResult = await countRequest.query(`
        SELECT COUNT(*) AS total

        FROM TaiKhoan tk

        INNER JOIN VaiTro vt
            ON tk.MaVaiTro = vt.MaVaiTro

        LEFT JOIN KyThuat kt
            ON tk.MaKyThuat = kt.MaKyThuat

        WHERE vt.TenVaiTro IN ('ADMIN', 'KYTHUAT')

        ${STAFF_FILTER}
    `);

    // Lấy danh sách theo trang
    const dataRequest = bindStaffFilters(
        pool.request(),
        filters
    );

    dataRequest.input("offset", sql.Int, offset);
    dataRequest.input("limit", sql.Int, limit);

    const dataResult = await dataRequest.query(`
        ${STAFF_QUERY}

        ${STAFF_FILTER}

        ORDER BY tk.MaTaiKhoan DESC

        OFFSET @offset ROWS
        FETCH NEXT @limit ROWS ONLY
    `);

    const total = countResult.recordset[0].total;

    return {
        data: dataResult.recordset,

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

// =====================================================
// 3. GET STAFF DETAIL
// =====================================================

export const getStaffById = async (id) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("id", sql.Int, id)
        .query(`
            ${STAFF_QUERY}
            AND tk.MaTaiKhoan = @id
        `);

    return result.recordset[0] || null;
};

// =====================================================
// 4. CREATE STAFF
// =====================================================

export const createStaff = async (data) => {
    const pool = await connectDB();

    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
        const roleId = await getRoleId(transaction, data.role);

        if (!roleId) {
            throw new Error("ROLE_INVALID");
        }

        const active = data.status === "ACTIVE";

        // ADMIN
        if (data.role === "ADMIN") {
            const result = await new sql.Request(transaction)
                .input("roleId", sql.Int, roleId)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .input("username", sql.VarChar(50), data.username)
                .input("password", sql.VarChar(255), data.password)
                .input("status", sql.Bit, active ? 1 : 0)
                .query(`
                    INSERT INTO TaiKhoan (
                        MaVaiTro,
                        TenDangNhap,
                        MatKhau,
                        Email,
                        HoTen,
                        SDT,
                        TrangThai
                    )

                    OUTPUT INSERTED.MaTaiKhoan

                    VALUES (
                        @roleId,
                        @username,
                        @password,
                        @email,
                        @name,
                        @phone,
                        @status
                    )
                `);

            await transaction.commit();

            return result.recordset[0].MaTaiKhoan;
        }

        // KYTHUAT
        if (data.role === "KYTHUAT") {
            const techResult = await new sql.Request(transaction)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .input(
                    "techStatus",
                    sql.VarChar(20),
                    active ? "HOAT_DONG" : "NGUNG"
                )
                .query(`
                    INSERT INTO KyThuat (
                        HoTen,
                        SDT,
                        Email,
                        NgayVaoLam,
                        TrangThai
                    )

                    OUTPUT INSERTED.MaKyThuat

                    VALUES (
                        @name,
                        @phone,
                        @email,
                        CAST(GETDATE() AS DATE),
                        @techStatus
                    )
                `);

            const maKyThuat = techResult.recordset[0].MaKyThuat;

            const accountResult = await new sql.Request(transaction)
                .input("roleId", sql.Int, roleId)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("username", sql.VarChar(50), data.username)
                .input("password", sql.VarChar(255), data.password)
                .input("email", sql.VarChar(100), data.email || null)
                .input("status", sql.Bit, active ? 1 : 0)
                .query(`
                    INSERT INTO TaiKhoan (
                        MaVaiTro,
                        MaKyThuat,
                        TenDangNhap,
                        MatKhau,
                        Email,
                        TrangThai
                    )

                    OUTPUT INSERTED.MaTaiKhoan

                    VALUES (
                        @roleId,
                        @maKyThuat,
                        @username,
                        @password,
                        @email,
                        @status
                    )
                `);

            await transaction.commit();

            return accountResult.recordset[0].MaTaiKhoan;
        }

        throw new Error("ROLE_INVALID");

    } catch (error) {
        await rollbackTransaction(transaction);

        if (error.number === 2627 || error.number === 2601) {
            throw new Error("USERNAME_EXISTS");
        }

        throw error;
    }
};

// =====================================================
// 5. UPDATE STAFF
// =====================================================

export const updateStaff = async (id, data) => {
    const pool = await connectDB();
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
        // Chỉ cho phép hai chức vụ này
        if (!["ADMIN", "KYTHUAT"].includes(data.role)) {
            throw new Error("ROLE_INVALID");
        }

        // Lấy thông tin tài khoản hiện tại
        const check = await new sql.Request(transaction)
            .input("id", sql.Int, id)
            .query(`
                SELECT
                    tk.MaTaiKhoan,
                    tk.MaVaiTro,
                    tk.MaKyThuat,
                    tk.TrangThai,
                    vt.TenVaiTro

                FROM TaiKhoan tk

                INNER JOIN VaiTro vt
                    ON tk.MaVaiTro = vt.MaVaiTro

                WHERE tk.MaTaiKhoan = @id
                    AND vt.TenVaiTro IN ('ADMIN', 'KYTHUAT')
            `);

        const staff = check.recordset[0];

        if (!staff) {
            throw new Error("STAFF_NOT_FOUND");
        }

        // Lấy mã vai trò mới
        const newRoleId = await getRoleId(
            transaction,
            data.role
        );

        if (!newRoleId) {
            throw new Error("ROLE_INVALID");
        }

        const isActive = Boolean(staff.TrangThai);

        // =================================================
        // 1. ADMIN -> ADMIN
        // =================================================
        if (
            staff.TenVaiTro === "ADMIN" &&
            data.role === "ADMIN"
        ) {
            await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .input("username", sql.VarChar(50), data.username)
                .query(`
                    UPDATE TaiKhoan
                    SET
                        HoTen = @name,
                        SDT = @phone,
                        Email = @email,
                        TenDangNhap = @username
                    WHERE MaTaiKhoan = @id
                `);
        }

        // =================================================
        // 2. KYTHUAT -> KYTHUAT
        // =================================================
        else if (
            staff.TenVaiTro === "KYTHUAT" &&
            data.role === "KYTHUAT"
        ) {
            await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, staff.MaKyThuat)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .query(`
                    UPDATE KyThuat
                    SET
                        HoTen = @name,
                        SDT = @phone,
                        Email = @email
                    WHERE MaKyThuat = @maKyThuat
                `);

            await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .input("username", sql.VarChar(50), data.username)
                .input("email", sql.VarChar(100), data.email || null)
                .query(`
                    UPDATE TaiKhoan
                    SET
                        TenDangNhap = @username,
                        Email = @email
                    WHERE MaTaiKhoan = @id
                `);
        }

        // =================================================
        // 3. ADMIN -> KYTHUAT
        // =================================================
        else if (
            staff.TenVaiTro === "ADMIN" &&
            data.role === "KYTHUAT"
        ) {
            // Tạo hồ sơ kỹ thuật mới
            const techResult = await new sql.Request(transaction)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .input(
                    "techStatus",
                    sql.VarChar(20),
                    isActive ? "HOAT_DONG" : "NGUNG"
                )
                .query(`
                    INSERT INTO KyThuat (
                        HoTen,
                        SDT,
                        Email,
                        NgayVaoLam,
                        TrangThai
                    )

                    OUTPUT INSERTED.MaKyThuat

                    VALUES (
                        @name,
                        @phone,
                        @email,
                        CAST(GETDATE() AS DATE),
                        @techStatus
                    )
                `);

            const maKyThuat = techResult.recordset[0].MaKyThuat;

            // Chuyển tài khoản sang vai trò kỹ thuật
            await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .input("roleId", sql.Int, newRoleId)
                .input("maKyThuat", sql.Int, maKyThuat)
                .input("username", sql.VarChar(50), data.username)
                .input("email", sql.VarChar(100), data.email || null)
                .query(`
                    UPDATE TaiKhoan
                    SET
                        MaVaiTro = @roleId,
                        MaKyThuat = @maKyThuat,
                        TenDangNhap = @username,
                        Email = @email
                    WHERE MaTaiKhoan = @id
                `);
        }

        // =================================================
        // 4. KYTHUAT -> ADMIN
        // =================================================
        else if (
            staff.TenVaiTro === "KYTHUAT" &&
            data.role === "ADMIN"
        ) {
            // Chuyển thông tin cá nhân về tài khoản ADMIN
            await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .input("roleId", sql.Int, newRoleId)
                .input("name", sql.NVarChar(100), data.name)
                .input("phone", sql.VarChar(15), data.phone || null)
                .input("email", sql.VarChar(100), data.email || null)
                .input("username", sql.VarChar(50), data.username)
                .query(`
                    UPDATE TaiKhoan
                    SET
                        MaVaiTro = @roleId,
                        MaKyThuat = NULL,
                        HoTen = @name,
                        SDT = @phone,
                        Email = @email,
                        TenDangNhap = @username
                    WHERE MaTaiKhoan = @id
                `);

            // Giữ hồ sơ kỹ thuật để bảo toàn lịch sử phân công
            // nhưng đánh dấu hồ sơ cũ đã ngừng hoạt động
            await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, staff.MaKyThuat)
                .query(`
                    UPDATE KyThuat
                    SET TrangThai = 'NGUNG'
                    WHERE MaKyThuat = @maKyThuat
                `);
        }

        // =================================================
        // 5. CẬP NHẬT MẬT KHẨU NẾU CÓ NHẬP
        // =================================================
        if (data.password && data.password.trim()) {
            await new sql.Request(transaction)
                .input("id", sql.Int, id)
                .input("password", sql.VarChar(255), data.password)
                .query(`
                    UPDATE TaiKhoan
                    SET MatKhau = @password
                    WHERE MaTaiKhoan = @id
                `);
        }

        await transaction.commit();

        return true;

    } catch (error) {
        await rollbackTransaction(transaction);

        if (error.number === 2627 || error.number === 2601) {
            throw new Error("USERNAME_EXISTS");
        }

        throw error;
    }
};


// =====================================================
// 6. UPDATE STAFF STATUS
// =====================================================

export const updateStaffStatus = async (id, status) => {
    if (!isValidStatus(status)) {
        throw new Error("STATUS_INVALID");
    }

    const pool = await connectDB();

    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
        const check = await new sql.Request(transaction)
            .input("id", sql.Int, id)
            .query(`
                SELECT
                    tk.MaTaiKhoan,
                    tk.MaKyThuat

                FROM TaiKhoan tk

                INNER JOIN VaiTro vt
                    ON tk.MaVaiTro = vt.MaVaiTro

                WHERE tk.MaTaiKhoan = @id
                    AND vt.TenVaiTro IN ('ADMIN', 'KYTHUAT')
            `);

        const staff = check.recordset[0];

        if (!staff) {
            throw new Error("STAFF_NOT_FOUND");
        }

        const active = status === "ACTIVE";

        // Cập nhật tài khoản
        await new sql.Request(transaction)
            .input("id", sql.Int, id)
            .input("active", sql.Bit, active ? 1 : 0)
            .query(`
                UPDATE TaiKhoan
                SET TrangThai = @active
                WHERE MaTaiKhoan = @id
            `);

        // Nếu là kỹ thuật thì cập nhật thêm hồ sơ kỹ thuật
        if (staff.MaKyThuat !== null) {
            await new sql.Request(transaction)
                .input("maKyThuat", sql.Int, staff.MaKyThuat)
                .input(
                    "techStatus",
                    sql.VarChar(20),
                    active ? "HOAT_DONG" : "NGUNG"
                )
                .query(`
                    UPDATE KyThuat
                    SET TrangThai = @techStatus
                    WHERE MaKyThuat = @maKyThuat
                `);
        }

        await transaction.commit();

        return true;

    } catch (error) {
        await rollbackTransaction(transaction);
        throw error;
    }
};
