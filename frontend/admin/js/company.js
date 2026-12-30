(() => {
    "use strict";

    document.addEventListener("DOMContentLoaded", () => {
        // =====================================================
        // QLTN - COMPANY MANAGEMENT
        // Luồng tạo doanh nghiệp -> chọn mặt bằng trống -> tạo hợp đồng.
        // API sử dụng apiRequest() đã được nạp từ /shared/api.js.
        // =====================================================

        const API = {
    companies: "/api/admin/companies",
    company: id => `/api/admin/companies/${encodeURIComponent(id)}`,
    contracts: "/api/admin/contracts",
    contractOptions: "/api/admin/companies/available-floors",
    createCompanyWithContract: "/api/admin/companies/with-contract"
};

        const $ = (selector, root = document) => root.querySelector(selector);
        const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

        const state = {
            isCreatingCompanyContract: false,
            pendingCompanyDraft: null,
            companies: [],
            contracts: [],
            availableFloors: [],
            status: "all",
            search: "",
            floor: "all",
            selectedId: null,
            profileTab: "overview",
            editingCompanyId: null,
            pendingCompany: null,
            pendingDeleteId: null,
            isSavingCompany: false,
            isSavingContract: false,
            isLoadingFloors: false
        };

        const statusMeta = {
            active: { label: "Đang thuê", className: "status-active" },
            expiring: { label: "Sắp hết hạn", className: "status-expiring" },
            ended: { label: "Đã ngừng", className: "status-ended" },
            pending: { label: "Chưa ký hợp đồng", className: "status-pending" }
        };

        const ACTIVE_CONTRACT_STATUSES = new Set([
            "HIEU_LUC", "DANG_HIEU_LUC", "DA_KY", "ACTIVE", "EFFECTIVE"
        ]);
        const ENDED_CONTRACT_STATUSES = new Set([
            "DA_KET_THUC", "HET_HAN", "DA_THANH_LY", "THANH_LY", "HUY", "CANCELLED", "ENDED", "EXPIRED"
        ]);
        const AVAILABLE_FLOOR_STATUSES = new Set([
            "TRONG", "AVAILABLE", "EMPTY", "VACANT", "CON_TRONG"
        ]);
        const UNAVAILABLE_FLOOR_STATUSES = new Set([
            "DANG_THUE", "BAO_TRI", "OCCUPIED", "MAINTENANCE", "UNAVAILABLE"
        ]);

        let toastTimer = null;
        let floorRequestVersion = 0;

        // -----------------------------------------------------
        // COMMON HELPERS
        // -----------------------------------------------------

        function firstValue(object, keys, fallback = null) {
            for (const key of keys) {
                const value = object?.[key];
                if (value !== undefined && value !== null && value !== "") {
                    return value;
                }
            }
            return fallback;
        }

        function unwrapObject(response) {
            let value = response;
            for (let i = 0; i < 3; i++) {
                if (!value || typeof value !== "object" || Array.isArray(value)) break;
                if (value.data && typeof value.data === "object" && !Array.isArray(value.data)) {
                    value = value.data;
                    continue;
                }
                if (value.Data && typeof value.Data === "object" && !Array.isArray(value.Data)) {
                    value = value.Data;
                    continue;
                }
                if (value.result && typeof value.result === "object" && !Array.isArray(value.result)) {
                    value = value.result;
                    continue;
                }
                break;
            }
            return value;
        }

        function extractArray(response, candidateKeys = []) {
            if (Array.isArray(response)) return response;

            const roots = [
                response,
                response?.data,
                response?.Data,
                response?.result,
                response?.data?.data,
                response?.Data?.Data,
                response?.data?.result
            ].filter(Boolean);

            const keys = [
                ...candidateKeys,
                "items", "Items", "rows", "Rows", "list", "List", "data", "Data"
            ];

            for (const root of roots) {
                if (Array.isArray(root)) return root;
                for (const key of keys) {
                    if (Array.isArray(root?.[key])) return root[key];
                }
            }

            return [];
        }

        function normalizeCode(value) {
            return String(value ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
        }

        function localDateInput(value = new Date()) {
            const year = value.getFullYear();
            const month = String(value.getMonth() + 1).padStart(2, "0");
            const day = String(value.getDate()).padStart(2, "0");
            return `${year}-${month}-${day}`;
        }

        function toDateInput(value) {
            if (!value) return "";
            if (value instanceof Date && !Number.isNaN(value.getTime())) {
                return localDateInput(value);
            }
            const text = String(value);
            const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
            if (match) return match[1];
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? "" : localDateInput(date);
        }

        function formatDate(value) {
            const dateValue = toDateInput(value);
            if (!dateValue) return "Chưa cập nhật";
            const date = new Date(`${dateValue}T00:00:00`);
            return Number.isNaN(date.getTime())
                ? "Chưa cập nhật"
                : new Intl.DateTimeFormat("vi-VN").format(date);
        }

        function formatMoney(value) {
            const amount = Number(value);
            if (!Number.isFinite(amount)) return "Chưa cập nhật";
            return new Intl.NumberFormat("vi-VN", {
                style: "currency",
                currency: "VND",
                maximumFractionDigits: 0
            }).format(amount);
        }

        function escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]);
        }

        function safeValue(value) {
            return value !== null && value !== undefined && String(value).trim()
                ? escapeHTML(value)
                : "<span class='opacity-35'>Chưa cập nhật</span>";
        }

        function getInitials(name) {
            const words = String(name || "DN").trim().split(/\s+/).filter(Boolean);
            return words.slice(-2).map(word => word[0]).join("").toUpperCase() || "DN";
        }

        function setModal(modalId, isOpen) {
            const modal = document.getElementById(modalId);
            if (!modal) return;
            modal.classList.toggle("hidden", !isOpen);
            modal.classList.toggle("flex", isOpen);
            document.body.classList.toggle("overflow-hidden", isOpen || isAnyModalOpen());
        }

        function isAnyModalOpen() {
            return ["companyModal", "contractModal", "deleteModal"].some(id => {
                const modal = document.getElementById(id);
                return modal && !modal.classList.contains("hidden");
            });
        }

        function refreshIcons() {
            if (window.lucide?.createIcons) window.lucide.createIcons();
        }

        function showToast(message, type = "success") {
            const toast = $("#toast");
            const icon = toast?.querySelector("i");
            if (!toast) return;

            $("#toastMessage").textContent = message;
            if (icon) {
                icon.setAttribute("data-lucide", type === "error" ? "alert-circle" : "check-circle");
                icon.className = type === "error"
                    ? "w-4 h-4 text-red-500"
                    : "w-4 h-4 text-emerald-500";
            }

            toast.classList.remove("hidden");
            toast.classList.add("flex");
            refreshIcons();
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
                toast.classList.add("hidden");
                toast.classList.remove("flex");
            }, 3000);
        }

        function setButtonLoading(button, loading, loadingText = "Đang xử lý...") {
            if (!button) return;
            if (loading) {
                button.dataset.originalHtml ??= button.innerHTML;
                button.disabled = true;
                button.classList.add("opacity-70", "cursor-not-allowed");
                button.innerHTML = `<i data-lucide="loader-circle" class="w-4 h-4 animate-spin"></i>${escapeHTML(loadingText)}`;
            } else {
                button.disabled = false;
                button.classList.remove("opacity-70", "cursor-not-allowed");
                if (button.dataset.originalHtml) {
                    button.innerHTML = button.dataset.originalHtml;
                    delete button.dataset.originalHtml;
                }
            }
            refreshIcons();
        }

        function assertApiSuccess(response, fallbackMessage) {
            if (response?.success === false || response?.Success === false) {
                throw new Error(
                    response.message || response.Message || fallbackMessage
                );
            }
            return response;
        }

        function getApiRequest() {
            // Hỗ trợ cả apiRequest được khai báo trên window và function/const ở global scope.
            const request = typeof window.apiRequest === "function"
                ? window.apiRequest
                : (typeof apiRequest === "function" ? apiRequest : null);

            if (!request) {
                throw new Error("Không tìm thấy apiRequest(). Hãy kiểm tra /shared/api.js được nạp trước company.js.");
            }
            return request;
        }

        async function apiGet(url) {
            const response = await getApiRequest()(url);
            return assertApiSuccess(response, "Không thể tải dữ liệu từ máy chủ.");
        }

        async function apiSend(url, method, payload) {
            const response = await getApiRequest()(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: payload === undefined ? undefined : JSON.stringify(payload)
            });
            return assertApiSuccess(response, "Máy chủ không thể hoàn tất thao tác.");
        }

        // -----------------------------------------------------
        // NORMALIZE API DATA
        // -----------------------------------------------------

        function getCompanyId(raw) {
            return firstValue(raw, ["MaCongTy", "maCongTy", "companyId", "CompanyId", "id", "Id"]);
        }

        function getContractCompanyId(raw) {
            return firstValue(raw, ["MaCongTy", "maCongTy", "companyId", "CompanyId"]);
        }

        function getContractFloorId(raw) {
            return firstValue(raw, ["MaMatBang", "maMatBang", "floorId", "FloorId"]);
        }

        function getContractStatus(raw) {
            return normalizeCode(firstValue(raw, ["TrangThai", "trangThai", "status", "Status"], ""));
        }

        function contractIsCurrent(contract) {
            const status = getContractStatus(contract);
            const endDate = toDateInput(firstValue(contract, ["NgayKetThuc", "ngayKetThuc", "endDate", "EndDate"]));
            const startDate = toDateInput(firstValue(contract, ["NgayBatDau", "ngayBatDau", "startDate", "StartDate"]));
            const today = localDateInput();

            if (ENDED_CONTRACT_STATUSES.has(status)) return false;
            if (endDate && endDate < today) return false;
            if (startDate && startDate > today) return false;
            return ACTIVE_CONTRACT_STATUSES.has(status) || (!status && Boolean(endDate));
        }

        function chooseCompanyContract(rawCompany, contracts) {
            const companyId = String(getCompanyId(rawCompany) ?? "");
            const embedded = firstValue(rawCompany, ["HopDong", "hopDong", "contract", "Contract"], null);
            if (embedded && typeof embedded === "object") return embedded;

            const related = contracts.filter(contract =>
                String(getContractCompanyId(contract) ?? "") === companyId
            );
            if (!related.length) return null;

            const current = related.filter(contractIsCurrent)
                .sort((a, b) => {
                    const dateA = toDateInput(firstValue(a, ["NgayBatDau", "ngayBatDau", "startDate"])) || "";
                    const dateB = toDateInput(firstValue(b, ["NgayBatDau", "ngayBatDau", "startDate"])) || "";
                    return dateB.localeCompare(dateA);
                });
            if (current.length) return current[0];

            return related.sort((a, b) => {
                const dateA = toDateInput(firstValue(a, ["NgayKetThuc", "ngayKetThuc", "endDate"])) || "";
                const dateB = toDateInput(firstValue(b, ["NgayKetThuc", "ngayKetThuc", "endDate"])) || "";
                return dateB.localeCompare(dateA);
            })[0];
        }

        function deriveCompanyStatus(contract) {
            if (!contract) return "pending";
            const status = getContractStatus(contract);
            const endDate = toDateInput(firstValue(contract, ["NgayKetThuc", "ngayKetThuc", "endDate", "EndDate"]));
            const startDate = toDateInput(firstValue(contract, ["NgayBatDau", "ngayBatDau", "startDate", "StartDate"]));
            const today = localDateInput();

            if (ENDED_CONTRACT_STATUSES.has(status) || (endDate && endDate < today)) return "ended";
            if (startDate && startDate > today) return "pending";
            if (status && !ACTIVE_CONTRACT_STATUSES.has(status)) return "pending";

            if (endDate) {
                const daysLeft = Math.ceil((new Date(`${endDate}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000);
                if (daysLeft <= 30) return "expiring";
            }
            return "active";
        }

        function normalizeCompany(raw, allContracts) {
            const companyId = getCompanyId(raw);
            const contract = chooseCompanyContract(raw, allContracts);
            const embeddedFloor = firstValue(raw, ["MatBang", "matBang", "floor", "Floor"], null);
            const floorCode = firstValue(contract, [
                "TenMatBang", "tenMatBang", "MaSoMatBang", "maSoMatBang", "MaMatBangText", "maMatBangText"
            ], firstValue(embeddedFloor, ["Ten", "ten", "MaSoMatBang", "MaMatBang", "maMatBang"], embeddedFloor));

            return {
                id: companyId,
                code: firstValue(raw, ["MaDoanhNghiep", "maDoanhNghiep", "MaSoCongTy", "maSoCongTy", "MaCongTy", "maCongTy"], companyId ? `DN${String(companyId).padStart(3, "0")}` : ""),
                name: firstValue(raw, ["TenCongTy", "tenCongTy", "TenDoanhNghiep", "tenDoanhNghiep", "name", "Name"], "Doanh nghiệp chưa có tên"),
                taxCode: firstValue(raw, ["MaSoThue", "maSoThue", "taxCode", "TaxCode"], ""),
                representative: firstValue(raw, ["NguoiDaiDien", "nguoiDaiDien", "TenNguoiDaiDien", "tenNguoiDaiDien", "representative"], ""),
                phone: firstValue(raw, ["SoDienThoai", "soDienThoai", "SDT", "phone", "Phone"], ""),
                email: firstValue(raw, ["Email", "email"], ""),
                address: firstValue(raw, ["DiaChi", "diaChi", "address", "Address"], ""),
                contractId: firstValue(contract, ["MaHopDong", "maHopDong", "contractId", "ContractId"], null),
                floorId: getContractFloorId(contract) ?? firstValue(embeddedFloor, ["MaMatBang", "maMatBang", "id"], null),
                floor: floorCode ?? (contract ? getContractFloorId(contract) : ""),
                startDate: firstValue(contract, ["NgayBatDau", "ngayBatDau", "startDate", "StartDate"], ""),
                endDate: firstValue(contract, ["NgayKetThuc", "ngayKetThuc", "endDate", "EndDate"], ""),
                contractStatus: getContractStatus(contract),
                status: deriveCompanyStatus(contract),
                raw,
                contractRaw: contract
            };
        }

        function normalizeFloor(raw, explicitlyAvailable = false) {
            const id = firstValue(raw, ["MaMatBang", "maMatBang", "floorId", "FloorId", "id", "Id"]);
            const status = normalizeCode(firstValue(raw, ["TrangThai", "trangThai", "status", "Status"], ""));
            if (id === null || id === undefined || id === "") return null;
            if (UNAVAILABLE_FLOOR_STATUSES.has(status)) return null;
            if (status && !AVAILABLE_FLOOR_STATUSES.has(status) && !explicitlyAvailable) return null;

            const code = firstValue(raw, [
                "MaSoMatBang", "maSoMatBang", "TenMatBang", "tenMatBang", "MaCanHo", "maCanHo", "Ten", "ten", "Code", "code"
            ], id);
            const area = firstValue(raw, ["DienTich", "dienTich", "Area", "area"], null);
            const type = firstValue(raw, ["LoaiMatBang", "loaiMatBang", "Loai", "loai", "Type", "type"], "");
            const rent = firstValue(raw, ["GiaThue", "giaThue", "DonGiaThue", "donGiaThue", "DonGia", "donGia", "Rent", "rent"], null);
            const floorNumber = firstValue(raw, ["SoTang", "soTang", "Tang", "tang", "Floor", "floor"], "");

            return { id, code: String(code), area, type, rent, floorNumber, status: status || "TRONG", raw };
        }

        // -----------------------------------------------------
        // LOAD COMPANIES + CONTRACTS
        // -----------------------------------------------------

        async function loadCompanyData(preferredSelectedId = state.selectedId) {
            const list = $("#companyList");
            if (list) {
                list.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon"><i data-lucide="loader-circle" class="w-5 h-5 animate-spin"></i></div>
                        <p class="text-sm font-semibold">Đang tải danh sách doanh nghiệp</p>
                        <p class="text-[10px] mt-1">Đang đồng bộ dữ liệu từ máy chủ...</p>
                    </div>`;
                refreshIcons();
            }

            const [companyResult, contractResult] = await Promise.allSettled([
                apiGet(API.companies),
                apiGet(API.contracts)
            ]);

            if (companyResult.status === "rejected") {
                console.error("[COMPANY] Không thể tải doanh nghiệp:", companyResult.reason);
                if (list) {
                    list.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-state-icon"><i data-lucide="cloud-off" class="w-5 h-5"></i></div>
                            <p class="text-sm font-semibold">Không tải được dữ liệu doanh nghiệp</p>
                            <p class="text-[10px] mt-1">${escapeHTML(companyResult.reason?.message || "Vui lòng kiểm tra API.")}</p>
                            <button id="retryCompanyLoad" class="company-action secondary mt-4" type="button">Thử tải lại</button>
                        </div>`;
                    $("#retryCompanyLoad")?.addEventListener("click", () => loadCompanyData());
                    refreshIcons();
                }
                return false;
            }

            const rawCompanies = extractArray(companyResult.value, ["companies", "Companies", "congTy", "CongTy"]);
            state.contracts = contractResult.status === "fulfilled"
                ? extractArray(contractResult.value, ["contracts", "Contracts", "hopDongs", "HopDongs"])
                : [];

            if (contractResult.status === "rejected") {
                console.warn("[COMPANY] Không lấy được danh sách hợp đồng, tạm dùng thông tin hợp đồng lồng trong API doanh nghiệp.", contractResult.reason);
            }

            state.companies = rawCompanies
                .map(item => normalizeCompany(item, state.contracts))
                .filter(item => item.id !== null && item.id !== undefined);

            if (preferredSelectedId != null && state.companies.some(item => String(item.id) === String(preferredSelectedId))) {
                state.selectedId = preferredSelectedId;
            } else if (!state.companies.some(item => String(item.id) === String(state.selectedId))) {
                state.selectedId = state.companies[0]?.id ?? null;
            }

            renderCompanyList();
            return true;
        }

        // -----------------------------------------------------
        // DIRECTORY + PROFILE RENDERING
        // -----------------------------------------------------

        function getStatus(company) {
            return statusMeta[company.status] || statusMeta.pending;
        }

        function getFilteredCompanies() {
            const query = state.search.trim().toLocaleLowerCase("vi-VN");
            return state.companies.filter(company => {
                const matchesStatus = state.status === "all" || company.status === state.status;
                const matchesFloor = state.floor === "all" || String(company.floor || "") === state.floor;
                const haystack = [
                    company.name, company.code, company.taxCode,
                    company.representative, company.phone, company.email, company.floor
                ].join(" ").toLocaleLowerCase("vi-VN");
                return matchesStatus && matchesFloor && (!query || haystack.includes(query));
            });
        }

        function updateFloorFilter() {
            const select = $("#floorFilter");
            if (!select) return;
            const current = state.floor;
            const uniqueFloors = [...new Set(state.companies.map(company => String(company.floor || "").trim()).filter(Boolean))].sort();
            select.innerHTML = `<option value="all">Tất cả mặt bằng</option>` + uniqueFloors.map(floor =>
                `<option value="${escapeHTML(floor)}">Mặt bằng ${escapeHTML(floor)}</option>`
            ).join("");
            select.value = uniqueFloors.includes(current) ? current : "all";
            state.floor = select.value;
        }

        function updateStatusCounts() {
            const counts = {
                all: state.companies.length,
                active: state.companies.filter(item => item.status === "active").length,
                expiring: state.companies.filter(item => item.status === "expiring").length,
                ended: state.companies.filter(item => item.status === "ended").length,
                pending: state.companies.filter(item => item.status === "pending").length
            };

            const countElements = {
                all: "#countAll",
                active: "#countActive",
                expiring: "#countExpiring",
                ended: "#countEnded",
                pending: "#countPending"
            };
            Object.entries(countElements).forEach(([key, selector]) => {
                const element = $(selector);
                if (element) element.textContent = counts[key];
            });

            $$(".status-filter").forEach(button => {
                button.classList.toggle("active", button.dataset.status === state.status);
            });
        }

        function renderCompanyList() {
            updateFloorFilter();
            const filtered = getFilteredCompanies();
            const list = $("#companyList");
            if (!list) return;

            $("#directoryCount").textContent = `${filtered.length} kết quả`;
            $("#listRange").textContent = `${filtered.length} / ${state.companies.length} doanh nghiệp`;
            $("#companySummary").textContent = `Đang hiển thị ${filtered.length} doanh nghiệp`;

            if (!filtered.some(item => String(item.id) === String(state.selectedId))) {
                state.selectedId = filtered[0]?.id ?? null;
                state.profileTab = "overview";
            }

            if (!filtered.length) {
                list.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon"><i data-lucide="search-x" class="w-5 h-5"></i></div>
                        <p class="text-sm font-semibold">Không tìm thấy doanh nghiệp</p>
                        <p class="text-[10px] mt-1">Thử thay đổi từ khóa hoặc bộ lọc đang chọn.</p>
                    </div>`;
            } else {
                list.innerHTML = filtered.map(company => {
                    const status = getStatus(company);
                    const selected = String(company.id) === String(state.selectedId);
                    const floorLabel = company.floor ? `Mặt bằng ${company.floor}` : "Chưa có mặt bằng";
                    return `
                        <button type="button" class="company-row ${selected ? "selected" : ""}" data-company-id="${escapeHTML(company.id)}" aria-pressed="${selected}">
                            <span class="company-monogram">${escapeHTML(getInitials(company.name))}</span>
                            <span class="min-w-0">
                                <span class="company-row-name block">${escapeHTML(company.name)}</span>
                                <span class="company-row-meta">
                                    <span>${escapeHTML(company.code || `DN${company.id}`)}</span>
                                    <span>·</span>
                                    <span>${escapeHTML(floorLabel)}</span>
                                </span>
                            </span>
                            <span class="company-row-end">
                                <span class="status-pill ${status.className}">${status.label}</span>
                                <i data-lucide="chevron-right" class="company-row-chevron w-4 h-4"></i>
                            </span>
                        </button>`;
                }).join("");
            }

            updateStatusCounts();
            renderProfile();
            refreshIcons();
        }

        function renderProfile() {
            const company = state.companies.find(item => String(item.id) === String(state.selectedId));
            const panel = $("#companyProfile");
            if (!panel) return;

            if (!company) {
                panel.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon"><i data-lucide="building-2" class="w-5 h-5"></i></div>
                        <p class="text-sm font-semibold">Chưa chọn doanh nghiệp</p>
                        <p class="text-[10px] mt-1">Chọn một công ty trong danh sách để xem hồ sơ chi tiết.</p>
                    </div>`;
                refreshIcons();
                return;
            }

            const status = getStatus(company);
            const tabs = [
                { id: "overview", label: "Thông tin chung" },
                { id: "lease", label: "Mặt bằng & hợp đồng" },
                { id: "history", label: "Lịch sử" }
            ];

            const noContract = !company.contractId;
            const leaseAction = noContract
                ? `<button class="company-action secondary mt-4" id="createContractBtn" type="button"><i data-lucide="file-plus-2" class="w-4 h-4"></i> Thiết lập hợp đồng</button>`
                : `<a href="../pages/contract.html" class="inline-flex items-center gap-2 mt-4 text-xs font-semibold" style="color:var(--primary-color)">Mở quản lý hợp đồng <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></a>`;

            let tabContent = "";
            if (state.profileTab === "overview") {
                tabContent = `
                    <section class="profile-section">
                        <h3 class="section-title"><i data-lucide="contact-round" class="w-4 h-4"></i> Thông tin pháp lý</h3>
                        <div class="info-grid">
                            <div class="info-item"><p class="info-label">Tên doanh nghiệp</p><p class="info-value">${safeValue(company.name)}</p></div>
                            <div class="info-item"><p class="info-label">Mã số thuế</p><p class="info-value">${safeValue(company.taxCode)}</p></div>
                            <div class="info-item"><p class="info-label">Người đại diện</p><p class="info-value">${safeValue(company.representative)}</p></div>
                            <div class="info-item"><p class="info-label">Mã doanh nghiệp</p><p class="info-value">${safeValue(company.code || `DN${company.id}`)}</p></div>
                        </div>
                    </section>
                    <section class="profile-section">
                        <h3 class="section-title"><i data-lucide="phone" class="w-4 h-4"></i> Thông tin liên hệ</h3>
                        <div class="info-grid">
                            <div class="info-item"><p class="info-label">Số điện thoại</p><p class="info-value">${safeValue(company.phone)}</p></div>
                            <div class="info-item"><p class="info-label">Email</p><p class="info-value">${safeValue(company.email)}</p></div>
                            <div class="info-item" style="grid-column:1/-1"><p class="info-label">Địa chỉ</p><p class="info-value">${safeValue(company.address)}</p></div>
                        </div>
                    </section>
                    <section class="profile-section">
                        <h3 class="section-title"><i data-lucide="building-2" class="w-4 h-4"></i> Thông tin thuê tại tòa nhà</h3>
                        ${noContract
                            ? `<p class="text-xs opacity-60 leading-relaxed">Doanh nghiệp đã có hồ sơ nhưng chưa được gắn với mặt bằng và hợp đồng thuê.</p>${leaseAction}`
                            : `<div class="lease-overview">
                                <div class="lease-stat"><p class="lease-stat-label">Mặt bằng</p><p class="lease-stat-value">${safeValue(company.floor)}</p></div>
                                <div class="lease-stat"><p class="lease-stat-label">Ngày bắt đầu</p><p class="lease-stat-value">${escapeHTML(formatDate(company.startDate))}</p></div>
                                <div class="lease-stat"><p class="lease-stat-label">Ngày hết hạn</p><p class="lease-stat-value">${escapeHTML(formatDate(company.endDate))}</p></div>
                            </div>`}
                    </section>`;
            } else if (state.profileTab === "lease") {
                tabContent = noContract
                    ? `<div class="profile-empty-tab">
                        <i data-lucide="file-plus-2" class="w-6 h-6"></i>
                        <p class="font-semibold text-[12px]" style="color:var(--text-primary)">Chưa có hợp đồng thuê</p>
                        <p class="mt-1">Chọn mặt bằng còn trống và thiết lập thời hạn thuê để hoàn tất hồ sơ doanh nghiệp.</p>
                        ${leaseAction}
                    </div>`
                    : `<section class="profile-section">
                        <h3 class="section-title"><i data-lucide="file-text" class="w-4 h-4"></i> Thời hạn thuê</h3>
                        <div class="info-grid">
                            <div class="info-item"><p class="info-label">Mã hợp đồng</p><p class="info-value">${safeValue(company.contractId)}</p></div>
                            <div class="info-item"><p class="info-label">Mặt bằng đang thuê</p><p class="info-value">${safeValue(company.floor)}</p></div>
                            <div class="info-item"><p class="info-label">Trạng thái thuê</p><p class="info-value"><span class="status-pill ${status.className}">${status.label}</span></p></div>
                            <div class="info-item"><p class="info-label">Ngày bắt đầu</p><p class="info-value">${escapeHTML(formatDate(company.startDate))}</p></div>
                            <div class="info-item"><p class="info-label">Ngày kết thúc</p><p class="info-value">${escapeHTML(formatDate(company.endDate))}</p></div>
                        </div>
                        ${leaseAction}
                    </section>`;
            } else {
                tabContent = `
                    <div class="profile-empty-tab">
                        <i data-lucide="history" class="w-6 h-6"></i>
                        <p class="font-semibold text-[12px]" style="color:var(--text-primary)">Chưa có dữ liệu lịch sử</p>
                        <p class="mt-1">Nhật ký thay đổi hồ sơ sẽ hiển thị tại đây khi backend cung cấp API lịch sử.</p>
                    </div>`;
            }

            panel.innerHTML = `
                <div class="profile-top">
                    <div class="min-w-0">
                        <div class="profile-identity">
                            <div class="profile-monogram">${escapeHTML(getInitials(company.name))}</div>
                            <div class="min-w-0">
                                <h2 class="profile-company-name">${escapeHTML(company.name)}</h2>
                                <p class="profile-company-code">${escapeHTML(company.code || `DN${company.id}`)}</p>
                            </div>
                        </div>
                        <div class="profile-status-line">
                            <span class="status-pill ${status.className}">${status.label}</span>
                            <span class="profile-status-note">${company.floor ? `Mặt bằng ${escapeHTML(company.floor)}` : "Chưa gắn mặt bằng"}</span>
                        </div>
                    </div>
                    <div class="profile-actions">
                        <button class="icon-action" id="editCompanyBtn" type="button" title="Chỉnh sửa hồ sơ" aria-label="Chỉnh sửa hồ sơ"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                        <button class="icon-action danger" id="deleteCompanyBtn" type="button" title="Xóa doanh nghiệp" aria-label="Xóa doanh nghiệp"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                    </div>
                </div>
                <div class="profile-tabs" role="tablist" aria-label="Nội dung hồ sơ">
                    ${tabs.map(tab => `<button type="button" class="profile-tab ${state.profileTab === tab.id ? "active" : ""}" data-profile-tab="${tab.id}" role="tab" aria-selected="${state.profileTab === tab.id}">${tab.label}</button>`).join("")}
                </div>
                <div>${tabContent}</div>`;
            refreshIcons();
        }

        // -----------------------------------------------------
        // COMPANY MODAL - STEP 1
        // -----------------------------------------------------

        function openCompanyModal(company = null) {
            state.editingCompanyId = company?.id ?? null;
            $("#companyForm").reset();
            $("#companyId").value = company?.id ?? "";
            $("#companyName").value = company?.name ?? "";
            $("#companyTax").value = company?.taxCode ?? "";
            $("#companyRepresentative").value = company?.representative ?? "";
            $("#companyPhone").value = company?.phone ?? "";
            $("#companyEmail").value = company?.email ?? "";

            $("#companyModalTitle").textContent = company ? "Chỉnh sửa thông tin doanh nghiệp" : "Thêm doanh nghiệp mới";
            $("#companyModalDescription").textContent = company
                ? "Cập nhật thông tin cơ bản của công ty."
                : "Bước 1/2 · Khai báo hồ sơ công ty trước khi lập hợp đồng thuê.";
            $("#companySubmitText").textContent = company ? "Lưu thay đổi" : "Lưu và tiếp tục";

            setModal("companyModal", true);
            setTimeout(() => $("#companyName")?.focus(), 60);
        }

        function closeCompanyModal() {
            setModal("companyModal", false);
            state.editingCompanyId = null;
        }

        function readCompanyForm() {
            return {
                TenCongTy: $("#companyName").value.trim(),
                MaSoThue: $("#companyTax").value.trim(),
                NguoiDaiDien: $("#companyRepresentative").value.trim(),
                SoDienThoai: $("#companyPhone").value.trim(),
                Email: $("#companyEmail").value.trim()
            };
        }

        function findCreatedCompany(response, submitted) {
            const data = unwrapObject(response);
            const returnedId = firstValue(data, ["MaCongTy", "maCongTy", "companyId", "CompanyId", "id", "Id"])
                ?? firstValue(response, ["MaCongTy", "maCongTy", "companyId", "id"]);

            if (returnedId !== null && returnedId !== undefined) {
                const returnedCompany = state.companies.find(item => String(item.id) === String(returnedId));
                if (returnedCompany) return returnedCompany;
            }

            const taxCode = submitted.MaSoThue.trim();
            const name = submitted.TenCongTy.trim().toLocaleLowerCase("vi-VN");
            return state.companies.find(item =>
                (taxCode && String(item.taxCode || "").trim() === taxCode) ||
                (!taxCode && String(item.name || "").trim().toLocaleLowerCase("vi-VN") === name)
            ) || null;
        }

        
async function handleCompanySubmit(event) {
    event.preventDefault();

    if (state.isSavingCompany) return;

    const payload = readCompanyForm();

    if (!payload.TenCongTy) {
        showToast("Vui lòng nhập tên doanh nghiệp.", "error");
        $("#companyName").focus();
        return;
    }

    const submitButton = $("#companySubmitBtn");

    state.isSavingCompany = true;
    setButtonLoading(submitButton, true, "Đang xử lý...");

    try {
        // =================================
        // TRƯỜNG HỢP CHỈNH SỬA DOANH NGHIỆP
        // =================================

        if (state.editingCompanyId !== null) {
            await apiSend(
                API.company(state.editingCompanyId),
                "PUT",
                payload
            );

            const updatedId = state.editingCompanyId;

            closeCompanyModal();

            await loadCompanyData(updatedId);

            showToast("Đã cập nhật thông tin doanh nghiệp.");
            return;
        }

        // =================================
        // TRƯỜNG HỢP THÊM DOANH NGHIỆP MỚI
        // CHƯA GHI DATABASE
        // =================================

        state.pendingCompanyDraft = {
            ...payload
        };

        state.pendingCompany = {
            name: payload.TenCongTy,
            taxCode: payload.MaSoThue,
            representative: payload.NguoiDaiDien,
            phone: payload.SoDienThoai
        };

        state.isCreatingCompanyContract = true;

        closeCompanyModal();

        await openContractModal(state.pendingCompany);

    } catch (error) {
        console.error("[COMPANY] Submit failed:", error);

        showToast(
            error.message || "Không thể xử lý thông tin doanh nghiệp.",
            "error"
        );

    } finally {
        state.isSavingCompany = false;
        setButtonLoading(submitButton, false);
    }
}


        // -----------------------------------------------------
        // CONTRACT MODAL - STEP 2
        // -----------------------------------------------------

        function getAvailableFloorArray(response) {
            const root = unwrapObject(response);
            const possibleKeys = [
                "availableFloors", "AvailableFloors", "matBangTrong", "MatBangTrong",
                "matBangsTrong", "MatBangsTrong", "availableMatBangs", "AvailableMatBangs",
                "matBangOptions", "MatBangOptions", "floorOptions", "FloorOptions",
                "matBangs", "MatBangs", "matBang", "MatBang", "floors", "Floors"
            ];

            for (const container of [root, response, response?.data, response?.Data]) {
                if (!container || typeof container !== "object") continue;
                for (const key of possibleKeys) {
                    if (Array.isArray(container[key])) {
                        const explicitlyAvailable = /available|trong/i.test(key);
                        return { items: container[key], explicitlyAvailable };
                    }
                }
            }

            // Hỗ trợ trường hợp /options trả về thẳng một mảng.
            if (Array.isArray(response)) return { items: response, explicitlyAvailable: true };
            if (Array.isArray(root?.data)) return { items: root.data, explicitlyAvailable: false };
            return { items: [], explicitlyAvailable: false };
        }

        function setFloorSelectMessage(message, disabled = true) {
            const select = $("#contractFloorSelect");
            if (!select) return;
            select.innerHTML = `<option value="">${escapeHTML(message)}</option>`;
            select.disabled = disabled;
            $("#contractFloorInfo").textContent = "Thông tin diện tích và giá thuê sẽ hiển thị sau khi chọn mặt bằng.";
            updateContractSubmitState();
        }

        function renderAvailableFloors(floors) {
            const select = $("#contractFloorSelect");
            if (!select) return;

            if (!floors.length) {
                setFloorSelectMessage("Hiện không có mặt bằng trống", true);
                $("#contractFloorEmpty").classList.remove("hidden");
                return;
            }

            $("#contractFloorEmpty").classList.add("hidden");
            select.innerHTML = `
                <option value="">Chọn mặt bằng muốn thuê</option>
                ${floors.map(floor => {
                    const details = [
                        floor.area ? `${floor.area} m²` : "",
                        floor.type ? String(floor.type).replaceAll("_", " ") : ""
                    ].filter(Boolean).join(" · ");
                    return `<option value="${escapeHTML(floor.id)}">${escapeHTML(floor.code)}${details ? ` — ${escapeHTML(details)}` : ""}</option>`;
                }).join("")}`;
            select.disabled = false;
            updateSelectedFloorInfo();
            updateContractSubmitState();
        }

        function updateSelectedFloorInfo() {
            const selectedId = $("#contractFloorSelect")?.value;
            const floor = state.availableFloors.find(item => String(item.id) === String(selectedId));
            const info = $("#contractFloorInfo");

            if (!floor) {
                if (info) info.textContent = "Thông tin diện tích và giá thuê sẽ hiển thị sau khi chọn mặt bằng.";
                return;
            }

            const parts = [];
            if (floor.area) parts.push(`Diện tích: ${floor.area} m²`);
            if (floor.type) parts.push(`Loại: ${String(floor.type).replaceAll("_", " ")}`);
            if (floor.floorNumber) parts.push(`Tầng: ${floor.floorNumber}`);
            if (floor.rent !== null && floor.rent !== undefined && floor.rent !== "") parts.push(`Giá thuê tham khảo: ${formatMoney(floor.rent)}`);
            info.textContent = parts.length ? parts.join(" · ") : `Đã chọn mặt bằng ${floor.code}.`;
        }

        function updateContractSubmitState() {
            const button = $("#contractSubmitBtn");
            if (!button) return;
            const hasFloor = Boolean($("#contractFloorSelect")?.value);
            const hasFloors = state.availableFloors.length > 0;
            button.disabled = !hasFloor || !hasFloors || state.isLoadingFloors || state.isSavingContract;
            button.classList.toggle("opacity-50", button.disabled);
            button.classList.toggle("cursor-not-allowed", button.disabled);
        }

        async function loadAvailableFloors() {
            const requestVersion = ++floorRequestVersion;
            state.isLoadingFloors = true;
            state.availableFloors = [];
            setFloorSelectMessage("Đang truy vấn mặt bằng trống...", true);
            $("#contractFloorEmpty").classList.add("hidden");
            $("#contractFloorsLoading").classList.remove("hidden");
            $("#contractFloorsError").classList.add("hidden");

            try {
                const response = await apiGet(API.contractOptions);
                if (requestVersion !== floorRequestVersion) return;

                const result = getAvailableFloorArray(response);
                state.availableFloors = result.items
                    .map(item => normalizeFloor(item, result.explicitlyAvailable))
                    .filter(Boolean);

                renderAvailableFloors(state.availableFloors);
                if (state.availableFloors.length) {
                    $("#contractFloorsLoading").classList.add("hidden");
                } else {
                    $("#contractFloorsLoading").classList.add("hidden");
                    $("#contractFloorEmpty").classList.remove("hidden");
                }
            } catch (error) {
                if (requestVersion !== floorRequestVersion) return;
                console.error("[CONTRACT] Không tải được mặt bằng trống:", error);
                setFloorSelectMessage("Không tải được mặt bằng. Nhấn thử lại.", true);
                $("#contractFloorsLoading").classList.add("hidden");
                $("#contractFloorsError").textContent = error.message || "Lỗi truy vấn mặt bằng.";
                $("#contractFloorsError").classList.remove("hidden");
            } finally {
                if (requestVersion === floorRequestVersion) {
                    state.isLoadingFloors = false;
                    updateContractSubmitState();
                }
            }
        }

        async function openContractModal(company, isNewCompany = false) {
    if (!company) return;

    state.pendingCompany = company;
    state.isCreatingCompanyContract = isNewCompany;

    $("#contractCompanyName").textContent = company.name;
    $("#contractCompanyTax").textContent =
        company.taxCode || "Chưa cập nhật mã số thuế";

    $("#contractStartDate").value = localDateInput();
    $("#contractEndDate").value = "";
    $("#contractEndDate").min = localDateInput();

    $("#laterContractBtn")?.classList.toggle("hidden", isNewCompany);

    $("#contractSubmitText").textContent = isNewCompany
        ? "Tạo doanh nghiệp và hợp đồng"
        : "Tạo hợp đồng";

    $("#contractSubmitError").classList.add("hidden");

    setModal("contractModal", true);

    await loadAvailableFloors();
}

        function closeContractModal() {
    if (state.isCreatingCompanyContract) {
        showToast(
            "Bạn bắt buộc phải thiết lập hợp đồng trước khi hoàn tất đăng ký doanh nghiệp.",
            "error"
        );
        return;
    }

    floorRequestVersion++;

    setModal("contractModal", false);

    state.isLoadingFloors = false;

    updateContractSubmitState();

    if (state.pendingCompany) {
        showToast(
            "Doanh nghiệp đã có hồ sơ. Bạn có thể thiết lập hợp đồng sau."
        );
    }
}

        
async function handleContractSubmit(event) {
    event.preventDefault();

    if (state.isSavingContract || !state.pendingCompany) {
        return;
    }

    const floorId = $("#contractFloorSelect").value;
    const startDate = $("#contractStartDate").value;
    const endDate = $("#contractEndDate").value;

    if (!floorId) {
        showToast("Vui lòng chọn mặt bằng còn trống.", "error");
        $("#contractFloorSelect").focus();
        return;
    }

    if (!startDate || !endDate) {
        showToast(
            "Vui lòng chọn ngày bắt đầu và ngày kết thúc hợp đồng.",
            "error"
        );
        return;
    }

    if (endDate <= startDate) {
        showToast(
            "Ngày kết thúc phải sau ngày bắt đầu.",
            "error"
        );
        $("#contractEndDate").focus();
        return;
    }

    const submitButton = $("#contractSubmitBtn");

    state.isSavingContract = true;

    setButtonLoading(
        submitButton,
        true,
        "Đang tạo doanh nghiệp và hợp đồng..."
    );

    try {
        // =====================================
        // TRƯỜNG HỢP THÊM DOANH NGHIỆP MỚI
        // =====================================

        if (state.isCreatingCompanyContract) {
            if (!state.pendingCompanyDraft) {
                throw new Error(
                    "Không tìm thấy thông tin doanh nghiệp."
                );
            }

            const payload = {
                company: {
                    TenCongTy: state.pendingCompanyDraft.TenCongTy,
                    MaSoThue: state.pendingCompanyDraft.MaSoThue,
                    NguoiDaiDien: state.pendingCompanyDraft.NguoiDaiDien,
                    SDT: state.pendingCompanyDraft.SoDienThoai,
                    Email: state.pendingCompanyDraft.Email,
                    DiaChi: state.pendingCompanyDraft.DiaChi || ""
                },

                contract: {
                    MaMatBang: Number(floorId),
                    NgayBatDau: startDate,
                    NgayKetThuc: endDate,
                    TrangThai: "HIEU_LUC"
                }
            };

            const response = await apiSend(
                API.createCompanyWithContract,
                "POST",
                payload
            );

            const result = unwrapObject(response);
            const createdCompany = result.company || {};
            const companyId = firstValue(
                createdCompany,
                ["MaCongTy", "maCongTy", "id", "Id"]
            );

            state.isCreatingCompanyContract = false;
            state.pendingCompanyDraft = null;
            state.pendingCompany = null;

            setModal("contractModal", false);

            await loadCompanyData(companyId);

            state.selectedId = companyId;
            state.profileTab = "lease";

            renderCompanyList();

            showToast(
                "Đã tạo doanh nghiệp và hợp đồng thành công."
            );

            return;
        }

        // =====================================
        // TRƯỜNG HỢP DOANH NGHIỆP ĐÃ TỒN TẠI
        // THIẾT LẬP HỢP ĐỒNG BỔ SUNG
        // =====================================

        const companyId = state.pendingCompany.id;

        const payload = {
            MaCongTy: Number(companyId),
            MaMatBang: Number(floorId),
            NgayBatDau: startDate,
            NgayKetThuc: endDate,
            TrangThai: "HIEU_LUC"
        };

        await apiSend(
            API.contracts,
            "POST",
            payload
        );

        state.pendingCompany = null;

        setModal("contractModal", false);

        await loadCompanyData(companyId);

        state.profileTab = "lease";

        renderCompanyList();

        showToast("Đã tạo hợp đồng thành công.");

    } catch (error) {
        console.error("[CONTRACT] Submit failed:", error);

        $("#contractSubmitError").textContent =
            error.message || "Không thể tạo hợp đồng.";

        $("#contractSubmitError").classList.remove("hidden");

        showToast(
            error.message || "Không thể tạo hợp đồng.",
            "error"
        );

        // Truy vấn lại mặt bằng nếu có lỗi.
        await loadAvailableFloors();

    } finally {
        state.isSavingContract = false;

        setButtonLoading(submitButton, false);

        updateContractSubmitState();
    }
}


        // -----------------------------------------------------
        // DELETE COMPANY
        // -----------------------------------------------------

        function closeDeleteModal() {
            setModal("deleteModal", false);
            state.pendingDeleteId = null;
        }

        async function handleDeleteCompany() {
            if (state.pendingDeleteId == null) return;
            const id = state.pendingDeleteId;
            const button = $("#confirmDelete");
            setButtonLoading(button, true, "Đang xóa...");

            try {
                await apiSend(API.company(id), "DELETE");
                closeDeleteModal();
                await loadCompanyData(null);
                showToast("Đã xóa doanh nghiệp.");
            } catch (error) {
                console.error("[COMPANY] Xóa doanh nghiệp thất bại:", error);
                showToast(error.message || "Không thể xóa doanh nghiệp. Có thể doanh nghiệp đang có hợp đồng hoặc nghiệp vụ liên quan.", "error");
            } finally {
                setButtonLoading(button, false);
            }
        }

        // -----------------------------------------------------
        // EVENT LISTENERS
        // -----------------------------------------------------

        $("#statusStrip")?.addEventListener("click", event => {
            const button = event.target.closest("[data-status]");
            if (!button) return;
            state.status = button.dataset.status;
            renderCompanyList();
        });

        $("#companyList")?.addEventListener("click", event => {
            const row = event.target.closest("[data-company-id]");
            if (!row) return;
            state.selectedId = row.dataset.companyId;
            state.profileTab = "overview";
            renderCompanyList();
        });

        $("#companyProfile")?.addEventListener("click", event => {
            const tab = event.target.closest("[data-profile-tab]");
            if (tab) {
                state.profileTab = tab.dataset.profileTab;
                renderProfile();
                return;
            }

            if (event.target.closest("#editCompanyBtn")) {
                const company = state.companies.find(item => String(item.id) === String(state.selectedId));
                if (company) openCompanyModal(company);
                return;
            }

            if (event.target.closest("#createContractBtn")) {
                const company = state.companies.find(item => String(item.id) === String(state.selectedId));
                if (company) openContractModal(company);
                return;
            }

            if (event.target.closest("#deleteCompanyBtn")) {
                const company = state.companies.find(item => String(item.id) === String(state.selectedId));
                if (!company) return;
                state.pendingDeleteId = company.id;
                $("#deleteCompanyMessage").textContent = `Bạn sắp xóa hồ sơ “${company.name}”. Nếu doanh nghiệp đã có hợp đồng hoặc nghiệp vụ liên quan, máy chủ có thể từ chối thao tác này.`;
                setModal("deleteModal", true);
            }
        });

        $("#companySearch")?.addEventListener("input", event => {
            state.search = event.target.value;
            renderCompanyList();
        });

        $("#floorFilter")?.addEventListener("change", event => {
            state.floor = event.target.value;
            renderCompanyList();
        });

        $("#clearFiltersBtn")?.addEventListener("click", () => {
            state.status = "all";
            state.search = "";
            state.floor = "all";
            $("#companySearch").value = "";
            renderCompanyList();
        });

        $("#globalSearch")?.addEventListener("input", event => {
            $("#companySearch").value = event.target.value;
            state.search = event.target.value;
            renderCompanyList();
        });

        $("#addCompanyBtn")?.addEventListener("click", () => openCompanyModal());
        $("#companyForm")?.addEventListener("submit", handleCompanySubmit);
        $("#closeCompanyModal")?.addEventListener("click", closeCompanyModal);
        $("#cancelCompanyModal")?.addEventListener("click", closeCompanyModal);
        $("#companyModal")?.addEventListener("click", event => {
            if (event.target === $("#companyModal")) closeCompanyModal();
        });

        $("#contractForm")?.addEventListener("submit", handleContractSubmit);
        $("#closeContractModal")?.addEventListener("click", closeContractModal);
        $("#laterContractBtn")?.addEventListener("click", closeContractModal);
        $("#contractModal")?.addEventListener("click", event => {
            if (event.target === $("#contractModal")) closeContractModal();
        });
        $("#contractFloorSelect")?.addEventListener("change", () => {
            updateSelectedFloorInfo();
            updateContractSubmitState();
            $("#contractSubmitError").classList.add("hidden");
        });
        $("#retryFloorLoad")?.addEventListener("click", loadAvailableFloors);
        $("#contractStartDate")?.addEventListener("change", () => {
            const start = $("#contractStartDate").value;
            $("#contractEndDate").min = start || "";
        });

        $("#cancelDelete")?.addEventListener("click", closeDeleteModal);
        $("#deleteModal")?.addEventListener("click", event => {
            if (event.target === $("#deleteModal")) closeDeleteModal();
        });
        $("#confirmDelete")?.addEventListener("click", handleDeleteCompany);

        document.addEventListener("keydown", event => {
            if (event.key !== "Escape") return;
            if (!$("#companyModal").classList.contains("hidden")) closeCompanyModal();
            if (!$("#contractModal").classList.contains("hidden")) closeContractModal();
            if (!$("#deleteModal").classList.contains("hidden")) closeDeleteModal();
        });

        // -----------------------------------------------------
        // INITIALIZE
        // -----------------------------------------------------

        loadCompanyData().catch(error => {
            console.error("[COMPANY] Lỗi khởi tạo trang:", error);
            showToast("Không thể khởi tạo trang doanh nghiệp.", "error");
        });
        refreshIcons();
    });
})();
