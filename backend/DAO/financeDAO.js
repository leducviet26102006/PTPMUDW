import sql from "mssql";
import { connectDB } from "../config/database.js";

// =====================================================
// HÀM XÁC ĐỊNH KHOẢNG THỜI GIAN
// =====================================================

const getPeriodRange = (period) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  let startDate = null;
  let endDate = new Date(year, month + 1, 1);

  switch (period) {
    case "month":
      startDate = new Date(year, month, 1);
      break;

    case "quarter": {
      const quarterStartMonth = Math.floor(month / 3) * 3;
      startDate = new Date(year, quarterStartMonth, 1);
      break;
    }

    case "year":
      startDate = new Date(year, 0, 1);
      break;

    case "all":
      startDate = null;
      endDate = null;
      break;

    default:
      startDate = new Date(year, month, 1);
  }

  return { startDate, endDate };
};

const addPeriodParams = (request, period, column) => {
  const { startDate, endDate } = getPeriodRange(period);

  let condition = "";

  if (startDate) {
    request.input("StartDate", sql.DateTime, startDate);
    condition += ` AND ${column} >= @StartDate`;
  }

  if (endDate) {
    request.input("EndDate", sql.DateTime, endDate);
    condition += ` AND ${column} < @EndDate`;
  }

  return condition;
};

// =====================================================
// 1. TỔNG QUAN TÀI CHÍNH
// =====================================================

export const getFinanceOverview = async (period = "month") => {
    const db = await connectDB();
    const request = db.request();

    // Điều kiện lọc hóa đơn theo kỳ
    const periodCondition = addPeriodParams(
        request,
        period,
        "hd.NgayLap"
    );

    // Điều kiện lọc chi phí theo cùng kỳ
    const expensePeriodCondition = `
        ${period === "all" ? "" : `
            AND cvh.NgayChi >= @StartDate
            AND cvh.NgayChi < @EndDate
        `}
    `;

    const result = await request.query(`
        WITH InvoiceData AS (
            SELECT
                hd.MaHoaDon,
                hd.TongTien,
                hd.HanThanhToan,
                hd.TrangThai,

                ISNULL(SUM(
                    CASE
                        WHEN tt.TrangThai = 'THANH_CONG'
                        THEN tt.SoTien
                        ELSE 0
                    END
                ), 0) AS SoTienDaThanhToan

            FROM HoaDon hd

            LEFT JOIN ThanhToan tt
                ON tt.MaHoaDon = hd.MaHoaDon

            WHERE hd.TrangThai <> 'DA_HUY'
                ${periodCondition}

            GROUP BY
                hd.MaHoaDon,
                hd.TongTien,
                hd.HanThanhToan,
                hd.TrangThai
        ),

        ExpenseData AS (
            SELECT
                ISNULL(SUM(cvh.SoTien), 0) AS totalExpense

            FROM ChiPhiVanHanh cvh

            WHERE cvh.TrangThai = 'DA_THANH_TOAN'
                ${expensePeriodCondition}
        )

        SELECT
            ISNULL(SUM(i.SoTienDaThanhToan), 0)
                AS paidRevenue,

            ISNULL(SUM(i.TongTien), 0)
                AS totalRevenue,

            ISNULL(SUM(
                CASE
                    WHEN i.TongTien > i.SoTienDaThanhToan
                    THEN i.TongTien - i.SoTienDaThanhToan
                    ELSE 0
                END
            ), 0) AS unpaidRevenue,

            e.totalExpense,

            SUM(
                CASE
                    WHEN i.SoTienDaThanhToan < i.TongTien
                    THEN 1 ELSE 0
                END
            ) AS pendingInvoiceCount,

            SUM(
                CASE
                    WHEN i.SoTienDaThanhToan < i.TongTien
                         AND i.HanThanhToan < GETDATE()
                    THEN 1 ELSE 0
                END
            ) AS overdueInvoiceCount

        FROM InvoiceData i
        CROSS JOIN ExpenseData e

        GROUP BY e.totalExpense
    `);

    const data = result.recordset[0];

    return {
        paidRevenue: Number(data.paidRevenue || 0),
        totalRevenue: Number(data.totalRevenue || 0),
        unpaidRevenue: Number(data.unpaidRevenue || 0),
        totalExpense: Number(data.totalExpense || 0),
        pendingInvoiceCount: Number(data.pendingInvoiceCount || 0),
        overdueInvoiceCount: Number(data.overdueInvoiceCount || 0)
    };
};

