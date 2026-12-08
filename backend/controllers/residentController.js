import { getAllResidents, getResidentTrend, insertResident, updateResident,deleteResident, } from "../DAO/residentDAO.js"
import { getAllApartments } from "../DAO/apartmentDAO.js";
import { countDepartedResidents } from "../utils/countResidentDeparture.js";

export const getResidents = async (req,res) => {
    try{
        const residentList = await getAllResidents();
        return res.status(200).json({
            success : true,
            totalResident : residentList.filter(l=>l.TrangThai === 'HOAT_DONG').length,
            newResidents : Math.abs(await getResidentTrend()),
            residentLeaves : await countDepartedResidents(),
            data : residentList
        })
    }catch(error){
        return res.status(500).json({
            success :false
        });
    }
}

export const setResidents = async (req, res) => {
    try {
        const residentInfo = req.body;

        console.log("Dữ liệu thêm cư dân:", residentInfo);

        const residentID = await insertResident(residentInfo);

        return res.status(201).json({
            success: true,
            residentID
        });

    } catch (error) {
        console.error("LỖI THÊM CƯ DÂN:", error);

        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

export const changeResident = async(req,res) =>{
    try{
        const residentInfo = req.body;
        const {id} = req.params;
        const updateStatus = await updateResident(id,residentInfo);
        if(updateStatus>0){
            res.status(200).json({
                success : true
            });
        }else res.status(500).json({
            success :false
        })
            
    }catch(error){
        return res.status(500).json({
            success :false
        });
    }
}

export const getApartments = async (req,res)=>{
    try{
        return res.status(200).json({
            success : true,
            data : await getAllApartments()
        })
    }catch(error){
        return res.status(500).json({
            success :false
        });
    }
}

export const deleteResidentController = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await deleteResident(id);

        if (result === 0) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy cư dân"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Xóa cư dân thành công"
        });

    } catch (error) {
        console.error("Lỗi xóa cư dân:", error);

        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};