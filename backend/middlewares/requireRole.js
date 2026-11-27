// Kiểm tra quyền theo vai trò
const requireRole = (...roles) => {
    return (req, res, next) => {
        const user = req.session.user;

        if (!user) {
            return res.status(401).json({
                message: "Bạn chưa đăng nhập"
            });
        }

        if (!roles.includes(user.role)) {
            return res.status(403).json({
                message: "Bạn không có quyền truy cập"
            });
        }

        next();
    };
};

export default requireRole;