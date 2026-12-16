/* Gọi API backend bằng access token (lưu trong sessionStorage, đọc qua Auth.getToken() của /shared/auth.js).
   Backend trả { success: true, data } hoặc { success: false, message }. Hàm api() trả về phần data. */
async function api(path, { method = "GET", body } = {}) {
  const res = await fetch("/api/company" + path, {
    method,
    headers: { Authorization: "Bearer " + Auth.getToken(), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { Auth.logout(); throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại"); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.message || "Lỗi " + res.status);
  return json.data;
}
// Tải dữ liệu vào DATA[key]. Lỗi thì để dữ liệu rỗng và báo lỗi, không hiện dữ liệu mẫu gây hiểu nhầm.
async function loadData(key, path, fallback = []) {
  try { DATA[key] = await api(path); } catch (e) { DATA[key] = fallback; toast("Không tải được dữ liệu: " + e.message); }
}
const paidOf = (inv) => (inv.payments || []).filter((p) => p.TrangThai === "THANH_CONG").reduce((s, p) => s + p.SoTien, 0);