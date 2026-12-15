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
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            const data = await response.json();

            if (response.ok) {
                sessionStorage.removeItem("qltn_access_token");
                sessionStorage.removeItem("qltn_user");

                window.location.replace("/");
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
      sidebar.classList.toggle("sidebar-collapsed");
    });
  }
  if (window.lucide) {
    lucide.createIcons();
  }
});