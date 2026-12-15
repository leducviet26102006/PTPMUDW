const reportCharts = {};

const REPORT_COLORS = {
    blue: "#3b82f6",
    blueLight: "rgba(59, 130, 246, 0.16)",
    purple: "#8b5cf6",
    green: "#34a486",
    orange: "#f59e0b",
    red: "#e35d6a",
    track: "#e8edf5",
    grid: "#e8edf5",
    text: "#64748b"
};

// =====================================================
// 2. KHỞI TẠO BIỂU ĐỒ TRÒN KPI
// =====================================================

function createDonutChart(canvasId, color) {
    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") return null;

    return new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: ["Đã có dữ liệu", "Chưa có dữ liệu"],
            datasets: [{
                data: [0, 100],
                backgroundColor: [color, REPORT_COLORS.track],
                borderWidth: 0,
                hoverOffset: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "78%",
            rotation: -90,
            plugins: {
                legend: { display: false },
                tooltip: { enabled: false }
            }
        }
    });
}

// =====================================================
// 3. BIỂU ĐỒ DOANH THU THEO THỜI GIAN
// =====================================================

function createRevenueChart() {
    const canvas = document.getElementById("revenueLineChart");

    if (!canvas || typeof Chart === "undefined") return null;

    return new Chart(canvas, {
        type: "line",
        data: {
            labels: [],
            datasets: [{
                label: "Doanh thu",
                data: [],
                borderColor: REPORT_COLORS.blue,
                backgroundColor: REPORT_COLORS.blueLight,
                borderWidth: 2.5,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: REPORT_COLORS.blue,
                fill: true,
                tension: 0.35
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: "index"
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: context =>
                            ` ${Number(context.raw || 0).toLocaleString("vi-VN")} đ`
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: REPORT_COLORS.grid },
                    ticks: { color: REPORT_COLORS.text }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: REPORT_COLORS.grid },
                    ticks: {
                        color: REPORT_COLORS.text,
                        callback: value => formatCompactMoney(value)
                    }
                }
            }
        }
    });
}

// =====================================================
// 4. BIỂU ĐỒ TÌNH TRẠNG CĂN HỘ
// =====================================================

function createApartmentChart() {
    const canvas = document.getElementById("apartmentStatusChart");

    if (!canvas || typeof Chart === "undefined") return null;

    return new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: ["Đang sử dụng", "Còn trống", "Bảo trì"],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: [
                    REPORT_COLORS.blue,
                    REPORT_COLORS.green,
                    REPORT_COLORS.orange
                ],
                borderWidth: 0,
                hoverOffset: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "66%",
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: context => ` ${context.label}: ${context.raw}`
                    }
                }
            }
        }
    });
}

// =====================================================
// 5. BIỂU ĐỒ YÊU CẦU SỬA CHỮA
// =====================================================

function createRepairChart() {
    const canvas = document.getElementById("repairChart");

    if (!canvas || typeof Chart === "undefined") return null;

    return new Chart(canvas, {
        type: "bar",
        data: {
            labels: ["Chờ xử lý", "Đang xử lý", "Đã hoàn thành", "Từ chối"],
            datasets: [{
                data: [0, 0, 0, 0],
                backgroundColor: [
                    REPORT_COLORS.orange,
                    REPORT_COLORS.blue,
                    REPORT_COLORS.green,
                    REPORT_COLORS.red
                ],
                borderRadius: 5,
                maxBarThickness: 70
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: REPORT_COLORS.text }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                        color: REPORT_COLORS.text
                    },
                    grid: { color: REPORT_COLORS.grid }
                }
            }
        }
    });
}

// =====================================================
// 6. HÀM ĐỊNH DẠNG VÀ HỖ TRỢ
// =====================================================

function formatCompactMoney(value) {
    const number = Number(value || 0);

    if (number >= 1_000_000_000) {
        return `${(number / 1_000_000_000).toFixed(1)} tỷ`;
    }

    if (number >= 1_000_000) {
        return `${(number / 1_000_000).toFixed(0)}tr`;
    }

    if (number >= 1_000) {
        return `${(number / 1_000).toFixed(0)}k`;
    }

    return number.toLocaleString("vi-VN");
}

