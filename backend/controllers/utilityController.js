
import cron from "node-cron";
import { emitToUser } from "../socket/socket.js";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const CHECK_INTERVAL = "0 */3 * * *";
let isRunning = false;
const completedPeriods = new Set();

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


const getPreviousMonth = (year, month) => {
    const date = new Date(Date.UTC(year, month - 2, 1));

    return {
        month: date.getUTCMonth() + 1,
        year: date.getUTCFullYear()
    };
};


const getPeriodKey = (month, year) => {
    return `${year}-${String(month).padStart(2, "0")}`;
};

const sendInvoiceNotifications = (invoiceResult, month, year) => {
    const recipients = [
        ...new Set(invoiceResult.recipients || [])
    ];
    for (const maTaiKhoan of recipients) {
        emitToUser(maTaiKhoan, "new_notification", {
            type: "NEW_INVOICE",
            month,
            year,
            message: `Bạn có hóa đơn mới cần thanh toán của kỳ ${month}/${year}`,
            createdAt: new Date().toISOString()
        });
    }
    console.log(
        `[MONTHLY SCHEDULER] Đã gửi thông báo realtime cho ${recipients.length} tài khoản.`
    );
};


export const startUtilityScheduler = ({onGenerateUtility,onGenerateInvoices}) => {
    //Tạo dữ liệu điện nước
    const checkAndGenerate = async () => {
        if (isRunning) {
            return;
        }

        const today = getVietnamDate();
        if (today.day < 5) {
            return;
        }

        const { month, year } = getPreviousMonth(
            today.year,
            today.month
        );

        const periodKey = getPeriodKey(month, year);
        if (completedPeriods.has(periodKey)) {
            return;
        }

        isRunning = true;
        try {
            const utilityResult = await onGenerateUtility({month,year});
            if (!utilityResult || utilityResult.success !== true) {
                throw new Error(
                    utilityResult?.message ||
                    "Không thể tạo dữ liệu điện nước."
                );
            }
            //tổng hợp hóa đơn
            const invoiceResult = await onGenerateInvoices({month,year});
            if (!invoiceResult ||invoiceResult.success !== true) {
                throw new Error(
                    invoiceResult?.message ||
                    "Không thể tạo hóa đơn."
                );
            }

            console.log(
                `[MONTHLY SCHEDULER] Tổng hợp thành công ${invoiceResult.total || 0} hóa đơn.`
            );

            sendInvoiceNotifications(invoiceResult,month,year);

            //hoàn thành
            completedPeriods.add(periodKey);

        } catch (error) {
            console.error(error);
        } finally {
            isRunning = false;
        }
    };

    //Kiểm tra khi khởi động

    checkAndGenerate().catch(error => {
        console.error(
            "[MONTHLY SCHEDULER] Lỗi kiểm tra khi khởi động:",
            error
        );
    });

    // kiểm tra định kì

    const task = cron.schedule(
        CHECK_INTERVAL,
        () => {
            checkAndGenerate().catch(error => {
                console.error(
                    "[MONTHLY SCHEDULER] Lỗi cron:",
                    error
                );
            });
        },
        {
            timezone: TIME_ZONE
        }
    );

    console.log(
        "[MONTHLY SCHEDULER] Đã khởi động."
    );

    return task;
};

export const startMonthlyBillingScheduler =
    startUtilityScheduler;
