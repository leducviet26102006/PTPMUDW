
import {
    getFinanceOverview,
    getFinanceInvoices,
    getFinancePayments,
    getFinanceCashflow,
    getFinanceRevenueBreakdown
} from "../DAO/financeDAO.js";

// =====================================================
// 1. TỔNG QUAN
// GET /api/admin/finance/overview?period=month
// =====================================================

export const getOverview = async (req, res) => {
    try {
        const period = req.query.period || "month";

        const data = await getFinanceOverview(period);

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Finance overview error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể tải tổng quan tài chính."
        });
    }
};

// =====================================================
// 2. DANH SÁCH HÓA ĐƠN
// GET /api/admin/finance/invoices?period=month
// =====================================================

export const getInvoices = async (req, res) => {
    try {
        const period = req.query.period || "month";

        const data = await getFinanceInvoices(period);

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Finance invoices error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể tải danh sách hóa đơn."
        });
    }
};

// =====================================================
// 3. LỊCH SỬ THANH TOÁN
// GET /api/admin/finance/payments?period=month
// =====================================================

export const getPayments = async (req, res) => {
    try {
        const period = req.query.period || "month";

        const data = await getFinancePayments(period);

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Finance payments error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể tải lịch sử thanh toán."
        });
    }
};

// =====================================================
// 4. BIỂU ĐỒ DÒNG TIỀN
// GET /api/admin/finance/cashflow?months=6
// =====================================================

export const getCashflow = async (req, res) => {
    try {
        const months = Number(req.query.months) || 6;

        if (!Number.isInteger(months) || months < 1 || months > 24) {
            return res.status(400).json({
                success: false,
                message: "Số tháng phải nằm trong khoảng từ 1 đến 24."
            });
        }

        const data = await getFinanceCashflow(months);

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Finance cashflow error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể tải biểu đồ dòng tiền."
        });
    }
};

// =====================================================
// 5. CƠ CẤU DOANH THU
// GET /api/admin/finance/revenue-breakdown?period=month
// =====================================================


export const getRevenueBreakdown = async (req, res) => {
    try {
        const period = req.query.period || "month";

        // Lấy dữ liệu doanh thu chi tiết từ DAO
        const data = await getFinanceRevenueBreakdown(period);

        // Gom nhóm doanh thu theo tên khoản thu
        const revenueMap = new Map();

        for (const item of data) {
            // Lấy tên nhóm trước dấu " - "
            // Ví dụ: "Tiền thuê mặt bằng - VP06"
            // => "Tiền thuê mặt bằng"
            const category = String(item.TenKhoanThu || "")
                .split(" - ")[0]
                .trim() || "Khác";

            const revenue = Number(item.DoanhThu) || 0;

            // Cộng dồn doanh thu cùng nhóm
            revenueMap.set(
                category,
                (revenueMap.get(category) || 0) + revenue
            );
        }

        // Chuyển Map thành mảng JSON và sắp xếp giảm dần
        const categories = Array.from(revenueMap, 
            ([TenKhoanThu, DoanhThu]) => ({
                TenKhoanThu,
                DoanhThu
            })
        ).sort((a, b) => b.DoanhThu - a.DoanhThu);

        return res.status(200).json({
            success: true,
            data: {
                categories
            }
        });

    } catch (error) {
        console.error("Finance revenue breakdown error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể tải cơ cấu doanh thu."
        });
    }
};
