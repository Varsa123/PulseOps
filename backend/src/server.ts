
import app from "./app";
import connectDB from "./config/db";
import { startMonitorScheduler } from "./jobs/monitor.scheduler";

const startServer = async (): Promise<void> => {
    try {
        // Connect to MongoDB.
        await connectDB();

        // Start automatic monitoring.
        startMonitorScheduler();

        // Start HTTP server.
        const PORT = Number(process.env.PORT) || 5000;

        app.listen(PORT, () => {
            console.log(`PulseOps server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Unable to start PulseOps:", error);
        process.exit(1);
    }
};

startServer();
