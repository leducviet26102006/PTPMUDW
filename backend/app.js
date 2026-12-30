
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import refreshTokenRouter from "./routes/refreshToken.js";
import { connectDB } from "./config/database.js";
import { initSocket } from "./socket/socket.js";
import { startUtilityScheduler } from "./controllers/utilityController.js";
import { generateMonthlyUtilityData ,generateMonthlyInvoices} from "./utils/utilityScheduler.js";
import {initializeRepairDispatch} from "./controllers/repairController.js";

import { verifyToken } from "./middlewares/verifyToken.js";
import { requireJWT } from "./middlewares/requireJWT.js";

// Authentication
import login from "./routes/login.js";
import logout from "./routes/logout.js";

// Admin routers
import homeRouter from "./routes/admin/homeRouter.js";
import floorPlanRouter from "./routes/admin/floorPlanRouter.js";
import residentRouter from "./routes/admin/residentRouter.js";
import companiesRouter from "./routes/admin/companiesRouter.js";
import financeRouter from "./routes/admin/financeRouter.js";
import contractRouter from "./routes/admin/contractRouter.js";
import serviceRouter from "./routes/admin/serviceRouter.js"
import staffRouter from "./routes/admin/staffRouter.js";
import vehicleRouter from "./routes/admin/vehicleRouter.js"
import repairRouter from "./routes/admin/repairRouter.js";
import notificationsRouter from "./routes/admin/notificationsRouter.js"

// Resident routers
import residentDashboard from "./routes/resident/dashboard.js";
import residentInvoices from "./routes/resident/invoices.js";
import residentMaintenance from "./routes/resident/maintenance.js";
import residentProfile from "./routes/resident/profile.js";
import residentVehicles from "./routes/resident/vehicles.js";

import companyRouter from "./routes/company/companyRouter.js";

// Technical routers
import technicalHome from "./routes/technical/home.js";
import technicalWorkManagement from "./routes/technical/workManagement.js";
import technicalRepairHistory from "./routes/technical/repairHistory.js";
import technicalProfile from "./routes/technical/profile.js";
import technicalSettings from "./routes/technical/settings.js";
// ========================================
// 1. INITIALIZATION
// ========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
    path: path.join(__dirname, ".env"),
});

const app = express();
const server = createServer(app);

const PORT = process.env.PORT || 3000;

// Frontend directory
const frontendPath = path.resolve(__dirname, "../frontend");

// ========================================
// 2. MIDDLEWARE
// ========================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Đọc cookie từ request
app.use(cookieParser());
// ========================================
// 3. STATIC FILES
// ========================================

// Shared resources
app.use(
    "/shared",
    express.static(path.join(frontendPath, "shared"))
);

// CSS
app.use(
    "/css",
    express.static(path.join(frontendPath, "css"))
);

// Images, icons and other assets
app.use(
    "/assets",
    express.static(path.join(frontendPath, "assets"))
);

// Admin frontend
app.use(
    "/admin",
    express.static(path.join(frontendPath, "admin"))
);

// Company frontend
app.use(
    "/company",
    express.static(path.join(frontendPath, "company"))
);

// Resident frontend
app.use(
    "/resident",
    express.static(path.join(frontendPath, "Resident"))
);

// Technical frontend
app.use(
    "/technical",
    express.static(path.join(frontendPath, "technical"))
);

// ========================================
// 4. PUBLIC PAGES
// ========================================

app.get("/", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});
app.get("/support.html", (req, res) => {
    res.sendFile(path.join(frontendPath, "support.html"));
});
app.get("/suport.html", (req, res) => {
    res.sendFile(path.join(frontendPath, "suport.html"));
});

// ========================================
// 5. AUTHENTICATION ROUTES
// ========================================

app.use(login);
app.use(refreshTokenRouter);
app.use(logout);

// ========================================
// 6. AUTHORIZATION MIDDLEWARE
// ========================================

const residentAuth = [
    verifyToken,
    requireJWT(1),
];

const adminAuth = [
    verifyToken,
    requireJWT(4),
];
 const companyAuth = [ verifyToken, requireJWT(2), ]; 
