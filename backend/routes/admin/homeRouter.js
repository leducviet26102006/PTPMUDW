import { Router } from "express";
import { connectDB } from "../../config/database.js";
import requireAuth from "../../middlewares/requireAuth.js";
import requireRole from "../../middlewares/requireRole.js";

const router = Router();

router.get("/home", requireAuth, requireRole(4), async (req, res) => {
    try {
        const db = await connectDB();
        const result = await db.request().query(`
            SELECT
                (SELECT COUNT(*) FROM CuDan) AS totalResidents,
                (SELECT COUNT(*) FROM MatBang WHERE LoaiMatBang = 'CAN_HO') AS apartmentCount,
                (SELECT COUNT(*) FROM MatBang
                 WHERE LoaiMatBang = 'CAN_HO' AND TrangThai = 'DA_THUE') AS occupiedApartments,
                (SELECT COUNT(*) FROM HopDong WHERE TrangThai = 'HIEU_LUC') AS activeContracts,
                (SELECT COUNT(*) FROM YeuCauSuaChua
                 WHERE TrangThai IN ('MOI', 'DANG_XU_LY')) AS pendingRequests,
                (SELECT COUNT(*) FROM Tang) AS floorCount,
                (SELECT COUNT(*) FROM CongTy) AS companyCount,
                (SELECT COUNT(*) FROM TaiKhoan WHERE MaVaiTro = 3) AS staffCount
        `);

        const data = result.recordset[0] ?? {};
        const apartmentCount = Number(data.apartmentCount || 0);
        const occupiedApartments = Number(data.occupiedApartments || 0);
        const occupancyRate = apartmentCount
            ? `${Math.round((occupiedApartments / apartmentCount) * 100)}%`
            : "0%";

        res.json({
            totalResidents: String(data.totalResidents || 0),
            occupiedApartments: String(occupiedApartments),
            occupancyRate,
            activeContracts: String(data.activeContracts || 0),
            pendingRequests: String(data.pendingRequests || 0),
            floorCount: String(data.floorCount || 0),
            apartmentCount: String(apartmentCount),
            companyCount: String(data.companyCount || 0),
            staffCount: String(data.staffCount || 0),
            tasks: [],
            activities: [],
        });
    } catch (error) {
        console.error("Loi tai du lieu trang chu admin:", error.message);
        res.status(500).json({
            message: "Không thể tải dữ liệu trang quản trị",
        });
    }
});

export default router;
