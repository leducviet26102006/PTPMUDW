
import { connectDB } from "../config/database.js";

// Lấy danh sách thông báo của một tài khoản
export const getNotificationsByAccount = async (maTaiKhoan) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaTaiKhoan", maTaiKhoan)
        .query(`
            SELECT
                tb.MaThongBao,
                tb.TieuDe,
                tb.NoiDung,
                tb.LoaiThongBao,
                tb.NgayDang,
                tb.MaTaiKhoanNguoiGui,
                nn.NgayDoc,
                sender.HoTen AS TenNguoiGui
            FROM NguoiNhanThongBao nn
            INNER JOIN ThongBao tb
                ON nn.MaThongBao = tb.MaThongBao
            LEFT JOIN TaiKhoan sender
                ON tb.MaTaiKhoanNguoiGui = sender.MaTaiKhoan
            WHERE nn.MaTaiKhoan = @MaTaiKhoan
                AND tb.TrangThai = 'HOAT_DONG'
                AND (
                    tb.MaTaiKhoanNguoiGui IS NULL
                    OR tb.MaTaiKhoanNguoiGui <> @MaTaiKhoan
                )
            ORDER BY tb.NgayDang DESC, tb.MaThongBao DESC
        `);

    return result.recordset;
};

// Đánh dấu một thông báo đã đọc
export const markNotificationAsRead = async (
    maThongBao,
    maTaiKhoan
) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaThongBao", maThongBao)
        .input("MaTaiKhoan", maTaiKhoan)
        .query(`
            UPDATE NguoiNhanThongBao
            SET NgayDoc = SYSDATETIME()
            WHERE MaThongBao = @MaThongBao
                AND MaTaiKhoan = @MaTaiKhoan
                AND NgayDoc IS NULL;

            SELECT @@ROWCOUNT AS AffectedRows;
        `);

    return result.recordset[0]?.AffectedRows || 0;
};

// Đánh dấu toàn bộ thông báo chưa đọc
export const markAllNotificationsAsRead = async (maTaiKhoan) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaTaiKhoan", maTaiKhoan)
        .query(`
            UPDATE NguoiNhanThongBao
            SET NgayDoc = SYSDATETIME()
            WHERE MaTaiKhoan = @MaTaiKhoan
                AND NgayDoc IS NULL;
            
            SELECT @@ROWCOUNT AS AffectedRows;
        `);

    return result.recordset[0]?.AffectedRows || 0;
};

// Đếm số thông báo chưa đọc
export const countUnreadNotifications = async (maTaiKhoan) => {
    const pool = await connectDB();

    const result = await pool.request()
        .input("MaTaiKhoan", maTaiKhoan)
        .query(`
            SELECT COUNT(*) AS UnreadCount
            FROM NguoiNhanThongBao nn
            INNER JOIN ThongBao tb
                ON nn.MaThongBao = tb.MaThongBao
            WHERE nn.MaTaiKhoan = @MaTaiKhoan
                AND nn.NgayDoc IS NULL
                AND tb.TrangThai = 'HOAT_DONG'
                AND (
                    tb.MaTaiKhoanNguoiGui IS NULL
                    OR tb.MaTaiKhoanNguoiGui <> @MaTaiKhoan
                )
        `);

    return result.recordset[0].UnreadCount;
};