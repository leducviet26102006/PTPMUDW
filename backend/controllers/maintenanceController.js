// import { getAllMaintenanceRequests, } from "../DAO/maintenanceDAO.js";
// import { getMaintenances, isMaintenancesLoaded, setMaintenances } from "../Model/maintenanceModel.js"

// export const initMaintenance = async () =>{
//     if(!isMaintenancesLoaded){
//         const data = await getAllMaintenanceRequests();
//         setMaintenances(data);
//     }
//     return {
//         success: true,
//         message: "Khởi tạo Model cư dân thành công"
//     };
// }

// export const getHomeSummaryMaintenance = async (req,res) =>{
//     try{
//         if (!isMaintenancesLoaded()) {
//                 return res.status(409).json({
//                     success: false,
//                     message: "Model chưa được khởi tạo"
//                 });
//         }
//         const maintenances = getMaintenances();
//         res.status(200).json({
//             success : true,
//             data : {
//                 pendingRequests : maintenances.filter(l=>l.TrangThai === "CHO_TIEP_NHAN").length,
//                 requestStatusSummary : maintenances.length
//             }
//         })
//     }catch (error) {
//         res.status(409).json({
//             success: false,
//             message: error.message
//         });
//     }
// }