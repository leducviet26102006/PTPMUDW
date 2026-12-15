import sql from "mssql";
import { connectDB } from "../config/database.js";

// Lấy dữ liệu báo cáo doanh thu
export const getRevenues = async (months = 6) => {
    const db = await connectDB();

    // Giới hạn bộ lọc
    months = [3, 6, 12].includes(Number(months))
        ? Number(months)
        : 6;

    const now = new Date();

    // Đầu tháng hiện tại
    const endDate = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        1
    );

    // Đầu kỳ hiện tại
    const startDate = new Date(
        now.getFullYear(),
        now.getMonth() - months + 1,
        1
    );

    // Đầu kỳ trước để so sánh
    const previousStartDate = new Date(
        startDate.getFullYear(),
        startDate.getMonth() - months,
        1
    );

    const request = db.request();

    request.input("StartDate", sql.DateTime, startDate);
    request.input("EndDate", sql.DateTime, endDate);
    request.input("PreviousStartDate", sql.DateTime, previousStartDate);

    const result = await request.query(`
        -- 1. Tổng doanh thu kỳ hiện tại và kỳ trước
        SELECT
            ISNULL(SUM(
                CASE
                    WHEN NgayThanhToan >= @StartDate
                     AND NgayThanhToan < @EndDate
                    THEN SoTien ELSE 0
                END
            ), 0) AS totalRevenue,

            ISNULL(SUM(
                CASE
                    WHEN NgayThanhToan >= @PreviousStartDate
                     AND NgayThanhToan < @StartDate
                    THEN SoTien ELSE 0
                END
            ), 0) AS previousRevenue

        FROM ThanhToan
        WHERE TrangThai = 'THANH_CONG'
          AND NgayThanhToan >= @PreviousStartDate
          AND NgayThanhToan < @EndDate;


        -- 2. Doanh thu từng tháng trong kỳ
        SELECT
            YEAR(NgayThanhToan) AS Nam,
            MONTH(NgayThanhToan) AS Thang,
            SUM(SoTien) AS DoanhThu

        FROM ThanhToan
        WHERE TrangThai = 'THANH_CONG'
          AND NgayThanhToan >= @StartDate
          AND NgayThanhToan < @EndDate

        GROUP BY
            YEAR(NgayThanhToan),
            MONTH(NgayThanhToan)

        ORDER BY Nam, Thang;
    `);

    const summary = result.recordsets[0][0];

    const totalRevenue = Number(summary.totalRevenue);
    const previousRevenue = Number(summary.previousRevenue);

    // 3. Tính tỷ lệ tăng trưởng
    let revenueTrend = "0%";

    if (previousRevenue > 0) {
        const trend =
            ((totalRevenue - previousRevenue) / previousRevenue) * 100;

        revenueTrend = `${trend > 0 ? "+" : ""}${trend.toFixed(2)}%`;
    } else if (totalRevenue > 0) {
        revenueTrend = "Mới";
    }

    // 4. Tạo danh sách tháng và doanh thu
    const monthlyData = result.recordsets[1];

    const labels = [];
    const values = [];

    for (let i = 0; i < months; i++) {
        const date = new Date(
            startDate.getFullYear(),
            startDate.getMonth() + i,
            1
        );

        const month = date.getMonth() + 1;
        const year = date.getFullYear();

        const item = monthlyData.find(
            x => x.Thang === month && x.Nam === year
        );

        labels.push(`Tháng ${month}`);
        values.push(item ? Number(item.DoanhThu) : 0);
    }

    // 5. Mục tiêu doanh thu
    // Database hiện chưa có bảng/cột lưu mục tiêu doanh thu.
    const revenueTarget = 0;

    const revenueProgress = revenueTarget > 0
        ? Number(((totalRevenue / revenueTarget) * 100).toFixed(2))
        : 0;

    return {
        totalRevenue,
        revenueTrend,
        revenueProgress,
        revenueTarget,
        labels,
        values
    };
};