
import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";

import connectDB from "./config/db";

import monitorRoutes from "./routes/monitor.routes";
import authRoutes from "./routes/auth.routes";
import analyticsRoutes from "./routes/analytics.routes";

import { startMonitorScheduler } from "./jobs/monitor.scheduler";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);

// Welcome route
app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "Welcome to PulseOps API!"
    });
});

// Health check
app.get("/api/health", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        status: "UP",
        message: "PulseOps backend is running!",
        timestamp: new Date().toISOString()
    });
});

// Monitor routes
app.use("/api/monitors", monitorRoutes);

// Analytics routes
app.use("/api/analytics", analyticsRoutes);

const startServer = async (): Promise<void> => {
    try {
        await connectDB();

        // Start automatic monitoring
        startMonitorScheduler();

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
