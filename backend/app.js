import express from "express";
import session from "express-session";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { initSocket } from "./socket/socket.js";
import http from "node:http";

import { connectDB } from "./config/database.js";

import requireAuth from "./middlewares/requireAuth.js";
import requireRole from "./middlewares/requireRole.js";
import { noCache } from "./middlewares/noCache.js";

import login from "./routes/login.js";
import logout from "./routes/logout.js";

// Admin routers
import homeRouter from "./routes/admin/homeRouter.js";
import floorPlanRouter from "./routes/admin/floorPlanRouter.js";
import aiGeminiRouter from "./routes/admin/aiGeminiRouter.js";
import residentRouter from "./routes/admin/residentRouter.js";
import companiesRouter from "./routes/admin/companiesRouter.js"
import reportRouter from "./routes/admin/reportRouter.js"
import financeRouter from "./routes/admin/financeRouter.js"
import contractRouter from "./routes/admin/contractRouter.js"
// Resident routers
import residentDashboard from "./routes/resident/dashboard.js";
import residentInvoices from "./routes/resident/invoices.js";
import residentMaintenance from "./routes/resident/maintenance.js";
import residentProfile from "./routes/resident/profile.js";
import residentVehicles from "./routes/resident/vehicles.js";

// Xác định đường dẫn thư mục hiện tại
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const frontendPath = path.join(__dirname, "../frontend");

dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===============================
// SESSION
// ===============================

const sessionMiddleware = session({
    name: "QLToaNha.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        maxAge: 1000 * 60 * 60 * 8
    }
});

app.use(sessionMiddleware);

// ===============================
// PUBLIC ROUTES
// ===============================

app.get("/", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

app.use("/assets", express.static(path.join(frontendPath, "assets")));
app.use("/css", express.static(path.join(frontendPath, "css")));
app.use("/js", express.static(path.join(frontendPath, "admin", "js")));

app.get("/suport.html", (req, res) => {
    res.sendFile(path.join(frontendPath, "suport.html"));
});

app.use(login);
app.use(logout);

// ===============================
// RESIDENT API
// ===============================

app.use("/api/resident", requireAuth, requireRole(1), residentDashboard);
app.use("/api/resident", requireAuth, requireRole(1), residentInvoices);
app.use("/api/resident", requireAuth, requireRole(1), residentMaintenance);
app.use("/api/resident", requireAuth, requireRole(1), residentProfile);
app.use("/api/resident", requireAuth, requireRole(1), residentVehicles);

// ===============================
// STATIC PAGES - PHÂN QUYỀN
// ===============================

app.use(
    "/admin",
    requireAuth,
    requireRole(4),
    noCache,
    express.static(path.join(frontendPath, "admin"))
);

app.use(
    "/resident",
    requireAuth,
    requireRole(1),
    noCache,
    express.static(path.join(frontendPath, "Resident"))
);

app.use(
    "/company",
    requireAuth,
    requireRole(2),
    noCache,
    express.static(path.join(frontendPath, "company"))
);

app.use(
    "/technical",
    requireAuth,
    requireRole(3),
    noCache,
    express.static(path.join(frontendPath, "technical"))
);

// ===============================
// ADMIN API
// ===============================

app.use("/api/admin/home", homeRouter);
app.use("/api/admin/floorPlans", floorPlanRouter);
app.use("/api/admin/ai", aiGeminiRouter);
app.use("/api/admin/residents", residentRouter);
app.use("/api/admin/companies",companiesRouter);
app.use("/api/admin/report",reportRouter);
app.use("/api/admin/finance", financeRouter);
app.use("/api/admin/contracts",contractRouter)
// ===============================
// START SERVER
// ===============================

app.use('/api/admin',homeRouter);
app.use('/api/admin',floorPlanRouter);
// app.use('/api/admin',reportRouter);
app.use('/api/admin',aiGeminiRouter);

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    try {
        await connectDB();

        const server = http.createServer(app);

        initSocket(server, sessionMiddleware);

        server.listen(PORT, () => {
            console.log(`Server đang chạy tại http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Không thể khởi động server:", error.message);
    }
};

startServer();
