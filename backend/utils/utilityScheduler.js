
import cron from "node-cron";

const TIME_ZONE = "Asia/Ho_Chi_Minh";

let isRunning = false;
let completedPeriods = new Set();

/**
 * Lấy ngày hiện tại theo múi giờ Việt Nam.
 */
const getVietnamDate = () => {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "numeric",
        day: "numeric"
    }).formatToParts(new Date());

    const result = {};

    for (const part of parts) {
        if (part.type !== "literal") {
            result[part.type] = Number(part.value);
        }
    }

    return result;
};

/**
 * Xác định tháng trước.
 *
 * Ví dụ:
 * 05/01/2027 -> tháng 12/2026
 * 05/06/2027 -> tháng 05/2027
 */
const getPreviousMonth = (year, month) => {
    const date = new Date(Date.UTC(year, month - 2, 1));

    return {
        month: date.getUTCMonth() + 1,
        year: date.getUTCFullYear()
    };
};

/**
 * Kiểm tra và kích hoạt tạo dữ liệu điện nước.
 *
 * onGenerate:
 * Hàm xử lý tạo dữ liệu điện nước trong hệ thống.
 */
export const startUtilityScheduler = ({ onGenerate }) => {

    if (typeof onGenerate !== "function") {
        throw new Error(
            "Scheduler yêu cầu truyền vào hàm onGenerate hợp lệ."
        );
    }

    const checkAndGenerate = async () => {

        const today = getVietnamDate();

        // Chỉ thực hiện vào ngày 5.
        if (today.day !== 5) return;

        const { month, year } = getPreviousMonth(
            today.year,
            today.month
        );

        const periodKey = `${year}-${String(month).padStart(2, "0")}`;

        // Tránh chạy trùng trong cùng tiến trình.
        if (isRunning || completedPeriods.has(periodKey)) {
            return;
        }

        isRunning = true;

        console.log(
            `[UTILITY SCHEDULER] Bắt đầu tạo dữ liệu tháng ${month}/${year}`
        );

        try {
            await onGenerate({ month, year });

            completedPeriods.add(periodKey);

            console.log(
                `[UTILITY SCHEDULER] Hoàn thành tạo dữ liệu tháng ${month}/${year}`
            );

        } catch (error) {

            console.error(
                `[UTILITY SCHEDULER] Lỗi tạo dữ liệu tháng ${month}/${year}:`,
                error
            );

        } finally {
            isRunning = false;
        }
    };

    // Kiểm tra ngay khi server khởi động.
    // Hữu ích khi server được khởi động lại vào ngày 5.
    checkAndGenerate();

    // Kiểm tra mỗi 15 phút.
    // Nếu lần tạo trước thất bại, có thể thử lại trong ngày 5.
    const task = cron.schedule(
        "*/15 * * * *",
        checkAndGenerate,
        {
            timezone: TIME_ZONE
        }
    );

    console.log(
        "[UTILITY SCHEDULER] Đã khởi động. Múi giờ: Asia/Ho_Chi_Minh"
    );

    return task;
};
