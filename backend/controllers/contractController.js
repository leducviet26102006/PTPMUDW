// import { countActiveContracts, getAllContracts, } from "../DAO/contractDAO.js";
// import { getActiveContracts, getContracts, isContractsLoaded, setActiveContracts, setContracts } from "../Model/contractModel.js"

// export const initContract = async () =>{
//     if(!isContractsLoaded){
//         const data_1 = await getAllContracts();
//         const data_2 = await countActiveContracts();
//         setContracts(data_1);
//         setActiveContracts(data_2);
//     }
//     return {
//         success: true,
//         message: "Khởi tạo Model cư dân thành công"
//     };
// }

// export const getHomeSummaryContract = async (req,res) =>{
//     try{
//         if (!isContractsLoaded()) {
//                 return res.status(409).json({
//                     success: false,
//                     message: "Model chưa được khởi tạo"
//                 });
//         }
//         res.status(200).json({
//             success : true,
//             data : {
//                 ...getContracts(),
//                 ...getActiveContracts()
//             }
//         })
//     }catch (error) {
//         res.status(409).json({
//             success: false,
//             message: error.message
//         });
//     }
// }