// =====================================================
// 2. DANH SÁCH HÓA ĐƠN
// =====================================================

export const getFinanceInvoices = async (period = "month") => {
  const db = await connectDB();
  const request = db.request();

  const periodCondition = addPeriodParams(request, period, "hd.NgayLap");

  const result = await request.query(`
        SELECT
            hd.MaHoaDon,
            hd.MaHopDong,
            hd.NgayLap,
            hd.ThangThanhToan,
            hd.HanThanhToan,
            hd.TongTien,
            hd.TrangThai,
            hd.GhiChu,

            ISNULL(payment.SoTienDaThanhToan, 0)
                AS SoTienDaThanhToan,

            CASE
                WHEN hd.TrangThai = 'DA_HUY'
                    THEN 'DA_HUY'
                WHEN ISNULL(payment.SoTienDaThanhToan, 0) >= hd.TongTien
                     AND hd.TongTien > 0
                    THEN 'DA_THANH_TOAN'
                WHEN ISNULL(payment.SoTienDaThanhToan, 0) > 0
                    THEN 'THANH_TOAN_MOT_PHAN'
                WHEN hd.HanThanhToan < GETDATE()
                    THEN 'QUA_HAN'
                ELSE 'CHUA_THANH_TOAN'
            END AS TrangThaiThanhToan,

            COALESCE(cty.TenCongTy, cd.HoTen, N'Không xác định')
                AS TenDoiTuong,

            CASE
                WHEN h.MaCongTy IS NOT NULL THEN N'Văn phòng'
                WHEN h.MaCuDan IS NOT NULL THEN N'Căn hộ'
                ELSE N'Khác'
            END AS LoaiHoaDon

        FROM HoaDon hd

        INNER JOIN HopDong h
            ON h.MaHopDong = hd.MaHopDong

        LEFT JOIN CongTy cty
            ON cty.MaCongTy = h.MaCongTy

        LEFT JOIN CuDan cd
            ON cd.MaCuDan = h.MaCuDan

        OUTER APPLY (
            SELECT
                SUM(tt.SoTien) AS SoTienDaThanhToan
            FROM ThanhToan tt
            WHERE tt.MaHoaDon = hd.MaHoaDon
              AND tt.TrangThai = 'THANH_CONG'
        ) payment

        WHERE 1 = 1
            ${periodCondition}

        ORDER BY hd.NgayLap DESC, hd.MaHoaDon DESC
    `);

  return result.recordset;
};

// =====================================================
// 3. LỊCH SỬ THANH TOÁN
// =====================================================

export const getFinancePayments = async (period = "month") => {
  const db = await connectDB();
  const request = db.request();

  const periodCondition = addPeriodParams(request, period, "tt.NgayThanhToan");

  const result = await request.query(`
        SELECT
            tt.MaThanhToan,
            tt.MaGiaoDich,
            tt.MaHoaDon,
            tt.NgayThanhToan,
            tt.SoTien,
            tt.PhuongThuc,
            tt.TrangThai,
            tt.GhiChu,

            COALESCE(cty.TenCongTy, cd.HoTen, N'Không xác định')
                AS TenNguoiThanhToan

        FROM ThanhToan tt

        INNER JOIN HoaDon hd
            ON hd.MaHoaDon = tt.MaHoaDon

        INNER JOIN HopDong h
            ON h.MaHopDong = hd.MaHopDong

        LEFT JOIN CongTy cty
            ON cty.MaCongTy = h.MaCongTy

        LEFT JOIN CuDan cd
            ON cd.MaCuDan = h.MaCuDan

        WHERE 1 = 1
            ${periodCondition}

        ORDER BY tt.NgayThanhToan DESC, tt.MaThanhToan DESC
    `);

  return result.recordset;
};

// =====================================================
// 4. BIỂU ĐỒ DÒNG TIỀN
// =====================================================

