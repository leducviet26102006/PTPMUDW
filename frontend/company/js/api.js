/* Gọi API của công ty bằng access token.
   Token lưu trong sessionStorage, đọc qua Auth.getToken() (file /shared/auth.js của nhóm).
   Server trả về { success: true, data } hoặc { success: false, message }. */

// Gọi một API và trả về phần data. Có lỗi thì ném ra Error với nội dung tiếng Việt.
async function api(path, { method = "GET", body } = {}) {
  const headers = { Authorization: "Bearer " + Auth.getToken() };
  if (body) headers["Content-Type"] = "application/json";

  const response = await fetch("/api/company" + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  // Token hết hạn hoặc không hợp lệ: đăng xuất để người dùng đăng nhập lại
  if (response.status === 401) {
    Auth.logout();
    throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Lỗi " + response.status);
  }
  return result.data;
}

// Tải dữ liệu từ server vào DATA[key].
// Lỗi thì để dữ liệu rỗng và báo lỗi, không hiện dữ liệu cũ để tránh hiểu nhầm.
async function loadData(key, path, fallback = []) {
  try {
    DATA[key] = await api(path);
  } catch (error) {
    DATA[key] = fallback;
    showToast("Không tải được dữ liệu: " + error.message);
  }
}

// Tổng số tiền đã thanh toán thành công của một hóa đơn
function getPaidAmount(invoice) {
  return (invoice.payments || [])
    .filter((payment) => payment.TrangThai === "THANH_CONG")
    .reduce((total, payment) => total + payment.SoTien, 0);
}

// Số tiền còn nợ của một hóa đơn (hóa đơn đã hủy thì không còn nợ)
function getOwedAmount(invoice) {
  if (invoice.TrangThai === "DA_HUY") return 0;
  return invoice.TongTien - getPaidAmount(invoice);
}