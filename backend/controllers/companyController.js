import { countCompanyContractsByStatus, getAllOffices, countExpiringContracts, createCompanyDAO,updateCompanyDAO} from "../DAO/officeDAO.js"

export const getSummaryCompanies = async(req,res)=>{
    try{
        const companies = await getAllOffices();
        res.status(200).json({
            success : true,
            data: {
                companies
            },
                summary:{
                    totalCompanies : companies.length,
                    activeCompanies : companies.filter(l=>l.TrangThai === "HOAT_DONG").length,
                    expiringCompanies : await countCompanyContractsByStatus("HIEU_LUC"),
                    expiredCompanies : await countExpiringContracts()
                }
        });
    }catch(error){
        res.status(500).json({
            success :false 
        })
    }
}

export const createCompany = async (req,res) =>{
    try{
        const infoCompany = req.body;
        const statusCreate = await createCompanyDAO(infoCompany);
        if(statusCreate){
            res.status(200).json({success : true});
        }
        else{
            res.status(500).json({
                success: false,
                message: "Lỗi"
            })
        }
    }catch(error){
        res.status(500).json({
            success :false 
        })
    }
}

export const updateInfoCompany = async (req,res) =>{
    try{
        const infoCompany = req.body;
        const idCompany = req.params.id;
        const updateStatus = await updateCompanyDAO(idCompany,infoCompany);
        if(updateStatus){
            res.status(200).json({
                success : true,
            })
        }
    }catch(error){
        res.status(500).json({
            success :false 
        })
    }
}

export const deleteInfoCompany = async (req,res) =>{
    const infoCompany = req.body;
    
    try{
        res.status(200).json({
            success : true,
            
        })
    }catch(error){
        res.status(500).json({
            success :false 
        })
    }
}
