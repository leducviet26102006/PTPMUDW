const floorButtons = document.getElementById("floorButtons");
const floorSelect = document.getElementById("floorSelect");
const floorTitle = document.getElementById("floorTitle");

const TOTAL_FLOORS = 10;

let currentFloor = 10;

// Chỉ lưu dữ liệu của tầng đang hiển thị
let currentFloorApartments = [];
let currentFloorOffices = [];

// Modal
const modal = document.getElementById("roomModal");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const modalClose = document.getElementById("modalClose");
const modalDone = document.getElementById("modalDone");

// Khởi tạo Lucide
if (window.lucide) {
  lucide.createIcons();
}

// =====================================================
// 1. TẠO DANH SÁCH NÚT CHỌN TẦNG
// =====================================================

if (floorButtons) {
  for (let floor = TOTAL_FLOORS; floor >= 1; floor--) {
    const btn = document.createElement("button");

    btn.type = "button";
    btn.className =
      "floor-btn rounded-xl border border-blue-100 bg-white text-blue-900 px-3 py-3 text-sm font-medium hover:bg-blue-50";

    btn.textContent = "Tầng " + floor;
    btn.dataset.floor = floor;

    btn.addEventListener("click", () => selectFloor(floor));

    floorButtons.appendChild(btn);
  }
}

// =====================================================
// 2. CHỌN TẦNG
// =====================================================

async function selectFloor(floor) {
  const parsedFloor = Number(floor);

  if (
    !Number.isInteger(parsedFloor) ||
    parsedFloor < 1 ||
    parsedFloor > TOTAL_FLOORS
  ) {
    console.warn("Tầng không hợp lệ:", floor);
    return;
  }

  currentFloor = parsedFloor;

  if (floorSelect) {
    floorSelect.value = String(currentFloor);
  }

  if (floorTitle) {
    floorTitle.textContent = "Mặt bằng tầng " + currentFloor;
  }

  // Cập nhật trạng thái nút tầng
  document.querySelectorAll(".floor-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.floor) === currentFloor);
  });

  // Xóa dữ liệu tầng cũ
  currentFloorApartments = [];
  currentFloorOffices = [];

  document.querySelectorAll(".apartment-room").forEach((room) => {
    room.dataset.room = "";

    const label = room.querySelector(".apt-label");

    if (label) {
      label.textContent = "Đang tải...";
    }
  });

  // Lấy dữ liệu tầng từ Backend
  await loadFloorData(currentFloor);
}

// Sự kiện chọn tầng bằng select
floorSelect?.addEventListener("change", (event) => {
  selectFloor(event.target.value);
});

// =====================================================
// 3. ĐÓNG MODAL
// =====================================================

function closeModal() {
  if (!modal) return;

  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

modalClose?.addEventListener("click", closeModal);
modalDone?.addEventListener("click", closeModal);

modal?.addEventListener("click", (event) => {
  if (event.target === modal) {
    closeModal();
  }
});

// =====================================================
// 4. LẤY DỮ LIỆU CĂN HỘ VÀ VĂN PHÒNG THEO TẦNG
// =====================================================

async function loadFloorData(floor) {
  try {
    const response = await fetch(`/api/admin/floorPlans/floor/${floor}`);

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Không thể tải dữ liệu tầng");
    }

    // Tránh hiển thị dữ liệu cũ khi người dùng đổi tầng
    if (Number(floor) !== currentFloor) {
      return;
    }

    renderFloorData(result.data.apartments || [], result.data.offices || []);
  } catch (error) {
    if (Number(floor) !== currentFloor) {
      return;
    }

    currentFloorApartments = [];
    currentFloorOffices = [];

    console.error("Lỗi tải dữ liệu tầng:", error);

    renderFloorData([], []);
  }
}

// =====================================================
// 5. HIỂN THỊ DỮ LIỆU CĂN HỘ VÀ VĂN PHÒNG
// =====================================================