export const getFinanceCashflow = async (months = 6) => {
    const db = await connectDB();

    months = Math.min(
        Math.max(Number(months) || 6, 1),
        24
    );

    const result = await db.request()
        .input("Months", sql.Int, months)
        .query(`
            WITH MonthList AS (
                SELECT
                    DATEADD(
                        MONTH,
                        -(@Months - 1),
                        DATEFROMPARTS(
                            YEAR(GETDATE()),
                            MONTH(GETDATE()),
                            1
                        )
                    ) AS MonthDate

                UNION ALL

                SELECT DATEADD(MONTH, 1, MonthDate)
                FROM MonthList
                WHERE MonthDate < DATEFROMPARTS(
                    YEAR(GETDATE()),
                    MONTH(GETDATE()),
                    1
                )
            ),

            Revenue AS (
                SELECT
                    DATEFROMPARTS(
                        YEAR(tt.NgayThanhToan),
                        MONTH(tt.NgayThanhToan),
                        1
                    ) AS MonthDate,

                    SUM(tt.SoTien) AS Revenue

                FROM ThanhToan tt

                WHERE tt.TrangThai = 'THANH_CONG'
                    AND tt.NgayThanhToan >= DATEADD(
                        MONTH,
                        -(@Months - 1),
                        DATEFROMPARTS(
                            YEAR(GETDATE()),
                            MONTH(GETDATE()),
                            1
                        )
                    )

                GROUP BY
                    YEAR(tt.NgayThanhToan),
                    MONTH(tt.NgayThanhToan)
            ),

            Expense AS (
                SELECT
                    DATEFROMPARTS(
                        YEAR(cvh.NgayChi),
                        MONTH(cvh.NgayChi),
                        1
                    ) AS MonthDate,

                    SUM(cvh.SoTien) AS Expense

                FROM ChiPhiVanHanh cvh

                WHERE cvh.TrangThai = 'DA_THANH_TOAN'
                    AND cvh.NgayChi >= DATEADD(
                        MONTH,
                        -(@Months - 1),
                        DATEFROMPARTS(
                            YEAR(GETDATE()),
                            MONTH(GETDATE()),
                            1
                        )
                    )

                GROUP BY
                    YEAR(cvh.NgayChi),
                    MONTH(cvh.NgayChi)
            )

            SELECT
                FORMAT(m.MonthDate, 'MM/yyyy') AS label,

                ISNULL(r.Revenue, 0) AS revenue,

                ISNULL(e.Expense, 0) AS expense

            FROM MonthList m

            LEFT JOIN Revenue r
                ON r.MonthDate = m.MonthDate

            LEFT JOIN Expense e
                ON e.MonthDate = m.MonthDate

            ORDER BY m.MonthDate

            OPTION (MAXRECURSION 24)
        `);

    const rows = result.recordset;

    return {
        labels: rows.map(item => item.label),
        revenues: rows.map(item => Number(item.revenue || 0)),
        expenses: rows.map(item => Number(item.expense || 0))
    };
};
// =====================================================
// 5. CƠ CẤU DOANH THU
// =====================================================

export const getFinanceRevenueBreakdown = async (period = "month") => {
  const db = await connectDB();
  const request = db.request();

  const periodCondition = addPeriodParams(request, period, "tt.NgayThanhToan");

  const result = await request.query(`
        WITH PaidPerInvoice AS (
            SELECT
                tt.MaHoaDon,
                SUM(tt.SoTien) AS PaidAmount
            FROM ThanhToan tt
            WHERE tt.TrangThai = 'THANH_CONG'
                ${periodCondition}
            GROUP BY tt.MaHoaDon
        ),
        InvoiceDetails AS (
            SELECT
                ct.MaHoaDon,
                ct.TenKhoanThu,
                SUM(ct.ThanhTien) AS DetailAmount,
                SUM(SUM(ct.ThanhTien)) OVER (
                    PARTITION BY ct.MaHoaDon
                ) AS InvoiceDetailTotal
            FROM ChiTietHoaDon ct
            GROUP BY
                ct.MaHoaDon,
                ct.TenKhoanThu
        )
        SELECT
            d.TenKhoanThu,
            SUM(
                CASE
                    WHEN d.InvoiceDetailTotal > 0
                    THEN p.PaidAmount * d.DetailAmount
                         / d.InvoiceDetailTotal
                    ELSE 0
                END
            ) AS DoanhThu
        FROM PaidPerInvoice p
        INNER JOIN InvoiceDetails d
            ON d.MaHoaDon = p.MaHoaDon
        GROUP BY d.TenKhoanThu
        ORDER BY DoanhThu DESC
    `);

  return result.recordset;
};
