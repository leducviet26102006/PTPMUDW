
document.addEventListener("DOMContentLoaded", () => {
    Contract.init();
});

const Contract = (() => {

    // =====================================================
    // 1. CONFIG & STATE
    // =====================================================

    const API = "/api/admin/contracts";

    const state = {
        contracts: [],
        residents: [],
        companies: [],
        spaces: [],

        // Danh sách hợp đồng sắp hết hạn
        expiringContracts: [],

        type: "",
        currentPage: 1,
        pageSize: 8,

        // Phân trang riêng cho hợp đồng sắp hết hạn
        expiringPage: 1,
        expiringPageSize: 5,

        editingId: null,
        loading: false
    };

    const $ = id => document.getElementById(id);

    // =====================================================
    // 2. HELPERS
    // =====================================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatMoney(value) {
        return new Intl.NumberFormat("vi-VN").format(
            Number(value) || 0
        ) + " đ";
    }

    function formatDate(value) {
        if (!value) return "--";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "--";

        return date.toLocaleDateString("vi-VN");
    }

    function dateInput(value) {
        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value).slice(0, 10);
        }

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function showToast(message) {
        const toast = $("toast");
        const toastMessage = $("toastMessage");

        if (!toast || !toastMessage) {
            alert(message);
            return;
        }

        toastMessage.textContent = message;

        toast.classList.remove("hidden");
        toast.classList.add("flex");

        clearTimeout(showToast.timer);

        showToast.timer = setTimeout(() => {
            toast.classList.add("hidden");
            toast.classList.remove("flex");
        }, 3000);
    }

    async function fetchAPI(url, options = {}) {
        const response = await fetch(url, {
            credentials: "include",
            ...options,
            headers: {
                Accept: "application/json",
                ...(options.body
                    ? { "Content-Type": "application/json" }
                    : {}),
                ...options.headers
            }
        });

        if (response.status === 401 || response.status === 403) {
            throw new Error("Bạn không có quyền thực hiện thao tác này.");
        }

        const result = await response.json();

        if (!response.ok || result.success === false) {
            throw new Error(result.message || "Có lỗi xảy ra.");
        }

        return result.data ?? result;
    }

    function setText(id, value) {
        const element = $(id);
        if (element) element.textContent = value ?? "--";
    }

    function setWidth(id, value) {
        const element = $(id);

        if (element) {
            element.style.width =
                `${Math.max(0, Math.min(100, Number(value) || 0))}%`;
        }
    }

    function getTypeLabel(type) {
        return type === "CAN_HO" ? "Căn hộ" : "Văn phòng";
    }

    function getStatus(contract) {
        const status = contract.TrangThaiHienThi ||
            contract.TrangThai;

        if (status === "DA_HUY" || status === "CANCELLED") {
            return "CANCELLED";
        }

        if (status === "CHO_HIEU_LUC" || status === "PENDING") {
            return "PENDING";
        }

        if (status === "HET_HAN" || status === "EXPIRED") {
            return "EXPIRED";
        }

        if (status === "EXPIRING") {
            return "EXPIRING";
        }

        if (status === "HIEU_LUC") {
            const end = new Date(contract.NgayKetThuc);
            const today = new Date();

            today.setHours(0, 0, 0, 0);

            const diff = Math.ceil(
                (end - today) / (1000 * 60 * 60 * 24)
            );

            if (diff < 0) return "EXPIRED";
            if (diff <= 30) return "EXPIRING";
        }

        return status === "ACTIVE" ? "ACTIVE" : "ACTIVE";
    }

    function getStatusLabel(status) {
        return {
            ACTIVE: "Đang hiệu lực",
            EXPIRING: "Sắp hết hạn",
            EXPIRED: "Đã hết hạn",
            PENDING: "Chờ xác nhận",
            CANCELLED: "Đã hủy"
        }[status] || "Không xác định";
    }

    function getStatusClass(status) {
        return {
            ACTIVE: "status-active",
            EXPIRING: "status-expiring",
            EXPIRED: "status-expired",
            PENDING: "status-pending",
            CANCELLED: "status-expired"
        }[status] || "status-pending";
    }

    function getContractCode(id) {
        return `HD${String(id).padStart(5, "0")}`;
    }

    // =====================================================
    // 3. LOAD DATA
    // =====================================================

    async function loadAll() {
        if (state.loading) return;

        state.loading = true;

        try {
            await Promise.all([
                loadSummary(),
                loadContracts(),
                loadOptions()
            ]);
        } catch (error) {
            console.error("Contract:", error);
            showToast(error.message);
        } finally {
            state.loading = false;
        }
    }

    async function loadSummary() {
        const data = await fetchAPI(`${API}/summary`);

        renderSummary(data);
    }

    async function loadContracts() {
        const params = new URLSearchParams({
            type: state.type,
            sort: $("filterContractSort")?.value || "newest"
        });

        const status = $("filterContractStatus")?.value || "";
        const keyword = $("searchContract")?.value.trim() || "";

        if (status) params.set("status", status);
        if (keyword) params.set("keyword", keyword);

        state.contracts = await fetchAPI(`${API}?${params}`);

        state.currentPage = 1;

        renderContracts();
    }

    async function loadOptions() {
        const data = await fetchAPI(`${API}/options`);

        state.residents = data.residents || [];
        state.companies = data.companies || [];
        state.spaces = data.spaces || [];

        renderCustomerOptions();
        renderSpaceOptions();
    }

    // =====================================================
    // 4. SUMMARY
    // =====================================================

    function renderSummary(data) {
        const total = Number(data.TongHopDong) || 0;
        const active = Number(data.HopDongHieuLuc) || 0;
        const expiring = Number(data.HopDongSapHetHan) || 0;
        const expired = Number(data.HopDongHetHan) || 0;

        const apartmentTotal = Number(data.HopDongCanHo) || 0;
        const officeTotal = Number(data.HopDongVanPhong) || 0;

        const apartmentActive = Number(data.CanHoHieuLuc) || 0;
        const officeActive = Number(data.VanPhongHieuLuc) || 0;

        // Thống kê tổng quan
        setText("totalContracts", total);
        setText("activeContracts", active);
        setText("expiringContracts", expiring);
        setText("expiringCount", expiring);
        setText("expiredContracts", expired);

        // Thống kê theo loại mặt bằng
        setText("apartmentContractCount", apartmentTotal);
        setText("officeContractCount", officeTotal);

        setText("apartmentActiveCount", apartmentActive);
        setText("officeActiveCount", officeActive);

        // API hiện tại chưa trả về các số liệu này
        setText("apartmentExpiringCount", 0);
        setText("officeExpiringCount", 0);
        setText("apartmentExpiredCount", 0);
        setText("officeExpiredCount", 0);

        // Tỷ lệ thống kê
        const activeRate = total ? active / total * 100 : 0;
        const expiringRate = total ? expiring / total * 100 : 0;
        const expiredRate = total ? expired / total * 100 : 0;

        setText("activePercent", `${activeRate.toFixed(1)}%`);
        setText("expiringPercent", `${expiringRate.toFixed(1)}%`);
        setText("expiredPercent", `${expiredRate.toFixed(1)}%`);

        setWidth("activeProgress", activeRate);
        setWidth("expiringProgress", expiringRate);
        setWidth("expiredProgress", expiredRate);

        // Thanh tiến trình căn hộ
        setWidth(
            "apartmentActiveProgress",
            apartmentTotal
                ? apartmentActive / apartmentTotal * 100
                : 0
        );

        // Thanh tiến trình văn phòng
        setWidth(
            "officeActiveProgress",
            officeTotal
                ? officeActive / officeTotal * 100
                : 0
        );

        // Lưu danh sách sắp hết hạn vào state
        state.expiringContracts = Array.isArray(data.expiringList)
            ? data.expiringList
            : [];

        // Khi tải dữ liệu mới, quay về trang đầu
        state.expiringPage = 1;

        renderExpiringList();
    }

    // =====================================================
    // 5. EXPIRING CONTRACTS
    // =====================================================

    function renderExpiringList() {
        const container = $("expiringContractList");
        const pagination = $("expiringContractPagination");

        if (!container) return;

        const contracts = state.expiringContracts;

        const total = contracts.length;

        const totalPages = Math.ceil(
            total / state.expiringPageSize
        );

        // Kiểm tra trang hiện tại
        if (totalPages > 0 && state.expiringPage > totalPages) {
            state.expiringPage = totalPages;
        }

        if (totalPages === 0) {
            state.expiringPage = 1;
        }

        // Số lượng hợp đồng
        setText("expiringListCount", `${total} hợp đồng`);

        // Không có dữ liệu
        if (total === 0) {
            container.innerHTML = `
                <div class="px-5 py-8 text-center text-sm text-slate-400">
                    Không có hợp đồng sắp hết hạn
                </div>
            `;

            if (pagination) {
                pagination.innerHTML = "";
            }

            return;
        }

        // Tính dữ liệu của trang hiện tại
        const start = (state.expiringPage - 1) *
            state.expiringPageSize;

        const items = contracts.slice(
            start,
            start + state.expiringPageSize
        );

        // Hiển thị danh sách
        container.innerHTML = items.map(contract => {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const endDate = new Date(contract.NgayKetThuc);
            endDate.setHours(0, 0, 0, 0);

            const days = Math.max(
                0,
                Math.ceil(
                    (endDate - today) / (1000 * 60 * 60 * 24)
                )
            );

            return `
                <div class="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">

                    <div class="min-w-0">
                        <p class="font-semibold text-sm text-slate-800">
                            ${escapeHTML(getContractCode(contract.MaHopDong))}
                            - ${escapeHTML(contract.TenNguoiThue)}
                        </p>

                        <p class="text-xs text-slate-500 mt-1">
                            ${escapeHTML(contract.MaSo)} ·
                            ${getTypeLabel(contract.LoaiMatBang)}
                        </p>
                    </div>

                    <div class="text-right">
                        <p class="text-sm font-semibold text-amber-600">
                            Còn ${days} ngày
                        </p>

                        <p class="text-xs text-slate-400 mt-1">
                            Hết hạn: ${formatDate(contract.NgayKetThuc)}
                        </p>
                    </div>

                </div>
            `;
        }).join("");

        // Hiển thị phân trang
        renderExpiringPagination(total, totalPages);
    }

    // =====================================================
    // 6. EXPIRING PAGINATION
    // =====================================================

    function renderExpiringPagination(total, totalPages) {
        const pagination = $("expiringContractPagination");

        if (!pagination) return;

        if (totalPages <= 1) {
            pagination.innerHTML = "";
            return;
        }

        const current = state.expiringPage;

        const start = (current - 1) *
            state.expiringPageSize + 1;

        const end = Math.min(
            current * state.expiringPageSize,
            total
        );

        pagination.innerHTML = `
            <div class="flex items-center justify-between gap-3 px-5 py-3">

                <span class="text-xs text-slate-500">
                    Hiển thị ${start}-${end} trên ${total} hợp đồng
                </span>

                <div class="flex items-center gap-2">

                    <button
                        type="button"
                        data-expiring-page="${current - 1}"
                        ${current <= 1 ? "disabled" : ""}
                        class="px-3 py-1.5 rounded-lg border text-xs
                        disabled:opacity-40 disabled:cursor-not-allowed">
                        ‹
                    </button>

                    <span class="text-xs text-slate-600">
                        ${current}/${totalPages}
                    </span>

                    <button
                        type="button"
                        data-expiring-page="${current + 1}"
                        ${current >= totalPages ? "disabled" : ""}
                        class="px-3 py-1.5 rounded-lg border text-xs
                        disabled:opacity-40 disabled:cursor-not-allowed">
                        ›
                    </button>

                </div>
            </div>
        `;
    }

    // =====================================================
    // 7. CONTRACT TABLE
    // =====================================================

    function renderContracts() {
        const tbody = $("contractTableBody");

        if (!tbody) return;

        const total = state.contracts.length;

        const totalPages = Math.ceil(
            total / state.pageSize
        );

        if (totalPages > 0 && state.currentPage > totalPages) {
            state.currentPage = totalPages;
        }

        const start = (state.currentPage - 1) *
            state.pageSize;

        const items = state.contracts.slice(
            start,
            start + state.pageSize
        );

        if (!items.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="9" class="px-5 py-12 text-center text-slate-400">
                        Không tìm thấy hợp đồng phù hợp
                    </td>
                </tr>
            `;
        } else {
            tbody.innerHTML = items.map(contract => {
                const status = getStatus(contract);

                return `
                    <tr class="border-b border-slate-100 hover:bg-slate-50">

                        <td class="px-5 py-4 font-semibold text-blue-600">
                            ${escapeHTML(getContractCode(contract.MaHopDong))}
                        </td>

                        <td class="px-5 py-4 text-slate-700">
                            ${escapeHTML(contract.TenNguoiThue || "--")}
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${escapeHTML(contract.MaSo || "--")}
                            <span class="text-xs text-slate-400">
                                · Tầng ${escapeHTML(contract.SoTang ?? "--")}
                            </span>
                        </td>

                        <td class="px-5 py-4 text-slate-600">
                            ${getTypeLabel(contract.LoaiMatBang)}
                        </td>

                        <td class="px-5 py-4 text-slate-500">
                            ${formatDate(contract.NgayBatDau)}
                        </td>

                        <td class="px-5 py-4 text-slate-500">
                            ${formatDate(contract.NgayKetThuc)}
                        </td>

                        <td class="px-5 py-4 font-semibold text-slate-800">
                            ${formatMoney(contract.GiaThue)}
                        </td>

                        <td class="px-5 py-4">
                            <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium ${getStatusClass(status)}">
                                ${getStatusLabel(status)}
                            </span>
                        </td>

                        <td class="px-5 py-4 text-right">
                            <div class="flex justify-end gap-1">

                                <button
                                    type="button"
                                    data-edit="${contract.MaHopDong}"
                                    class="p-2 rounded-lg text-blue-600 hover:bg-blue-50"
                                    title="Chỉnh sửa">
                                    <i data-lucide="pencil" class="w-4 h-4"></i>
                                </button>

                                <button
                                    type="button"
                                    data-delete="${contract.MaHopDong}"
                                    class="p-2 rounded-lg text-red-500 hover:bg-red-50"
                                    title="Hủy hợp đồng">
                                    <i data-lucide="ban" class="w-4 h-4"></i>
                                </button>

                            </div>
                        </td>

                    </tr>
                `;
            }).join("");
        }

        renderPagination(total, totalPages);

        if (window.lucide) {
            lucide.createIcons();
        }
    }

    // =====================================================
    // 8. CONTRACT TABLE PAGINATION
    // =====================================================

    function renderPagination(total, totalPages) {
        const info = $("contractPaginationInfo");
        const pagination = $("contractPagination");

        if (!info || !pagination) return;

        const start = total
            ? (state.currentPage - 1) * state.pageSize + 1
            : 0;

        const end = Math.min(
            state.currentPage * state.pageSize,
            total
        );

        info.textContent =
            `Hiển thị ${start}-${end} trên ${total} hợp đồng`;

        let html = `
            <button
                type="button"
                data-page="${state.currentPage - 1}"
                ${state.currentPage <= 1 ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40">
                ‹
            </button>
        `;

        for (let i = 1; i <= totalPages; i++) {
            html += `
                <button
                    type="button"
                    data-page="${i}"
                    class="min-w-9 px-3 py-2 rounded-lg text-xs
                    ${i === state.currentPage
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 hover:bg-slate-50"}">
                    ${i}
                </button>
            `;
        }

        html += `
            <button
                type="button"
                data-page="${state.currentPage + 1}"
                ${state.currentPage >= totalPages ? "disabled" : ""}
                class="px-3 py-2 rounded-lg border text-xs disabled:opacity-40">
                ›
            </button>
        `;

        pagination.innerHTML = html;
    }

    // =====================================================
    // 9. FORM OPTIONS
    // =====================================================

    function renderCustomerOptions(selectedId = "") {
        const select = $("contractCustomer");

        if (!select) return;

        const type = $("contractType")?.value;

        let options = `
            <option value="">Chọn đối tượng thuê</option>
        `;

        if (type === "CANHO") {
            options += state.residents.map(item => `
                <option
                    value="${item.MaCuDan}"
                    ${String(selectedId) === String(item.MaCuDan) ? "selected" : ""}>
                    ${escapeHTML(item.HoTen)}
                </option>
            `).join("");
        }

        if (type === "VANPHONG") {
            options += state.companies.map(item => `
                <option
                    value="${item.MaCongTy}"
                    ${String(selectedId) === String(item.MaCongTy) ? "selected" : ""}>
                    ${escapeHTML(item.TenCongTy)}
                </option>
            `).join("");
        }

        select.innerHTML = options;
    }

    function renderSpaceOptions(selectedId = "") {
        const select = $("contractSpace");

        if (!select) return;

        const type = $("contractType")?.value;

        const dbType = type === "CANHO"
            ? "CAN_HO"
            : type === "VANPHONG"
                ? "VAN_PHONG"
                : "";

        let options = `
            <option value="">Chọn mặt bằng</option>
        `;

        const spaces = state.spaces.filter(space =>
            !dbType || space.LoaiMatBang === dbType
        );

        options += spaces.map(space => `
            <option
                value="${space.MaMatBang}"
                data-rent="${Number(space.GiaThue) || 0}"
                ${String(selectedId) === String(space.MaMatBang) ? "selected" : ""}>
                ${escapeHTML(space.MaSo)}
                - Tầng ${escapeHTML(space.SoTang)}
                (${space.LoaiMatBang === "CAN_HO" ? "Căn hộ" : "Văn phòng"})
                ${space.TrangThai === "DANG_THUE" ? "- Đang thuê" : ""}
            </option>
        `).join("");

        select.innerHTML = options;
    }

    // =====================================================
    // 10. MODAL
    // =====================================================

    function openModal(contract = null) {
        const modal = $("contractModal");
        const form = $("contractForm");

        if (!modal || !form) return;

        form.reset();

        state.editingId = contract?.MaHopDong ?? null;

        setText(
            "contractModalTitle",
            contract ? "Cập nhật hợp đồng" : "Tạo hợp đồng"
        );

        $("contractId").value = contract?.MaHopDong ?? "";

        $("contractCode").value = contract
            ? getContractCode(contract.MaHopDong)
            : "Tự động tạo khi lưu";

        $("contractCode").readOnly = true;

        $("contractType").value = contract
            ? contract.LoaiMatBang === "CAN_HO"
                ? "CANHO"
                : "VANPHONG"
            : "";

        renderCustomerOptions(
            contract?.MaCuDan ?? contract?.MaCongTy ?? ""
        );

        renderSpaceOptions(contract?.MaMatBang ?? "");

        $("contractCustomer").value =
            contract?.MaCuDan ?? contract?.MaCongTy ?? "";

        $("contractSpace").value =
            contract?.MaMatBang ?? "";

        $("contractRent").value =
            contract?.GiaThue ?? "";

        $("contractDeposit").value =
            contract?.TienCoc ?? "";

        $("contractStartDate").value =
            dateInput(contract?.NgayBatDau);

        $("contractEndDate").value =
            dateInput(contract?.NgayKetThuc);

        $("contractStatus").value = contract
            ? contract.TrangThai === "CHO_HIEU_LUC"
                ? "PENDING"
                : contract.TrangThai === "HET_HAN"
                    ? "EXPIRED"
                    : "ACTIVE"
            : "ACTIVE";

        $("contractNote").value =
            contract?.GhiChu ?? "";

        modal.classList.remove("hidden");
        modal.classList.add("flex");
    }

    function closeModal() {
        const modal = $("contractModal");

        modal?.classList.add("hidden");
        modal?.classList.remove("flex");

        state.editingId = null;
    }

    // =====================================================
    // 11. SAVE CONTRACT
    // =====================================================

    async function saveContract(event) {
        event.preventDefault();

        const type = $("contractType").value;
        const customerId = Number($("contractCustomer").value);
        const spaceId = Number($("contractSpace").value);

        if (!type || !customerId || !spaceId) {
            showToast(
                "Vui lòng chọn loại hợp đồng, đối tượng thuê và mặt bằng."
            );
            return;
        }

        const data = {
            MaMatBang: spaceId,

            MaCuDan: type === "CANHO" ? customerId : null,
            MaCongTy: type === "VANPHONG" ? customerId : null,

            NgayKy: dateInput(new Date()),
            NgayBatDau: $("contractStartDate").value,
            NgayKetThuc: $("contractEndDate").value,

            GiaThue: Number($("contractRent").value),
            TienCoc: Number($("contractDeposit").value || 0),

            TrangThai: $("contractStatus").value,
            GhiChu: $("contractNote").value.trim()
        };

        if (!data.NgayBatDau || !data.NgayKetThuc || !data.GiaThue) {
            showToast(
                "Vui lòng nhập đầy đủ ngày thuê và giá thuê."
            );
            return;
        }

        if (data.GiaThue < 0 || data.TienCoc < 0) {
            showToast(
                "Giá thuê và tiền cọc không được âm."
            );
            return;
        }

        if (data.NgayKetThuc <= data.NgayBatDau) {
            showToast(
                "Ngày kết thúc phải sau ngày bắt đầu."
            );
            return;
        }

        try {
            const editing = Boolean(state.editingId);

            await fetchAPI(
                editing
                    ? `${API}/${state.editingId}`
                    : API,
                {
                    method: editing ? "PUT" : "POST",
                    body: JSON.stringify(data)
                }
            );

            closeModal();

            await loadAll();

            showToast(
                editing
                    ? "Cập nhật hợp đồng thành công."
                    : "Tạo hợp đồng thành công."
            );

        } catch (error) {
            console.error(error);
            showToast(error.message);
        }
    }

    // =====================================================
    // 12. EDIT CONTRACT
    // =====================================================

    async function editContract(id) {
        try {
            const contract = await fetchAPI(`${API}/${id}`);

            openModal(contract);

        } catch (error) {
            showToast(error.message);
        }
    }

    // =====================================================
    // 13. CANCEL CONTRACT
    // =====================================================

    async function deleteContract(id) {
        const confirmed = confirm(
            "Bạn có chắc chắn muốn hủy hợp đồng này không?"
        );

        if (!confirmed) return;

        try {
            await fetchAPI(`${API}/${id}`, {
                method: "DELETE"
            });

            await loadAll();

            showToast("Đã hủy hợp đồng.");

        } catch (error) {
            showToast(error.message);
        }
    }

    // =====================================================
    // 14. EVENTS
    // =====================================================

    function bindEvents() {

        // Thêm hợp đồng
        $("addContractBtn")?.addEventListener("click", () => {
            openModal();
        });

        // Đóng modal
        $("closeContractModal")?.addEventListener("click", closeModal);
        $("cancelContractBtn")?.addEventListener("click", closeModal);

        // Submit form
        $("contractForm")?.addEventListener("submit", saveContract);

        // Thay đổi loại hợp đồng
        $("contractType")?.addEventListener("change", () => {
            renderCustomerOptions();
            renderSpaceOptions();
        });

        // Tự động điền giá thuê
        $("contractSpace")?.addEventListener("change", event => {
            const option = event.target.selectedOptions[0];

            if (option?.dataset.rent) {
                $("contractRent").value = option.dataset.rent;
            }
        });

        // Sự kiện bảng hợp đồng
        $("contractTableBody")?.addEventListener("click", event => {
            const editButton = event.target.closest("[data-edit]");
            const deleteButton = event.target.closest("[data-delete]");

            if (editButton) {
                editContract(Number(editButton.dataset.edit));
            }

            if (deleteButton) {
                deleteContract(Number(deleteButton.dataset.delete));
            }
        });

        // Phân trang bảng hợp đồng chính
        $("contractPagination")?.addEventListener("click", event => {
            const button = event.target.closest("[data-page]");

            if (!button || button.disabled) return;

            const page = Number(button.dataset.page);

            const totalPages = Math.ceil(
                state.contracts.length / state.pageSize
            );

            if (page < 1 || page > totalPages) return;

            state.currentPage = page;

            renderContracts();
        });

        // Phân trang hợp đồng sắp hết hạn
        $("expiringContractPagination")?.addEventListener("click", event => {
            const button = event.target.closest("[data-expiring-page]");

            if (!button || button.disabled) return;

            const page = Number(button.dataset.expiringPage);

            const totalPages = Math.ceil(
                state.expiringContracts.length / state.expiringPageSize
            );

            if (page < 1 || page > totalPages) return;

            state.expiringPage = page;

            renderExpiringList();
        });

        // Tìm kiếm
        $("searchContract")?.addEventListener("input", () => {
            loadContracts().catch(error => showToast(error.message));
        });

        // Lọc trạng thái
        $("filterContractStatus")?.addEventListener("change", () => {
            loadContracts().catch(error => showToast(error.message));
        });

        // Sắp xếp
        $("filterContractSort")?.addEventListener("change", () => {
            loadContracts().catch(error => showToast(error.message));
        });

        // Lọc loại mặt bằng
        document.querySelectorAll("[data-contract-type]").forEach(button => {
            button.addEventListener("click", () => {
                state.type = button.dataset.contractType;

                document.querySelectorAll("[data-contract-type]").forEach(item => {
                    item.classList.remove("active");
                });

                button.classList.add("active");

                loadContracts().catch(error => showToast(error.message));
            });
        });

        // Xem hợp đồng căn hộ
        $("viewApartmentContracts")?.addEventListener("click", () => {
            selectContractType("CANHO");
        });

        // Xem hợp đồng văn phòng
        $("viewOfficeContracts")?.addEventListener("click", () => {
            selectContractType("VANPHONG");
        });

        // Làm mới
        $("refreshContractsBtn")?.addEventListener("click", async () => {
            try {
                await Promise.all([
                    loadSummary(),
                    loadContracts(),
                    loadOptions()
                ]);

                showToast("Đã làm mới danh sách hợp đồng.");

            } catch (error) {
                showToast(error.message);
            }
        });

        // Click ra ngoài modal để đóng
        $("contractModal")?.addEventListener("click", event => {
            if (event.target === $("contractModal")) {
                closeModal();
            }
        });
    }

    // =====================================================
    // 15. SELECT CONTRACT TYPE
    // =====================================================

    function selectContractType(type) {
        state.type = type;

        document.querySelectorAll("[data-contract-type]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.contractType === type
            );
        });

        loadContracts().then(() => {
            $("contractListSection")?.scrollIntoView({
                behavior: "smooth"
            });
        }).catch(error => showToast(error.message));
    }

    // =====================================================
    // 16. INIT
    // =====================================================

    async function init() {
        bindEvents();

        await loadAll();
    }

    return {
        init,
        loadAll,
        loadContracts
    };

})();
