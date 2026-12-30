
import {
    getSummaryCompaniesDAO,
    createCompanyWithContractDAO,
    getAvailableCompanyFloorsDAO,
    updateInfoCompanyDAO
} from "../DAO/companyRegistrationDAO.js";
// ==========================================
// HELPER
// ==========================================

const text = (value) =>
    typeof value === "string" ? value.trim() : "";

function isValidDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

function errorResponse(res, error, defaultMessage) {
    console.error(defaultMessage, error);

    const status = Number.isInteger(error.statusCode)
        ? error.statusCode
        : 500;

    return res.status(status).json({
        success: false,
        message: status === 500
            ? defaultMessage
            : error.message
    });
}

// ==========================================
// GET: LẤY DANH SÁCH DOANH NGHIỆP
// GET /api/admin/companies
// ==========================================

export async function getSummaryCompanies(req, res) {
    try {
        const companies = await getSummaryCompaniesDAO();

        return res.json({
            success: true,
            total: companies.length,
            data: companies
        });
    } catch (error) {
        return errorResponse(
            res,
            error,
            "Không thể tải danh sách doanh nghiệp."
        );
    }
}

// ==========================================
// GET: LẤY MẶT BẰNG VĂN PHÒNG TRỐNG
// GET /api/admin/companies/available-floors
// ==========================================

export async function getAvailableCompanyFloors(req, res) {
    try {
        const floors = await getAvailableCompanyFloorsDAO();

        return res.json({
            success: true,
            total: floors.length,
            data: floors
        });
    } catch (error) {
        return errorResponse(
            res,
            error,
            "Không thể tải danh sách mặt bằng trống."
        );
    }
}

// ==========================================
// POST: TẠO DOANH NGHIỆP KÈM HỢP ĐỒNG
// POST /api/admin/companies/with-contract
// ==========================================

export async function createCompanyWithContract(req, res) {
    const company = req.body?.company || {};
    const contract = req.body?.contract || {};

    company.TenCongTy = text(company.TenCongTy);
    company.MaSoThue = text(company.MaSoThue);
    company.NguoiDaiDien = text(company.NguoiDaiDien);
    company.SDT = text(company.SDT ?? company.SoDienThoai);
    company.Email = text(company.Email);
    company.DiaChi = text(company.DiaChi);

    if (!company.TenCongTy || company.TenCongTy.length > 200) {
        return res.status(400).json({
            success: false,
            message: "Tên doanh nghiệp là bắt buộc và tối đa 200 ký tự."
        });
    }

    if (company.MaSoThue.length > 30) {
        return res.status(400).json({
            success: false,
            message: "Mã số thuế không vượt quá 30 ký tự."
        });
    }

    if (!company.NguoiDaiDien || company.NguoiDaiDien.length > 100) {
        return res.status(400).json({
            success: false,
            message: "Người đại diện là bắt buộc khi tạo hợp đồng."
        });
    }

    if (company.SDT && !/^[0-9+().\s-]{9,15}$/.test(company.SDT)) {
        return res.status(400).json({
            success: false,
            message: "Số điện thoại không hợp lệ."
        });
    }

    if (
        company.Email &&
        (
            company.Email.length > 100 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.Email)
        )
    ) {
        return res.status(400).json({
            success: false,
            message: "Email không hợp lệ."
        });
    }

    if (company.DiaChi.length > 255) {
        return res.status(400).json({
            success: false,
            message: "Địa chỉ không vượt quá 255 ký tự."
        });
    }

    contract.MaMatBang = Number(contract.MaMatBang);

    if (!Number.isInteger(contract.MaMatBang) || contract.MaMatBang <= 0) {
        return res.status(400).json({
            success: false,
            message: "Vui lòng chọn mặt bằng hợp lệ."
        });
    }

    if (
        !isValidDate(contract.NgayBatDau) ||
        !isValidDate(contract.NgayKetThuc)
    ) {
        return res.status(400).json({
            success: false,
            message: "Ngày hợp đồng không hợp lệ."
        });
    }

    if (contract.NgayKetThuc <= contract.NgayBatDau) {
        return res.status(400).json({
            success: false,
            message: "Ngày kết thúc phải sau ngày bắt đầu."
        });
    }

    if (
        contract.GiaThue !== undefined &&
        contract.GiaThue !== null &&
        contract.GiaThue !== ""
    ) {
        contract.GiaThue = Number(contract.GiaThue);

        if (!Number.isFinite(contract.GiaThue) || contract.GiaThue < 0) {
            return res.status(400).json({
                success: false,
                message: "Giá thuê không hợp lệ."
            });
        }
    } else {
        contract.GiaThue = null;
    }

    if (
        contract.TienCoc === undefined ||
        contract.TienCoc === null ||
        contract.TienCoc === ""
    ) {
        contract.TienCoc = 0;
    } else {
        contract.TienCoc = Number(contract.TienCoc);

        if (!Number.isFinite(contract.TienCoc) || contract.TienCoc < 0) {
            return res.status(400).json({
                success: false,
                message: "Tiền đặt cọc không hợp lệ."
            });
        }
    }

    contract.GhiChu = text(contract.GhiChu);

    if (contract.GhiChu.length > 500) {
        return res.status(400).json({
            success: false,
            message: "Ghi chú không vượt quá 500 ký tự."
        });
    }

    try {
        const result = await createCompanyWithContractDAO({
            company,
            contract
        });

        return res.status(201).json({
            success: true,
            message: "Tạo doanh nghiệp và hợp đồng thành công.",
            data: result
        });
    } catch (error) {
        return errorResponse(
            res,
            error,
            "Không thể tạo doanh nghiệp và hợp đồng. Giao dịch đã được hoàn tác."
        );
    }
}

