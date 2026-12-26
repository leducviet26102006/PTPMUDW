import fs from "fs";
import path from "path";

const logDir = path.join(process.cwd(), "backend", "logs");
const logFile = path.join(logDir, "vehicle-audit.log");

export const writeVehicleLog = async (data) => {
    try {
        await fs.promises.mkdir(logDir, { recursive: true });

        const logEntry = {
            ...data,
            timestamp: new Date().toISOString()
        };

        await fs.promises.appendFile(
            logFile,
            JSON.stringify(logEntry) + "\n",
            "utf8"
        );
    } catch (error) {
        console.error("Không thể ghi log gửi xe:", error);
    }
};