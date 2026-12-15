import { countApartmentsByStatus, countApartments } from "../DAO/apartmentDAO.js"
import { getAllMaintenanceRequests } from "../DAO/maintenanceDAO.js";
import { getAllResidents, getResidentTrend } from "../DAO/residentDAO.js";
import { getRevenues } from "../DAO/revenuesDAO.js";

export const getApartmentReport = async (req,res) =>{
    try{
        const occupiedApartments = await countApartmentsByStatus("DANG_THUE");
        const totalApartments = await countApartments();
        const occupancyRate =
            totalApartments > 0
            ? Number(((occupiedApartments / totalApartments) * 100).toFixed(2))
            : 0;
        const maintenance = await countApartmentsByStatus("BAO_TRI")
        res.status(200).json({
            success : true,
            data:{
                totalApartments,
                occupiedApartments,
                occupancyRate,
                vacant : totalApartments - occupiedApartments - maintenance,
                maintenance

            }
        })
    }catch(error){
        res.status(500).json({
            success : false
        })
    }
}

export const getResidentReport = async (req,res) =>{
    try{
        const residentList = await getAllResidents();
        res.status(200).json({
            success : true,
            data:{
            totalResidentActive : residentList.filter(l=>l.TrangThai === 'HOAT_DONG').length,
            totalResidents : residentList.length,
            residentTrend: await getResidentTrend()

            }
        })
    }catch(error){
        res.status(500).json({
            success : false
        })
    }
}

export const getRevenuesReport = async (req,res) =>{
    const dataRevenues = await getRevenues(6);
    try{
        res.status(200).json({
            success :true,
            data: dataRevenues
        })
    }catch(error){
        res.status(500).json({
            success : false
        })
    }
}

export const getMaintenance = async (req,res) => {
    try{
        const maintenanceList = await getAllMaintenanceRequests();
        const requestScale= maintenanceList.length;
        const pending= maintenanceList.filter(i=>i.TrangThai === 'CHO_TIEP_NHAN').length;
        const pendingRequests = pending;
        const processing= maintenanceList.filter(i=>i.TrangThai==='DANG_XU_LY').length;
        const completed=maintenanceList.filter(i=>i.TrangThai==='HOAN_THANH').length;
        const rejected=maintenanceList.filter(i=>i.TrangThai==='TU_CHOI').length;
        res.status(200).json({
            success : true,
            data:{
                pendingRequests,
                requestScale,
                pending,
                processing,
                completed,
                rejected
            }
        })
        
    }catch(error){
        res.status(500).json({
            success : false
        })
    }
}

