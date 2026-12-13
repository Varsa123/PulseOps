
import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";

import monitorRoutes from "./routes/monitor.routes";
import authRoutes from "./routes/auth.routes";
import analyticsRoutes from "./routes/analytics.routes";

// Load environment variables.
dotenv.config();

// Create Express application.
const app = express();

// Global middleware.
app.use(cors());
app.use(express.json());

// Authentication routes.
app.use("/api/auth", authRoutes);

// Welcome route.
app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "Welcome to PulseOps API!"
    });
});

// Health check.
app.get("/api/health", (req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        status: "UP",
        message: "PulseOps backend is running!",
        timestamp: new Date().toISOString()
    });
});

// Monitor routes.
app.use("/api/monitors", monitorRoutes);

// Analytics routes.
app.use("/api/analytics", analyticsRoutes);

export default app;
