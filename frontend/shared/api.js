
/**
 * =====================================================
 * QLTN - SHARED API REQUEST
 * =====================================================
 * - Tự động gửi Access Token
 * - Tự động refresh khi Access Token hết hạn
 * - Chống refresh đồng thời
 * - Tự động gửi lại request ban đầu
 * - Hỗ trợ JSON, FormData, Blob...
 * =====================================================
 */

let refreshPromise = null;
let isRedirecting = false;

// =====================================================
// AUTH HELPERS
// =====================================================

const getAccessToken = () => {
    return sessionStorage.getItem("qltn_access_token");
};

const clearAuth = () => {
    sessionStorage.removeItem("qltn_access_token");
    sessionStorage.removeItem("qltn_user");
};

const redirectToLogin = () => {
    if (isRedirecting) return;

    isRedirecting = true;
    clearAuth();

    window.location.replace("/");
};

// =====================================================
// REFRESH ACCESS TOKEN
// =====================================================

async function refreshAccessToken() {
    // Nếu đang có request refresh thì dùng chung Promise
    if (!refreshPromise) {
        refreshPromise = (async () => {
            const response = await fetch("/api/refresh-token", {
                method: "POST",
                credentials: "include",
                headers: {
                    Accept: "application/json"
                }
            });

            const result = await response.json().catch(() => ({}));

            if (!response.ok || !result.accessToken) {
                throw new Error(
                    result.message || "Phiên đăng nhập đã hết hạn."
                );
            }

            sessionStorage.setItem(
                "qltn_access_token",
                result.accessToken
            );

            // Thông báo cho các thành phần khác trong cùng tab
            window.dispatchEvent(
                new CustomEvent("qltn:token-refreshed", {
                    detail: {
                        accessToken: result.accessToken
                    }
                })
            );

            return result.accessToken;
        })().finally(() => {
            refreshPromise = null;
        });
    }

    return refreshPromise;
}

// =====================================================
// BUILD REQUEST
// =====================================================

const buildRequest = (url, options, token) => {
    const headers = new Headers(options.headers || {});

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    headers.set("Accept", "application/json");

    const isFormData = options.body instanceof FormData;

    if (
        options.body &&
        !isFormData &&
        !(options.body instanceof Blob) &&
        typeof options.body === "string" &&
        !headers.has("Content-Type")
    ) {
        headers.set("Content-Type", "application/json");
    }

    return fetch(url, {
        ...options,
        headers,
        credentials: "include"
    });
};

// =====================================================
// API REQUEST
// =====================================================

async function apiRequest(url, options = {}) {
    if (isRedirecting) {
        throw new Error("Đang chuyển về trang đăng nhập.");
    }

    let token = getAccessToken();

    if (!token) {
        redirectToLogin();
        throw new Error("Bạn chưa đăng nhập.");
    }

    // Request lần đầu
    let response = await buildRequest(url, options, token);

    // Access Token hết hạn
    if (response.status === 401) {
    try {
        // Kiểm tra xem request khác đã refresh token chưa
        const latestToken = getAccessToken();

        if (latestToken && latestToken !== token) {
            token = latestToken;
        } else {
            token = await refreshAccessToken();
        }

        // Retry request bằng token mới nhất
        response = await buildRequest(url, options, token);

    } catch (error) {
        redirectToLogin();
        throw error;
    }
}
    // Đọc response
    const contentType = response.headers.get("content-type") || "";

    let result;

    if (contentType.includes("application/json")) {
        result = await response.json();
    } else {
        result = await response.text();
    }

    // Token mới vẫn không được chấp nhận
    if (response.status === 401) {
        redirectToLogin();

        throw new Error(
            result?.message || "Phiên đăng nhập đã hết hạn."
        );
    }

    // Xử lý lỗi HTTP
    if (!response.ok) {
        const message =
            result?.message ||
            result?.error ||
            result?.detail ||
            (typeof result === "string" ? result : null) ||
            `Lỗi HTTP ${response.status}`;

        throw new Error(message);
    }

    return result;
}

// =====================================================
// OPTIONAL HELPERS
// =====================================================

async function apiGet(url, options = {}) {
    return apiRequest(url, {
        ...options,
        method: "GET"
    });
}

async function apiPost(url, data, options = {}) {
    return apiRequest(url, {
        ...options,
        method: "POST",
        body: data instanceof FormData
            ? data
            : JSON.stringify(data)
    });
}

async function apiPut(url, data, options = {}) {
    return apiRequest(url, {
        ...options,
        method: "PUT",
        body: data instanceof FormData
            ? data
            : JSON.stringify(data)
    });
}

async function apiDelete(url, options = {}) {
    return apiRequest(url, {
        ...options,
        method: "DELETE"
    });
}

// =====================================================
// EXPORT TO GLOBAL
// =====================================================

window.apiRequest = apiRequest;
window.apiGet = apiGet;
window.apiPost = apiPost;
window.apiPut = apiPut;
window.apiDelete = apiDelete;
window.refreshAccessToken = refreshAccessToken;