function formatMoney(value) {
    return `${Number(value || 0).toLocaleString("vi-VN")} đ`;
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (!element) {
        console.warn(`Không tìm thấy phần tử HTML có id="${id}"`);
        return;
    }

    element.textContent = value;
}

// =====================================================
// 7. CẬP NHẬT BIỂU ĐỒ TRÒN KPI
// =====================================================

function updateKpiDonut(chart, value, total) {
    if (!chart) return;

    const safeValue = Math.max(0, Number(value) || 0);
    const safeTotal = Math.max(0, Number(total) || 0);
    const remaining = Math.max(safeTotal - safeValue, 0);

    chart.data.datasets[0].data = safeTotal > 0
        ? [Math.min(safeValue, safeTotal), remaining]
        : [0, 100];

    chart.update();
}

// =====================================================
// 8. CẬP NHẬT THỐNG KÊ CƯ DÂN
// API: /api/admin/report/residents
// =====================================================

function updateResidentReport(data) {
    if (!data) return;

    setText(
        "totalResidents",
        data.totalResidentActive != null && data.totalResidents != null
            ? `${data.totalResidentActive}/${data.totalResidents}`
            : "--/--"
    );
    if(data.residentTrend >0){
        setText("residentTrend", `Tăng ${data.residentTrend}` ?? "--");
    }else{
        setText("residentTrend",`Giảm ${data.residentTrend}` ??"--");
    }

    updateKpiDonut(
        reportCharts.residents,
        data.totalResidentActive,
        data.totalResidents
    );
}

// =====================================================
// 9. CẬP NHẬT THỐNG KÊ CĂN HỘ
// API: /api/admin/report/apartments
// =====================================================

function updateApartmentReport(data) {
    if (!data) return;

    setText(
        "occupiedApartments",
        data.occupiedApartments != null && data.totalApartments != null
            ? `${data.occupiedApartments}/${data.totalApartments}`
            : "--/--"
    );

    setText(
        "occupancyRate",
        data.occupancyRate != null ? `${data.occupancyRate}%` : "--"
    );

    updateKpiDonut(
        reportCharts.occupied,
        data.occupiedApartments,
        data.totalApartments
    );

    updateApartmentChart({
        occupied: data.occupiedApartments ?? 0,
        vacant: data.vacant ?? 0,
        maintenance: data.maintenance ?? 0
    });
}

// =====================================================
// 10. CẬP NHẬT THỐNG KÊ DOANH THU
// API: /api/admin/report/revenues
// =====================================================

function updateRevenueReport(data) {
    if (!data) return;

    setText(
        "totalRevenue",
        data.totalRevenue != null ? formatCompactMoney(data.totalRevenue) : "--"
    );

    setText("revenueTrend", data.revenueTrend ?? "--");

    updateKpiDonut(
        reportCharts.revenue,
        data.revenueProgress,
        data.revenueTarget
    );

    updateRevenueChart(data);
}

function updateRevenueChart(data) {
    if (!reportCharts.revenueLine || !data) return;

    reportCharts.revenueLine.data.labels = data.labels ?? [];
    reportCharts.revenueLine.data.datasets[0].data = data.values ?? [];
    reportCharts.revenueLine.update();

    if (data.totalRevenue != null) {
        setText("revenueChartTotal", formatMoney(data.totalRevenue));
    }
}

// =====================================================
// 11. CẬP NHẬT THỐNG KÊ SỬA CHỮA
// API: /api/admin/report/maintenance
// =====================================================

function updateMaintenanceReport(data) {
    if (!data) return;

    setText("pendingRequests", data.pendingRequests ?? "--");

    updateKpiDonut(
        reportCharts.pending,
        data.pendingRequests,
        data.requestScale
    );

    updateRepairChart({
        pending: data.pending ?? 0,
        processing: data.processing ?? 0,
        completed: data.completed ?? 0,
        rejected: data.rejected ?? 0
    });
}

// =====================================================
// 12. CẬP NHẬT BIỂU ĐỒ TÌNH TRẠNG CĂN HỘ
// =====================================================

