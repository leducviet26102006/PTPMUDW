import {
    getApartmentsByFloor
} from "../DAO/apartmentDAO.js";

import {
    getOfficesByFloor
} from "../DAO/officeDAO.js";

import {
    getFloorPlanDetailDAO,
    remindPaymentDAO
} from "../DAO/floorPlanDAO.js";

import { emitToAccounts } from "../socket/socket.js";
/* =====================================================
   1. LẤY SƠ ĐỒ MẶT BẰNG THEO TẦNG
   GET /api/admin/floorPlans/floor/:floor
   ===================================================== */

export const getFloorPlan = async (req, res) => {

    try {

        const floor = Number(req.params.floor);

        // Kiểm tra tầng

        if (!Number.isInteger(floor) || floor < 1) {

            return res.status(400).json({
                success: false,
                message: "Tầng không hợp lệ."
            });
        }

        // Lấy căn hộ và văn phòng song song

        const [
            apartments,
            offices
        ] = await Promise.all([

            getApartmentsByFloor(floor),

            getOfficesByFloor(floor)

        ]);

        return res.status(200).json({

            success: true,

            message: "Lấy dữ liệu mặt bằng thành công.",

            data: {
                apartments,
                offices
            }

        });

    } catch (error) {

        console.error("Lỗi lấy sơ đồ mặt bằng:", error);

        return res.status(500).json({

            success: false,

            message: "Không thể lấy dữ liệu sơ đồ mặt bằng."

        });
    }
};


/* =====================================================
   2. LẤY CHI TIẾT MẶT BẰNG
   GET /api/admin/floorPlans/detail/:maMatBang
   ===================================================== */

export const getFloorPlanDetail = async (req, res) => {

    try {

        const maMatBang = Number(req.params.maMatBang);

        // Kiểm tra mã mặt bằng

        if (!Number.isInteger(maMatBang) || maMatBang < 1) {

            return res.status(400).json({

                success: false,

                message: "Mã mặt bằng không hợp lệ."

            });
        }

        // Lấy dữ liệu chi tiết

        const data = await getFloorPlanDetailDAO(maMatBang);

        // Không tìm thấy mặt bằng

        if (!data.matBang) {

            return res.status(404).json({

                success: false,

                message: "Không tìm thấy mặt bằng."

            });
        }

        return res.status(200).json({

            success: true,

            message: "Lấy chi tiết mặt bằng thành công.",

            data

        });

    } catch (error) {

        console.error("Lỗi lấy chi tiết mặt bằng:", error);

        return res.status(500).json({

            success: false,

            message: "Không thể lấy chi tiết mặt bằng."

        });
    }
};


/* =====================================================
   3. NHẮC NHỞ THANH TOÁN
   POST /api/admin/floorPlans/remind-payment

   Body:
   {
       "MaMatBang": 1
   }
   ===================================================== */

export const remindPayment = async (req, res) => {
    try {
        const { MaMatBang } = req.body;

        if (!MaMatBang) {
            return res.status(400).json({
                success: false,
                message: "Thiếu mã mặt bằng"
            });
        }

        // Gọi DAO để tạo thông báo trong database
        const result = await remindPaymentDAO(MaMatBang);

        if (!result.success) {
            return res.status(400).json(result);
        }

        // Gửi thông báo realtime qua Socket.IO
        console.log("[REMIND PAYMENT] Result:", result);
console.log("[REMIND PAYMENT] Account IDs:", result.accountIds);

const socketSent = emitToAccounts({
    accountIds: result.accountIds,
    event: "notification:new",
    data: {
        maThongBao: result.maThongBao,
        tieuDe: result.title,
        noiDung: result.content,
        loaiThongBao: "THANH_TOAN",
        ngayTao: new Date()
    }
});

console.log("[REMIND PAYMENT] Socket sent:", socketSent);

        return res.status(200).json({
            success: true,
            message: "Đã gửi nhắc nhở thanh toán",
            data: result
        });

    } catch (error) {
        console.error("Lỗi nhắc nhở thanh toán:", error);

        return res.status(500).json({
            success: false,
            message: "Lỗi máy chủ"
        });
    }
};