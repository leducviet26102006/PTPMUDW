
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const departureFile = path.join(
    __dirname,
    "../dataLog/resident_departure.json"
);

// Đếm số cư dân đã rời đi
export const countDepartedResidents = async () => {
    try {
        const content = await fs.readFile(departureFile, "utf8");

        if (!content.trim()) return 0;

        const history = JSON.parse(content);

        if (!Array.isArray(history)) {
            throw new Error("File lịch sử cư dân không hợp lệ");
        }

        return history.length;

    } catch (error) {
        if (error.code === "ENOENT") return 0;

        console.error("Lỗi đếm cư dân rời đi:", error);
        throw error;
    }
};