function updateApartmentChart(data) {
    if (!reportCharts.apartments || !data) return;

    const values = [
        Number(data.occupied || 0),
        Number(data.vacant || 0),
        Number(data.maintenance || 0)
    ];

    reportCharts.apartments.data.datasets[0].data = values;
    reportCharts.apartments.update();

    const total = values.reduce((sum, value) => sum + value, 0);
    setText("totalApartmentCount", total);

    const legend = document.getElementById("apartmentStatusLegend");
    if (!legend) return;

    const items = [
        { label: "Đang sử dụng", value: values[0], color: REPORT_COLORS.blue },
        { label: "Còn trống", value: values[1], color: REPORT_COLORS.green },
        { label: "Bảo trì", value: values[2], color: REPORT_COLORS.orange }
    ];

    legend.innerHTML = items.map(item => {
        const percent = total > 0 ? Math.round((item.value / total) * 100) : 0;

        return `
            <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-3 h-3 rounded-full shrink-0" style="background:${item.color}"></span>
                    <span class="text-slate-600">${item.label}</span>
                </div>
                <strong class="text-slate-800 whitespace-nowrap">
                    ${item.value} (${percent}%)
                </strong>
            </div>
        `;
    }).join("");
}

// =====================================================
// 13. CẬP NHẬT BIỂU ĐỒ SỬA CHỮA
// =====================================================

function updateRepairChart(data) {
    if (!reportCharts.repairs || !data) return;

    reportCharts.repairs.data.datasets[0].data = [
        Number(data.pending || 0),
        Number(data.processing || 0),
        Number(data.completed || 0),
        Number(data.rejected || 0)
    ];

    reportCharts.repairs.update();
}

// =====================================================
// 14. KHỞI TẠO TẤT CẢ BIỂU ĐỒ
// =====================================================

function initReportCharts() {
    reportCharts.residents = createDonutChart("residentsDonut", REPORT_COLORS.blue);
    reportCharts.occupied = createDonutChart("occupiedDonut", REPORT_COLORS.purple);
    reportCharts.revenue = createDonutChart("revenueDonut", REPORT_COLORS.green);
    reportCharts.pending = createDonutChart("pendingDonut", REPORT_COLORS.orange);

    reportCharts.revenueLine = createRevenueChart();
    reportCharts.apartments = createApartmentChart();
    reportCharts.repairs = createRepairChart();
}

// =====================================================
// 15. TẢI TOÀN BỘ DỮ LIỆU BÁO CÁO
// =====================================================

async function loadReportData() {
    try {
        const token = sessionStorage.getItem("qltn_access_token");

        if (!token) {
            window.location.href = "/login.html";
            return;
        }

        const apiList = [
            {
                name: "residents",
                url: "/api/admin/report/residents",
                update: updateResidentReport
            },
            {
                name: "apartments",
                url: "/api/admin/report/apartments",
                update: updateApartmentReport
            },
            {
                name: "revenues",
                url: "/api/admin/report/revenues",
                update: updateRevenueReport
            },
            {
                name: "maintenance",
                url: "/api/admin/report/maintenance",
                update: updateMaintenanceReport
            }
        ];

        await Promise.all(
            apiList.map(async (api) => {
                try {
                    const response = await fetch(api.url, {
                        method: "GET",
                        headers: {
                            "Authorization": `Bearer ${token}`,
                            "Accept": "application/json"
                        },
                        credentials: "omit"
                    });

                    const result = await response.json();

                    if (response.status === 401) {
                        sessionStorage.removeItem("qltn_access_token");
                        sessionStorage.removeItem("qltn_user");
                        window.location.href = "/login.html";
                        return;
                    }

                    if (response.status === 403) {
                        throw new Error("Bạn không có quyền truy cập báo cáo.");
                    }

                    if (!response.ok || result.success === false) {
                        throw new Error(
                            result.message || `HTTP ${response.status}`
                        );
                    }

                    api.update(result.data ?? result);

                } catch (error) {
                    console.error(`API ${api.name} lỗi:`, error);
                }
            })
        );

    } catch (error) {
        console.error("Lỗi tải báo cáo:", error);
    }
}
// =====================================================
// 16. KHỞI CHẠY KHI MỞ TRANG
// =====================================================

document.addEventListener("DOMContentLoaded", async () => {
    initReportCharts();
    await loadReportData();
});