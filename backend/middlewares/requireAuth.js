// Kiểm tra người dùng đã đăng nhập hay chưa
 const requireAuth = (req, res, next) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Bạn chưa đăng nhập"
        });
    }

    next();
};

export default requireAuth;