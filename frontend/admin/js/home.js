// 1. DỮ LIỆU MẶC ĐỊNH

const dashboardSlots = {
  totalResidents: "0",
  residentTrend: "Chưa có dữ liệu",

  occupiedApartments: "0",
  occupancyRate: "Chưa có dữ liệu",

  activeContracts: "0",
  contractTrend: "Chưa có dữ liệu",

  pendingRequests: "0",
  requestStatusSummary: "Chưa có dữ liệu",

  floorCount: "0",
  apartmentCount: "0",
  companyCount: "0",
  staffCount: "0",

  notificationCount: "",
  adminName: "Admin",
  adminNameGreeting: "Admin",
  adminRole: "Quản trị viên",

  currentDate: "—",
  currentTime: "—",
  year: new Date().getFullYear(),
  version: "1.0.0",
};

// 5. LÀM SẠCH DỮ LIỆU HTML
function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>'"]/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      })[character],
  );
}

function sanitizeIconName(iconName, fallback) {
  const cleaned = String(iconName ?? "").trim().toLowerCase();
  return /^[a-z0-9-]+$/.test(cleaned) ? cleaned : fallback;
}

// Đổ dữ liệu vào các phần tử có thuộc tính [data-bind="tênKey"]
function setSlot(key, value) {
  const elements = document.querySelectorAll(`[data-bind="${CSS.escape(key)}"]`);
  const textValue = value == null ? "" : String(value);
  elements.forEach((el) => {
    el.textContent = textValue;
  });
}

function renderList(containerId, items, type) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!Array.isArray(items) || items.length === 0) {
    container.innerHTML = `<div class="p-4 text-sm text-slate-400">Chưa có dữ liệu.</div>`;
    return;
  }

  const fallbackIcon = type === "task" ? "alert-circle" : "activity";

  container.innerHTML = items
    .map((item) => {
      const title = escapeHTML(item.title ?? "");
      const subtitle = escapeHTML(item.subtitle ?? "");

      const count =
        item.count == null
          ? ""
          : `
            <span class="ml-auto rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-xs font-semibold">
              ${escapeHTML(String(item.count))}
            </span>
          `;

      const time =
        item.time == null
          ? ""
          : `
            <span class="text-xs text-slate-400 whitespace-nowrap">
              ${escapeHTML(String(item.time))}
            </span>
          `;

      const icon = sanitizeIconName(item.icon, fallbackIcon);

      return `
        <div class="flex items-center gap-3 p-4">
          <div class="rounded-xl bg-slate-100 p-2.5 text-blue-600">
            <i data-lucide="${icon}" class="w-5 h-5"></i>
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-sm font-semibold text-slate-800">${title}</div>
            <div class="text-sm text-slate-500 mt-1">${subtitle}</div>
          </div>
          ${count}
          ${time}
        </div>
      `;
    })
    .join("");

  if (window.lucide) {
    lucide.createIcons();
  }
}

// CẬP NHẬT TOÀN BỘ DASHBOARD
function renderDashboard(data = {}) {
  const dashboardData = { ...dashboardSlots, ...data };

  Object.entries(dashboardData).forEach(([key, value]) => {
    setSlot(key, value);
  });

  renderList("taskList", data.tasks ?? [], "task");
  renderList("activityList", data.activities ?? [], "activity");
}

document.addEventListener("DOMContentLoaded", () => {
  const wrapper = document.getElementById("adminDropdownWrapper");
  const menuBtn = document.getElementById("adminMenuBtn");
  const dropdownMenu = document.getElementById("adminDropdownMenu");
  const chevron = document.getElementById("adminChevron");
  const logoutBtn = document.getElementById("logoutBtn");

  if (menuBtn && dropdownMenu) {
    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isHidden = dropdownMenu.classList.toggle("hidden");
      if (chevron) {
        chevron.classList.toggle("rotate-180", !isHidden);
      }
    });
  }

  document.addEventListener("click", (e) => {
    if (wrapper && dropdownMenu && !wrapper.contains(e.target)) {
      dropdownMenu.classList.add("hidden");
      if (chevron) {
        chevron.classList.remove("rotate-180");
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dropdownMenu) {
      dropdownMenu.classList.add("hidden");
      if (chevron) {
        chevron.classList.remove("rotate-180");
      }
    }
  });

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      if (!confirm("Bạn có chắc chắn muốn đăng xuất?")) return;

      try {
        console.log("Đang gửi yêu cầu logout...");
        const response = await fetch("/api/logout", {
          method: "POST",
          credentials: "same-origin",
        });

        let data = {};
        try {
          data = await response.json();
        } catch {
          data = {};
        }

        if (response.ok) {
          window.location.href = "/";
        } else {
          alert(data.message || "Đăng xuất thất bại.");
        }
      } catch (error) {
        console.error("Lỗi đăng xuất:", error);
        alert("Không thể kết nối tới máy chủ khi đăng xuất.");
      }
    });
  }

  const sidebar = document.getElementById("sidebar");
  const collapseBtn = document.getElementById("collapseBtn");
  const mobileMenu = document.getElementById("mobileMenu");

  if (sidebar && collapseBtn) {
    collapseBtn.addEventListener("click", () => {
      sidebar.classList.toggle("sidebar-collapsed");
    });
  }

  if (sidebar && mobileMenu) {
    mobileMenu.addEventListener("click", () => {
      sidebar.classList.toggle("mobile-open");
    });
  }

  renderDashboard({});

  if (window.lucide) {
    lucide.createIcons();
  }
});

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

// occupiedApartments = countApartmentsByStatus();
// 8. LẤY DỮ LIỆU TỪ BACKEND 
async function loadDashboardData() {
  try {
    const response = await fetch('/api/admin/home', {
      credentials: 'same-origin'
    });

    if (!response.ok) {
      throw new Error('Không tải được dữ liệu home');
    }

    const data = await response.json();
    renderDashboard(data);
  } catch (error) {
    console.error('Lỗi tải home:', error);
  }
}

loadDashboardData();
