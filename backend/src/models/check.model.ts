import mongoose, { Schema } from "mongoose";

export interface ICheck {
    monitorId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    status: "UP" | "DOWN";
    statusCode: number | null;
    responseTime: number;
    errorMessage?: string;
    checkedAt: Date;
}

const checkSchema = new Schema<ICheck>(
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
            enum: ["UP", "DOWN"],
            required: true
        },

        statusCode: {
            type: Number,
            default: null
        },

        responseTime: {
            type: Number,
            required: true,
            min: 0
        },

        errorMessage: {
            type: String,
            default: null
        },

        checkedAt: {
            type: Date,
            default: Date.now,
            index: true
        }
    },
    {
        timestamps: true
    }
);

const Check = mongoose.model<ICheck>("Check", checkSchema);

export default Check;