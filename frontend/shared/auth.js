const Auth = {
    getToken() {
        return sessionStorage.getItem("qltn_access_token");
    },

    getUser() {
        const user = sessionStorage.getItem("qltn_user");
        return user ? JSON.parse(user) : null;
    },

    async checkRole(allowedRole) {
        const token = this.getToken();
        const user = this.getUser();

        if (!token || !user) {
            window.location.replace("/");
            return false;
        }

        if (Number(user.roleId) !== allowedRole) {
            const redirect = {
                1: "/resident/Dashboard.html",
                2: "/company/pages/home.html",
                3: "/technical/pages/home.html",
                4: "/admin/pages/home.html"
            };

            window.location.replace(redirect[user.roleId] || "/");
            return false;
        }

        return true;
    },

    logout() {
        sessionStorage.removeItem("qltn_access_token");
        sessionStorage.removeItem("qltn_user");
        window.location.replace("/");
    }
};
