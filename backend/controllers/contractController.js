import {
    getAllContracts,
    getContractSummary,
    getExpiringContracts,
    getContractById,
    getContractOptions,
    insertContract,
    updateContract,
    deleteContract
} from "../DAO/contractDAO.js";

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

function sendError(res, error) {
    console.error("Contract Controller:", error);

    return res.status(400).json({
        success: false,
        message: error.message || "Đã xảy ra lỗi."
    });
}

function validateId(id) {
    return Number.isInteger(id) && id > 0;
}

function validateContract(data) {
    const {
        MaMatBang,
        MaCuDan,
        MaCongTy,
        NgayKy,
        NgayBatDau,
        NgayKetThuc,
        GiaThue,
        TienCoc
    } = data;

    if (!MaMatBang || !NgayKy || !NgayBatDau || !NgayKetThuc) {
        return "Vui lòng nhập đầy đủ thông tin hợp đồng.";
    }

    const hasResident = MaCuDan !== null &&
        MaCuDan !== undefined &&
        MaCuDan !== "";

    const hasCompany = MaCongTy !== null &&
        MaCongTy !== undefined &&
        MaCongTy !== "";

    if (hasResident === hasCompany) {
        return "Vui lòng chọn đúng một đối tượng thuê.";
    }

    const startDate = new Date(NgayBatDau);
    const endDate = new Date(NgayKetThuc);

    if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime())
    ) {
        return "Ngày hợp đồng không hợp lệ.";
    }

    if (endDate < startDate) {
        return "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.";
    }

    if (!Number.isFinite(Number(GiaThue)) || Number(GiaThue) < 0) {
        return "Giá thuê không hợp lệ.";
    }

    if (
        TienCoc !== undefined &&
        TienCoc !== null &&
        (
            !Number.isFinite(Number(TienCoc)) ||
            Number(TienCoc) < 0
        )
    ) {
        return "Tiền đặt cọc không hợp lệ.";
    }

    return null;
}

// =====================================================
// 1. THỐNG KÊ HỢP ĐỒNG
// GET /api/admin/contracts/summary
// =====================================================

