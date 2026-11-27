export const authLogin = (req,user) =>{
    req.session.user = {
    id: user.MaTaiKhoan,
    username: user.TenDangNhap,
    role: user.MaVaiTro,
    maCuDan: user.MaCuDan,
    maCongTy: user.MaCongTy,
    maKyThuat: user.MaKyThuat
  };
  console.log(req.session.user);
}
