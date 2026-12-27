import {
    createCompanyWithContractDAO,
    getAvailableCompanyFloorsDAO
} from "../DAO/companyRegistrationDAO.js";

const text = (value) => typeof value === "string" ? value.trim() : "";

function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === day;
}

function validatePayload(body) {
    const company = body?.company || {};
    const contract = body?.contract || {};

    company.TenCongTy = text(company.TenCongTy);
    company.MaSoThue = text(company.MaSoThue);
    company.NguoiDaiDien = text(company.NguoiDaiDien);
    company.SDT = text(company.SDT ?? company.SoDienThoai);
    company.Email = text(company.Email);
    company.DiaChi = text(company.DiaChi);

    if (!company.TenCongTy || company.TenCongTy.length > 200) {
        return "Tên doanh nghiệp là bắt buộc và không vượt quá 200 ký tự.";
    }
    if (company.MaSoThue.length > 30) return "Mã số thuế không vượt quá 30 ký tự.";

    // Schema HopDong có CHECK: nếu MaCongTy khác NULL thì TenNguoiDaiDien phải có dữ liệu.
    if (!company.NguoiDaiDien || company.NguoiDaiDien.length > 100) {
        return "Người đại diện là bắt buộc khi lập hợp đồng doanh nghiệp (tối đa 100 ký tự).";
    }
    if (company.SDT && !/^[0-9+().\s-]{9,15}$/.test(company.SDT)) {
        return "Số điện thoại không hợp lệ (9–15 ký tự).";
    }
    if (company.Email && (company.Email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(company.Email))) {
        return "Email không hợp lệ.";
    }
    if (company.DiaChi.length > 255) return "Địa chỉ không vượt quá 255 ký tự.";

    contract.MaMatBang = Number(contract.MaMatBang);
    if (!Number.isInteger(contract.MaMatBang) || contract.MaMatBang <= 0) {
        return "Vui lòng chọn mặt bằng hợp lệ.";
    }
    if (!isValidDate(contract.NgayBatDau) || !isValidDate(contract.NgayKetThuc)) {
        return "Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.";
    }
    // Schema CK_HopDong_Ngay yêu cầu NgayKetThuc > NgayBatDau.
    if (contract.NgayKetThuc <= contract.NgayBatDau) {
        return "Ngày kết thúc phải sau ngày bắt đầu.";
    }

    if (contract.GiaThue !== undefined && contract.GiaThue !== null && contract.GiaThue !== "") {
        contract.GiaThue = Number(contract.GiaThue);
        if (!Number.isFinite(contract.GiaThue) || contract.GiaThue < 0) return "Giá thuê không hợp lệ.";
    } else {
        contract.GiaThue = null; // DAO sẽ lấy GiaThue niêm yết của MatBang.
    }

    if (contract.TienCoc === undefined || contract.TienCoc === null || contract.TienCoc === "") {
        contract.TienCoc = 0;
    } else {
        contract.TienCoc = Number(contract.TienCoc);
        if (!Number.isFinite(contract.TienCoc) || contract.TienCoc < 0) return "Tiền đặt cọc không hợp lệ.";
    }

    contract.GhiChu = text(contract.GhiChu);
    if (contract.GhiChu.length > 500) return "Ghi chú hợp đồng không vượt quá 500 ký tự.";

    return null;
}

/**
 * POST /api/admin/companies/with-contract
 * Chỉ endpoint này mới ghi hồ sơ công ty trong luồng thêm doanh nghiệp mới.
 * Không tạo công ty ở bước popup 1.
 */
export async function createCompanyWithContract(req, res) {
    const validationError = validatePayload(req.body);
    if (validationError) {
        return res.status(400).json({ success: false, message: validationError });
    }

    try {
        const result = await createCompanyWithContractDAO(req.body);
        return res.status(201).json({
            success: true,
            message: "Đã tạo doanh nghiệp và hợp đồng thành công.",
            data: result
        });
    } catch (error) {
        console.error("Create company with contract:", error);
        const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
        return res.status(status).json({
            success: false,
            message: status === 500
                ? "Không thể tạo doanh nghiệp và hợp đồng. Toàn bộ giao dịch đã được hoàn tác."
                : error.message
        });
    }
}


export async function getAvailableCompanyFloors(req, res) {
    try {
        const floors = await getAvailableCompanyFloorsDAO();
        return res.json({ success: true, total: floors.length, data: floors });
    } catch (error) {
        console.error("Get available company floors:", error);
        return res.status(500).json({ success: false, message: "Không thể tải danh sách mặt bằng trống." });
    }
}