// ==========================================
// PUT: CẬP NHẬT THÔNG TIN DOANH NGHIỆP
// PUT /api/admin/companies/:id
// ==========================================

export async function updateInfoCompany(req, res) {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            success: false,
            message: "Mã doanh nghiệp không hợp lệ."
        });
    }

    const company = req.body || {};

    company.TenCongTy = text(company.TenCongTy);
    company.MaSoThue = text(company.MaSoThue);
    company.NguoiDaiDien = text(company.NguoiDaiDien);
    company.SDT = text(company.SDT ?? company.SoDienThoai);
    company.Email = text(company.Email);
    company.DiaChi = text(company.DiaChi);

    if (!company.TenCongTy || company.TenCongTy.length > 200) {
        return res.status(400).json({
            success: false,
            message: "Tên doanh nghiệp là bắt buộc và tối đa 200 ký tự."
        });
    }

    if (company.MaSoThue.length > 30) {
        return res.status(400).json({
            success: false,
            message: "Mã số thuế không vượt quá 30 ký tự."
        });
    }

    if (company.NguoiDaiDien.length > 100) {
        return res.status(400).json({
            success: false,
            message: "Người đại diện không vượt quá 100 ký tự."
        });
    }

    if (company.SDT && !/^[0-9+().\s-]{9,15}$/.test(company.SDT)) {
        return res.status(400).json({
            success: false,
            message: "Số điện thoại không hợp lệ."
        });
    }

    if (
        company.Email &&
        (
            company.Email.length > 100 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.Email)
        )
    ) {
        return res.status(400).json({
            success: false,
            message: "Email không hợp lệ."
        });
    }

    if (company.DiaChi.length > 255) {
        return res.status(400).json({
            success: false,
            message: "Địa chỉ không vượt quá 255 ký tự."
        });
    }

    try {
        const result = await updateInfoCompanyDAO(id, company);

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy doanh nghiệp."
            });
        }

        return res.json({
            success: true,
            message: "Cập nhật doanh nghiệp thành công.",
            data: result
        });
    } catch (error) {
        return errorResponse(
            res,
            error,
            "Không thể cập nhật thông tin doanh nghiệp."
        );
    }
}

// ==========================================
// DELETE: XÓA DOANH NGHIỆP
// DELETE /api/admin/companies/:id
// ==========================================

export async function deleteInfoCompany(req, res) {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            success: false,
            message: "Mã doanh nghiệp không hợp lệ."
        });
    }

    try {
        const result = await deleteInfoCompanyDAO(id);

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy doanh nghiệp."
            });
        }

        return res.json({
            success: true,
            message: "Xóa doanh nghiệp thành công."
        });
    } catch (error) {
        return errorResponse(
            res,
            error,
            "Không thể xóa doanh nghiệp."
        );
    }
}
