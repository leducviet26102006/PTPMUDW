import { countCompanyContractsByStatus, getAllOffices, countExpiringContracts} from "../DAO/officeDAO.js"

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
