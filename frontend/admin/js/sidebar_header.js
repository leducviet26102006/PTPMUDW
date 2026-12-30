
document.addEventListener("DOMContentLoaded", () => {

    // =====================================================
    // 1. ADMIN DROPDOWN
    // =====================================================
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
            chevron?.classList.remove("rotate-180");
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && dropdownMenu) {
            dropdownMenu.classList.add("hidden");
            chevron?.classList.remove("rotate-180");
        }
    });


    // =====================================================
    // 2. ĐĂNG XUẤT
    // =====================================================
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


    // =====================================================
    // 3. SIDEBAR COLLAPSE
    // =====================================================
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


    // =====================================================
    // 4. REQUEST MENU - HOVER DROPDOWN
    // =====================================================
    const requestMenu = document.getElementById("requestMenu");
    const requestSubmenu = document.getElementById("requestSubmenu");

    if (requestMenu && requestSubmenu) {

        // Mặc định đóng menu
        requestSubmenu.style.display = "none";

        // Rê chuột vào menu cha
        requestMenu.addEventListener("mouseenter", () => {
            requestSubmenu.style.display = "block";
        });

        // Rê chuột ra ngoài menu cha
        requestMenu.addEventListener("mouseleave", () => {
            requestSubmenu.style.display = "none";
        });

        // Hỗ trợ click trên thiết bị cảm ứng
        const requestButton = requestMenu.querySelector("button");

        if (requestButton) {
            requestButton.addEventListener("click", (e) => {
                e.stopPropagation();

                const isClosed =
                    requestSubmenu.style.display === "none";

                requestSubmenu.style.display =
                    isClosed ? "block" : "none";
            });
        }
    }


    // =====================================================
    // 5. KHỞI TẠO LUCIDE ICONS
    // =====================================================
    if (window.lucide) {
        lucide.createIcons();
    }

});
