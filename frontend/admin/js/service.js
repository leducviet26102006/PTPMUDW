
document.addEventListener("DOMContentLoaded", () => {
    // =====================================================
    // 1. CONFIGURATION
    // =====================================================

    const API = "/api/admin/services";
    const PAGE_SIZE = 10;

    const SERVICE_STATUS_LABELS = {
        HOAT_DONG: "Đang hoạt động",
        NGUNG: "Ngừng hoạt động"
    };

    const REGISTRATION_STATUS_LABELS = {
        CHO_DUYET: "Chờ duyệt",
        DA_DUYET: "Đã duyệt",
        DANG_SU_DUNG: "Đang sử dụng",
        TU_CHOI: "Từ chối",
        DA_HUY: "Đã hủy",
        HOAN_THANH: "Hoàn thành"
    };

    const SERVICE_TYPE_LABELS = {
        SINH_HOAT: "Sinh hoạt",
        TIEN_ICH: "Tiện ích",
        GUI_XE: "Gửi xe",
        VE_SINH: "Vệ sinh",
        SUA_CHUA: "Sửa chữa",
        KHAC: "Khác"
    };

    const $ = (id) => document.getElementById(id);

    const elements = {
        totalServices: $("totalServices"),
        activeServices: $("activeServices"),
        pausedServices: $("pausedServices"),
        totalRegistrations: $("totalRegistrations"),

        serviceUsageChart: $("serviceUsageChart"),
        serviceRevenueChart: $("serviceRevenueChart"),
        serviceRevenueTotal: $("serviceRevenueTotal"),

        addServiceBtn: $("addServiceBtn"),
        refreshServicesBtn: $("refreshServicesBtn"),
        searchService: $("searchService"),
        filterServiceType: $("filterServiceType"),
        filterServiceStatus: $("filterServiceStatus"),
        serviceTableBody: $("serviceTableBody"),
        servicePaginationInfo: $("servicePaginationInfo"),
        servicePagination: $("servicePagination"),

        searchRegistration: $("searchRegistration"),
        filterRegistrationStatus: $("filterRegistrationStatus"),
        registrationTableBody: $("registrationTableBody"),
        registrationPaginationInfo: $("registrationPaginationInfo"),
        registrationPagination: $("registrationPagination"),

        toast: $("toast"),
        toastMessage: $("toastMessage")
    };

    let servicePage = 1;
    let registrationPage = 1;

    let serviceTotalPages = 1;
    let registrationTotalPages = 1;

    let serviceSearchTimer = null;
    let registrationSearchTimer = null;

    let serviceUsageChart = null;
    let serviceRevenueChart = null;

    let toastTimer = null;
    let isSubmitting = false;

    let previousBodyOverflow = "";

    // =====================================================
    // 2. HELPER FUNCTIONS
    // =====================================================

    const escapeHTML = (value) => {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    };

    const formatCurrency = (value) => {
        const number = Number(value);

        if (!Number.isFinite(number)) {
            return "0 ₫";
        }

        return number.toLocaleString("vi-VN") + " ₫";
    };

    const formatNumber = (value) => {
        const number = Number(value);

        return Number.isFinite(number)
            ? number.toLocaleString("vi-VN")
            : "0";
    };

    const formatDate = (value) => {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return date.toLocaleDateString("vi-VN");
    };

    const getStatusLabel = (status, labels) => {
        return labels[status] || status || "Không xác định";
    };

    const getStatusClass = (status) => {
        const classes = {
            HOAT_DONG: "status-success",
            DA_DUYET: "status-success",
            DANG_SU_DUNG: "status-success",
            HOAN_THANH: "status-success",

            CHO_DUYET: "status-warning",

            NGUNG: "status-muted",
            DA_HUY: "status-muted",

            TU_CHOI: "status-danger"
        };

        return classes[status] || "status-muted";
    };

    const refreshIcons = () => {
        if (window.lucide) {
            window.lucide.createIcons();
        }
    };

    const getErrorMessage = (error, fallback) => {
        return error?.message || fallback;
    };

    const getQueryString = (params) => {
        const query = new URLSearchParams();

        Object.entries(params).forEach(([key, value]) => {
            if (
                value !== undefined &&
                value !== null &&
                value !== ""
            ) {
                query.set(key, value);
            }
        });

        return query.toString();
    };

    // =====================================================
    // 3. TOAST NOTIFICATION
    // =====================================================

    const showToast = (message, type = "success") => {
        if (!elements.toast || !elements.toastMessage) {
            alert(message);
            return;
        }

        elements.toastMessage.textContent = message;

        elements.toast.dataset.type = type;

        elements.toast.classList.remove("hidden");

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            elements.toast.classList.add("hidden");
        }, 3000);
    };

    // =====================================================
    // 4. LOADING / EMPTY TABLE
    // =====================================================

    const setLoading = (
        tbody,
        colspan,
        message = "Đang tải dữ liệu..."
    ) => {
        if (!tbody) return;

        tbody.innerHTML = `
            <tr>
                <td colspan="${colspan}"
                    class="py-8 text-center"
                    style="color: var(--text-secondary)">

                    <i data-lucide="loader-circle"
                       class="w-5 h-5 animate-spin inline-block mr-2">
                    </i>

                    ${escapeHTML(message)}
                </td>
            </tr>
        `;

        refreshIcons();
    };

    const setEmpty = (tbody, colspan, message) => {
        if (!tbody) return;

        tbody.innerHTML = `
            <tr>
                <td colspan="${colspan}"
                    class="py-8 text-center"
                    style="color: var(--text-secondary)">

                    <i data-lucide="inbox"
                       class="w-8 h-8 mx-auto mb-2 opacity-50">
                    </i>

                    <div>${escapeHTML(message)}</div>
                </td>
            </tr>
        `;

        refreshIcons();
    };

    // =====================================================
    // 5. API REQUEST
    // =====================================================

    const request = async (url, options = {}) => {
        const config = {
            ...options,
            headers: {
                ...(options.body ? {
                    "Content-Type": "application/json"
                } : {}),
                ...options.headers
            }
        };

        let result;

        if (typeof window.apiRequest === "function") {
            result = await window.apiRequest(url, config);
        } else {
            const response = await fetch(url, config);

            result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    result.message ||
                    result.error ||
                    "Có lỗi xảy ra khi gọi API."
                );
            }
        }

        if (result?.success === false) {
            throw new Error(
                result.message || "Yêu cầu không thành công."
            );
        }

        return result;
    };

    // =====================================================
    // 6. SUMMARY
    // =====================================================

    const loadSummary = async () => {
        try {
            const result = await request(`${API}/summary`);

            const data = result?.data || {};

            if (elements.totalServices) {
                elements.totalServices.textContent =
                    formatNumber(data.TongDichVu);
            }

            if (elements.activeServices) {
                elements.activeServices.textContent =
                    formatNumber(data.DichVuHoatDong);
            }

            if (elements.pausedServices) {
                elements.pausedServices.textContent =
                    formatNumber(data.DichVuNgung);
            }

            if (elements.totalRegistrations) {
                elements.totalRegistrations.textContent =
                    formatNumber(data.TongDangKy);
            }

            renderCharts(data);

        } catch (error) {
            console.error("Lỗi tải thống kê dịch vụ:", error);

            showToast(
                "Không thể tải thống kê dịch vụ.",
                "error"
            );
        }
    };

    // =====================================================
    // 7. CHART CONFIGURATION
    // =====================================================

    const getChartColors = () => {
        const root = getComputedStyle(
            document.documentElement
        );

        return {
            text: root.getPropertyValue("--text-secondary")
                .trim() || "#888",

            border: root.getPropertyValue("--border-color")
                .trim() || "#ddd",

            background: root.getPropertyValue("--bg-card")
                .trim() || "#ffffff",

            muted: root.getPropertyValue("--text-muted")
                .trim() || "#888"
        };
    };

    // =====================================================
    // 8. EMPTY CHART
    // =====================================================

    const drawEmptyChart = (canvas, message) => {
        if (!canvas) return;

        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        const width = canvas.clientWidth || 300;
        const height = canvas.clientHeight || 200;

        const ratio = window.devicePixelRatio || 1;

        canvas.width = width * ratio;
        canvas.height = height * ratio;

        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        ctx.clearRect(0, 0, width, height);

        ctx.fillStyle = getChartColors().muted;

        ctx.font = "13px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.fillText(
            message,
            width / 2,
            height / 2
        );
    };

    // =====================================================
    // 9. RENDER CHARTS
    // =====================================================

    const renderCharts = (data = {}) => {
        if (typeof Chart === "undefined") {
            console.error("Không tìm thấy thư viện Chart.js.");
            return;
        }

        const colors = getChartColors();

        // -------------------------------------------------
        // 9.1. USAGE CHART
        // -------------------------------------------------

        const usageCanvas = elements.serviceUsageChart;

        if (usageCanvas) {
            if (serviceUsageChart) {
                serviceUsageChart.destroy();
                serviceUsageChart = null;
            }

            const usageData = Array.isArray(
                data.LuotSuDungTheoDichVu
            )
                ? data.LuotSuDungTheoDichVu
                : [];

            const labels = usageData.map(item =>
                String(item.TenDichVu || "Chưa đặt tên")
            );

            const values = usageData.map(item => {
                const value = Number(item.LuotSuDung);

                return Number.isFinite(value) && value > 0
                    ? value
                    : 0;
            });

            const totalUsage = values.reduce(
                (sum, value) => sum + value,
                0
            );

            if (usageData.length === 0) {
                drawEmptyChart(
                    usageCanvas,
                    "Chưa có dữ liệu sử dụng dịch vụ"
                );
            } else {
                const emptyCenterTextPlugin = {
                    id: "serviceUsageEmptyCenterText",

                    afterDraw(chart) {
                        if (totalUsage > 0) return;

                        const { ctx, chartArea } = chart;

                        if (!chartArea) return;

                        const centerX =
                            (chartArea.left + chartArea.right) / 2;

                        const centerY =
                            (chartArea.top + chartArea.bottom) / 2;

                        ctx.save();

                        ctx.textAlign = "center";
                        ctx.textBaseline = "middle";
                        ctx.fillStyle = colors.text;
                        ctx.font = "13px Arial";

                        ctx.fillText(
                            "Chưa có lượt sử dụng",
                            centerX,
                            centerY
                        );

                        ctx.restore();
                    }
                };

                serviceUsageChart = new Chart(usageCanvas, {
                    type: "doughnut",

                    data: {
                        labels,

                        datasets: [{
                            label: "Lượt sử dụng",

                            data: values,

                            backgroundColor: [
                                "#3b82f6",
                                "#16a34a",
                                "#f59e0b",
                                "#8b5cf6",
                                "#ec4899",
                                "#06b6d4",
                                "#f97316",
                                "#64748b"
                            ],

                            borderWidth: 2,
                            borderColor: colors.background,
                            hoverOffset: 8
                        }]
                    },

                    plugins: [emptyCenterTextPlugin],

                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: "62%",

                        plugins: {
                            legend: {
                                display: true,
                                position: "bottom",

                                labels: {
                                    color: colors.text,
                                    padding: 16,
                                    usePointStyle: true,
                                    pointStyle: "circle"
                                }
                            },

                            tooltip: {
                                callbacks: {
                                    label: (context) => {
                                        const value =
                                            Number(context.raw) || 0;

                                        const percentage =
                                            totalUsage > 0
                                                ? (
                                                    value /
                                                    totalUsage *
                                                    100
                                                ).toFixed(1)
                                                : "0.0";

                                        return `${context.label}: ${formatNumber(value)} lượt (${percentage}%)`;
                                    }
                                }
                            }
                        }
                    }
                });
            }
        }

        // -------------------------------------------------
        // 9.2. REVENUE CHART
        // -------------------------------------------------

        const revenueCanvas = elements.serviceRevenueChart;

        if (revenueCanvas) {
            if (serviceRevenueChart) {
                serviceRevenueChart.destroy();
                serviceRevenueChart = null;
            }

            const revenueData = Array.isArray(
                data.DoanhThuTheoThang
            )
                ? data.DoanhThuTheoThang
                : [];

            if (revenueData.length === 0) {
                drawEmptyChart(
                    revenueCanvas,
                    "Chưa có dữ liệu doanh thu"
                );
            } else {
                serviceRevenueChart = new Chart(revenueCanvas, {
                    type: "bar",

                    data: {
                        labels: revenueData.map(item =>
                            item.Thang
                        ),

                        datasets: [{
                            label: "Doanh thu",

                            data: revenueData.map(item => {
                                const value = Number(item.DoanhThu);

                                return Number.isFinite(value)
                                    ? value
                                    : 0;
                            }),

                            backgroundColor: "#3b82f6",
                            borderRadius: 6,
                            maxBarThickness: 36
                        }]
                    },

                    options: {
                        responsive: true,
                        maintainAspectRatio: false,

                        plugins: {
                            legend: {
                                display: false
                            },

                            tooltip: {
                                callbacks: {
                                    label: context =>
                                        formatCurrency(context.raw)
                                }
                            }
                        },

                        scales: {
                            x: {
                                ticks: {
                                    color: colors.text
                                },

                                grid: {
                                    display: false
                                }
                            },

                            y: {
                                beginAtZero: true,

                                ticks: {
                                    color: colors.text,

                                    callback: value =>
                                        Number(value)
                                            .toLocaleString("vi-VN")
                                },

                                grid: {
                                    color: colors.border
                                }
                            }
                        }
                    }
                });
            }
        }

        // -------------------------------------------------
        // 9.3. TOTAL REVENUE
        // -------------------------------------------------

        if (elements.serviceRevenueTotal) {
            elements.serviceRevenueTotal.textContent =
                data.TongDoanhThu != null
                    ? formatCurrency(data.TongDoanhThu)
                    : "—";
        }
    };

    // =====================================================
    // 10. SERVICE LIST
    // =====================================================

    const loadServices = async () => {
        if (!elements.serviceTableBody) return;

        setLoading(elements.serviceTableBody, 7);

        try {
            const query = getQueryString({
                search: elements.searchService?.value.trim(),
                type: elements.filterServiceType?.value,
                status: elements.filterServiceStatus?.value,
                page: servicePage,
                limit: PAGE_SIZE
            });

            const result = await request(`${API}?${query}`);

            const services = Array.isArray(result?.data)
                ? result.data
                : [];

            const pagination = result?.pagination || {};

            serviceTotalPages = Math.max(
                1,
                Number(pagination.totalPages || 1)
            );

            if (servicePage > serviceTotalPages) {
                servicePage = serviceTotalPages;
                return loadServices();
            }

            renderServices(services);
            renderServicePagination(pagination);

        } catch (error) {
            console.error("Lỗi tải danh sách dịch vụ:", error);

            setEmpty(
                elements.serviceTableBody,
                7,
                "Không thể tải danh sách dịch vụ."
            );
        }
    };

    // =====================================================
    // 11. RENDER SERVICES
    // =====================================================

    const renderServices = (services) => {
        if (!services.length) {
            setEmpty(
                elements.serviceTableBody,
                7,
                "Không tìm thấy dịch vụ nào."
            );

            return;
        }

        elements.serviceTableBody.innerHTML = services.map(item => {
            const id = Number(item.MaDichVu);
            const status = item.TrangThai;

            const isActive = status === "HOAT_DONG";

            return `
                <tr class="border-b"
                    style="border-color: var(--border-color)">

                    <td class="px-4 py-3 font-medium"
                        style="color: var(--text-primary)">

                        ${escapeHTML(item.TenDichVu)}
                    </td>

                    <td class="px-4 py-3">
                        ${escapeHTML(
                            SERVICE_TYPE_LABELS[item.LoaiDichVu] ||
                            item.LoaiDichVu ||
                            "Khác"
                        )}
                    </td>

                    <td class="px-4 py-3">
                        ${formatCurrency(item.DonGia)}
                    </td>

                    <td class="px-4 py-3">
                        ${escapeHTML(item.DonViTinh || "—")}
                    </td>

                    <td class="px-4 py-3 text-center">
                        ${formatNumber(item.SoDangKy)}
                    </td>

                    <td class="px-4 py-3">
                        <span class="status-badge ${getStatusClass(status)}">
                            ${escapeHTML(
                                getStatusLabel(
                                    status,
                                    SERVICE_STATUS_LABELS
                                )
                            )}
                        </span>
                    </td>

                    <td class="px-4 py-3">
                        <div class="flex items-center justify-center gap-2">

                            <button type="button"
                                class="action-btn"
                                data-action="edit-service"
                                data-id="${id}"
                                title="Chỉnh sửa"
                                aria-label="Chỉnh sửa dịch vụ">

                                <i data-lucide="pencil"
                                   class="w-4 h-4"></i>
                            </button>

                            <button type="button"
                                class="action-btn"
                                data-action="toggle-service"
                                data-id="${id}"
                                data-status="${escapeHTML(status)}"
                                title="${isActive
                                    ? "Ngừng hoạt động"
                                    : "Kích hoạt"}"
                                aria-label="${isActive
                                    ? "Ngừng hoạt động"
                                    : "Kích hoạt dịch vụ"}">

                                <i data-lucide="${
                                    isActive ? "pause" : "play"
                                }" class="w-4 h-4"></i>
                            </button>

                            <button type="button"
                                class="action-btn action-btn-danger"
                                data-action="delete-service"
                                data-id="${id}"
                                title="Xóa dịch vụ"
                                aria-label="Xóa dịch vụ">

                                <i data-lucide="trash-2"
                                   class="w-4 h-4"></i>
                            </button>

                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        refreshIcons();
    };

    // =====================================================
    // 12. SERVICE PAGINATION
    // =====================================================

    const renderServicePagination = (pagination) => {
        if (elements.servicePaginationInfo) {
            const total = Number(pagination.total || 0);

            elements.servicePaginationInfo.textContent =
                total > 0
                    ? `Trang ${servicePage}/${serviceTotalPages} · ${formatNumber(total)} dịch vụ`
                    : "Không có dữ liệu";
        }

        if (!elements.servicePagination) return;

        elements.servicePagination.innerHTML = `
            <button type="button"
                class="pagination-btn"
                data-page="${servicePage - 1}"
                ${servicePage <= 1 ? "disabled" : ""}
                aria-label="Trang trước">

                <i data-lucide="chevron-left"
                   class="w-4 h-4"></i>
            </button>

            <span class="px-3 text-sm"
                style="color: var(--text-secondary)">

                ${servicePage} / ${serviceTotalPages}
            </span>

            <button type="button"
                class="pagination-btn"
                data-page="${servicePage + 1}"
                ${servicePage >= serviceTotalPages ? "disabled" : ""}
                aria-label="Trang tiếp theo">

                <i data-lucide="chevron-right"
                   class="w-4 h-4"></i>
            </button>
        `;

        refreshIcons();
    };

    // =====================================================
    // 13. REGISTRATION LIST
    // =====================================================

    const loadRegistrations = async () => {
        if (!elements.registrationTableBody) return;

        setLoading(elements.registrationTableBody, 6);

        try {
            const query = getQueryString({
                search: elements.searchRegistration?.value.trim(),
                status: elements.filterRegistrationStatus?.value,
                page: registrationPage,
                limit: PAGE_SIZE
            });

            const result = await request(
                `${API}/registrations?${query}`
            );

            const registrations = Array.isArray(result?.data)
                ? result.data
                : [];

            const pagination = result?.pagination || {};

            registrationTotalPages = Math.max(
                1,
                Number(pagination.totalPages || 1)
            );

            if (registrationPage > registrationTotalPages) {
                registrationPage = registrationTotalPages;
                return loadRegistrations();
            }

            renderRegistrations(registrations);
            renderRegistrationPagination(pagination);

        } catch (error) {
            console.error("Lỗi tải danh sách đăng ký:", error);

            setEmpty(
                elements.registrationTableBody,
                6,
                "Không thể tải danh sách đăng ký."
            );
        }
    };

    // =====================================================
    // 14. RENDER REGISTRATIONS
    // =====================================================

    const renderRegistrations = (registrations) => {
        if (!registrations.length) {
            setEmpty(
                elements.registrationTableBody,
                6,
                "Không tìm thấy đăng ký nào."
            );

            return;
        }

        elements.registrationTableBody.innerHTML =
            registrations.map(item => {
                const id = Number(item.MaDangKy);
                const status = item.TrangThai;

                const canApprove = status === "CHO_DUYET";

                return `
                    <tr class="border-b"
                        style="border-color: var(--border-color)">

                        <td class="px-4 py-3 font-medium"
                            style="color: var(--text-primary)">

                            ${escapeHTML(item.TenNguoiDangKy || "—")}
                        </td>

                        <td class="px-4 py-3">
                            ${escapeHTML(item.TenDichVu || "—")}
                        </td>

                        <td class="px-4 py-3">
                            ${escapeHTML(item.DoiTuong || "—")}
                        </td>

                        <td class="px-4 py-3">
                            ${formatDate(item.NgayDangKy)}
                        </td>

                        <td class="px-4 py-3">
                            <span class="status-badge ${getStatusClass(status)}">

                                ${escapeHTML(
                                    getStatusLabel(
                                        status,
                                        REGISTRATION_STATUS_LABELS
                                    )
                                )}

                            </span>
                        </td>

                        <td class="px-4 py-3">
                            ${
                                canApprove
                                    ? `
                                        <div class="flex items-center justify-center gap-2">

                                            <button type="button"
                                                class="action-btn action-btn-success"
                                                data-action="approve-registration"
                                                data-id="${id}"
                                                title="Duyệt đăng ký">

                                                <i data-lucide="check"
                                                   class="w-4 h-4"></i>
                                            </button>

                                            <button type="button"
                                                class="action-btn action-btn-danger"
                                                data-action="reject-registration"
                                                data-id="${id}"
                                                title="Từ chối đăng ký">

                                                <i data-lucide="x"
                                                   class="w-4 h-4"></i>
                                            </button>

                                        </div>
                                    `
                                    : `
                                        <span style="color: var(--text-muted)">
                                            —
                                        </span>
                                    `
                            }
                        </td>
                    </tr>
                `;
            }).join("");

        refreshIcons();
    };

    // =====================================================
    // 15. REGISTRATION PAGINATION
    // =====================================================

    const renderRegistrationPagination = (pagination) => {
        if (elements.registrationPaginationInfo) {
            const total = Number(pagination.total || 0);

            elements.registrationPaginationInfo.textContent =
                total > 0
                    ? `Trang ${registrationPage}/${registrationTotalPages} · ${formatNumber(total)} đăng ký`
                    : "Không có dữ liệu";
        }

        if (!elements.registrationPagination) return;

        elements.registrationPagination.innerHTML = `
            <button type="button"
                class="pagination-btn"
                data-page="${registrationPage - 1}"
                ${registrationPage <= 1 ? "disabled" : ""}
                aria-label="Trang trước">

                <i data-lucide="chevron-left"
                   class="w-4 h-4"></i>
            </button>

            <span class="px-3 text-sm"
                style="color: var(--text-secondary)">

                ${registrationPage} / ${registrationTotalPages}
            </span>

            <button type="button"
                class="pagination-btn"
                data-page="${registrationPage + 1}"
                ${registrationPage >= registrationTotalPages ? "disabled" : ""}
                aria-label="Trang tiếp theo">

                <i data-lucide="chevron-right"
                   class="w-4 h-4"></i>
            </button>
        `;

        refreshIcons();
    };

    // =====================================================
    // 16. SERVICE MODAL
    // =====================================================

    const createServiceModal = () => {
        if ($("serviceModal")) return;

        const modal = document.createElement("div");

        modal.id = "serviceModal";

        modal.className =
            "service-modal-backdrop fixed inset-0 z-50 hidden items-center justify-center p-4";

        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "serviceModalTitle");

        modal.innerHTML = `
            <div class="service-modal-panel w-full max-w-lg"
                role="document">

                <!-- HEADER -->

                <div class="service-modal-heading">

                    <div>
                        <h3 id="serviceModalTitle">
                            Thêm dịch vụ mới
                        </h3>

                        <p>
                            Điền thông tin để tạo dịch vụ cho cư dân.
                        </p>
                    </div>

                    <button type="button"
                        id="closeServiceModal"
                        class="service-modal-close"
                        aria-label="Đóng cửa sổ">

                        <i data-lucide="x"
                           class="w-5 h-5"></i>
                    </button>

                </div>

                <!-- FORM -->

                <form id="serviceForm">

                    <div class="service-modal-body">

                        <input type="hidden" id="serviceId">

                        <!-- SERVICE NAME -->

                        <div class="service-modal-field">

                            <label for="serviceName">
                                Tên dịch vụ
                                <span>*</span>
                            </label>

                            <input id="serviceName"
                                type="text"
                                required
                                maxlength="150"
                                autocomplete="off"
                                placeholder="Ví dụ: Dịch vụ vệ sinh">

                        </div>

                        <!-- SERVICE TYPE -->

                        <div class="service-modal-field">

                            <label for="serviceType">
                                Loại dịch vụ
                                <span>*</span>
                            </label>

                            <select id="serviceType" required>

                                <option value="">
                                    -- Chọn loại dịch vụ --
                                </option>

                                <option value="SINH_HOAT">
                                    Sinh hoạt
                                </option>

                                <option value="TIEN_ICH">
                                    Tiện ích
                                </option>

                                <option value="GUI_XE">
                                    Gửi xe
                                </option>

                                <option value="VE_SINH">
                                    Vệ sinh
                                </option>

                                <option value="SUA_CHUA">
                                    Sửa chữa
                                </option>

                                <option value="KHAC">
                                    Khác
                                </option>

                            </select>

                        </div>

                        <!-- PRICE AND UNIT -->

                        <div class="service-modal-grid">

                            <div class="service-modal-field">

                                <label for="servicePrice">
                                    Đơn giá
                                    <span>*</span>
                                </label>

                                <input id="servicePrice"
                                    type="number"
                                    min="0"
                                    step="1"
                                    required
                                    placeholder="0">

                            </div>

                            <div class="service-modal-field">

                                <label for="serviceUnit">
                                    Đơn vị tính
                                    <span>*</span>
                                </label>

                                <input id="serviceUnit"
                                    type="text"
                                    required
                                    maxlength="50"
                                    placeholder="Tháng, lượt...">

                            </div>

                        </div>

                        <!-- DESCRIPTION -->

                        <div class="service-modal-field">

                            <label for="serviceDescription">
                                Mô tả dịch vụ
                            </label>

                            <textarea id="serviceDescription"
                                rows="3"
                                maxlength="1000"
                                placeholder="Nhập mô tả chi tiết về dịch vụ..."></textarea>

                            <small>
                                Không bắt buộc.
                            </small>

                        </div>

                    </div>

                    <!-- FOOTER -->

                    <div class="service-modal-footer">

                        <button type="button"
                            id="cancelServiceModal"
                            class="service-modal-cancel">

                            Hủy
                        </button>

                        <button type="submit"
                            id="saveServiceBtn"
                            class="service-modal-submit">

                            <i data-lucide="save"
                               class="w-4 h-4"></i>

                            <span>Lưu dịch vụ</span>
                        </button>

                    </div>

                </form>

            </div>
        `;

        document.body.appendChild(modal);

        refreshIcons();
    };

    // =====================================================
    // 17. OPEN SERVICE MODAL
    // =====================================================

    const openServiceModal = (service = null) => {
        createServiceModal();

        const modal = $("serviceModal");
        const form = $("serviceForm");

        if (!modal || !form) return;

        form.reset();

        $("serviceId").value =
            service?.MaDichVu ?? "";

        $("serviceModalTitle").textContent =
            service
                ? "Chỉnh sửa dịch vụ"
                : "Thêm dịch vụ mới";

        $("serviceName").value =
            service?.TenDichVu || "";

        $("serviceType").value =
            service?.LoaiDichVu || "";

        $("servicePrice").value =
            service?.DonGia ?? "";

        $("serviceUnit").value =
            service?.DonViTinh || "";

        $("serviceDescription").value =
            service?.MoTa || "";

        const modalDescription = modal.querySelector(
            ".service-modal-heading p"
        );

        if (modalDescription) {
            modalDescription.textContent = service
                ? "Cập nhật thông tin của dịch vụ hiện tại."
                : "Điền thông tin để tạo dịch vụ cho cư dân.";
        }

        modal.classList.remove("hidden");
        modal.classList.add("flex");

        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        refreshIcons();

        requestAnimationFrame(() => {
            $("serviceName")?.focus();
        });
    };

    // =====================================================
    // 18. CLOSE SERVICE MODAL
    // =====================================================

    const closeServiceModal = () => {
        const modal = $("serviceModal");

        if (!modal) return;

        if (isSubmitting) return;

        modal.classList.add("hidden");
        modal.classList.remove("flex");

        document.body.style.overflow =
            previousBodyOverflow;
    };

    // =====================================================
    // 19. SAVE SERVICE
    // =====================================================

    const saveService = async (event) => {
        event.preventDefault();

        if (isSubmitting) return;

        const form = $("serviceForm");

        if (!form || !form.reportValidity()) {
            return;
        }

        const id = $("serviceId").value;

        const payload = {
            tenDichVu: $("serviceName").value.trim(),
            loaiDichVu: $("serviceType").value,
            donGia: Number($("servicePrice").value),
            donViTinh: $("serviceUnit").value.trim(),
            moTa: $("serviceDescription").value.trim()
        };

        // Validate data

        if (
            !payload.tenDichVu ||
            !payload.loaiDichVu ||
            !payload.donViTinh ||
            !Number.isFinite(payload.donGia) ||
            payload.donGia < 0
        ) {
            showToast(
                "Vui lòng kiểm tra lại thông tin.",
                "error"
            );

            return;
        }

        const saveButton = $("saveServiceBtn");

        const originalContent = `
            <i data-lucide="save" class="w-4 h-4"></i>
            <span>Lưu dịch vụ</span>
        `;

        try {
            isSubmitting = true;

            if (saveButton) {
                saveButton.disabled = true;

                saveButton.innerHTML = `
                    <i data-lucide="loader-circle"
                       class="w-4 h-4 animate-spin"></i>
                    <span>Đang lưu...</span>
                `;

                refreshIcons();
            }

            if (id) {
                await request(`${API}/${encodeURIComponent(id)}`, {
                    method: "PUT",
                    body: JSON.stringify(payload)
                });

                showToast("Cập nhật dịch vụ thành công.");

            } else {
                await request(API, {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

                showToast("Thêm dịch vụ thành công.");
            }

            // Close modal after successful save

            const modal = $("serviceModal");

            if (modal) {
                modal.classList.add("hidden");
                modal.classList.remove("flex");
            }

            document.body.style.overflow =
                previousBodyOverflow;

            await Promise.all([
                loadServices(),
                loadSummary()
            ]);

        } catch (error) {
            console.error("Lỗi lưu dịch vụ:", error);

            showToast(
                getErrorMessage(
                    error,
                    "Không thể lưu dịch vụ."
                ),
                "error"
            );

        } finally {
            isSubmitting = false;

            if (saveButton) {
                saveButton.disabled = false;
                saveButton.innerHTML = originalContent;

                refreshIcons();
            }
        }
    };

    // =====================================================
    // 20. EDIT SERVICE
    // =====================================================

    const editService = async (id) => {
        try {
            const query = getQueryString({
                search: "",
                type: "",
                status: "",
                page: 1,
                limit: 1000
            });

            const result = await request(`${API}?${query}`);

            const services = Array.isArray(result?.data)
                ? result.data
                : [];

            const service = services.find(
                item => Number(item.MaDichVu) === Number(id)
            );

            if (!service) {
                showToast(
                    "Không tìm thấy dịch vụ cần chỉnh sửa.",
                    "error"
                );

                return;
            }

            openServiceModal(service);

        } catch (error) {
            console.error("Lỗi lấy thông tin dịch vụ:", error);

            showToast(
                getErrorMessage(
                    error,
                    "Không thể lấy thông tin dịch vụ."
                ),
                "error"
            );
        }
    };

    // =====================================================
    // 21. TOGGLE SERVICE STATUS
    // =====================================================

    const toggleService = async (id, currentStatus) => {
        const newStatus =
            currentStatus === "HOAT_DONG"
                ? "NGUNG"
                : "HOAT_DONG";

        const confirmMessage =
            newStatus === "NGUNG"
                ? "Bạn có chắc muốn ngừng dịch vụ này?"
                : "Bạn có chắc muốn kích hoạt dịch vụ này?";

        if (!confirm(confirmMessage)) return;

        try {
            await request(
                `${API}/${encodeURIComponent(id)}/status`,
                {
                    method: "PATCH",

                    body: JSON.stringify({
                        trangThai: newStatus
                    })
                }
            );

            showToast(
                newStatus === "NGUNG"
                    ? "Đã ngừng hoạt động dịch vụ."
                    : "Đã kích hoạt dịch vụ."
            );

            await Promise.all([
                loadServices(),
                loadSummary()
            ]);

        } catch (error) {
            console.error("Lỗi đổi trạng thái dịch vụ:", error);

            showToast(
                getErrorMessage(
                    error,
                    "Không thể cập nhật trạng thái."
                ),
                "error"
            );
        }
    };

    // =====================================================
    // 22. DELETE SERVICE
    // =====================================================

    const deleteService = async (id) => {
        const confirmed = confirm(
            "Bạn có chắc muốn xóa dịch vụ này?\n\n" +
            "Thao tác này có thể bị từ chối nếu dịch vụ đã có đăng ký."
        );

        if (!confirmed) return;

        try {
            await request(
                `${API}/${encodeURIComponent(id)}`,
                {
                    method: "DELETE"
                }
            );

            showToast("Xóa dịch vụ thành công.");

            await Promise.all([
                loadServices(),
                loadSummary()
            ]);

        } catch (error) {
            console.error("Lỗi xóa dịch vụ:", error);

            showToast(
                getErrorMessage(
                    error,
                    "Không thể xóa dịch vụ."
                ),
                "error"
            );
        }
    };

    // =====================================================
    // 23. UPDATE REGISTRATION STATUS
    // =====================================================

    const updateRegistrationStatus = async (id, status) => {
        const message =
            status === "DA_DUYET"
                ? "Bạn có chắc muốn duyệt đăng ký này?"
                : "Bạn có chắc muốn từ chối đăng ký này?";

        if (!confirm(message)) return;

        try {
            await request(
                `${API}/registrations/${encodeURIComponent(id)}/status`,
                {
                    method: "PATCH",

                    body: JSON.stringify({
                        trangThai: status
                    })
                }
            );

            showToast(
                status === "DA_DUYET"
                    ? "Đã duyệt đăng ký."
                    : "Đã từ chối đăng ký."
            );

            await Promise.all([
                loadRegistrations(),
                loadSummary()
            ]);

        } catch (error) {
            console.error("Lỗi cập nhật đăng ký:", error);

            showToast(
                getErrorMessage(
                    error,
                    "Không thể cập nhật đăng ký."
                ),
                "error"
            );
        }
    };

    // =====================================================
    // 24. SERVICE TABLE EVENTS
    // =====================================================

    elements.serviceTableBody?.addEventListener(
        "click",
        (event) => {
            const button = event.target.closest("[data-action]");

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (!id) return;

            switch (action) {
                case "edit-service":
                    editService(id);
                    break;

                case "toggle-service":
                    toggleService(
                        id,
                        button.dataset.status
                    );
                    break;

                case "delete-service":
                    deleteService(id);
                    break;
            }
        }
    );

    // =====================================================
    // 25. REGISTRATION TABLE EVENTS
    // =====================================================

    elements.registrationTableBody?.addEventListener(
        "click",
        (event) => {
            const button = event.target.closest("[data-action]");

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (!id) return;

            switch (action) {
                case "approve-registration":
                    updateRegistrationStatus(
                        id,
                        "DA_DUYET"
                    );
                    break;

                case "reject-registration":
                    updateRegistrationStatus(
                        id,
                        "TU_CHOI"
                    );
                    break;
            }
        }
    );

    // =====================================================
    // 26. SERVICE PAGINATION EVENTS
    // =====================================================

    elements.servicePagination?.addEventListener(
        "click",
        (event) => {
            const button = event.target.closest("[data-page]");

            if (!button || button.disabled) return;

            const page = Number(button.dataset.page);

            if (
                !Number.isInteger(page) ||
                page < 1 ||
                page > serviceTotalPages
            ) {
                return;
            }

            servicePage = page;

            loadServices();
        }
    );

    // =====================================================
    // 27. REGISTRATION PAGINATION EVENTS
    // =====================================================

    elements.registrationPagination?.addEventListener(
        "click",
        (event) => {
            const button = event.target.closest("[data-page]");

            if (!button || button.disabled) return;

            const page = Number(button.dataset.page);

            if (
                !Number.isInteger(page) ||
                page < 1 ||
                page > registrationTotalPages
            ) {
                return;
            }

            registrationPage = page;

            loadRegistrations();
        }
    );

    // =====================================================
    // 28. SERVICE SEARCH & FILTER
    // =====================================================

    elements.searchService?.addEventListener(
        "input",
        () => {
            clearTimeout(serviceSearchTimer);

            serviceSearchTimer = setTimeout(() => {
                servicePage = 1;
                loadServices();
            }, 350);
        }
    );

    elements.filterServiceType?.addEventListener(
        "change",
        () => {
            servicePage = 1;
            loadServices();
        }
    );

    elements.filterServiceStatus?.addEventListener(
        "change",
        () => {
            servicePage = 1;
            loadServices();
        }
    );

    // =====================================================
    // 29. REGISTRATION SEARCH & FILTER
    // =====================================================

    elements.searchRegistration?.addEventListener(
        "input",
        () => {
            clearTimeout(registrationSearchTimer);

            registrationSearchTimer = setTimeout(() => {
                registrationPage = 1;
                loadRegistrations();
            }, 350);
        }
    );

    elements.filterRegistrationStatus?.addEventListener(
        "change",
        () => {
            registrationPage = 1;
            loadRegistrations();
        }
    );

    // =====================================================
    // 30. MODAL EVENTS
    // =====================================================

    elements.addServiceBtn?.addEventListener(
        "click",
        () => {
            openServiceModal();
        }
    );

    // Close button / cancel button / backdrop

    document.addEventListener("click", (event) => {
        const target = event.target;

        if (!target) return;

        if (
            target.closest("#closeServiceModal") ||
            target.closest("#cancelServiceModal")
        ) {
            closeServiceModal();
            return;
        }

        if (target.id === "serviceModal") {
            closeServiceModal();
        }
    });

    // Submit service form

    document.addEventListener("submit", (event) => {
        if (event.target.id === "serviceForm") {
            saveService(event);
        }
    });

    // Close modal with Escape

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeServiceModal();
        }
    });

    // =====================================================
    // 31. REFRESH BUTTON
    // =====================================================

    elements.refreshServicesBtn?.addEventListener(
        "click",
        async () => {
            const button = elements.refreshServicesBtn;

            if (button.disabled) return;

            button.disabled = true;

            try {
                await Promise.all([
                    loadSummary(),
                    loadServices(),
                    loadRegistrations()
                ]);

                showToast("Đã làm mới dữ liệu.");

            } catch (error) {
                console.error("Lỗi làm mới dữ liệu:", error);

                showToast(
                    "Không thể làm mới dữ liệu.",
                    "error"
                );

            } finally {
                button.disabled = false;
            }
        }
    );

    // =====================================================
    // 32. THEME CHANGE
    // =====================================================

    window.addEventListener("storage", (event) => {
        if (
            event.key === "theme" ||
            event.key === "qltn_admin_settings"
        ) {
            loadSummary();
        }
    });

    // =====================================================
    // 33. INITIALIZATION
    // =====================================================

    const initialize = async () => {
        createServiceModal();

        refreshIcons();

        await Promise.all([
            loadSummary(),
            loadServices(),
            loadRegistrations()
        ]);
    };

    initialize();
});
