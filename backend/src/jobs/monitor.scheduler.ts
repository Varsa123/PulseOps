
import Monitor from "../models/monitor.model";
import Check from "../models/check.model";
import { checkMonitor } from "../services/monitoring.service";

let schedulerStarted = false;
let isChecking = false;

// Find monitors that are due for another check.
const runScheduledChecks = async (): Promise<void> => {
    // Prevent overlapping scheduler executions.
    if (isChecking) {
        return;
    }

    isChecking = true;

    try {
        const monitors = await Monitor.find()
            .select("_id userId interval");

        for (const monitor of monitors) {
            try {
                const latestCheck = await Check.findOne({
                    monitorId: monitor._id,
                    userId: monitor.userId
                })
                    .sort({ checkedAt: -1 })
                    .select("checkedAt")
                    .lean();

                const now = Date.now();

                const isDue =
                    !latestCheck ||
                    now - new Date(latestCheck.checkedAt).getTime()
                        >= monitor.interval * 1000;

                if (isDue) {
                    await checkMonitor(
                        monitor._id.toString(),
                        monitor.userId.toString()
                    );

                    console.log(
                        `Automatic check completed: ${monitor._id}`
                    );
                }

            } catch (error) {
                console.error(
                    `Scheduled check failed for monitor ${monitor._id}:`,
                    error
                );
            }
        }

    } catch (error) {
        console.error("Monitor scheduler error:", error);

    } finally {
        isChecking = false;
    }
};

// Start the scheduler only once.
export const startMonitorScheduler = (): void => {
    if (schedulerStarted) {
        return;
    }

    schedulerStarted = true;

    console.log("PulseOps automatic monitoring scheduler started.");

    // Run once immediately.
    void runScheduledChecks();

    // Check for monitors due every 10 seconds.
    setInterval(() => {
        void runScheduledChecks();
    }, 10 * 1000);
};
