
import mongoose, { Schema } from "mongoose";

// Possible monitor statuses
export type MonitorStatus = "PENDING" | "UP" | "DOWN";

// Monitor data structure
export interface IMonitor {
    name: string;
    url: string;
    interval: number;
    status: MonitorStatus;
    userId: mongoose.Types.ObjectId;
}

// Define the Monitor schema
const monitorSchema = new Schema<IMonitor>(
    {
        name: {
            type: String,
            required: [true, "Monitor name is required"],
            trim: true
        },

        url: {
            type: String,
            required: [true, "Monitor URL is required"],
            validate: {
                validator: (value: string) => {
                    try {
                        const parsedUrl = new URL(value);
                        return ["http:", "https:"].includes(
                            parsedUrl.protocol
                        );
                    } catch {
                        return false;
                    }
                },
                message: "Please provide a valid HTTP or HTTPS URL"
            }
        },

        interval: {
            type: Number,
            required: true,
            min: [10, "Interval must be at least 10 seconds"]
        },

        status: {
            type: String,
            enum: ["PENDING", "UP", "DOWN"],
            default: "PENDING"
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Create and export the Monitor model
const Monitor = mongoose.model<IMonitor>(
    "Monitor",
    monitorSchema
);

export default Monitor;
