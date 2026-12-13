
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import jwt from "jsonwebtoken";

import app from "../src/app";
import User from "../src/models/user.model";
import Monitor from "../src/models/monitor.model";
import Check from "../src/models/check.model";
import Incident from "../src/models/incident.model";

const TEST_JWT_SECRET = "pulseops-automated-test-secret";
process.env.JWT_SECRET = TEST_JWT_SECRET;

describe("Analytics API", () => {
    let mongoServer: MongoMemoryServer;

    let userId: string;
    let otherUserId: string;
    let token: string;

    let monitorId: string;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();

        await mongoose.connect(mongoServer.getUri());

        await User.init();
        await Monitor.init();
        await Incident.init();
    });

    beforeEach(async () => {
        const user = await User.create({
            name: "Analytics User",
            email: "analytics-test@example.com",
            password: "test-password"
        });

        const otherUser = await User.create({
            name: "Other Analytics User",
            email: "analytics-other@example.com",
            password: "test-password"
        });

        userId = user._id.toString();
        otherUserId = otherUser._id.toString();

        token = jwt.sign(
            { userId },
            TEST_JWT_SECRET,
            { expiresIn: "1h" }
        );

        const monitor = await Monitor.create({
            name: "Analytics Monitor",
            url: "https://example.com",
            interval: 60,
            userId
        });

        monitorId = monitor._id.toString();
    });

    afterEach(async () => {
        await Check.deleteMany({});
        await Incident.deleteMany({});
        await Monitor.deleteMany({});
        await User.deleteMany({});
    });

    afterAll(async () => {
        await mongoose.disconnect();
        await mongoServer.stop();
    });

    describe("GET /api/analytics/overview", () => {
        it("should reject requests without authentication", async () => {
            const response = await request(app)
                .get("/api/analytics/overview");

            expect(response.status).toBe(401);
        });

        it("should reject an invalid analytics range", async () => {
            const response = await request(app)
                .get("/api/analytics/overview?range=invalid")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });

        it("should return zero values when no monitoring data exists", async () => {
            const response = await request(app)
                .get("/api/analytics/overview")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.range).toBe("24h");

            expect(response.body.data).toMatchObject({
                totalMonitors: 1,
                totalChecks: 0,
                successfulChecks: 0,
                failedChecks: 0,
                uptimePercentage: 0,
                downtimePercentage: 0,
                averageResponseTime: 0,
                openIncidents: 0,
                resolvedIncidents: 0
            });
        });

        it("should calculate monitoring analytics correctly", async () => {
            const now = new Date();

            await Check.create([
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 100,
                    checkedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "DOWN",
                    statusCode: 500,
                    responseTime: 300,
                    errorMessage: "Internal server error",
                    checkedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 200,
                    checkedAt: new Date(now.getTime() - 60 * 60 * 1000)
                }
            ]);

            await Incident.create([
                {
                    monitorId,
                    userId,
                    status: "OPEN",
                    startedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "RESOLVED",
                    startedAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
                    resolvedAt: new Date(now.getTime() - 60 * 60 * 1000),
                    duration: 10800
                }
            ]);

            const response = await request(app)
                .get("/api/analytics/overview?range=24h")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);

            expect(response.body.data).toMatchObject({
                totalMonitors: 1,
                totalChecks: 3,
                successfulChecks: 2,
                failedChecks: 1,
                uptimePercentage: 66.67,
                downtimePercentage: 33.33,
                averageResponseTime: 200,
                openIncidents: 1,
                resolvedIncidents: 1
            });
        });

        it("should use the requested 7-day range", async () => {
            const now = new Date();

            await Check.create([
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 100,
                    checkedAt: new Date(now.getTime() - 2 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "DOWN",
                    statusCode: 500,
                    responseTime: 300,
                    checkedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 200,
                    checkedAt: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000)
                }
            ]);

            const response = await request(app)
                .get("/api/analytics/overview?range=7d")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.range).toBe("7d");

            expect(response.body.data.totalChecks).toBe(2);
            expect(response.body.data.successfulChecks).toBe(1);
            expect(response.body.data.failedChecks).toBe(1);
            expect(response.body.data.averageResponseTime).toBe(200);
        });

        it("should include older checks in the 30-day range", async () => {
            const now = new Date();

            await Check.create([
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 100,
                    checkedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000)
                },
                {
                    monitorId,
                    userId,
                    status: "DOWN",
                    statusCode: 500,
                    responseTime: 300,
                    checkedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000)
                }
            ]);

            const response = await request(app)
                .get("/api/analytics/overview?range=30d")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.range).toBe("30d");
            expect(response.body.data.totalChecks).toBe(2);
        });

        it("should not include another user's monitoring data", async () => {
            const otherMonitor = await Monitor.create({
                name: "Other User Monitor",
                url: "https://example.org",
                interval: 60,
                userId: otherUserId
            });

            await Check.create({
                monitorId: otherMonitor._id,
                userId: otherUserId,
                status: "DOWN",
                statusCode: 500,
                responseTime: 900,
                checkedAt: new Date()
            });

            await Incident.create({
                monitorId: otherMonitor._id,
                userId: otherUserId,
                status: "OPEN",
                startedAt: new Date()
            });

            const response = await request(app)
                .get("/api/analytics/overview")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);

            expect(response.body.data).toMatchObject({
                totalMonitors: 1,
                totalChecks: 0,
                successfulChecks: 0,
                failedChecks: 0,
                openIncidents: 0,
                resolvedIncidents: 0
            });
        });
    });
});
