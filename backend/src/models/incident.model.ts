
import mongoose, { Schema } from "mongoose";

export interface IIncident {
    monitorId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    status: "OPEN" | "RESOLVED";
    startedAt: Date;
    resolvedAt: Date | null;
    duration: number | null;
}

const incidentSchema = new Schema<IIncident>(
    {
        monitorId: {
            type: Schema.Types.ObjectId,
            ref: "Monitor",
            required: true,
            index: true
        },

        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        status: {
            type: String,
            enum: ["OPEN", "RESOLVED"],
            default: "OPEN",
            required: true
        },

        startedAt: {
            type: Date,
            default: Date.now,
            required: true
        },

        resolvedAt: {
            type: Date,
            default: null
        },

        duration: {
            type: Number,
            default: null,
            min: 0
        }
    },
    {
        timestamps: true
    }
);

// Prevent multiple open incidents for the same monitor.
incidentSchema.index(
    { monitorId: 1, userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: "OPEN"
        }
    }
);

const Incident = mongoose.model<IIncident>(
    "Incident",
    incidentSchema
);

export default Incident;
