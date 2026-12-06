document.addEventListener("DOMContentLoaded", () => {
    const id = decodeURIComponent(window.location.hash.substring(1));
    if (!id) return;

    const target = document.getElementById(id);
    if (!target) return;

    target.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

    let count = 0;

    const interval = setInterval(() => {
        const isOrange = count % 2 === 0;

        target.style.setProperty(
            "background-color",
            isOrange ? "#ffedd5" : "#dbeafe",
            "important"
        );

        target.style.setProperty(
            "color",
            isOrange ? "#9a3412" : "#1e40af",
            "important"
        );

        target.style.setProperty(
            "box-shadow",
            isOrange
                ? "0 0 0 5px rgba(249,115,22,0.4)"
                : "none",
            "important"
        );

        // Đổi màu cả icon bên trong nút
        target.querySelectorAll("i, svg").forEach(icon => {
            icon.style.setProperty(
                "color",
                isOrange ? "#9a3412" : "",
                "important"
            );

            icon.style.setProperty(
                "stroke",
                isOrange ? "#9a3412" : "",
                "important"
            );
        });

        count++;

        if (count >= 6) {
            clearInterval(interval);

            target.style.removeProperty("background-color");
            target.style.removeProperty("color");
            target.style.removeProperty("box-shadow");

            target.querySelectorAll("i, svg").forEach(icon => {
                icon.style.removeProperty("color");
                icon.style.removeProperty("stroke");
            });
        }
    }, 500);
});