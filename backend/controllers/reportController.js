// import { initResidents } from "./residentController.js";
// import { initApartments } from "./apartmentController.js";
// import { initRevenues } from "./financeController.js";
// import { initMaintenances } from "./maintenanceController.js";

// export const initializeReport = async (req,res) =>{
//     try {
//         const [step1, step2, step3, step4] = await Promise.all([
//             initResidents(),
//             initApartments(),
//             initRevenues(),
//             initMaintenances(),
//         ]);
//         res.status(200).json({
//           message: "Khởi tạo thành công",
//           data: { step1, step2, step3, step4 },
//         });
//         } catch (error) {
//         res.status(500).json({
//           message: "Lỗi khi khởi tạo dữ liệu",
//           error: error.message,
//         });
//     }
// }