export async function getSummary(req, res) {
    try {
        const [summary, expiring] = await Promise.all([
            getContractSummary(),
            getExpiringContracts(30)
        ]);

        return res.json({
            success: true,
            data: {
                ...summary,
                expiringList: expiring
            }
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// 2. DANH SÁCH HỢP ĐỒNG
// GET /api/admin/contracts
// =====================================================

export async function getContracts(req, res) {
    try {
        const {
            type = "",
            status = "",
            keyword = "",
            sort = "newest"
        } = req.query;

        let contracts = await getAllContracts();

        // Lọc loại mặt bằng
        if (type) {
            const dbType = type === "CANHO"
                ? "CAN_HO"
                : type === "VANPHONG"
                    ? "VAN_PHONG"
                    : type;

            contracts = contracts.filter(
                contract => contract.LoaiMatBang === dbType
            );
        }

        // Lọc trạng thái
        if (status) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            contracts = contracts.filter(contract => {
                const endDate = new Date(contract.NgayKetThuc);
                endDate.setHours(0, 0, 0, 0);

                switch (status) {
                    case "ACTIVE":
                        return contract.TrangThai === "HIEU_LUC"
                            && endDate >= today;

                    case "EXPIRING": {
                        const limit = new Date(today);
                        limit.setDate(limit.getDate() + 30);

                        return contract.TrangThai === "HIEU_LUC"
                            && endDate >= today
                            && endDate <= limit;
                    }

                    case "EXPIRED":
                        return contract.TrangThai === "HET_HAN"
                            || (
                                contract.TrangThai === "HIEU_LUC"
                                && endDate < today
                            );

                    case "PENDING":
                        return contract.TrangThai === "CHO_HIEU_LUC";

                    case "CANCELLED":
                        return contract.TrangThai === "DA_HUY";

                    default:
                        return true;
                }
            });
        }

        // Tìm kiếm
        if (keyword.trim()) {
            const normalizedKeyword = keyword.trim().toLowerCase();

            contracts = contracts.filter(contract => {
                const searchable = [
                    contract.MaHopDong,
                    contract.MaSo,
                    contract.TenNguoiThue,
                    contract.TenCuDan,
                    contract.TenCongTy
                ];

                return searchable.some(value =>
                    String(value ?? "")
                        .toLowerCase()
                        .includes(normalizedKeyword)
                );
            });
        }

        // Sắp xếp
        switch (sort) {
            case "oldest":
                contracts.sort(
                    (a, b) => a.MaHopDong - b.MaHopDong
                );
                break;

            case "ending":
                contracts.sort(
                    (a, b) =>
                        new Date(a.NgayKetThuc) -
                        new Date(b.NgayKetThuc)
                );
                break;

            case "newest":
            default:
                contracts.sort(
                    (a, b) => b.MaHopDong - a.MaHopDong
                );
                break;
        }

        return res.json({
            success: true,
            total: contracts.length,
            data: contracts
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// 3. CHI TIẾT HỢP ĐỒNG
// GET /api/admin/contracts/:id
// =====================================================

export async function getDetail(req, res) {
    try {
        console.log("Contract params:", req.params);
        console.log("Contract URL:", req.originalUrl);

        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Mã hợp đồng không hợp lệ."
            });
        }

        const contract = await getContractById(id);

        if (!contract) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hợp đồng."
            });
        }

        return res.json({ success: true, data: contract });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// 4. TẠO HỢP ĐỒNG
// POST /api/admin/contracts
// =====================================================

export async function create(req, res) {
    try {
        const errorMessage = validateContract(req.body);

        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const maHopDong = await insertContract(req.body);

        const contract = await getContractById(maHopDong);

        return res.status(201).json({
            success: true,
            message: "Tạo hợp đồng thành công.",
            data: contract
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// 5. CẬP NHẬT HỢP ĐỒNG
// PUT /api/admin/contracts/:id
// =====================================================

export async function update(req, res) {
    try {
        const id = Number(req.params.id);

        if (!validateId(id)) {
            return res.status(400).json({
                success: false,
                message: "Mã hợp đồng không hợp lệ."
            });
        }

        const errorMessage = validateContract(req.body);

        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const existing = await getContractById(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hợp đồng."
            });
        }

        if (existing.TrangThai === "DA_HUY") {
            return res.status(400).json({
                success: false,
                message: "Không thể cập nhật hợp đồng đã hủy."
            });
        }

        const affectedRows = await updateContract(id, req.body);

        if (!affectedRows) {
            return res.status(400).json({
                success: false,
                message: "Cập nhật hợp đồng thất bại."
            });
        }

        const contract = await getContractById(id);

        return res.json({
            success: true,
            message: "Cập nhật hợp đồng thành công.",
            data: contract
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// 6. HỦY HỢP ĐỒNG
// DELETE /api/admin/contracts/:id
// =====================================================

export async function remove(req, res) {
    try {
        const id = Number(req.params.id);

        if (!validateId(id)) {
            return res.status(400).json({
                success: false,
                message: "Mã hợp đồng không hợp lệ."
            });
        }

        const existing = await getContractById(id);

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hợp đồng."
            });
        }

        if (existing.TrangThai === "DA_HUY") {
            return res.status(400).json({
                success: false,
                message: "Hợp đồng này đã được hủy trước đó."
            });
        }

        const affectedRows = await deleteContract(id);

        if (!affectedRows) {
            return res.status(400).json({
                success: false,
                message: "Hủy hợp đồng thất bại."
            });
        }

        return res.json({
            success: true,
            message: "Đã hủy hợp đồng."
        });
    } catch (error) {
        return sendError(res, error);
    }
}

// =====================================================
// GET /api/admin/contracts/options
// =====================================================

export async function getOptions(req, res) {
    try {
        const options = await getContractOptions();

        return res.json({
            success: true,
            data: options
        });
    } catch (error) {
        return sendError(res, error);
    }
}