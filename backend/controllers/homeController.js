import {
  countApartments,
  countApartmentsByStatus,
} from "../DAO/apartmentDAO.js";
import { countActiveContracts } from "../DAO/contractDAO.js";
import {
  countMaintenancePending,
  countMaintenanceRequests,
} from "../DAO/maintenanceDAO.js";
import { countResidents, getResidentTrend } from "../DAO/residentDAO.js";
import { getPendingTasks,getRecentActivities } from "../DAO/HomeAdminDAO.js";

export const getHomeOverView = async (req, res) => {
  try {
    const totalResidents = await countResidents();
    const residentTrend = await getResidentTrend();
    const occupiedApartments = await countApartmentsByStatus("DANG_THUE");
    const totalApartment = await countApartments();
    const occupancyRate =
      totalApartment > 0
        ? Number(((occupiedApartments / totalApartment) * 100).toFixed(2))
        : 0;
    const activeContracts = await countActiveContracts();
    const pendingRequests = await countMaintenancePending();
    const requestStatusSummary = await countMaintenanceRequests();
    return res.status(200).json({
      totalResidents,
      residentTrend,
      occupiedApartments,
      occupancyRate,
      activeContracts,
      pendingRequests,
      requestStatusSummary,
    });
  } catch (error) {
    res.status(500).json(error.message);
  }
};


export const getHomeTaskListController = async (req, res) => {
    try {
        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 5)
        );

        const offset = (page - 1) * limit;

        const data = await getPendingTasks(limit, offset);

        res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Lỗi lấy công việc:", error);

        res.status(500).json({
            success: false,
            message: "Không thể lấy danh sách công việc."
        });
    }
};


export const getRecentActivitiesController = async (req, res) => {
    try {
        const page = Math.max(
            1,
            Number.parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 5)
        );

        const offset = (page - 1) * limit;

        const data = await getRecentActivities(limit, offset);

        res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        console.error("Lỗi lấy hoạt động:", error);

        res.status(500).json({
            success: false,
            message: "Không thể lấy hoạt động gần đây."
        });
    }
};
