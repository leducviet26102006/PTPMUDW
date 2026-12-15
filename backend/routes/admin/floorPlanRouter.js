import { Router } from "express";

import { getAllOffices } from "../../DAO/officeDAO.js";
import { getAllApartments } from "../../DAO/apartmentDAO.js";

// Model căn hộ
import {
    setApartments,
    isApartmentsLoaded,
    getApartmentsByFloor
} from "../../Model/apartmentModel.js";

// Model văn phòng
import {
    setOffices,
    isOfficesLoaded,
    getOfficesByFloor
} from "../../Model/officeModel.js";

const router = Router();

// API tải toàn bộ căn hộ và văn phòng vào Model
router.get("/floorPlans/load", async (req, res) => {
    try {
        if (!isApartmentsLoaded()) {
            const dataApartment = await getAllApartments();
            setApartments(dataApartment);
        }

        if (!isOfficesLoaded()) {
            const dataOffice = await getAllOffices();
            setOffices(dataOffice);
        }

        res.status(200).json({
            success: true,
            message: "Đã tải dữ liệu mặt bằng"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// API lấy danh sách căn hộ và văn phòng theo tầng
router.get("/floorPlans/floor/:floor", (req, res) => {
    try {
        const floor = req.params.floor;

        // Kiểm tra cả hai Model đã được tải chưa
        if (!isApartmentsLoaded() || !isOfficesLoaded()) {
            return res.status(503).json({
                success: false,
                message: "Dữ liệu mặt bằng chưa được tải"
            });
        }

        const apartments = getApartmentsByFloor(floor);
        const offices = getOfficesByFloor(floor);

        res.status(200).json({
            success: true,
            data: {
                apartments: apartments,
                offices: offices
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

export default router;