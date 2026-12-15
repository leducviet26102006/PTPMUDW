import express , {Router} from "express";
import { connectDB } from "../../config/database.js";
import { countApartments,countApartmentsByStatus } from "../../DAO/apartmentDAO.js";
import { countResidents,getResidentTrend } from "../../DAO/residentDAO.js";
import {countActiveContracts} from "../../DAO/contractDAO.js"
import { countMaintenancePending,countMaintenanceRequests } from "../../DAO/maintenanceDAO.js";
const router = Router();
router.get('/home',async (req,res)=>{
    try{
        //Cư dân
        const totalResidents = await countResidents();
        const residentTrend =  await getResidentTrend();
        //Căn hộ
        const apartmentStatus = await countApartmentsByStatus();
        const totalApartments = await countApartments();
        const occupiedApartments = apartmentStatus.find(item => item.TrangThai === "DANG_THUE").SoLuong;
        const occupancyRate = totalApartments > 0
        ? `${Math.round((occupiedApartments / totalApartments) * 100)}%`
        : "0%";
        //Hợp đồng
        const activeContracts = await countActiveContracts();
        //Yêu cầu sửa chữa
        const pendingRequests = await countMaintenancePending();
        const requestStatusSummary = await countMaintenanceRequests();
        res.status(200).json({
            "totalResidents" : totalResidents,
            "residentTrend" : residentTrend,
            "occupiedApartments" : occupiedApartments,
            "occupancyRate" : occupancyRate,
            "activeContracts" : activeContracts,
            "pendingRequests" : pendingRequests,
            "requestStatusSummary" : requestStatusSummary
        })
    }catch(error){
        console.error(error);
        res.status(500).json({message : "Lỗi truy vấn"});
    }
    
})

export default router;