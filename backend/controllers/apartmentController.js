// import { getAllApartments,} from "../DAO/apartmentDAO.js";
// import { 
//     isApartmentsLoaded,
//     getApartments,
//     setApartments,
// } from "../Model/apartmentModel.js";


// export const initApartments = async () => {
//     if (!isApartmentsLoaded()) {
//         const data = await getAllApartments();
//         setApartments(data);
//     }
//     return {
//         success: true,
//         message: "Khởi tạo Model căn hộ thành công"
//     };
// };

// export const getApartmentSummaryData = () => {
//     if (!isApartmentsLoaded()) {
//         throw new Error("Model chưa được khởi tạo");
//     }
//     const apartments = getApartments();
//     const totalApartments = apartments.length;
//     const occupiedApartments = apartments.filter(a => a.TrangThai === "DANG_THUE").length;
//     const vacant = apartments.filter(a => a.TrangThai === "TRONG").length;
//     const maintenance = apartments.filter(a => a.TrangThai === "BAO_TRI").length;
//     return {
//         occupiedApartments,
//         totalApartments,
//         occupancyRate: totalApartments > 0
//             ? `${Math.round((occupiedApartments / totalApartments) * 100)}%`
//             : "0%",
//         vacant,
//         maintenance
//     };
// };

// export const getApartmentSummary = (req, res) => {
//     try {
//         const data = getApartmentSummaryData();

//         res.json({
//             success: true,
//             message: "Lấy thống kê căn hộ thành công",
//             data
//         });

//     } catch (error) {
//         res.status(409).json({
//             success: false,
//             message: error.message
//         });
//     }
// };



