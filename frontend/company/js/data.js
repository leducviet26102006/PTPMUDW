/* Kho dữ liệu dùng chung của các trang công ty.
   Mỗi trang gọi loadData(...) (trong api.js) để nạp dữ liệu từ server vào đây. */

const DATA = {
  company: {},
  contracts: [],
  invoices: [],
  services: [],
  registrations: [],
  requests: [],
  notifications: [],
};

// Hợp đồng đang có hiệu lực
function getActiveContracts() {
  return DATA.contracts.filter((contract) => contract.TrangThai === "HIEU_LUC");
}

// Mã các văn phòng công ty đang thuê (ví dụ ["B101", "B201"]), dùng cho ô chọn văn phòng
function getActiveOfficeCodes() {
  return [...new Set(getActiveContracts().map((contract) => contract.MaSo))];
}