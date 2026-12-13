
import {
    beforeAll,
    beforeEach,
    afterAll,
    afterEach,
    describe,
    it,
    expect
} from "vitest";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app";
import User from "../src/models/user.model";
import Monitor from "../src/models/monitor.model";

let mongoServer: MongoMemoryServer;

const TEST_JWT_SECRET = "pulseops-automated-test-secret";

process.env.JWT_SECRET = TEST_JWT_SECRET;

let userId: string;
let anotherUserId: string;

const generateToken = (id: string): string => {
    return jwt.sign(
        { userId: id },
        TEST_JWT_SECRET,
        { expiresIn: "1h" }
    );
};

let userToken: string;
let anotherUserToken: string;

beforeAll(async () => {
    // Start isolated MongoDB.
    mongoServer = await MongoMemoryServer.create();

    await mongoose.connect(mongoServer.getUri());

    // Ensure database indexes are created.
    await User.init();
    await Monitor.init();
});

beforeEach(async () => {
    // Create two independent users.
    const users = await User.create([
        {
            name: "Test User",
            email: "user1@example.com",
            password: "test-password-hash"
        },
        {
            name: "Another User",
            email: "user2@example.com",
            password: "test-password-hash"
        }
    ]);

    userId = users[0]._id.toString();
    anotherUserId = users[1]._id.toString();

    userToken = generateToken(userId);
    anotherUserToken = generateToken(anotherUserId);
});

afterEach(async () => {
    await Monitor.deleteMany({});
    await User.deleteMany({});
});

afterAll(async () => {
    await mongoose.disconnect();

    if (mongoServer) {
        await mongoServer.stop();
    }
});

describe("PulseOps Monitor API", () => {

    describe("Authentication protection", () => {

        it("should reject requests without an authentication token", async () => {
            const response = await request(app)
                .get("/api/monitors");

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Authentication required. Please provide a token."
            );
        });

        it("should reject an invalid JWT", async () => {
            const response = await request(app)
                .get("/api/monitors")
                .set("Authorization", "Bearer invalid-token");

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Invalid or expired token"
            );
        });

    });

    describe("POST /api/monitors", () => {

        it("should create a monitor successfully", async () => {
            const response = await request(app)
                .post("/api/monitors")
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    name: "Google",
                    url: "https://www.google.com",
                    interval: 60
                });

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);

            expect(response.body.data.name).toBe("Google");
            expect(response.body.data.url).toBe(
                "https://www.google.com"
            );
            expect(response.body.data.interval).toBe(60);
            expect(response.body.data.status).toBe("PENDING");
            expect(response.body.data.userId).toBe(userId);
        });

        it("should reject an interval below 10 seconds", async () => {
            const response = await request(app)
                .post("/api/monitors")
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    name: "Google",
                    url: "https://www.google.com",
                    interval: 5
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Interval must be an integer of at least 10 seconds"
            );
        });

        it("should reject an invalid URL", async () => {
            const response = await request(app)
                .post("/api/monitors")
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    name: "Invalid Website",
                    url: "ftp://example.com",
                    interval: 60
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Please provide a valid HTTP or HTTPS URL"
            );
        });

    });

    describe("GET /api/monitors", () => {

        it("should return only monitors belonging to the logged-in user", async () => {
            await Monitor.create([
                {
                    name: "Google",
                    url: "https://www.google.com",
                    interval: 60,
                    userId
                },
                {
                    name: "GitHub",
                    url: "https://github.com",
                    interval: 120,
                    userId: anotherUserId
                }
            ]);

            const response = await request(app)
                .get("/api/monitors")
                .set("Authorization", `Bearer ${userToken}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.count).toBe(1);

            expect(response.body.data[0].name).toBe("Google");
            expect(response.body.data[0].userId).toBe(userId);
        });

    });

    describe("PUT /api/monitors/:id", () => {

        it("should update a monitor belonging to the logged-in user", async () => {
            const monitor = await Monitor.create({
                name: "Google",
                url: "https://www.google.com",
                interval: 60,
                userId
            });

            const response = await request(app)
                .put(`/api/monitors/${monitor._id}`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    name: "Updated Google",
                    url: "https://www.google.com",
                    interval: 120
                });

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.name).toBe("Updated Google");
            expect(response.body.data.interval).toBe(120);
        });

        it("should prevent a user from updating another user's monitor", async () => {
            const monitor = await Monitor.create({
                name: "GitHub",
                url: "https://github.com",
                interval: 60,
                userId: anotherUserId
            });

            const response = await request(app)
                .put(`/api/monitors/${monitor._id}`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    name: "Hacked Monitor",
                    url: "https://github.com",
                    interval: 120
                });

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe("Monitor not found");

            const unchangedMonitor = await Monitor.findById(monitor._id);

            expect(unchangedMonitor!.name).toBe("GitHub");
        });

    });

    describe("DELETE /api/monitors/:id", () => {

        it("should delete a monitor belonging to the logged-in user", async () => {
            const monitor = await Monitor.create({
                name: "Google",
                url: "https://www.google.com",
                interval: 60,
                userId
            });

            const response = await request(app)
                .delete(`/api/monitors/${monitor._id}`)
                .set("Authorization", `Bearer ${userToken}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe(
                "Monitor deleted successfully"
            );

            const deletedMonitor = await Monitor.findById(monitor._id);

            expect(deletedMonitor).toBeNull();
        });

        it("should prevent a user from deleting another user's monitor", async () => {
            const monitor = await Monitor.create({
                name: "GitHub",
                url: "https://github.com",
                interval: 60,
                userId: anotherUserId
            });

            const response = await request(app)
                .delete(`/api/monitors/${monitor._id}`)
                .set("Authorization", `Bearer ${userToken}`);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);

            const existingMonitor = await Monitor.findById(monitor._id);

            expect(existingMonitor).not.toBeNull();
            expect(existingMonitor!.name).toBe("GitHub");
        });

    });

});