function renderFloorData(apartments, offices) {
  // Lưu dữ liệu tầng hiện tại
  currentFloorApartments = [...apartments].sort((a, b) =>
    String(a.MaSo).localeCompare(String(b.MaSo)),
  );

  currentFloorOffices = [...offices].sort((a, b) =>
    String(a.MaSo).localeCompare(String(b.MaSo)),
  );

  const rooms = document.querySelectorAll(".apartment-room");

  rooms.forEach((room, index) => {
    const apartment = currentFloorApartments[index];

    const texts = room.querySelectorAll(".room-data text");

    if (!apartment) {
      room.dataset.room = "";

      const label = room.querySelector(".apt-label");

      if (label) {
        label.textContent = "Chưa có căn hộ";
      }

      if (texts[0]) texts[0].textContent = "Chưa có căn hộ";
      if (texts[1]) texts[1].textContent = "Diện tích: —";
      if (texts[2]) texts[2].textContent = "Giá thuê: —";
      if (texts[3]) texts[3].textContent = "Trạng thái: —";

      return;
    }

    room.dataset.room = apartment.MaSo;

    const label = room.querySelector(".apt-label");

    if (label) {
      label.textContent = apartment.MaSo;
    }

    if (texts[0]) {
      texts[0].textContent = apartment.MaSo;
    }

    if (texts[1]) {
      texts[1].textContent = `Diện tích: ${apartment.DienTich ?? "—"} m²`;
    }

    if (texts[2]) {
      texts[2].textContent = `Giá thuê: ${Number(apartment.GiaThue ?? 0).toLocaleString("vi-VN")} đ`;
    }

    if (texts[3]) {
      texts[3].textContent = `Trạng thái: ${apartment.TrangThai ?? "Chưa xác định"}`;
    }
  });

  // Hiển thị dữ liệu văn phòng lên sơ đồ
  const officeRooms = document.querySelectorAll('.room[data-type="office"]');

  officeRooms.forEach((room, index) => {
    const office = currentFloorOffices[index];

    const label = room.querySelector(".apt-label");
    const texts = room.querySelectorAll(".room-data text");

    if (!office) {
      room.dataset.room = "";

      if (label) label.textContent = "Chưa có văn phòng";

      if (texts[0]) texts[0].textContent = "Chưa có văn phòng";
      if (texts[1]) texts[1].textContent = "Diện tích: —";
      if (texts[2]) texts[2].textContent = "Giá thuê: —";
      if (texts[3]) texts[3].textContent = "Trạng thái thuê: —";

      return;
    }

    room.dataset.room = office.MaSo;

    if (label) {
      label.textContent = office.MaSo;
    }

    if (texts[0]) {
      texts[0].textContent = office.MaSo;
    }

    if (texts[1]) {
      texts[1].textContent = `Diện tích: ${office.DienTich ?? "—"} m²`;
    }

    if (texts[2]) {
      texts[2].textContent = `Giá thuê: ${Number(office.GiaThue ?? 0).toLocaleString("vi-VN")} đ`;
    }

    if (texts[3]) {
      texts[3].textContent = `Trạng thái thuê: ${office.TrangThai ?? "Chưa xác định"}`;
    }
  });
}

// =====================================================
// 6. HIỂN THỊ POPUP CHI TIẾT KHU VỰC
// =====================================================

document.querySelectorAll(".room").forEach((room) => {
  room.addEventListener("click", () => {
    if (!modal || !modalTitle || !modalBody) {
      console.warn("Thiếu HTML của popup chi tiết khu vực.");
      return;
    }

    const maSo = room.dataset.room;

    // Trường hợp văn phòng
    if (room.dataset.type === "office") {
      const data = currentFloorOffices.find(
        (item) => String(item.MaSo) === String(maSo),
      );

      modalTitle.textContent = maSo || "Văn phòng";

      if (!data) {
        modalBody.textContent = "Không tìm thấy dữ liệu văn phòng.";
      } else {
        modalBody.innerHTML = `
                    <div class="rounded-xl bg-amber-50 p-4 space-y-2">
                        <p class="font-semibold text-amber-900">
                            ${data.MaSo}
                        </p>

                        <p><b>Tầng:</b> ${data.SoTang ?? "—"}</p>
                        <p><b>Loại mặt bằng:</b> ${data.LoaiMatBang ?? "—"}</p>
                        <p><b>Vị trí:</b> ${data.ViTri ?? "—"}</p>
                        <p><b>Diện tích:</b> ${data.DienTich ?? "—"} m²</p>
                        <p><b>Giá thuê:</b> ${Number(data.GiaThue ?? 0).toLocaleString("vi-VN")} đ</p>
                        <p><b>Trạng thái:</b> ${data.TrangThai ?? "—"}</p>
                    </div>
                `;
      }
    }

    // Trường hợp căn hộ
    else {
      const data = currentFloorApartments.find(
        (item) => String(item.MaSo) === String(maSo),
      );

      modalTitle.textContent = maSo || "Căn hộ";

      if (!data) {
        modalBody.textContent = "Không tìm thấy dữ liệu căn hộ.";
      } else {
        modalBody.innerHTML = `
                    <div class="rounded-xl bg-blue-50 p-4 space-y-2">
                        <p class="font-semibold text-blue-900">
                            ${data.MaSo}
                        </p>

                        <p><b>Tầng:</b> ${data.SoTang ?? "—"}</p>
                        <p><b>Loại mặt bằng:</b> ${data.LoaiMatBang ?? "—"}</p>
                        <p><b>Vị trí:</b> ${data.ViTri ?? "—"}</p>
                        <p><b>Diện tích:</b> ${data.DienTich ?? "—"} m²</p>
                        <p><b>Giá thuê:</b> ${Number(data.GiaThue ?? 0).toLocaleString("vi-VN")} đ</p>
                        <p><b>Trạng thái:</b> ${data.TrangThai ?? "—"}</p>
                    </div>
                `;
      }
    }

    modal.classList.remove("hidden");
    modal.classList.add("flex");
  });
});

// =====================================================
// 7. KHỞI TẠO TRANG MẶT BẰNG
// =====================================================

async function initFloorPlan() {
  try {
    // Bước 1: Tải dữ liệu căn hộ và văn phòng vào Backend Model
    const response = await fetch("/api/admin/floorPlans/load");

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Không thể tải dữ liệu mặt bằng");
    }

    // Bước 2: Hiển thị tầng mặc định
    await selectFloor(currentFloor);
  } catch (error) {
    console.error("Lỗi khởi tạo mặt bằng:", error);
  }
}

// Chạy khi mở trang
initFloorPlan();