const technicalAuth = [
    verifyToken,
    requireJWT(3),
];
// ========================================
// 7. RESIDENT API
// ========================================

app.use(
    "/api/resident",
    ...residentAuth,
    residentDashboard
);

app.use(
    "/api/resident",
    ...residentAuth,
    residentInvoices
);

app.use(
    "/api/resident",
    ...residentAuth,
    residentMaintenance
);

app.use(
    "/api/resident",
    ...residentAuth,
    residentProfile
);

app.use(
    "/api/resident",
    ...residentAuth,
    residentVehicles
);
// ========================================
// 8. TECHNICAL API
// ========================================

// Dashboard kỹ thuật
app.use(
    "/api/technical",
    ...technicalAuth,
    technicalHome
);

// Quản lý công việc
app.use(
    "/api/technical",
    ...technicalAuth,
    technicalWorkManagement
);

// Lịch sử sửa chữa
app.use(
    "/api/technical",
    ...technicalAuth,
    technicalRepairHistory
);

// Hồ sơ cá nhân
app.use(
    "/api/technical",
    ...technicalAuth,
    technicalProfile
);
app.use(
    "/api/technical",
    verifyToken,
    requireJWT(3),
    technicalSettings
);
// ========================================
// 8. ADMIN API
// ========================================

app.use(
    "/api/admin/home",
    ...adminAuth,
    homeRouter
);

app.use(
    "/api/admin/floorPlans",
    ...adminAuth,
    floorPlanRouter
);

app.use(
    "/api/admin/residents",
    ...adminAuth,
    residentRouter
);

app.use(
    "/api/admin/companies",
    ...adminAuth,
    companiesRouter
);

app.use(
    "/api/admin/finance",
    ...adminAuth,
    financeRouter
);

app.use(
    "/api/admin/contracts",
    ...adminAuth,
    contractRouter
);
app.use("/api/company", ...companyAuth, companyRouter);

app.use(
    "/api/admin/services",
    ...adminAuth,
    serviceRouter
);

app.use(
    "/api/admin/staff",
    ...adminAuth,
    staffRouter
);

app.use(
    "/api/admin/vehicles",
    ...adminAuth,
    vehicleRouter
);

app.use(
    "/api/admin/repair-requests",
    ...adminAuth,
    repairRouter
);

app.use(
    "/api/admin/notifications",
    ...adminAuth,
    notificationsRouter
);
// ========================================
// 9. 404 API HANDLER
// ========================================

app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "Không tìm thấy API yêu cầu.",
        path: req.originalUrl,
    });
});

// ========================================
// 10. GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
    console.error("Server Error:", err);

    if (res.headersSent) {
        return next(err);
    }

    res.status(err.status || 500).json({
        success: false,
        message:
            err.status && err.status < 500
                ? err.message
                : "Đã xảy ra lỗi máy chủ.",
    });
});

// ========================================
// 11. START SERVER
// ========================================

const startServer = async () => {
    try {
        // 1. Kết nối Database
        await connectDB();

        console.log("[DATABASE] Kết nối thành công.");

        // 2. Khởi tạo Socket.IO
        initSocket(server);

        console.log("[SOCKET] Socket.IO đã khởi tạo.");

        // 3. Khởi tạo hệ thống điều phối sửa chữa
        // Bao gồm xử lý Queue và bật Aging Scheduler.
        await initializeRepairDispatch();

        console.log("[REPAIR] Hệ thống điều phối đã khởi tạo.");

        // 4. Khởi chạy HTTP Server
        server.listen(PORT, () => {
            console.log("-----------------------------------");
            console.log("QLTN SERVER STARTED");
            console.log(`URL: http://localhost:${PORT}`);
            console.log(`Frontend: ${frontendPath}`);
            console.log("Socket.IO: ENABLED");
            console.log("REPAIR QUEUE: ENABLED");
            console.log("AGING SCHEDULER: ENABLED");
            console.log("-----------------------------------");
        });

    } catch (error) {
        console.error(
            "Không thể khởi động server:",
            error.message
        );

        process.exit(1);
    }
};

startUtilityScheduler({
    onGenerateUtility: generateMonthlyUtilityData,
    onGenerateInvoices : generateMonthlyInvoices
});

startServer();
