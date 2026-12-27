/* =====================================================
   QLTN - FINANCE.JS
   Quản lý tài chính dành cho Admin
===================================================== */

document.addEventListener("DOMContentLoaded", () => {
    Finance.init();
});

const Finance = (() => {

    // =================================================
    // 1. CẤU HÌNH
    // =================================================

    const API = {
        overview: "/api/admin/finance/overview",
        invoices: "/api/admin/finance/invoices",
        payments: "/api/admin/finance/payments",
        cashflow: "/api/admin/finance/cashflow",
        revenue: "/api/admin/finance/revenue-breakdown",
    };

    const state = {
        period: "quarter",
        chartMonths: 6,

        invoices: [],
        payments: [],

        currentPage: 1,
        pageSize: 8,

        paymentCurrentPage: 1,
        paymentPageSize: 8,

        cashflowChart: null,
        revenueChart: null,

        loading: false,
    };

    const $ = (id) => document.getElementById(id);

    // Dùng chung một lần refresh khi nhiều API cùng gặp 401.
    let refreshPromise = null;


    // =================================================
    // 2. HÀM TIỆN ÍCH
    // =================================================

    function formatMoney(value) {
        return new Intl.NumberFormat("vi-VN")
            .format(Number(value) || 0) + " đ";
    }

    function formatDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleDateString("vi-VN");
    }

    function formatDateTime(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleString("vi-VN");
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(
            /[&<>"']/g,
            (char) => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;",
            })[char]
        );
    }

    function showToast(message) {
        const toast = $("toast");
        const toastMessage = $("toastMessage");

        if (!toast || !toastMessage) return;

        toastMessage.textContent = message;

        toast.classList.remove("hidden");
        toast.classList.add("flex");

        clearTimeout(showToast.timer);

        showToast.timer = setTimeout(() => {
            toast.classList.add("hidden");
            toast.classList.remove("flex");
        }, 3000);
    }


    // Lấy dữ liệu bên trong response.
    // Hỗ trợ cả response có data và response trả trực tiếp dữ liệu.
    function getResponseData(result) {
        return result?.data ?? result;
    }


    // =================================================
    // 4. CHUYỂN ĐỔI TRẠNG THÁI
    // =================================================

    function getInvoiceStatus(invoice) {

        const status = String(
            invoice.TrangThai ?? invoice.trangThai ?? ""
        ).toUpperCase();

        const dueDate =
            invoice.HanThanhToan ?? invoice.hanThanhToan;

        const paidAmount = Number(
            invoice.SoTienDaThanhToan ??
            invoice.soTienDaThanhToan ??
            0
        );

        const total = Number(
            invoice.TongTien ?? invoice.tongTien ?? 0
        );

        if (status === "DA_HUY") {
            return "Đã hủy";
        }

        if (status === "DA_THANH_TOAN") {
            return "Đã thanh toán";
        }

        if (status === "QUA_HAN") {
            return "Quá hạn";
        }

        if (
            status === "THANH_TOAN_MOT_PHAN" ||
            paidAmount > 0
        ) {
            if (total > 0 && paidAmount >= total) {
                return "Đã thanh toán";
            }
        }

        if (dueDate && new Date(dueDate) < new Date()) {
            return "Quá hạn";
        }

        return "Chưa thanh toán";
    }


    function getPaymentStatus(payment) {

        const status = String(
            payment.TrangThai ?? payment.trangThai ?? ""
        ).toUpperCase();

        switch (status) {

            case "THANH_CONG":
                return "Thành công";

            case "THAT_BAI":
                return "Thất bại";

            case "CHO_XAC_NHAN":
                return "Chờ xác nhận";

            default:
                return status || "Không xác định";
        }
    }


    function getStatusClass(status) {

        switch (status) {

            case "Đã thanh toán":
            case "Thành công":
                return "status-paid";

            case "Quá hạn":
            case "Thất bại":
                return "status-overdue";

            default:
                return "status-unpaid";
        }
    }


    // =================================================
    // 5. TẢI DỮ LIỆU
    // =================================================

    async function loadAll() {

        if (state.loading) return;

        state.loading = true;

        try {

            await Promise.all([
                loadOverview(),
                loadInvoices(),
                loadPayments(),
                loadCharts(),
            ]);

        } catch (error) {

            console.error("Finance:", error);

            showToast(
                error.message || "Không thể tải dữ liệu tài chính."
            );

        } finally {

            state.loading = false;
        }
    }


    // -------------------------------------------------
    // TỔNG QUAN
    // -------------------------------------------------

    async function loadOverview() {

        const result = await apiRequest(
            `${API.overview}?period=${state.period}`
        );

        const data = getResponseData(result);

        renderOverview(data);
    }


    // -------------------------------------------------
    // HÓA ĐƠN
    // -------------------------------------------------

    async function loadInvoices() {

        const result = await apiRequest(
            `${API.invoices}?period=${state.period}`
        );

        const data = getResponseData(result);

        state.invoices = Array.isArray(data)
            ? data
            : (
                Array.isArray(data?.items)
                    ? data.items
                    : (
                        Array.isArray(data?.invoices)
                            ? data.invoices
                            : []
                    )
            );

        state.currentPage = 1;

        renderInvoices();
        renderDebtAnalysis();
    }


    // -------------------------------------------------
    // THANH TOÁN
    // -------------------------------------------------

    async function loadPayments() {

        const result = await apiRequest(
            `${API.payments}?period=${state.period}`
        );

        const data = getResponseData(result);

        state.payments = Array.isArray(data)
            ? data
            : (
                Array.isArray(data?.items)
                    ? data.items
                    : (
                        Array.isArray(data?.payments)
                            ? data.payments
                            : []
                    )
            );

        state.paymentCurrentPage = 1;

        renderPayments();
    }


    // -------------------------------------------------
    // BIỂU ĐỒ
    // -------------------------------------------------

    async function loadCharts() {

        const [cashflowResult, revenueResult] = await Promise.all([

            apiRequest(
                `${API.cashflow}?months=${state.chartMonths}`
            ),

            apiRequest(
                `${API.revenue}?period=${state.period}`
            ),

        ]);

        const cashflowData = getResponseData(cashflowResult);
        const revenueData = getResponseData(revenueResult);

        renderCashflowChart(cashflowData);
        renderRevenueChart(revenueData);
    }


    // =================================================
    // 6. TỔNG QUAN TÀI CHÍNH
    // =================================================

    function renderOverview(data) {

        data = data || {};

        const paid = Number(data.paidRevenue ?? 0);
        const total = Number(data.totalRevenue ?? 0);
        const unpaid = Number(data.unpaidRevenue ?? 0);
        const expense = Number(data.totalExpense ?? 0);

        const collectionRate = total > 0
            ? Math.min(100, (paid / total) * 100)
            : 0;

        setText("paidRevenue", formatMoney(paid));
        setText("totalRevenue", formatMoney(total));
        setText("unpaidRevenue", formatMoney(unpaid));
        setText("totalExpense", formatMoney(expense));

        setText("netCashFlow", formatMoney(paid - expense));

        setText(
            "pendingInvoiceCount",
            data.pendingInvoiceCount ?? 0
        );

        setText(
            "overdueInvoiceCount",
            data.overdueInvoiceCount ?? 0
        );

        setText(
            "collectionRate",
            collectionRate.toFixed(1) + "%"
        );

        setWidth("collectionProgress", collectionRate);

        const labels = {
            month: "Tháng hiện tại",
            quarter: "Quý hiện tại",
            year: "Năm hiện tại",
            all: "Toàn bộ thời gian",
        };

        setText(
            "financePeriodLabel",
            labels[state.period] || "Tháng hiện tại"
        );
    }


    function setText(id, value) {

        const element = $(id);

        if (element) {
            element.textContent = value;
        }
    }


    function setWidth(id, percentage) {

        const element = $(id);

        if (element) {
            element.style.width =
                `${Math.max(0, Math.min(100, percentage))}%`;
        }
    }


    // =================================================
    // 7. BIỂU ĐỒ DÒNG TIỀN
    // =================================================

    function renderCashflowChart(data) {

        const canvas = $("revenueExpenseChart");

        if (!canvas || typeof Chart === "undefined") return;

        data = data || [];

        let labels = [];
        let revenues = [];
        let expenses = [];

        // Trường hợp API trả về mảng.
        if (Array.isArray(data)) {

            labels = data.map(item => item.label);
            revenues = data.map(item => Number(item.revenue ?? 0));
            expenses = data.map(item => Number(item.expense ?? 0));

        } else {

            // Trường hợp API trả về object.
            labels = Array.isArray(data.labels)
                ? data.labels
                : [];

            revenues = Array.isArray(data.revenues)
                ? data.revenues
                : [];

            expenses = Array.isArray(data.expenses)
                ? data.expenses
                : [];
        }

        // Hủy biểu đồ cũ trước khi tạo biểu đồ mới.
        if (state.cashflowChart) {
            state.cashflowChart.destroy();
            state.cashflowChart = null;
        }

        state.cashflowChart = new Chart(canvas, {

            type: "line",

            data: {
                labels,

                datasets: [

                    {
                        label: "Tiền thu",
                        data: revenues,
                        borderColor: "#3b82f6",
                        backgroundColor: "rgba(59,130,246,0.10)",
                        fill: true,
                        tension: 0.4,
                        borderWidth: 2.5,
                        pointRadius: 3,
                    },

                    {
                        label: "Chi phí",
                        data: expenses,
                        borderColor: "#fb7185",
                        backgroundColor: "rgba(251,113,133,0.08)",
                        fill: true,
                        tension: 0.4,
                        borderWidth: 2.5,
                        pointRadius: 3,
                    },

                ],
            },

            options: {

                responsive: true,
                maintainAspectRatio: false,

                interaction: {
                    intersect: false,
                    mode: "index",
                },

                plugins: {

                    legend: {
                        display: false,
                    },

                    tooltip: {
                        callbacks: {
                            label: (context) =>
                                `${context.dataset.label}: ${formatMoney(context.raw)}`,
                        },
                    },
                },

                scales: {

                    y: {
                        beginAtZero: true,

                        ticks: {
                            callback: (value) =>
                                new Intl.NumberFormat("vi-VN", {
                                    notation: "compact",
                                }).format(value),
                        },

                        grid: {
                            color: "#f1f5f9",
                        },
                    },

                    x: {
                        grid: {
                            display: false,
                        },
                    },
                },
            },
        });
    }


    // =================================================
    // 8. BIỂU ĐỒ CƠ CẤU DOANH THU
    // =================================================

    function renderRevenueChart(data) {

        const canvas = $("revenueCategoryChart");
        const legend = $("revenueCategoryLegend");

        if (!canvas || typeof Chart === "undefined") return;

        data = data || [];

        const categories = Array.isArray(data)
            ? data
            : (
                Array.isArray(data.categories)
                    ? data.categories
                    : []
            );

        if (state.revenueChart) {
            state.revenueChart.destroy();
            state.revenueChart = null;
        }

        if (!categories.length) {

            if (legend) {
                legend.innerHTML = `
                    <p class="text-center text-xs text-slate-400">
                        Chưa có dữ liệu doanh thu
                    </p>
                `;
            }

            return;
        }

        const labels = categories.map(
            (item) =>
                item.TenKhoanThu ??
                item.tenKhoanThu ??
                item.name ??
                "Khác"
        );

        const values = categories.map(
            (item) => Number(
                item.DoanhThu ??
                item.doanhThu ??
                item.value ??
                0
            )
        );

        const colors = [
            "#3b82f6",
            "#10b981",
            "#f59e0b",
            "#8b5cf6",
            "#f97316",
            "#06b6d4",
        ];

        state.revenueChart = new Chart(canvas, {

            type: "doughnut",

            data: {
                labels,

                datasets: [
                    {
                        data: values,
                        backgroundColor: colors,
                        borderWidth: 0,
                        hoverOffset: 5,
                    },
                ],
            },

            options: {

                responsive: true,
                maintainAspectRatio: false,

                cutout: "70%",

                plugins: {

                    legend: {
                        display: false,
                    },

                    tooltip: {
                        callbacks: {
                            label: (context) =>
                                `${context.label}: ${formatMoney(context.raw)}`,
                        },
                    },
                },
            },
        });


        // Hiển thị chú thích biểu đồ.
        if (legend) {

            legend.innerHTML = categories
                .map(
                    (item, index) => `
                        <div class="flex items-center justify-between gap-3 text-xs">

                            <div class="flex items-center gap-2 min-w-0">

                                <span
                                    class="w-2.5 h-2.5 rounded-full shrink-0"
                                    style="background:${colors[index % colors.length]}">
                                </span>

                                <span class="text-slate-500 truncate">
                                    ${escapeHTML(labels[index])}
                                </span>

                            </div>

                            <span class="font-semibold text-slate-700 shrink-0">
                                ${formatMoney(values[index])}
                            </span>

                        </div>
                    `
                )
                .join("");
        }
    }


    // =================================================
    // 9. PHÂN TÍCH CÔNG NỢ
    // =================================================

    function renderDebtAnalysis() {

        const invoices = state.invoices;

        const paid = invoices.filter(
            (item) => getInvoiceStatus(item) === "Đã thanh toán"
        );

        const overdue = invoices.filter(
            (item) => getInvoiceStatus(item) === "Quá hạn"
        );

        const unpaid = invoices.filter(
            (item) =>
                ["Chưa thanh toán", "Quá hạn"].includes(
                    getInvoiceStatus(item)
                )
        );

        const total = invoices.filter(
            (item) => getInvoiceStatus(item) !== "Đã hủy"
        );

        const paidAmount = paid.reduce(
            (sum, item) =>
                sum + Number(
                    item.TongTien ?? item.tongTien ?? 0
                ),
            0
        );

        const unpaidAmount = unpaid.reduce(
            (sum, item) =>
                sum + Math.max(
                    0,
                    Number(item.TongTien ?? item.tongTien ?? 0) -
                    Number(
                        item.SoTienDaThanhToan ??
                        item.soTienDaThanhToan ??
                        0
                    )
                ),
            0
        );

        const overdueAmount = overdue.reduce(
            (sum, item) =>
                sum + Math.max(
                    0,
                    Number(item.TongTien ?? item.tongTien ?? 0) -
                    Number(
                        item.SoTienDaThanhToan ??
                        item.soTienDaThanhToan ??
                        0
                    )
                ),
            0
        );

        const count = total.length;

        const paidRate = count
            ? (paid.length / count) * 100
            : 0;

        const unpaidRate = count
            ? (unpaid.length / count) * 100
            : 0;

        const overdueRate = count
            ? (overdue.length / count) * 100
            : 0;

        setText("paidInvoiceRatio", `${paidRate.toFixed(1)}%`);
        setText("unpaidInvoiceRatio", `${unpaidRate.toFixed(1)}%`);
        setText("overdueInvoiceRatio", `${overdueRate.toFixed(1)}%`);

        setWidth("paidInvoiceProgress", paidRate);
        setWidth("unpaidInvoiceProgress", unpaidRate);
        setWidth("overdueInvoiceProgress", overdueRate);

        setText("paidInvoiceAmount", formatMoney(paidAmount));
        setText("unpaidInvoiceAmount", formatMoney(unpaidAmount));
        setText("overdueInvoiceAmount", formatMoney(overdueAmount));
    }


    // =================================================
    // 10. QUẢN LÝ HÓA ĐƠN
    // =================================================

    function getFilteredInvoices() {

        const keyword =
            $("searchInvoice")?.value.trim().toLowerCase() ?? "";

        const status =
            $("filterInvoiceStatus")?.value ?? "";

        const type =
            $("filterInvoiceType")?.value ?? "";

        return state.invoices.filter((invoice) => {

            const code = String(
                invoice.MaHoaDon ??
                invoice.maHoaDon ??
                ""
            ).toLowerCase();

            const customer = String(
                invoice.TenDoiTuong ??
                invoice.tenDoiTuong ??
                invoice.TenNguoiThanhToan ??
                invoice.tenNguoiThanhToan ??
                ""
            ).toLowerCase();

            const invoiceType = String(
                invoice.LoaiHoaDon ??
                invoice.loaiHoaDon ??
                invoice.TenLoaiHoaDon ??
                invoice.tenLoaiHoaDon ??
                ""
            );

            const invoiceStatus = getInvoiceStatus(invoice);

            return (
                (!keyword ||
                    code.includes(keyword) ||
                    customer.includes(keyword)) &&

                (!status || invoiceStatus === status) &&

                (!type || invoiceType === type)
            );
        });
    }


    function renderInvoices() {

        const tbody = $("invoiceTableBody");

        if (!tbody) return;

        const filtered = getFilteredInvoices();

        const totalPages = Math.ceil(
            filtered.length / state.pageSize
        );

        if (totalPages > 0 && state.currentPage > totalPages) {
            state.currentPage = totalPages;
        }

        const start =
            (state.currentPage - 1) * state.pageSize;

        const items = filtered.slice(
            start,
            start + state.pageSize
        );

        if (!items.length) {

            tbody.innerHTML = `
                <tr>
                    <td colspan="8"
                        class="px-5 py-12 text-center text-slate-400">
                        Không tìm thấy hóa đơn phù hợp
                    </td>
                </tr>
            `;

        } else {

            tbody.innerHTML = items.map((invoice) => {

                const code =
                    invoice.MaHoaDon ?? invoice.maHoaDon;

                const status = getInvoiceStatus(invoice);

                const customer =
                    invoice.TenDoiTuong ??
                    invoice.tenDoiTuong ??
                    invoice.TenNguoiThanhToan ??
                    invoice.tenNguoiThanhToan ??
                    "--";

                const type =
                    invoice.LoaiHoaDon ??
                    invoice.loaiHoaDon ??
                    invoice.TenLoaiHoaDon ??
                    invoice.tenLoaiHoaDon ??
                    "--";

                return `
                    <tr class="table-row">

                        <td class="px-5 py-4 font-semibold text-blue-600">
                            ${escapeHTML(code)}
                        </td>

                        <td class="px-5 py-4 text-slate-700">
                            ${escapeHTML(customer)}
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${escapeHTML(type)}
                        </td>

                        <td class="px-5 py-4 text-slate-500">
                            ${formatDate(
                                invoice.NgayLap ?? invoice.ngayLap
                            )}
                        </td>

                        <td class="px-5 py-4 text-slate-500">
                            ${formatDate(
                                invoice.HanThanhToan ??
                                invoice.hanThanhToan
                            )}
                        </td>

                        <td class="px-5 py-4 font-semibold text-slate-800">
                            ${formatMoney(
                                invoice.TongTien ?? invoice.tongTien
                            )}
                        </td>

                        <td class="px-5 py-4">
                            <span class="status-badge ${getStatusClass(status)}">
                                ${escapeHTML(status)}
                            </span>
                        </td>

                        <td class="px-5 py-4 text-center">
                            <button
                                class="p-2 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                                data-view-invoice="${escapeHTML(code)}"
                                title="Xem hóa đơn">

                                <i data-lucide="eye"
                                    class="w-4 h-4">
                                </i>

                            </button>
                        </td>

                    </tr>
                `;

            }).join("");
        }

        renderInvoicePagination(
            filtered.length,
            totalPages
        );

        if (window.lucide) {
            lucide.createIcons();
        }
    }


    // =================================================
    // 11. PHÂN TRANG HÓA ĐƠN
    // =================================================

    function renderInvoicePagination(total, totalPages) {

        const info = $("invoicePaginationInfo");
        const pagination = $("invoicePagination");

        if (!info || !pagination) return;

        const start = total === 0
            ? 0
            : (state.currentPage - 1) * state.pageSize + 1;

        const end = Math.min(
            state.currentPage * state.pageSize,
            total
        );

        info.textContent =
            `Hiển thị ${start}-${end} trên ${total} hóa đơn`;

        let html = `
            <button
                data-page="${state.currentPage - 1}"
                ${state.currentPage <= 1 ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40 hover:bg-slate-50">

                <i data-lucide="chevron-left"
                    class="w-4 h-4">
                </i>

            </button>
        `;

        for (let i = 1; i <= totalPages; i++) {

            if (
                totalPages > 7 &&
                Math.abs(i - state.currentPage) > 2 &&
                i !== 1 &&
                i !== totalPages
            ) {
                continue;
            }

            html += `
                <button
                    data-page="${i}"
                    class="min-w-9 px-3 py-2 rounded-lg text-xs font-medium
                    ${
                        i === state.currentPage
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 hover:bg-slate-50"
                    }">

                    ${i}

                </button>
            `;
        }

        html += `
            <button
                data-page="${state.currentPage + 1}"
                ${state.currentPage >= totalPages ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40 hover:bg-slate-50">

                <i data-lucide="chevron-right"
                    class="w-4 h-4">
                </i>

            </button>
        `;

        pagination.innerHTML = html;

        if (window.lucide) {
            lucide.createIcons();
        }
    }


    // =================================================
    // 12. LỊCH SỬ THANH TOÁN
    // =================================================

    function renderPayments() {

        const tbody = $("paymentTableBody");

        if (!tbody) return;

        const successfulPayments = state.payments.filter(
            (payment) =>
                getPaymentStatus(payment) === "Thành công"
        );

        const total = successfulPayments.length;

        const totalPages = Math.ceil(
            total / state.paymentPageSize
        );

        if (
            totalPages > 0 &&
            state.paymentCurrentPage > totalPages
        ) {
            state.paymentCurrentPage = totalPages;
        }

        if (totalPages === 0) {
            state.paymentCurrentPage = 1;
        }

        const start =
            (state.paymentCurrentPage - 1) *
            state.paymentPageSize;

        const items = successfulPayments.slice(
            start,
            start + state.paymentPageSize
        );

        if (!items.length) {

            tbody.innerHTML = `
                <tr>
                    <td colspan="7"
                        class="px-5 py-12 text-center text-slate-400">
                        Chưa có giao dịch thanh toán
                    </td>
                </tr>
            `;

        } else {

            tbody.innerHTML = items.map((payment) => {

                const status = getPaymentStatus(payment);

                return `
                    <tr class="table-row">

                        <td class="px-5 py-4 font-semibold text-orange-500">
                            ${escapeHTML(
                                payment.MaGiaoDich ??
                                payment.maGiaoDich ??
                                payment.MaThanhToan ??
                                payment.maThanhToan
                            )}
                        </td>

                        <td class="px-5 py-4 text-slate-700">
                            ${escapeHTML(
                                payment.MaHoaDon ??
                                payment.maHoaDon
                            )}
                        </td>

                        <td class="px-5 py-4 text-slate-700">
                            ${escapeHTML(
                                payment.TenNguoiThanhToan ??
                                payment.tenNguoiThanhToan ??
                                "--"
                            )}
                        </td>

                        <td class="px-5 py-4 text-slate-500">
                            ${formatDateTime(
                                payment.NgayThanhToan ??
                                payment.ngayThanhToan
                            )}
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${escapeHTML(
                                payment.PhuongThuc ??
                                payment.phuongThuc ??
                                "--"
                            )}
                        </td>

                        <td class="px-5 py-4 font-semibold text-slate-800">
                            ${formatMoney(
                                payment.SoTien ??
                                payment.soTien
                            )}
                        </td>

                        <td class="px-5 py-4">
                            <span class="status-badge ${getStatusClass(status)}">
                                ${escapeHTML(status)}
                            </span>
                        </td>

                    </tr>
                `;

            }).join("");
        }

        renderPaymentPagination(
            total,
            totalPages
        );
    }


    // =================================================
    // 13. PHÂN TRANG THANH TOÁN
    // =================================================

    function renderPaymentPagination(total, totalPages) {

        const info = $("paymentPaginationInfo");
        const pagination = $("paymentPagination");

        if (!info || !pagination) return;

        const start = total === 0
            ? 0
            : (state.paymentCurrentPage - 1) *
              state.paymentPageSize + 1;

        const end = Math.min(
            state.paymentCurrentPage * state.paymentPageSize,
            total
        );

        info.textContent =
            `Hiển thị ${start}-${end} trên ${total} giao dịch thành công`;

        let html = `
            <button
                data-payment-page="${state.paymentCurrentPage - 1}"
                ${state.paymentCurrentPage <= 1 ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40 hover:bg-slate-50">

                <i data-lucide="chevron-left"
                    class="w-4 h-4">
                </i>

            </button>
        `;

        for (let i = 1; i <= totalPages; i++) {

            if (
                totalPages > 7 &&
                Math.abs(i - state.paymentCurrentPage) > 2 &&
                i !== 1 &&
                i !== totalPages
            ) {
                continue;
            }

            html += `
                <button
                    data-payment-page="${i}"
                    class="min-w-9 px-3 py-2 rounded-lg text-xs font-medium
                    ${
                        i === state.paymentCurrentPage
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 hover:bg-slate-50"
                    }">

                    ${i}

                </button>
            `;
        }

        html += `
            <button
                data-payment-page="${state.paymentCurrentPage + 1}"
                ${state.paymentCurrentPage >= totalPages ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40 hover:bg-slate-50">

                <i data-lucide="chevron-right"
                    class="w-4 h-4">
                </i>

            </button>
        `;

        pagination.innerHTML = html;

        if (window.lucide) {
            lucide.createIcons();
        }
    }


    // =================================================
    // 14. XUẤT BÁO CÁO CSV
    // =================================================

    function exportCSV() {

        const invoices = getFilteredInvoices();

        if (!invoices.length) {
            showToast("Không có dữ liệu để xuất.");
            return;
        }

        const headers = [
            "Mã hóa đơn",
            "Đối tượng",
            "Loại hóa đơn",
            "Ngày lập",
            "Hạn thanh toán",
            "Tổng tiền",
            "Trạng thái",
        ];

        const rows = invoices.map((invoice) => [

            invoice.MaHoaDon ?? invoice.maHoaDon,

            invoice.TenDoiTuong ??
            invoice.tenDoiTuong ??
            "--",

            invoice.LoaiHoaDon ??
            invoice.loaiHoaDon ??
            "--",

            formatDate(
                invoice.NgayLap ?? invoice.ngayLap
            ),

            formatDate(
                invoice.HanThanhToan ??
                invoice.hanThanhToan
            ),

            Number(
                invoice.TongTien ??
                invoice.tongTien ??
                0
            ),

            getInvoiceStatus(invoice),

        ]);

        const csv = [headers, ...rows]
            .map((row) =>
                row
                    .map((value) =>
                        `"${String(value ?? "").replace(/"/g, '""')}"`
                    )
                    .join(",")
            )
            .join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            {
                type: "text/csv;charset=utf-8;",
            }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download =
            `BaoCaoTaiChinh_${new Date().toISOString().slice(0, 10)}.csv`;

        link.click();

        URL.revokeObjectURL(url);

        showToast("Đã xuất báo cáo tài chính.");
    }


    // =================================================
    // 15. SỰ KIỆN
    // =================================================

    function bindEvents() {

        // ---------------------------------------------
        // Bộ lọc thời gian
        // ---------------------------------------------

        $("financePeriod")?.addEventListener(
            "change",
            async (event) => {

                state.period = event.target.value;

                await loadAll();
            }
        );


        // ---------------------------------------------
        // Biểu đồ 6 hoặc 12 tháng
        // ---------------------------------------------

        $("lineChartPeriod")?.addEventListener(
            "change",
            async (event) => {

                state.chartMonths = Number(event.target.value);

                try {

                    const result = await apiRequest(
                        `${API.cashflow}?months=${state.chartMonths}`
                    );

                    const data = getResponseData(result);

                    renderCashflowChart(data);

                } catch (error) {

                    console.error("Cashflow chart:", error);

                    showToast(
                        "Không thể tải biểu đồ dòng tiền."
                    );
                }
            }
        );


        // ---------------------------------------------
        // Tìm kiếm hóa đơn
        // ---------------------------------------------

        $("searchInvoice")?.addEventListener(
            "input",
            () => {

                state.currentPage = 1;

                renderInvoices();
            }
        );


        // ---------------------------------------------
        // Lọc trạng thái hóa đơn
        // ---------------------------------------------

        $("filterInvoiceStatus")?.addEventListener(
            "change",
            () => {

                state.currentPage = 1;

                renderInvoices();
            }
        );


        // ---------------------------------------------
        // Lọc loại hóa đơn
        // ---------------------------------------------

        $("filterInvoiceType")?.addEventListener(
            "change",
            () => {

                state.currentPage = 1;

                renderInvoices();
            }
        );


        // ---------------------------------------------
        // Phân trang hóa đơn
        // ---------------------------------------------

        $("invoicePagination")?.addEventListener(
            "click",
            (event) => {

                const button = event.target.closest("[data-page]");

                if (!button || button.disabled) return;

                const page = Number(button.dataset.page);

                const totalPages = Math.ceil(
                    getFilteredInvoices().length /
                    state.pageSize
                );

                if (page < 1 || page > totalPages) return;

                state.currentPage = page;

                renderInvoices();
            }
        );


        // ---------------------------------------------
        // Xem hóa đơn
        // ---------------------------------------------

        $("invoiceTableBody")?.addEventListener(
            "click",
            (event) => {

                const button = event.target.closest(
                    "[data-view-invoice]"
                );

                if (!button) return;

                const code = button.dataset.viewInvoice;

                // Có thể bổ sung trang chi tiết hóa đơn sau.
                showToast(`Mã hóa đơn: ${code}`);
            }
        );


        // ---------------------------------------------
        // Làm mới toàn bộ
        // ---------------------------------------------

        $("refreshFinanceBtn")?.addEventListener(
            "click",
            loadAll
        );


        // ---------------------------------------------
        // Làm mới hóa đơn
        // ---------------------------------------------

        $("refreshInvoicesBtn")?.addEventListener(
            "click",
            async () => {

                try {

                    await loadInvoices();

                    showToast(
                        "Đã làm mới danh sách hóa đơn."
                    );

                } catch (error) {

                    console.error(error);

                    showToast(
                        "Không thể làm mới hóa đơn."
                    );
                }
            }
        );


        // ---------------------------------------------
        // Xuất báo cáo
        // ---------------------------------------------

        $("exportFinanceBtn")?.addEventListener(
            "click",
            exportCSV
        );


        // ---------------------------------------------
        // Phân trang lịch sử thanh toán
        // ---------------------------------------------

        $("paymentPagination")?.addEventListener(
            "click",
            (event) => {

                const button = event.target.closest(
                    "[data-payment-page]"
                );

                if (!button || button.disabled) return;

                const page = Number(
                    button.dataset.paymentPage
                );

                const successfulPayments = state.payments.filter(
                    (payment) =>
                        getPaymentStatus(payment) === "Thành công"
                );

                const totalPages = Math.ceil(
                    successfulPayments.length /
                    state.paymentPageSize
                );

                if (page < 1 || page > totalPages) return;

                state.paymentCurrentPage = page;

                renderPayments();
            }
        );
    }


    // =================================================
    // 16. KHỞI TẠO
    // =================================================

    async function init() {

        // Mặc định hiển thị dữ liệu của quý hiện tại khi mở trang.
        state.period = "quarter";

        const periodSelect = $("financePeriod");
        if (periodSelect) {
            periodSelect.value = "quarter";
        }

        bindEvents();

        await loadAll();
    }


    // =================================================
    // 17. PUBLIC METHODS
    // =================================================

    return {
        init,
        loadAll,
        loadInvoices,
        loadPayments,
    };

})();