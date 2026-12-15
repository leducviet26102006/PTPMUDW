import { getApartmentsByFloor } from "../DAO/apartmentDAO.js";
import { getOfficesByFloor } from "../DAO/officeDAO.js";

export const getFloorPlan = async(req, res) => {
    try {
        const floor = Number(req.params.floor);
        const apartments = await getApartmentsByFloor(floor);
        const offices = await getOfficesByFloor(floor);

        res.status(200).json({
        success: true,
        message: "Lấy dữ liệu mặt bằng thành công",
        data: {
            apartments,
            offices,
        },
        });
    } catch (error) {
        console.error("Lỗi lấy mặt bằng:", error);

        res.status(500).json({
        success: false,
        message: error.message,
        });
    }
};
