
document.addEventListener("DOMContentLoaded", () => {
    // =====================================================
    // 1. CONFIG
    // =====================================================

    const API = "/api/admin/vehicles";
    const PAGE_SIZE = 10;

    const ZONE_CAPACITY = {
        A: 50,
        B: 50
    };

    const CAR_CAPACITY = 20;

    let currentZone = "B1";

    let requestPage = 1;
    let vehiclePage = 1;

    let requestTotalPages = 1;
    let vehicleTotalPages = 1;

    let requestData = [];
    let vehicleData = [];
    let parkingData = [];
    let availableSlotData = [];

    let selectedRequest = null;
    let selectedBikeZone = null;
    let selectedMapZone = null;
    let selectedSlot = null;

    let requestSearchTimer = null;
    let vehicleSearchTimer = null;

    let isApproving = false;
    let isRejecting = false;
    let isLoadingRequests = false;

    const $ = (id) => document.getElementById(id);

    // =====================================================
    // 2. DOM
    // =====================================================

    const dom = {
        // Summary
        totalSlots: $("totalSlots"),
        usedSlots: $("usedSlots"),
        usedPercent: $("usedPercent"),
        emptySlots: $("emptySlots"),
        emptyPercent: $("emptyPercent"),
        activeCount: $("activeCount"),
        capacityProgress: $("capacityProgress"),

        // Requests
        pendingRequestList:
            $("pendingRequestList") || $("vehicleRequestList"),

        pendingRequestCount: $("pendingRequestCount"),
        requestSearch: $("requestSearch"),
        requestFilter: $("requestFilter"),

        // Parking
        parkingGrid: $("parkingGrid"),
        zoneSlotBadge: $("zoneSlotBadge"),

        // Slot detail
        parkingSlotDetail: $("parkingSlotDetail"),
        selectedSlotName: $("selectedSlotName"),
        selectedSlotInfo: $("selectedSlotInfo"),
        closeSlotDetailBtn: $("closeSlotDetailBtn"),

        // Vehicles
        vehicleTableBody: $("vehicleTableBody"),
        searchVehicle: $("searchVehicle"),
        filterApartment: $("filterApartment"),
        filterVehicleStatus: $("filterVehicleStatus"),
        filterVehicleType: $("filterVehicleType"),
        vehiclePaginationInfo: $("vehiclePaginationInfo"),
        vehiclePagination: $("vehiclePagination"),
        refreshVehiclesBtn: $("refreshVehiclesBtn"),

        // Request modal
        requestModal: $("requestModal"),
        requestModalTitle: $("requestModalTitle"),
        requestDetail: $("requestDetail"),
        requestVehicle: $("requestVehicle"),
        requestOwner: $("requestOwner"),
        requestCurrentProposal: $("requestCurrentProposal"),
        requestSlotSelect: $("requestSlotSelect"),
        requestNote: $("requestNote"),
        approveRequestBtn: $("approveRequestBtn"),
        rejectRequestBtn: $("rejectRequestBtn"),
        closeRequestModalBtn: $("closeRequestModalBtn"),

        // Toast
        toast: $("toast"),
        toastMessage: $("toastMessage")
    };

    // =====================================================
    // 3. AUTH
    // =====================================================

    if (window.Auth?.checkRole) {
        Auth.checkRole(4);
    }

    // =====================================================
    // 4. HELPERS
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

    const formatMoney = (value) => {
        return new Intl.NumberFormat("vi-VN")
            .format(Number(value) || 0) + " đ";
    };

    const formatDate = (value) => {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "--";
        }

        return date.toLocaleDateString("vi-VN");
    };

    const showToast = (message, type = "success") => {
        if (!dom.toast) {
            console.log(message);
            return;
        }

        if (dom.toastMessage) {
            dom.toastMessage.textContent = message;
        }

        dom.toast.classList.remove(
            "hidden",
            "success",
            "error",
            "warning"
        );

        dom.toast.classList.add(type);

        clearTimeout(showToast.timer);

        showToast.timer = setTimeout(() => {
            dom.toast.classList.add("hidden");
        }, 3000);
    };

    const setButtonLoading = (
        button,
        loading,
        text = "Đang xử lý..."
    ) => {
        if (!button) return;

        if (loading) {
            if (!button.dataset.originalText) {
                button.dataset.originalText = button.innerHTML;
            }

            button.disabled = true;

            button.innerHTML = `
                <i class="fa-solid fa-spinner fa-spin"></i>
                ${text}
            `;
        } else {
            button.disabled = false;

            if (button.dataset.originalText) {
                button.innerHTML = button.dataset.originalText;
                delete button.dataset.originalText;
            }
        }
    };

    const getErrorMessage = (error) => {
        return error?.message ||
            "Đã xảy ra lỗi. Vui lòng thử lại.";
    };

    const getData = (result) => {
        return result?.data ?? result?.result ?? result ?? {};
    };

    const getRows = (data) => {
        if (Array.isArray(data)) return data;

        if (Array.isArray(data?.items)) {
            return data.items;
        }

        if (Array.isArray(data?.rows)) {
            return data.rows;
        }

        if (Array.isArray(data?.recordset)) {
            return data.recordset;
        }

        if (Array.isArray(data?.data)) {
            return data.data;
        }

        return [];
    };

    const getTotalPages = (data) => {
        return Math.max(
            1,
            Number(
                data?.totalPages ??
                data?.pagination?.totalPages ??
                1
            )
        );
    };

    const getTotalRecords = (data, fallback = 0) => {
        return Number(
            data?.total ??
            data?.pagination?.total ??
            fallback
        );
    };

    const isCar = (type) => {
        const value = String(type ?? "").toLowerCase();

        return (
            value.includes("ô tô") ||
            value.includes("oto") ||
            value.includes("o_to") ||
            value.includes("car")
        );
    };

    const getVehicleIcon = (type) => {
        const value = String(type ?? "").toLowerCase();

        if (isCar(value)) {
            return "fa-car";
        }

        if (
            value.includes("đạp") ||
            value.includes("bike")
        ) {
            return "fa-bicycle";
        }

        return "fa-motorcycle";
    };

    const getSlotId = (slot) => {
        return (
            slot.MaChoDo ??
            slot.MaCho ??
            slot.id ??
            ""
        );
    };

    const getSlotCode = (slot) => {
        return String(
            slot.MaSoCho ??
            slot.TenChoDo ??
            slot.code ??
            slot.MaChoDo ??
            slot.id ??
            ""
        ).toUpperCase();
    };

    const getSlotZone = (slot) => {
        const explicitZone = String(
            slot.Zone ??
            slot.MaZone ??
            slot.KhuVuc ??
            slot.TenKhuVuc ??
            slot.PhanKhu ??
            slot.MaKhuVuc ??
            slot.MaBaiXe ??
            ""
        ).toUpperCase();

        if (
            explicitZone === "A" ||
            explicitZone.includes("ZONE A") ||
            explicitZone.includes("ZONE_A")
        ) {
            return "A";
        }

        if (
            explicitZone === "B" ||
            explicitZone.includes("ZONE B") ||
            explicitZone.includes("ZONE_B")
        ) {
            return "B";
        }

        const code = getSlotCode(slot);

        if (
            /(^|[-_ ])A[-_ ]?\d+/.test(code) ||
            /ZONE[-_ ]?A/.test(code) ||
            /KHU[-_ ]?A/.test(code)
        ) {
            return "A";
        }

        if (
            /(^|[-_ ])B[-_ ]?\d+/.test(code) ||
            /ZONE[-_ ]?B/.test(code) ||
            /KHU[-_ ]?B/.test(code)
        ) {
            return "B";
        }

        const numberMatch = code.match(/(\d+)$/);

        if (numberMatch) {
            const number = Number(numberMatch[1]);

            if (number >= 1 && number <= 50) return "A";
            if (number >= 51 && number <= 100) return "B";
        }

        return null;
    };

    const getRequestId = (item) => {
        return item?.MaDangKyGuiXe ?? item?.id;
    };

    const getOwnerName = (item) => {
        return (
            item?.TenChuSoHuu ??
            item?.TenCuDan ??
            item?.TenCongTy ??
            item?.ownerName ??
            "--"
        );
    };

    const getApartment = (item) => {
        return (
            item?.MaMatBang ??
            item?.TenMatBang ??
            item?.apartment ??
            "--"
        );
    };

    const getVehiclePlate = (item) => {
        return item?.BienSo ?? item?.bienSo ?? "--";
    };

    const getVehicleType = (item) => {
        return item?.LoaiPhuongTien ??
            item?.vehicleType ??
            "--";
    };

    const getProposedSlotId = (item) => {
        return (
            item?.MaChoDoDeXuat ??
            item?.MaChoDo ??
            item?.proposedSlotId ??
            null
        );
    };

    const getSlotStatus = (slot) => {
        const usageStatus = String(
            slot.TrangThaiSuDung ??
            slot.TrangThaiDangGui ??
            slot.TrangThaiDangKy ??
            ""
        ).toUpperCase();

        const physicalStatus = String(
            slot.TrangThaiCho ??
            slot.TrangThai ??
            slot.status ??
            ""
        ).toUpperCase();

        if (
            ["BAO_TRI", "MAINTENANCE"].includes(physicalStatus) ||
            usageStatus === "BAO_TRI"
        ) {
            return "maintenance";
        }

        if (
            ["NGUNG", "INACTIVE"].includes(physicalStatus) ||
            usageStatus === "NGUNG"
        ) {
            return "inactive";
        }

        if (
            [
                "DANG_GUI",
                "DA_SU_DUNG",
                "OCCUPIED"
            ].includes(usageStatus) ||
            slot.isOccupied === true ||
            slot.isOccupied === 1
        ) {
            return "occupied";
        }

        return "available";
    };

    const getSlotStatusLabel = (status) => {
        const labels = {
            available: "Đang trống",
            occupied: "Đang gửi",
            maintenance: "Bảo trì",
            inactive: "Ngừng hoạt động"
        };

        return labels[status] ?? "Không xác định";
    };

    // =====================================================
    // 5. SUMMARY
    // =====================================================

    async function loadSummary() {
        try {
            const result = await apiRequest(`${API}/summary`);
            const data = getData(result);

            const total = Number(
                data.totalSlots ??
                data.TongSoCho ??
                0
            );

            const used = Number(
                data.usedSlots ??
                data.SoChoDangSuDung ??
                0
            );

            const empty = Number(
                data.emptySlots ??
                data.SoChoTrong ??
                0
            );

            const active = Number(
                data.activeCount ??
                data.TongPhuongTien ??
                0
            );

            const usedRate = total > 0
                ? Math.round((used / total) * 100)
                : 0;

            const emptyRate = total > 0
                ? Math.round((empty / total) * 100)
                : 0;

            if (dom.totalSlots) {
                dom.totalSlots.textContent = total;
            }

            if (dom.usedSlots) {
                dom.usedSlots.textContent = used;
            }

            if (dom.emptySlots) {
                dom.emptySlots.textContent = empty;
            }

            if (dom.activeCount) {
                dom.activeCount.textContent = active;
            }

            if (dom.usedPercent) {
                dom.usedPercent.textContent = `${usedRate}%`;
            }

            if (dom.emptyPercent) {
                dom.emptyPercent.textContent = `${emptyRate}%`;
            }

            if (dom.capacityProgress) {
                dom.capacityProgress.style.width = `${usedRate}%`;
            }

        } catch (error) {
            console.error("Lỗi tải thống kê:", error);
        }
    }

    // =====================================================
    // 6. REQUEST LIST
    // =====================================================

    async function loadRequests() {
        if (!dom.pendingRequestList || isLoadingRequests) return;

        isLoadingRequests = true;

        try {
            dom.pendingRequestList.innerHTML = `
                <div class="py-8 text-center text-gray-400">
                    <i class="fa-solid fa-spinner fa-spin text-xl"></i>
                    <p class="mt-2 text-sm">Đang tải yêu cầu...</p>
                </div>
            `;

            const params = new URLSearchParams({
                page: requestPage,
                limit: PAGE_SIZE
            });

            const keyword = dom.requestSearch?.value.trim();
            const status = dom.requestFilter?.value;

            if (keyword) {
                params.set("keyword", keyword);
            }

            if (status) {
                params.set("status", status);
            }

            const result = await apiRequest(
                `${API}/requests?${params.toString()}`
            );

            const data = getData(result);

            requestData = getRows(data);
            requestTotalPages = getTotalPages(data);

            const totalPending = Number(
                data.totalPending ??
                data.pendingCount ??
                data.total ??
                data.pagination?.total ??
                requestData.length
            );

            if (dom.pendingRequestCount) {
                dom.pendingRequestCount.textContent = totalPending;
            }

            renderRequests();

        } catch (error) {
            console.error("Lỗi tải yêu cầu:", error);

            dom.pendingRequestList.innerHTML = `
                <div class="py-8 text-center text-red-500">
                    <i class="fa-solid fa-triangle-exclamation text-2xl"></i>
                    <p class="mt-2 text-sm">
                        Không thể tải danh sách yêu cầu.
                    </p>

                    <button
                        type="button"
                        id="retryRequestsBtn"
                        class="mt-3 text-sm font-semibold underline">
                        Thử lại
                    </button>
                </div>
            `;

        } finally {
            isLoadingRequests = false;
        }
    }

    function renderRequests() {
        if (!dom.pendingRequestList) return;

        if (!requestData.length) {
            dom.pendingRequestList.innerHTML = `
                <div class="py-10 text-center text-gray-400">
                    <i class="fa-regular fa-folder-open text-3xl"></i>

                    <p class="mt-3 font-medium">
                        Không có yêu cầu nào
                    </p>

                    <p class="mt-1 text-xs">
                        Các đề xuất gửi xe mới sẽ xuất hiện tại đây.
                    </p>
                </div>
            `;
            return;
        }

        dom.pendingRequestList.innerHTML = requestData.map((item) => {
            const id = getRequestId(item);
            const plate = getVehiclePlate(item);
            const owner = getOwnerName(item);
            const apartment = getApartment(item);

            const slot =
                item.MaSoChoDeXuat ??
                item.MaSoCho ??
                item.MaChoDoDeXuat ??
                "--";

            const type = getVehicleType(item);
            const date = item.NgayTao ?? item.createdAt;

            return `
                <div
                    class="request-item group flex items-center gap-3 p-3
                           border border-transparent border-b-gray-100
                           rounded-xl cursor-pointer transition-all duration-200
                           hover:bg-brand-50 hover:border-brand-200
                           focus:outline-none focus:ring-2 focus:ring-brand-500"
                    data-action="view-request"
                    data-id="${escapeHTML(id)}"
                    role="button"
                    tabindex="0"
                    aria-label="Xem yêu cầu ${escapeHTML(plate)}">

                    <div class="w-11 h-11 shrink-0 rounded-xl
                                bg-amber-50 text-amber-600
                                flex items-center justify-center">
                        <i class="fa-solid ${getVehicleIcon(type)} text-lg"></i>
                    </div>

                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-bold text-gray-800 text-sm">
                                ${escapeHTML(plate)}
                            </span>

                            <span class="text-xs px-2 py-0.5 rounded-full
                                         bg-amber-50 text-amber-700">
                                Chờ duyệt
                            </span>
                        </div>

                        <p class="text-xs text-gray-500 mt-1 truncate">
                            ${escapeHTML(owner)} · ${escapeHTML(apartment)}
                        </p>

                        <p class="text-xs text-gray-400 mt-1">
                            Đề xuất: ${escapeHTML(slot)}
                            <span class="mx-1">·</span>
                            ${formatDate(date)}
                        </p>
                    </div>

                    <div class="shrink-0 w-9 h-9 rounded-lg
                                text-brand-700 bg-brand-50
                                flex items-center justify-center
                                group-hover:bg-brand-700
                                group-hover:text-white transition">
                        <i class="fa-solid fa-arrow-right"></i>
                    </div>
                </div>
            `;
        }).join("");
    }

    // =====================================================
    // 7. PARKING MAP
    // =====================================================

    async function loadParking() {
        if (!dom.parkingGrid) return;

        dom.parkingGrid.dataset.zone = currentZone;

        dom.parkingGrid.innerHTML = `
            <div class="col-span-full py-8 text-center text-gray-400">
                <i class="fa-solid fa-spinner fa-spin"></i>
                <p class="mt-2 text-sm">Đang tải sơ đồ bãi xe...</p>
            </div>
        `;

        try {
            const result = await apiRequest(
                `${API}/parking-map?zone=${encodeURIComponent(currentZone)}`
            );

            const data = getData(result);

            parkingData = getRows(data);

            renderParking();

        } catch (error) {
            console.error("Lỗi tải sơ đồ bãi xe:", error);

            dom.parkingGrid.innerHTML = `
                <div class="col-span-full py-8 text-center text-red-500 text-sm">
                    Không thể tải sơ đồ bãi xe.
                </div>
            `;
        }
    }

    const slotStyles = {
        available: {
            className: "bg-emerald-50 border-emerald-200 text-emerald-700",
            icon: "fa-square-parking",
            label: "Trống"
        },

        occupied: {
            className: "bg-blue-50 border-blue-200 text-blue-700",
            icon: "fa-car-side",
            label: "Đang gửi"
        },

        maintenance: {
            className: "bg-gray-100 border-gray-300 text-gray-500",
            icon: "fa-screwdriver-wrench",
            label: "Bảo trì"
        },

        inactive: {
            className: "bg-gray-100 border-gray-300 text-gray-400",
            icon: "fa-ban",
            label: "Ngừng hoạt động"
        }
    };

    // =====================================================
    // 8. RENDER SLOT
    // =====================================================

    function renderSlot(slot) {
        const id = getSlotId(slot);
        const code = getSlotCode(slot) || "--";

        const status = getSlotStatus(slot);
        const style = slotStyles[status];

        const isSelected =
            String(getSlotId(selectedSlot ?? {})) === String(id);

        return `
            <button
                type="button"
                class="parking-slot relative rounded-xl border p-3
                       text-center transition-all duration-200
                       hover:shadow-md hover:-translate-y-1
                       cursor-pointer
                       ${style.className}
                       ${isSelected ? "ring-2 ring-brand-600" : ""}"
                data-slot-id="${escapeHTML(id)}"
                data-slot-code="${escapeHTML(code)}"
                data-action="view-slot"
                title="${escapeHTML(style.label)}"
                aria-label="${escapeHTML(code)} - ${escapeHTML(style.label)}">

                <i class="fa-solid ${style.icon} text-lg"></i>

                <p class="font-bold text-xs mt-2">
                    ${escapeHTML(code)}
                </p>

                <p class="text-[10px] mt-1 opacity-80">
                    ${style.label}
                </p>
            </button>
        `;
    }

    // =====================================================
    // 9. B1 - MOTORBIKE PARKING
    // =====================================================

    function renderBikeZone(zone, slots) {
        const capacity = ZONE_CAPACITY[zone];

        const occupied = slots.filter(
            slot => getSlotStatus(slot) === "occupied"
        ).length;

        const maintenance = slots.filter(
            slot => getSlotStatus(slot) === "maintenance"
        ).length;

        const inactive = slots.filter(
            slot => getSlotStatus(slot) === "inactive"
        ).length;

        const used = occupied + maintenance + inactive;
        const empty = Math.max(capacity - used, 0);

        const percent = Math.min(
            Math.round((occupied / capacity) * 100),
            100
        );

        return `
            <button
                type="button"
                data-zone-select="${zone}"
                class="bike-zone-card w-full text-left
                       rounded-2xl border border-gray-200
                       bg-white p-5 shadow-sm
                       hover:border-brand-500 hover:shadow-md
                       hover:-translate-y-1
                       transition-all duration-200">

                <div class="flex items-center justify-between gap-3">
                    <div>
                        <p class="text-xs font-semibold text-gray-400 uppercase">
                            Bãi xe máy
                        </p>

                        <h3 class="text-xl font-bold text-gray-800 mt-1">
                            Zone ${zone}
                        </h3>
                    </div>

                    <div class="w-12 h-12 rounded-xl bg-brand-50
                                text-brand-700 flex items-center justify-center">
                        <i class="fa-solid fa-motorcycle text-xl"></i>
                    </div>
                </div>

                <div class="mt-5">
                    <div class="flex items-end justify-between">
                        <div>
                            <p class="text-3xl font-bold text-gray-800">
                                ${occupied}

                                <span class="text-sm font-medium text-gray-400">
                                    / ${capacity}
                                </span>
                            </p>

                            <p class="text-xs text-gray-500 mt-1">
                                Xe đang gửi
                            </p>
                        </div>

                        <span class="text-sm font-bold text-brand-700">
                            ${percent}%
                        </span>
                    </div>

                    <div class="h-2 rounded-full bg-gray-100 mt-3 overflow-hidden">
                        <div
                            class="h-full rounded-full bg-brand-600"
                            style="width:${percent}%">
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-3 mt-5">
                    <div class="rounded-xl bg-emerald-50 p-3">
                        <p class="text-xs text-emerald-600">
                            Còn trống
                        </p>

                        <p class="text-xl font-bold text-emerald-700 mt-1">
                            ${empty}
                        </p>
                    </div>

                    <div class="rounded-xl bg-gray-50 p-3">
                        <p class="text-xs text-gray-500">
                            Bảo trì / Ngừng
                        </p>

                        <p class="text-xl font-bold text-gray-700 mt-1">
                            ${maintenance + inactive}
                        </p>
                    </div>
                </div>

                <div class="mt-4 flex items-center justify-between text-xs">
                    <span class="text-gray-400">
                        Sức chứa: ${capacity} xe
                    </span>

                    <span class="font-semibold text-brand-700">
                        Xem vị trí
                        <i class="fa-solid fa-arrow-right ml-1"></i>
                    </span>
                </div>
            </button>
        `;
    }

    function renderBikeParking() {
        const zoneA = [];
        const zoneB = [];

        parkingData.forEach((slot) => {
            const zone = getSlotZone(slot);

            if (zone === "A") {
                zoneA.push(slot);
            }

            if (zone === "B") {
                zoneB.push(slot);
            }
        });

        dom.parkingGrid.style.display = "grid";
        dom.parkingGrid.style.gridTemplateColumns =
            "repeat(2, minmax(0, 1fr))";
        dom.parkingGrid.style.gridTemplateRows = "auto";
        dom.parkingGrid.style.gap = "16px";
        dom.parkingGrid.style.minWidth = "0";

        dom.parkingGrid.innerHTML = `
            ${renderBikeZone("A", zoneA)}
            ${renderBikeZone("B", zoneB)}
        `;

        if (dom.zoneSlotBadge) {
            dom.zoneSlotBadge.textContent = "2 khu vực · 100 xe";
        }
    }

    // =====================================================
    // 10. SHOW SLOTS INSIDE MOTORBIKE ZONE
    // =====================================================

    function renderBikeZoneSlots(zone) {
        const slots = parkingData.filter(
            slot => getSlotZone(slot) === zone
        );

        selectedMapZone = zone;
        selectedSlot = null;

        dom.parkingGrid.style.display = "grid";
        dom.parkingGrid.style.gridTemplateColumns =
            "repeat(auto-fill, minmax(85px, 1fr))";
        dom.parkingGrid.style.gridTemplateRows = "auto";
        dom.parkingGrid.style.gap = "12px";
        dom.parkingGrid.style.minWidth = "0";

        const occupied = slots.filter(
            slot => getSlotStatus(slot) === "occupied"
        ).length;

        const available = slots.filter(
            slot => getSlotStatus(slot) === "available"
        ).length;

        const maintenance = slots.filter(
            slot => getSlotStatus(slot) === "maintenance"
        ).length;

        const backButton = `
            <div class="col-span-full flex flex-wrap
                        items-center justify-between gap-3 mb-2">

                <div>
                    <h3 class="font-bold text-lg text-gray-800">
                        Danh sách vị trí Zone ${zone}
                    </h3>

                    <p class="text-sm text-gray-500">
                        Bấm vào một vị trí để xem thông tin chi tiết.
                    </p>
                </div>

                <button
                    type="button"
                    data-action="back-zones"
                    class="px-3 py-2 rounded-lg border border-gray-200
                           text-sm font-semibold hover:bg-gray-50 transition">

                    <i class="fa-solid fa-arrow-left mr-1"></i>
                    Quay lại
                </button>
            </div>

            <div class="col-span-full grid grid-cols-3 gap-2 mb-2">
                <div class="rounded-lg bg-emerald-50 p-3">
                    <p class="text-xs text-emerald-600">Còn trống</p>
                    <p class="font-bold text-lg text-emerald-700">
                        ${available}
                    </p>
                </div>

                <div class="rounded-lg bg-blue-50 p-3">
                    <p class="text-xs text-blue-600">Đang gửi</p>
                    <p class="font-bold text-lg text-blue-700">
                        ${occupied}
                    </p>
                </div>

                <div class="rounded-lg bg-gray-100 p-3">
                    <p class="text-xs text-gray-500">Bảo trì</p>
                    <p class="font-bold text-lg text-gray-700">
                        ${maintenance}
                    </p>
                </div>
            </div>
        `;

        if (!slots.length) {
            dom.parkingGrid.innerHTML = `
                ${backButton}

                <div class="col-span-full py-10 text-center text-gray-400">
                    Không tìm thấy vị trí thuộc Zone ${zone}.
                </div>
            `;

            return;
        }

        const sortedSlots = [...slots].sort((a, b) => {
            return getSlotCode(a).localeCompare(
                getSlotCode(b),
                "vi",
                { numeric: true }
            );
        });

        dom.parkingGrid.innerHTML = `
            ${backButton}
            ${sortedSlots.map(renderSlot).join("")}
        `;

        if (dom.zoneSlotBadge) {
            dom.zoneSlotBadge.textContent =
                `Zone ${zone} · ${slots.length} vị trí`;
        }
    }

    // =====================================================
    // 11. B2 - CAR PARKING
    // =====================================================

    function renderCarParking() {
        const sortedSlots = [...parkingData].sort((a, b) => {
            return getSlotCode(a).localeCompare(
                getSlotCode(b),
                "vi",
                { numeric: true }
            );
        });

        const topSlots = sortedSlots.slice(0, 10);
        const bottomSlots = sortedSlots.slice(10, 20);

        dom.parkingGrid.style.display = "grid";
        dom.parkingGrid.style.gridTemplateColumns =
            "repeat(10, minmax(76px, 1fr))";
        dom.parkingGrid.style.gridTemplateRows = "auto 64px auto";
        dom.parkingGrid.style.gap = "10px";
        dom.parkingGrid.style.minWidth = "900px";

        const lane = `
            <div
                class="flex items-center justify-between gap-4 px-5
                       rounded-xl bg-slate-800 text-white"
                style="grid-column:1/-1;grid-row:2">

                <span class="text-xs font-bold whitespace-nowrap">
                    <i class="fa-solid fa-arrow-right mr-2"></i>
                    LỐI VÀO
                </span>

                <div class="flex-1 border-t-2 border-dashed border-slate-500"></div>

                <span class="text-xs font-bold text-slate-200 whitespace-nowrap">
                    LÀN DI CHUYỂN
                </span>

                <div class="flex-1 border-t-2 border-dashed border-slate-500"></div>

                <span class="text-xs font-bold whitespace-nowrap">
                    LỐI RA
                    <i class="fa-solid fa-arrow-right ml-2"></i>
                </span>
            </div>
        `;

        const topHTML = topSlots.map((slot, index) => `
            <div style="grid-column:${index + 1};grid-row:1">
                ${renderSlot(slot)}
            </div>
        `).join("");

        const bottomHTML = bottomSlots.map((slot, index) => `
            <div style="grid-column:${index + 1};grid-row:3">
                ${renderSlot(slot)}
            </div>
        `).join("");

        dom.parkingGrid.innerHTML = `
            ${topHTML}
            ${lane}
            ${bottomHTML}
        `;

        if (dom.zoneSlotBadge) {
            dom.zoneSlotBadge.textContent =
                `${parkingData.length}/${CAR_CAPACITY} vị trí`;
        }
    }

    // =====================================================
    // 12. RENDER PARKING
    // =====================================================

    function renderParking() {
        if (!dom.parkingGrid) return;

        dom.parkingGrid.dataset.zone = currentZone;

        selectedMapZone = null;
        selectedSlot = null;

        dom.parkingSlotDetail?.classList.add("hidden");

        if (currentZone === "B1") {
            renderBikeParking();
            return;
        }

        if (currentZone === "B2") {
            renderCarParking();
        }
    }

    // =====================================================
    // 13. SLOT DETAIL
    // =====================================================

    function showSlotDetail(id) {
        const slot = parkingData.find(
            item => String(getSlotId(item)) === String(id)
        );

        if (!slot) {
            showToast("Không tìm thấy thông tin vị trí.", "error");
            return;
        }

        selectedSlot = slot;

        const code = getSlotCode(slot);
        const status = getSlotStatus(slot);

        const vehicle = (
            slot.BienSo ??
            slot.BienSoXe ??
            slot.PhuongTien?.BienSo ??
            null
        );

        const owner = (
            slot.TenChuSoHuu ??
            slot.TenCuDan ??
            slot.TenCongTy ??
            null
        );

        const apartment = (
            slot.MaMatBang ??
            slot.TenMatBang ??
            null
        );

        const detailFields = [
            {
                label: "Mã vị trí",
                value: code
            },
            {
                label: "Khu vực",
                value: currentZone === "B1"
                    ? `Zone ${getSlotZone(slot) ?? "--"}`
                    : "Bãi ô tô B2"
            },
            {
                label: "Trạng thái",
                value: getSlotStatusLabel(status)
            }
        ];

        if (vehicle) {
            detailFields.push({
                label: "Biển số",
                value: vehicle
            });
        }

        if (owner) {
            detailFields.push({
                label: "Chủ phương tiện",
                value: owner
            });
        }

        if (apartment) {
            detailFields.push({
                label: "Căn hộ / Văn phòng",
                value: apartment
            });
        }

        if (dom.selectedSlotName) {
            dom.selectedSlotName.textContent = code;
        }

        if (dom.selectedSlotInfo) {
            dom.selectedSlotInfo.innerHTML = `
                <div class="space-y-3">
                    ${detailFields.map(field => `
                        <div class="flex items-start justify-between gap-4">
                            <span class="text-gray-500 text-sm">
                                ${escapeHTML(field.label)}
                            </span>

                            <strong class="text-sm text-right">
                                ${escapeHTML(field.value)}
                            </strong>
                        </div>
                    `).join("")}

                    <div class="mt-3 rounded-lg p-3 text-sm
                        ${status === "available"
                            ? "bg-emerald-50 text-emerald-700"
                            : status === "occupied"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-gray-100 text-gray-600"}">

                        <i class="fa-solid
                            ${status === "available"
                                ? "fa-circle-check"
                                : status === "occupied"
                                    ? "fa-car"
                                    : "fa-circle-info"}
                            mr-1"></i>

                        ${status === "available"
                            ? "Vị trí này hiện đang trống."
                            : status === "occupied"
                                ? "Vị trí này đang có phương tiện gửi."
                                : status === "maintenance"
                                    ? "Vị trí đang trong thời gian bảo trì."
                                    : "Vị trí đã ngừng hoạt động."}
                    </div>
                </div>
            `;
        }

        dom.parkingGrid
            ?.querySelectorAll(".parking-slot")
            .forEach(button => {
                button.classList.remove(
                    "ring-2",
                    "ring-brand-600"
                );

                if (
                    String(button.dataset.slotId) === String(id)
                ) {
                    button.classList.add(
                        "ring-2",
                        "ring-brand-600"
                    );
                }
            });

        dom.parkingSlotDetail?.classList.remove("hidden");
    }

    function closeSlotDetail() {
        dom.parkingSlotDetail?.classList.add("hidden");

        dom.parkingGrid
            ?.querySelectorAll(".parking-slot")
            .forEach(button => {
                button.classList.remove(
                    "ring-2",
                    "ring-brand-600"
                );
            });

        selectedSlot = null;
    }

    // =====================================================
    // 14. ACTIVE VEHICLES
    // =====================================================

    async function loadVehicles() {
        if (!dom.vehicleTableBody) return;

        try {
            dom.vehicleTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="py-10 text-center text-gray-400">
                        <i class="fa-solid fa-spinner fa-spin"></i>
                        <span class="ml-2">Đang tải dữ liệu...</span>
                    </td>
                </tr>
            `;

            const params = new URLSearchParams({
                page: vehiclePage,
                limit: PAGE_SIZE
            });

            const keyword = dom.searchVehicle?.value.trim();

            if (keyword) {
                params.set("keyword", keyword);
            }

            const result = await apiRequest(
                `${API}/active?${params.toString()}`
            );

            const data = getData(result);

            vehicleData = getRows(data);
            vehicleTotalPages = getTotalPages(data);

            renderVehicles(data);

        } catch (error) {
            console.error("Lỗi tải phương tiện:", error);

            dom.vehicleTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="py-10 text-center text-red-500">
                        Không thể tải danh sách phương tiện.
                    </td>
                </tr>
            `;
        }
    }

    function renderVehicles(responseData = {}) {
        if (!dom.vehicleTableBody) return;

        if (!vehicleData.length) {
            dom.vehicleTableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="py-10 text-center text-gray-400">
                        <i class="fa-solid fa-car-side text-3xl"></i>
                        <p class="mt-2">
                            Chưa có phương tiện nào đang gửi.
                        </p>
                    </td>
                </tr>
            `;

            renderVehiclePagination(responseData);
            return;
        }

        dom.vehicleTableBody.innerHTML = vehicleData.map((item, index) => {
            const id = getRequestId(item);
            const plate = getVehiclePlate(item);

            const owner = getOwnerName(item);
            const apartment = getApartment(item);

            const slot =
                item.MaSoCho ??
                item.MaChoDo ??
                "--";

            const type = getVehicleType(item);

            const date =
                item.NgayBatDau ??
                item.NgayTao;

            const price = item.DonGiaThang;

            return `
                <tr class="border-b border-gray-100
                           hover:bg-gray-50 transition">

                    <td class="px-4 py-4 text-sm text-gray-500">
                        ${(vehiclePage - 1) * PAGE_SIZE + index + 1}
                    </td>

                    <td class="px-4 py-4">
                        <span class="font-semibold text-gray-800">
                            ${escapeHTML(slot)}
                        </span>
                    </td>

                    <td class="px-4 py-4">
                        <span class="font-bold text-gray-800">
                            ${escapeHTML(plate)}
                        </span>

                        <p class="text-xs text-gray-400 mt-1">
                            ${escapeHTML(type)}
                        </p>
                    </td>

                    <td class="px-4 py-4 text-sm text-gray-600">
                        ${escapeHTML(owner)}
                    </td>

                    <td class="px-4 py-4 text-sm text-gray-600">
                        ${escapeHTML(apartment)}
                    </td>

                    <td class="px-4 py-4 text-sm text-gray-500">
                        ${formatDate(date)}
                    </td>

                    <td class="px-4 py-4">
                        <span class="px-2.5 py-1 rounded-full text-xs
                                     bg-emerald-50 text-emerald-700">
                            Đang gửi
                        </span>

                        ${price != null ? `
                            <p class="text-xs text-gray-400 mt-1">
                                ${formatMoney(price)}/tháng
                            </p>
                        ` : ""}
                    </td>

                    <td class="px-4 py-4 text-right">
                        <button
                            type="button"
                            class="px-3 py-2 rounded-lg text-xs font-semibold
                                   text-red-600 bg-red-50
                                   hover:bg-red-100 transition"
                            data-action="revoke-vehicle"
                            data-id="${escapeHTML(id)}">

                            <i class="fa-solid fa-ban mr-1"></i>
                            Thu hồi
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        renderVehiclePagination(responseData);
    }

    // =====================================================
    // 15. VEHICLE PAGINATION
    // =====================================================

    function renderVehiclePagination(data = {}) {
        if (dom.vehiclePaginationInfo) {
            const total = getTotalRecords(
                data,
                vehicleData.length
            );

            dom.vehiclePaginationInfo.textContent =
                `Trang ${vehiclePage}/${Math.max(vehicleTotalPages, 1)} · ${total} phương tiện`;
        }

        if (!dom.vehiclePagination) return;

        if (vehicleTotalPages <= 1) {
            dom.vehiclePagination.innerHTML = "";
            return;
        }

        dom.vehiclePagination.innerHTML = `
            <button
                type="button"
                class="px-3 py-2 rounded-lg border text-sm
                       ${vehiclePage <= 1
                            ? "opacity-40 cursor-not-allowed"
                            : "hover:bg-gray-50"}"
                data-page="${vehiclePage - 1}"
                ${vehiclePage <= 1 ? "disabled" : ""}>

                <i class="fa-solid fa-chevron-left"></i>
            </button>

            <span class="px-3 py-2 text-sm text-gray-600">
                ${vehiclePage} / ${vehicleTotalPages}
            </span>

            <button
                type="button"
                class="px-3 py-2 rounded-lg border text-sm
                       ${vehiclePage >= vehicleTotalPages
                            ? "opacity-40 cursor-not-allowed"
                            : "hover:bg-gray-50"}"
                data-page="${vehiclePage + 1}"
                ${vehiclePage >= vehicleTotalPages ? "disabled" : ""}>

                <i class="fa-solid fa-chevron-right"></i>
            </button>
        `;
    }

    // =====================================================
    // 16. REQUEST DETAIL MODAL
    // =====================================================

    async function openRequestModal(id) {
        try {
            selectedRequest = requestData.find((item) =>
                String(getRequestId(item)) === String(id)
            );

            if (!selectedRequest) {
                const result = await apiRequest(
                    `${API}/requests/${encodeURIComponent(id)}`
                );

                selectedRequest = getData(result);
            }

            const item = selectedRequest;

            if (!item) {
                showToast("Không tìm thấy yêu cầu.", "error");
                return;
            }

            const plate = getVehiclePlate(item);
            const owner = getOwnerName(item);
            const apartment = getApartment(item);

            const proposal =
                item.MaSoChoDeXuat ??
                item.MaSoCho ??
                item.MaChoDoDeXuat ??
                "--";

            const type = getVehicleType(item);

            if (dom.requestModalTitle) {
                dom.requestModalTitle.textContent =
                    `Xét duyệt yêu cầu ${plate}`;
            }

            if (dom.requestVehicle) {
                dom.requestVehicle.textContent =
                    `${plate} · ${type}`;
            }

            if (dom.requestOwner) {
                dom.requestOwner.textContent =
                    `${owner} · ${apartment}`;
            }

            if (dom.requestCurrentProposal) {
                dom.requestCurrentProposal.textContent = proposal;
            }

            if (dom.requestDetail) {
                dom.requestDetail.textContent =
                    item.GhiChu ??
                    item.Note ??
                    "Không có ghi chú.";
            }

            if (dom.requestNote) {
                dom.requestNote.value = "";
            }

            selectedBikeZone = null;

            dom.requestModal?.classList.remove("hidden");
            dom.requestModal?.classList.add("flex");

            await loadAvailableSlots(item);

        } catch (error) {
            console.error("Lỗi mở chi tiết yêu cầu:", error);
            showToast(getErrorMessage(error), "error");
        }
    }

    function closeRequestModal() {
        dom.requestModal?.classList.add("hidden");
        dom.requestModal?.classList.remove("flex");

        selectedRequest = null;
        selectedBikeZone = null;
        availableSlotData = [];
    }

    // =====================================================
    // 17. AVAILABLE SLOTS
    // =====================================================

    async function loadAvailableSlots(item) {
        if (!dom.requestSlotSelect) return;

        dom.requestSlotSelect.innerHTML = `
            <option value="">Đang tải vị trí trống...</option>
        `;

        const type = getVehicleType(item);
        const car = isCar(type);

        try {
            const result = await apiRequest(
                `${API}/available-slots?type=${encodeURIComponent(type)}`
            );

            const data = getData(result);

            availableSlotData = getRows(data);

            if (!availableSlotData.length) {
                dom.requestSlotSelect.innerHTML = `
                    <option value="">
                        Không còn vị trí phù hợp
                    </option>
                `;
                return;
            }

            const proposedSlotId = getProposedSlotId(item);

            // -------------------------------------------------
            // Ô TÔ: chỉ chọn vị trí B2
            // -------------------------------------------------

            if (car) {
                const carSlots = availableSlotData.filter((slot) => {
                    const code = getSlotCode(slot);

                    const area = String(
                        slot.MaKhuVuc ??
                        slot.MaBaiXe ??
                        slot.Zone ??
                        ""
                    ).toUpperCase();

                    return (
                        area.includes("B2") ||
                        code.startsWith("B2")
                    );
                });

                const slots = carSlots.length
                    ? carSlots
                    : availableSlotData;

                dom.requestSlotSelect.innerHTML = `
                    <option value="">
                        Chọn vị trí ô tô
                    </option>

                    ${slots.map((slot) => {
                        const id = getSlotId(slot);
                        const code = getSlotCode(slot);

                        const selected =
                            String(id) === String(proposedSlotId)
                                ? "selected"
                                : "";

                        return `
                            <option
                                value="${escapeHTML(id)}"
                                ${selected}>
                                ${escapeHTML(code)}
                            </option>
                        `;
                    }).join("")}
                `;

                return;
            }

            // -------------------------------------------------
            // XE MÁY: chọn Zone A hoặc Zone B
            // -------------------------------------------------

            const zoneA = [];
            const zoneB = [];

            availableSlotData.forEach((slot) => {
                const zone = getSlotZone(slot);

                if (zone === "A") {
                    zoneA.push(slot);
                }

                if (zone === "B") {
                    zoneB.push(slot);
                }
            });

            const buildZoneOption = (zone, slots) => {
                if (!slots.length) return "";

                return `
                    <option
                        value="${zone}"
                        data-zone="${zone}">
                        Zone ${zone} · Còn ${slots.length} vị trí
                    </option>
                `;
            };

            dom.requestSlotSelect.innerHTML = `
                <option value="">
                    Chọn khu vực gửi xe
                </option>

                ${buildZoneOption("A", zoneA)}
                ${buildZoneOption("B", zoneB)}
            `;

            if (proposedSlotId) {
                const proposed = availableSlotData.find(
                    slot =>
                        String(getSlotId(slot)) ===
                        String(proposedSlotId)
                );

                if (
                    proposed &&
                    getSlotStatus(proposed) === "available"
                ) {
                    const zone = getSlotZone(proposed);

                    const option = [
                        ...dom.requestSlotSelect.options
                    ].find(item => item.dataset.zone === zone);

                    if (option) {
                        option.selected = true;
                        selectedBikeZone = zone;
                    }
                }
            }

        } catch (error) {
            console.error("Lỗi tải vị trí trống:", error);

            dom.requestSlotSelect.innerHTML = `
                <option value="">
                    Không thể tải vị trí trống
                </option>
            `;
        }
    }

    // =====================================================
    // 18. SLOT SELECTION FOR REQUEST
    // =====================================================

    dom.requestSlotSelect?.addEventListener("change", () => {
        const option =
            dom.requestSlotSelect.selectedOptions[0];

        if (!option) {
            selectedBikeZone = null;
            return;
        }

        selectedBikeZone = option.dataset.zone ?? null;
    });

    function getSelectedSlotId() {
        const option =
            dom.requestSlotSelect?.selectedOptions[0];

        if (!option || !option.value) {
            return null;
        }

        // Xe máy: value là A/B.
        // Tìm một vị trí trống thực tế trong zone.

        if (option.dataset.zone) {
            const zone = option.dataset.zone;

            const slot = availableSlotData.find((item) => {
                return (
                    getSlotZone(item) === zone &&
                    getSlotStatus(item) === "available"
                );
            });

            return slot ? getSlotId(slot) : null;
        }

        // Ô tô: value là ID vị trí B2.
        return option.value;
    }

    // =====================================================
    // 19. APPROVE REQUEST
    // =====================================================

    async function approveRequest() {
        if (!selectedRequest || isApproving) return;

        const id = getRequestId(selectedRequest);
        const slotId = getSelectedSlotId();

        if (!slotId) {
            showToast(
                "Vui lòng chọn khu vực hoặc vị trí đỗ xe hợp lệ.",
                "warning"
            );
            return;
        }

        const confirmed = confirm(
            "Bạn có chắc chắn muốn chấp nhận vị trí gửi xe đã chọn?"
        );

        if (!confirmed) return;

        const button = dom.approveRequestBtn;

        try {
            isApproving = true;

            setButtonLoading(button, true);

            const parsedSlotId = Number(slotId);

            await apiRequest(
                `${API}/requests/${encodeURIComponent(id)}/approve`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        maChoDo: Number.isFinite(parsedSlotId)
                            ? parsedSlotId
                            : slotId
                    })
                }
            );

            showToast("Đã duyệt yêu cầu gửi xe.");

            closeRequestModal();

            await Promise.all([
                loadSummary(),
                loadRequests(),
                loadParking(),
                loadVehicles()
            ]);

        } catch (error) {
            console.error("Lỗi duyệt yêu cầu:", error);
            showToast(getErrorMessage(error), "error");

        } finally {
            isApproving = false;
            setButtonLoading(button, false);
        }
    }

    // =====================================================
    // 20. REJECT REQUEST
    // =====================================================

    async function rejectRequest() {
        if (!selectedRequest || isRejecting) return;

        const id = getRequestId(selectedRequest);
        const reason = dom.requestNote?.value.trim() || "";

        if (!reason) {
            showToast(
                "Vui lòng nhập lý do từ chối.",
                "warning"
            );

            dom.requestNote?.focus();
            return;
        }

        const confirmed = confirm(
            "Bạn có chắc chắn muốn từ chối đề xuất gửi xe này?"
        );

        if (!confirmed) return;

        const button = dom.rejectRequestBtn;

        try {
            isRejecting = true;

            setButtonLoading(button, true);

            await apiRequest(
                `${API}/requests/${encodeURIComponent(id)}/reject`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ reason })
                }
            );

            showToast("Đã từ chối yêu cầu.");

            closeRequestModal();

            await Promise.all([
                loadSummary(),
                loadRequests(),
                loadParking()
            ]);

        } catch (error) {
            console.error("Lỗi từ chối yêu cầu:", error);
            showToast(getErrorMessage(error), "error");

        } finally {
            isRejecting = false;
            setButtonLoading(button, false);
        }
    }

    // =====================================================
    // 21. REVOKE VEHICLE
    // =====================================================

    async function revokeVehicle(id) {
        const item = vehicleData.find((vehicle) =>
            String(getRequestId(vehicle)) === String(id)
        );

        const plate = item?.BienSo ?? "phương tiện này";

        const confirmed = confirm(
            `Bạn có chắc chắn muốn thu hồi vị trí gửi xe của ${plate}?`
        );

        if (!confirmed) return;

        const reason = prompt("Nhập lý do thu hồi:");

        if (reason === null) return;

        if (!reason.trim()) {
            showToast(
                "Vui lòng nhập lý do thu hồi.",
                "warning"
            );
            return;
        }

        try {
            await apiRequest(
                `${API}/${encodeURIComponent(id)}/revoke`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        reason: reason.trim()
                    })
                }
            );

            showToast("Đã thu hồi vị trí gửi xe.");

            await Promise.all([
                loadSummary(),
                loadVehicles(),
                loadParking()
            ]);

        } catch (error) {
            console.error("Lỗi thu hồi phương tiện:", error);
            showToast(getErrorMessage(error), "error");
        }
    }

    // =====================================================
    // 22. EVENTS - ZONE SWITCH
    // =====================================================

    document.querySelectorAll(".zone-tab[data-zone]").forEach((button) => {
        button.addEventListener("click", () => {
            const zone = button.dataset.zone;

            if (!["B1", "B2"].includes(zone)) {
                return;
            }

            currentZone = zone;

            document.querySelectorAll(".zone-tab[data-zone]").forEach((item) => {
                item.classList.remove(
                    "active",
                    "bg-brand-700",
                    "text-white"
                );

                item.classList.add("text-gray-600");
            });

            button.classList.add(
                "active",
                "bg-brand-700",
                "text-white"
            );

            button.classList.remove("text-gray-600");

            closeSlotDetail();

            loadParking();
        });
    });

    // =====================================================
    // 23. EVENTS - ZONE AND SLOT INTERACTION
    // =====================================================

    dom.parkingGrid?.addEventListener("click", (event) => {
        // Quay lại danh sách Zone
        const backButton = event.target.closest(
            '[data-action="back-zones"]'
        );

        if (backButton) {
            selectedMapZone = null;
            selectedSlot = null;

            dom.parkingSlotDetail?.classList.add("hidden");

            renderBikeParking();
            return;
        }

        // Bấm Zone A hoặc Zone B
        const zoneButton = event.target.closest(
            "[data-zone-select]"
        );

        if (zoneButton) {
            const zone = zoneButton.dataset.zoneSelect;

            if (zone === "A" || zone === "B") {
                closeSlotDetail();
                renderBikeZoneSlots(zone);
            }

            return;
        }

        // Bấm slot
        const slotButton = event.target.closest(
            '[data-action="view-slot"]'
        );

        if (slotButton) {
            showSlotDetail(slotButton.dataset.slotId);
        }
    });

    // Đóng chi tiết slot
    dom.closeSlotDetailBtn?.addEventListener(
        "click",
        closeSlotDetail
    );

    // =====================================================
    // 24. EVENTS - REQUEST INTERACTION
    // =====================================================

    dom.pendingRequestList?.addEventListener("click", (event) => {
        const item = event.target.closest(
            '[data-action="view-request"]'
        );

        if (item) {
            openRequestModal(item.dataset.id);
            return;
        }

        if (event.target.closest("#retryRequestsBtn")) {
            loadRequests();
        }
    });

    dom.pendingRequestList?.addEventListener("keydown", (event) => {
        const item = event.target.closest(
            '[data-action="view-request"]'
        );

        if (!item) return;

        if (
            event.key === "Enter" ||
            event.key === " "
        ) {
            event.preventDefault();
            openRequestModal(item.dataset.id);
        }
    });

    // =====================================================
    // 25. EVENTS - REQUEST MODAL
    // =====================================================

    dom.closeRequestModalBtn?.addEventListener(
        "click",
        closeRequestModal
    );

    dom.requestModal?.addEventListener("click", (event) => {
        if (event.target === dom.requestModal) {
            closeRequestModal();
        }
    });

    dom.approveRequestBtn?.addEventListener(
        "click",
        approveRequest
    );

    dom.rejectRequestBtn?.addEventListener(
        "click",
        rejectRequest
    );

    // =====================================================
    // 26. EVENTS - REVOKE VEHICLE
    // =====================================================

    dom.vehicleTableBody?.addEventListener("click", (event) => {
        const button = event.target.closest(
            '[data-action="revoke-vehicle"]'
        );

        if (button) {
            revokeVehicle(button.dataset.id);
        }
    });

    // =====================================================
    // 27. EVENTS - REQUEST SEARCH AND FILTER
    // =====================================================

    dom.requestSearch?.addEventListener("input", () => {
        clearTimeout(requestSearchTimer);

        requestSearchTimer = setTimeout(() => {
            requestPage = 1;
            loadRequests();
        }, 350);
    });

    dom.requestFilter?.addEventListener("change", () => {
        requestPage = 1;
        loadRequests();
    });

    // =====================================================
    // 28. EVENTS - VEHICLE SEARCH
    // =====================================================

    dom.searchVehicle?.addEventListener("input", () => {
        clearTimeout(vehicleSearchTimer);

        vehicleSearchTimer = setTimeout(() => {
            vehiclePage = 1;
            loadVehicles();
        }, 350);
    });

    // =====================================================
    // 29. EVENTS - VEHICLE PAGINATION
    // =====================================================

    dom.vehiclePagination?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-page]");

        if (!button) return;

        const page = Number(button.dataset.page);

        if (
            page < 1 ||
            page > vehicleTotalPages ||
            page === vehiclePage
        ) {
            return;
        }

        vehiclePage = page;
        loadVehicles();
    });

    // =====================================================
    // 30. EVENTS - REFRESH
    // =====================================================

    dom.refreshVehiclesBtn?.addEventListener("click", async () => {
        await loadAll();
        showToast("Đã làm mới dữ liệu.");
    });

    // =====================================================
    // 31. EVENTS - ESCAPE
    // =====================================================

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeRequestModal();
            closeSlotDetail();
        }
    });

    // =====================================================
    // 32. LOAD ALL
    // =====================================================

    async function loadAll() {
        await Promise.all([
            loadSummary(),
            loadRequests(),
            loadParking(),
            loadVehicles()
        ]);
    }

    // =====================================================
    // 33. INIT
    // =====================================================

    loadAll();

    if (window.lucide) {
        lucide.createIcons();
    }
});
