
import { Router, Response } from "express";
import mongoose from "mongoose";

import Monitor from "../models/monitor.model";
import Check from "../models/check.model";
import Incident from "../models/incident.model";

import { AuthRequest, protect } from "../middleware/auth.middleware";
import { checkMonitor } from "../services/monitoring.service";

const router = Router();

// Require authentication for all routes.
router.use(protect);

// GET: Fetch monitors belonging to the logged-in user.
router.get("/", async (req: AuthRequest, res: Response) => {
    try {
        const monitors = await Monitor.find({
            userId: req.userId
        }).sort({
            createdAt: -1
        });

        return res.status(200).json({
            success: true,
            count: monitors.length,
            data: monitors
        });

    } catch (error) {
        console.error("Error fetching monitors:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch monitors"
        });
    }
});

// POST: Create a new monitor.
router.post("/", async (req: AuthRequest, res: Response) => {
    try {
        const { name, url, interval } = req.body;

        if (!name || !url || interval === undefined) {
            return res.status(400).json({
                success: false,
                message: "Name, URL and interval are required"
            });
        }

        if (
            typeof name !== "string" ||
            typeof url !== "string" ||
            typeof interval !== "number"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid data types"
            });
        }

        if (!name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Monitor name cannot be empty"
            });
        }

        if (!Number.isInteger(interval) || interval < 10) {
            return res.status(400).json({
                success: false,
                message: "Interval must be an integer of at least 10 seconds"
            });
        }

        try {
            const parsedUrl = new URL(url);

            if (!["http:", "https:"].includes(parsedUrl.protocol)) {
                throw new Error("Invalid protocol");
            }
        } catch {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid HTTP or HTTPS URL"
            });
        }

        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const monitor = await Monitor.create({
            name: name.trim(),
            url: url.trim(),
            interval,
            userId: req.userId
        });

        return res.status(201).json({
            success: true,
            message: "Monitor created successfully",
            data: monitor
        });

    } catch (error) {
        console.error("Error creating monitor:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create monitor"
        });
    }
});

// GET: Fetch all incidents belonging to the logged-in user.
// Optional filters: status=OPEN or status=RESOLVED
// Pagination: page=1&limit=10
router.get("/incidents", async (req: AuthRequest, res: Response) => {
    try {
        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);

        if (
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Page must be positive and limit must be between 1 and 100"
            });
        }

        const status = req.query.status;

        if (
            status !== undefined &&
            status !== "OPEN" &&
            status !== "RESOLVED"
        ) {
            return res.status(400).json({
                success: false,
                message: "Status must be OPEN or RESOLVED"
            });
        }

        const filter: {
            userId: string;
            status?: "OPEN" | "RESOLVED";
        } = {
            userId: req.userId
        };

        if (status === "OPEN" || status === "RESOLVED") {
            filter.status = status;
        }

        const skip = (page - 1) * limit;

        const [incidents, totalIncidents] = await Promise.all([
            Incident.find(filter)
                .populate("monitorId", "name url")
                .sort({ startedAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Incident.countDocuments(filter)
        ]);

        const totalPages = Math.ceil(totalIncidents / limit);

        return res.status(200).json({
            success: true,
            message: "Incidents fetched successfully",

            pagination: {
                currentPage: page,
                pageSize: limit,
                totalIncidents,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1
            },

            data: incidents
        });

    } catch (error) {
        console.error("Error fetching incidents:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch incidents"
        });
    }
});

// GET: Fetch one incident belonging to the logged-in user.
router.get("/incidents/:id", async (req: AuthRequest, res: Response) => {
    try {
        const id = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid incident ID"
            });
        }

        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const incident = await Incident.findOne({
            _id: id,
            userId: req.userId
        }).populate("monitorId", "name url");

        if (!incident) {
            return res.status(404).json({
                success: false,
                message: "Incident not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Incident details fetched successfully",
            data: incident
        });

    } catch (error) {
        console.error("Error fetching incident:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch incident details"
        });
    }
});

// GET: Fetch monitoring history for a specific monitor.
router.get("/:id/checks", async (req: AuthRequest, res: Response) => {
    try {
        const id = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid monitor ID"
            });
        }

        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);

        if (
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Page must be positive and limit must be between 1 and 100"
            });
        }

        const monitor = await Monitor.exists({
            _id: id,
            userId: req.userId
        });

        if (!monitor) {
            return res.status(404).json({
                success: false,
                message: "Monitor not found"
            });
        }

        const skip = (page - 1) * limit;

        const [checks, totalChecks] = await Promise.all([
            Check.find({
                monitorId: id,
                userId: req.userId
            })
                .sort({ checkedAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Check.countDocuments({
                monitorId: id,
                userId: req.userId
            })
        ]);

        const totalPages = Math.ceil(totalChecks / limit);

        return res.status(200).json({
            success: true,
            message: "Monitoring history fetched successfully",

            pagination: {
                currentPage: page,
                pageSize: limit,
                totalChecks,
                totalPages,
                hasNextPage: page < totalPages,
                hasPreviousPage: page > 1
            },

            data: checks
        });

    } catch (error) {
        console.error("Error fetching monitoring history:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch monitoring history"
        });
    }
});

// POST: Manually trigger a monitoring check.
router.post("/:id/check", async (req: AuthRequest, res: Response) => {
    try {
        const id = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid monitor ID"
            });
        }

        if (!req.userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const check = await checkMonitor(id, req.userId);

        return res.status(200).json({
            success: true,
            message: "Monitor check completed",
            data: check
        });

    } catch (error) {
        console.error("Monitoring check failed:", error);

        return res.status(500).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Monitoring check failed"
        });
    }
});

// PUT: Update a monitor belonging to the logged-in user.
router.put("/:id", async (req: AuthRequest, res: Response) => {
    try {
        const id = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid monitor ID"
            });
        }

        const { name, url, interval } = req.body;

        const updatedMonitor = await Monitor.findOneAndUpdate(
            {
                _id: id,
                userId: req.userId
            },
            {
                name,
                url,
                interval
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!updatedMonitor) {
            return res.status(404).json({
                success: false,
                message: "Monitor not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Monitor updated successfully",
            data: updatedMonitor
        });

    } catch (error) {
        console.error("Error updating monitor:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update monitor"
        });
    }
});

// DELETE: Delete a monitor belonging to the logged-in user.
router.delete("/:id", async (req: AuthRequest, res: Response) => {
    try {
        const id = Array.isArray(req.params.id)
            ? req.params.id[0]
            : req.params.id;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid monitor ID"
            });
        }

        const deletedMonitor = await Monitor.findOneAndDelete({
            _id: id,
            userId: req.userId
        });

        if (!deletedMonitor) {
            return res.status(404).json({
                success: false,
                message: "Monitor not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Monitor deleted successfully",
            data: deletedMonitor
        });

    } catch (error) {
        console.error("Error deleting monitor:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete monitor"
        });
    }
});

export default router;
