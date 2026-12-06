/* Dữ liệu mẫu khớp seed của tài khoản congty01 trong QLToaNha_full_database.sql.
   Tên trường = tên cột trong SQL. Các mã (MaHopDong, MaHoaDon...) là mã minh họa.
   Khi có backend: thay từng mảng bằng kết quả fetch từ API (backend lọc theo MaCongTy). */
window.DATA = {
  company: { MaCongTy: 1, TenCongTy: "Công ty TNHH Công nghệ Việt", MaSoThue: "0109988776", NguoiDaiDien: "Trần Thị Bình",
    SDT: "0912345678", Email: "contact@congngheviet.vn", DiaChi: "Văn phòng B101", NgayDangKy: "2026-01-10", TrangThai: "HOAT_DONG" },
  contracts: [
    { MaHopDong: 21, MaSo: "B101", NgayKy: "2026-01-10", NgayBatDau: "2026-01-15", NgayKetThuc: "2028-01-15",
      GiaThue: 8000000, TienCoc: 16000000, TrangThai: "HIEU_LUC", GhiChu: "Hợp đồng thuê văn phòng B101" },
  ],
  invoices: [
    { MaHoaDon: 1, MaHopDong: 21, MaSo: "B101", ThangThanhToan: "2026-10-01", HanThanhToan: "2026-10-11", NgayLap: "2026-10-01", TrangThai: "DA_THANH_TOAN",
      payments: [{ NgayThanhToan: "2026-10-05T10:20:00", SoTien: 10400000, PhuongThuc: "CHUYEN_KHOAN", TrangThai: "THANH_CONG", MaGiaoDich: "CK20261005001" }] },
    { MaHoaDon: 2, MaHopDong: 21, MaSo: "B101", ThangThanhToan: "2026-11-01", HanThanhToan: "2026-11-11", NgayLap: "2026-11-01", TrangThai: "THANH_TOAN_MOT_PHAN",
      payments: [{ NgayThanhToan: "2026-11-08T09:00:00", SoTien: 5000000, PhuongThuc: "CHUYEN_KHOAN", TrangThai: "THANH_CONG", MaGiaoDich: "CK20261108002" }] },
    { MaHoaDon: 3, MaHopDong: 21, MaSo: "B101", ThangThanhToan: "2026-12-01", HanThanhToan: "2026-12-11", NgayLap: "2026-12-01", TrangThai: "CHUA_THANH_TOAN", payments: [] },
  ],
  invoiceLines: [ // ChiTietHoaDon dùng chung cho 3 hóa đơn mẫu
    { TenKhoanThu: "Tiền thuê văn phòng B101", SoLuong: 1, DonGia: 8000000 },
    { TenKhoanThu: "Phí gửi ô tô (2 suất)", SoLuong: 2, DonGia: 1200000 },
  ],
  services: [
    { MaDichVu: 1, TenDichVu: "Gửi xe máy", MoTa: "Dịch vụ gửi xe máy tại tầng hầm", DonGia: 100000, DonViTinh: "Xe/Tháng", LoaiDichVu: "GUI_XE", TrangThai: "HOAT_DONG" },
    { MaDichVu: 2, TenDichVu: "Gửi ô tô", MoTa: "Dịch vụ gửi ô tô tại bãi xe", DonGia: 1200000, DonViTinh: "Xe/Tháng", LoaiDichVu: "GUI_XE", TrangThai: "HOAT_DONG" },
    { MaDichVu: 3, TenDichVu: "Dọn vệ sinh", MoTa: "Dịch vụ vệ sinh căn hộ hoặc văn phòng", DonGia: 200000, DonViTinh: "Lần", LoaiDichVu: "VE_SINH", TrangThai: "HOAT_DONG" },
    { MaDichVu: 4, TenDichVu: "Sửa chữa điện nước", MoTa: "Dịch vụ hỗ trợ sửa chữa điện nước", DonGia: 0, DonViTinh: "Lần", LoaiDichVu: "SUA_CHUA", TrangThai: "HOAT_DONG" },
    { MaDichVu: 5, TenDichVu: "Sử dụng phòng họp", MoTa: "Đăng ký sử dụng phòng họp của tòa nhà", DonGia: 200000, DonViTinh: "Giờ", LoaiDichVu: "TIEN_ICH", TrangThai: "HOAT_DONG" },
    { MaDichVu: 6, TenDichVu: "Nhận giữ hàng", MoTa: "Dịch vụ tiếp nhận và giữ hàng", DonGia: 0, DonViTinh: "Lần", LoaiDichVu: "TIEN_ICH", TrangThai: "HOAT_DONG" },
  ],
  registrations: [
    { MaDangKy: 1, MaDichVu: 2, MaHopDong: 21, NgayDangKy: "2026-01-15T08:00:00", NgayBatDau: "2026-01-15", NgayKetThuc: "2027-01-14", SoLuong: 2, DonGia: 1200000, TrangThai: "DANG_SU_DUNG", GhiChu: "2 suất gửi ô tô cho công ty" },
    { MaDangKy: 2, MaDichVu: 5, MaHopDong: 21, NgayDangKy: "2026-11-20T09:30:00", NgayBatDau: "2026-11-25", NgayKetThuc: "2026-11-25", SoLuong: 3, DonGia: 200000, TrangThai: "DA_DUYET", GhiChu: "Đặt phòng họp 3 giờ" },
  ],
  requests: [
    { MaYeuCau: 2, MaSo: "B101", TieuDe: "Điều hòa văn phòng làm mát kém", MoTa: "Máy lạnh khu vực làm việc chính thổi gió yếu", LoaiSuCo: "Điều hòa",
      MucDoUuTien: "BINH_THUONG", NgayGui: "2026-11-25T14:00:00", TrangThai: "DANG_XU_LY", NgayHoanThanh: null, KetQuaXuLy: null,
      phanCong: { HoTen: "Kỹ thuật viên Hùng", TrangThai: "DANG_XU_LY", GhiChu: "Kiểm tra gas và vệ sinh dàn lạnh" } },
    { MaYeuCau: 6, MaSo: "B101", TieuDe: "Bóng đèn khu vực lễ tân bị cháy", MoTa: "Hai bóng đèn trần khu lễ tân không sáng", LoaiSuCo: "Điện",
      MucDoUuTien: "THAP", NgayGui: "2026-10-12T09:00:00", TrangThai: "HOAN_THANH", NgayHoanThanh: "2026-10-12T16:00:00", KetQuaXuLy: "Đã thay 2 bóng LED, kiểm tra mạch điện ổn định.",
      phanCong: { HoTen: "Kỹ thuật viên Cường", TrangThai: "HOAN_THANH", GhiChu: "Xử lý trong ngày" } },
  ],
  notifications: [ // LoaiThongBao: CHUNG, BAO_TRI, HOA_DON, HOP_DONG (cần thống nhất với phía admin)
    { MaThongBao: 4, TieuDe: "Hóa đơn tháng 12/2026 đã được lập", NoiDung: "Hóa đơn tiền thuê và dịch vụ tháng 12/2026 có hạn thanh toán ngày 11/12/2026.", LoaiThongBao: "HOA_DON", NgayDang: "2026-12-01T09:00:00", NgayDoc: null },
    { MaThongBao: 3, TieuDe: "Yêu cầu sửa chữa B101 đang được xử lý", NoiDung: "Kỹ thuật viên đã được phân công kiểm tra điều hòa văn phòng B101.", LoaiThongBao: "BAO_TRI", NgayDang: "2026-11-25T14:30:00", NgayDoc: null },
    { MaThongBao: 2, TieuDe: "Đăng ký phòng họp đã được duyệt", NoiDung: "Đăng ký sử dụng phòng họp 3 giờ ngày 25/11/2026 đã được ban quản lý duyệt.", LoaiThongBao: "CHUNG", NgayDang: "2026-11-21T10:00:00", NgayDoc: "2026-11-21T11:00:00" },
    { MaThongBao: 1, TieuDe: "Hợp đồng thuê B101 đã có hiệu lực", NoiDung: "Hợp đồng thuê văn phòng B101 có hiệu lực từ 15/01/2026 đến 15/01/2028.", LoaiThongBao: "HOP_DONG", NgayDang: "2026-01-15T08:00:00", NgayDoc: "2026-01-15T09:00:00" },
  ],
};
DATA.invoiceTotal = () => DATA.invoiceLines.reduce((s, l) => s + l.SoLuong * l.DonGia, 0);
DATA.paidOf = (inv) => inv.payments.filter((p) => p.TrangThai === "THANH_CONG").reduce((s, p) => s + p.SoTien, 0);
DATA.activeContracts = () => DATA.contracts.filter((c) => c.TrangThai === "HIEU_LUC");
