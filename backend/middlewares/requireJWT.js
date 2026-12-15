export const requireJWT = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Chưa xác thực tài khoản"
            });
        }

        if (!roles.includes(Number(req.user.role))) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền truy cập"
            });
        }

        next();
    };
};