
import { Router, Response } from "express";
import mongoose from "mongoose";

import Monitor from "../models/monitor.model";
import Check from "../models/check.model";
import Incident from "../models/incident.model";

import { AuthRequest, protect } from "../middleware/auth.middleware";

const router = Router();

router.use(protect);

// GET: Fetch monitoring analytics for the logged-in user.
router.get("/overview", async (req: AuthRequest, res: Response) => {
    try {
        if (!req.userId || !mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        // Select analytics time range.
        const range = req.query.range ?? "24h";

        const rangeInMilliseconds: Record<string, number> = {
            "24h": 24 * 60 * 60 * 1000,
            "7d": 7 * 24 * 60 * 60 * 1000,
            "30d": 30 * 24 * 60 * 60 * 1000
        };

        if (
            typeof range !== "string" ||
            !Object.prototype.hasOwnProperty.call(
                rangeInMilliseconds,
                range
            )
        ) {
            return res.status(400).json({
                success: false,
                message: "Range must be 24h, 7d or 30d"
            });
        }

        const userId = new mongoose.Types.ObjectId(req.userId);

        const startDate = new Date(
            Date.now() - rangeInMilliseconds[range]
        );

        // Fetch all analytics simultaneously.
        const [
            totalMonitors,
            checkStats,
            openIncidents,
            resolvedIncidents
        ] = await Promise.all([

            Monitor.countDocuments({ userId }),

            Check.aggregate([
                {
                    $match: {
                        userId,
                        checkedAt: { $gte: startDate }
                    }
                },
                {
                    $group: {
                        _id: null,
                        totalChecks: { $sum: 1 },

                        successfulChecks: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$status", "UP"] },
                                    1,
                                    0
                                ]
                            }
                        },

                        failedChecks: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$status", "DOWN"] },
                                    1,
                                    0
                                ]
                            }
                        },

                        averageResponseTime: {
                            $avg: "$responseTime"
                        }
                    }
                }
            ]),

            Incident.countDocuments({
                userId,
                status: "OPEN"
            }),

            Incident.countDocuments({
                userId,
                status: "RESOLVED",
                resolvedAt: { $gte: startDate }
            })
        ]);

        const stats = checkStats[0] ?? {
            totalChecks: 0,
            successfulChecks: 0,
            failedChecks: 0,
            averageResponseTime: 0
        };

        const totalChecks = stats.totalChecks;

        const uptimePercentage = totalChecks > 0
            ? (stats.successfulChecks / totalChecks) * 100
            : 0;

        const downtimePercentage = totalChecks > 0
            ? (stats.failedChecks / totalChecks) * 100
            : 0;

        return res.status(200).json({
            success: true,
            message: "Analytics fetched successfully",

            range,
            startDate,
            endDate: new Date(),

            data: {
                totalMonitors,

                totalChecks,

                successfulChecks: stats.successfulChecks,
                failedChecks: stats.failedChecks,

                uptimePercentage: Number(
                    uptimePercentage.toFixed(2)
                ),

                downtimePercentage: Number(
                    downtimePercentage.toFixed(2)
                ),

                averageResponseTime: Number(
                    (stats.averageResponseTime ?? 0).toFixed(2)
                ),

                openIncidents,
                resolvedIncidents
            }
        });

    } catch (error) {
        console.error("Analytics error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch analytics"
        });
    }
});

export default router;
