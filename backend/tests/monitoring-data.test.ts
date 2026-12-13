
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

describe("Monitoring data API", () => {
    let mongoServer: MongoMemoryServer;

    let userId: string;
    let otherUserId: string;

    let token: string;
    let otherToken: string;

    let monitorId: string;
    let secondMonitorId: string;
    let otherMonitorId: string;

    let openIncidentId: string;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();

        await mongoose.connect(mongoServer.getUri());

        await User.init();
        await Monitor.init();
        await Incident.init();
    });

    beforeEach(async () => {
        const user = await User.create({
            name: "Test User",
            email: "monitoring-test@example.com",
            password: "test-password"
        });

        const otherUser = await User.create({
            name: "Other User",
            email: "monitoring-other@example.com",
            password: "test-password"
        });

        userId = user._id.toString();
        otherUserId = otherUser._id.toString();

        token = jwt.sign(
            { userId },
            TEST_JWT_SECRET,
            { expiresIn: "1h" }
        );

        otherToken = jwt.sign(
            { userId: otherUserId },
            TEST_JWT_SECRET,
            { expiresIn: "1h" }
        );

        const monitor = await Monitor.create({
            name: "Primary Monitor",
            url: "https://example.com",
            interval: 60,
            userId
        });

        const secondMonitor = await Monitor.create({
            name: "Secondary Monitor",
            url: "https://example.org",
            interval: 60,
            userId
        });

        const otherMonitor = await Monitor.create({
            name: "Other User Monitor",
            url: "https://example.net",
            interval: 60,
            userId: otherUserId
        });

        monitorId = monitor._id.toString();
        secondMonitorId = secondMonitor._id.toString();
        otherMonitorId = otherMonitor._id.toString();

        const openIncident = await Incident.create({
            monitorId,
            userId,
            status: "OPEN",
            startedAt: new Date()
        });

        openIncidentId = openIncident._id.toString();

        await Incident.create([
            {
                monitorId,
                userId,
                status: "RESOLVED",
                startedAt: new Date(Date.now() - 60 * 60 * 1000),
                resolvedAt: new Date(),
                duration: 3600
            },
            {
                monitorId: secondMonitorId,
                userId,
                status: "OPEN",
                startedAt: new Date(Date.now() - 30 * 60 * 1000)
            },
            {
                monitorId: otherMonitorId,
                userId: otherUserId,
                status: "OPEN",
                startedAt: new Date()
            }
        ]);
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

    describe("GET /api/monitors/incidents", () => {
        it("should reject requests without authentication", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents");

            expect(response.status).toBe(401);
        });

        it("should return only incidents belonging to the logged-in user", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveLength(3);

            response.body.data.forEach((incident: any) => {
                expect(incident.userId.toString()).toBe(userId);
            });
        });

        it("should filter incidents by OPEN status", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents?status=OPEN")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data).toHaveLength(2);

            response.body.data.forEach((incident: any) => {
                expect(incident.status).toBe("OPEN");
            });
        });

        it("should filter incidents by RESOLVED status", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents?status=RESOLVED")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data).toHaveLength(1);
            expect(response.body.data[0].status).toBe("RESOLVED");
        });

        it("should reject an invalid incident status filter", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents?status=INVALID")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });

        it("should paginate incident results", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents?page=1&limit=1")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data).toHaveLength(1);

            expect(response.body.pagination).toMatchObject({
                currentPage: 1,
                pageSize: 1,
                totalIncidents: 3,
                totalPages: 3,
                hasNextPage: true,
                hasPreviousPage: false
            });
        });

        it("should reject invalid pagination values", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents?page=0&limit=10")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });
    });

    describe("GET /api/monitors/incidents/:id", () => {
        it("should return incident details with populated monitor information", async () => {
            const response = await request(app)
                .get(`/api/monitors/incidents/${openIncidentId}`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.status).toBe("OPEN");

            expect(response.body.data.monitorId).toMatchObject({
                _id: monitorId,
                name: "Primary Monitor",
                url: "https://example.com"
            });
        });

        it("should prevent users from accessing another user's incident", async () => {
            const otherIncident = await Incident.findOne({
                userId: otherUserId
            });

            const response = await request(app)
                .get(`/api/monitors/incidents/${otherIncident!._id}`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
        });

        it("should reject an invalid incident ID", async () => {
            const response = await request(app)
                .get("/api/monitors/incidents/invalid-id")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });

        it("should return 404 for an incident that does not exist", async () => {
            const missingId = new mongoose.Types.ObjectId();

            const response = await request(app)
                .get(`/api/monitors/incidents/${missingId}`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
        });
    });

    describe("GET /api/monitors/:id/checks", () => {
        beforeEach(async () => {
            await Check.create([
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 100,
                    checkedAt: new Date(Date.now() - 3000)
                },
                {
                    monitorId,
                    userId,
                    status: "DOWN",
                    statusCode: 500,
                    responseTime: 300,
                    errorMessage: "Server error",
                    checkedAt: new Date(Date.now() - 2000)
                },
                {
                    monitorId,
                    userId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 150,
                    checkedAt: new Date(Date.now() - 1000)
                },
                {
                    monitorId: otherMonitorId,
                    userId: otherUserId,
                    status: "UP",
                    statusCode: 200,
                    responseTime: 80,
                    checkedAt: new Date()
                }
            ]);
        });

        it("should return monitoring history for the requested monitor", async () => {
            const response = await request(app)
                .get(`/api/monitors/${monitorId}/checks`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveLength(3);
            expect(response.body.pagination.totalChecks).toBe(3);
        });

        it("should paginate monitoring history", async () => {
            const response = await request(app)
                .get(`/api/monitors/${monitorId}/checks?page=1&limit=2`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data).toHaveLength(2);

            expect(response.body.pagination).toMatchObject({
                currentPage: 1,
                pageSize: 2,
                totalChecks: 3,
                totalPages: 2,
                hasNextPage: true,
                hasPreviousPage: false
            });
        });

        it("should return checks in newest-first order", async () => {
            const response = await request(app)
                .get(`/api/monitors/${monitorId}/checks`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data[0].responseTime).toBe(150);
            expect(response.body.data[1].responseTime).toBe(300);
            expect(response.body.data[2].responseTime).toBe(100);
        });

        it("should prevent users from accessing another user's monitor history", async () => {
            const response = await request(app)
                .get(`/api/monitors/${otherMonitorId}/checks`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
        });

        it("should reject invalid monitor IDs", async () => {
            const response = await request(app)
                .get("/api/monitors/invalid-id/checks")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });

        it("should reject invalid pagination values", async () => {
            const response = await request(app)
                .get(`/api/monitors/${monitorId}/checks?page=1&limit=101`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(400);
        });
    });
});
