
import { beforeAll, afterAll, afterEach, describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";

import app from "../src/app";
import User from "../src/models/user.model";

let mongoServer: MongoMemoryServer;

const TEST_JWT_SECRET = "pulseops-automated-test-secret";

process.env.JWT_SECRET = TEST_JWT_SECRET;

beforeAll(async () => {
    // Start a temporary MongoDB instance.
    mongoServer = await MongoMemoryServer.create();

    const mongoUri = mongoServer.getUri();

    // Connect Mongoose to the temporary database.
    await mongoose.connect(mongoUri);

    // Ensure the unique email index exists.
    await User.init();
});

afterEach(async () => {
    // Keep every test independent.
    await User.deleteMany({});
});

afterAll(async () => {
    // Close the database connection and stop MongoDB.
    await mongoose.disconnect();

    if (mongoServer) {
        await mongoServer.stop();
    }
});

describe("PulseOps Authentication API", () => {

    describe("POST /api/auth/register", () => {

        it("should register a new user successfully", async () => {
            const response = await request(app)
                .post("/api/auth/register")
                .send({
                    name: "Test User",
                    email: "test@example.com",
                    password: "Password123"
                });

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.data.name).toBe("Test User");
            expect(response.body.data.email).toBe("test@example.com");
            expect(response.body.data.id).toBeDefined();

            // Verify that the password was hashed.
            const savedUser = await User.findOne({
                email: "test@example.com"
            }).select("+password");

            expect(savedUser).not.toBeNull();
            expect(savedUser!.password).not.toBe("Password123");

            const passwordMatches = await bcrypt.compare(
                "Password123",
                savedUser!.password
            );

            expect(passwordMatches).toBe(true);
        });

        it("should reject registration when required fields are missing", async () => {
            const response = await request(app)
                .post("/api/auth/register")
                .send({
                    email: "test@example.com",
                    password: "Password123"
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Name, email and password are required"
            );
        });

        it("should reject an already registered email", async () => {
            const user = {
                name: "Test User",
                email: "duplicate@example.com",
                password: "Password123"
            };

            await request(app)
                .post("/api/auth/register")
                .send(user);

            const response = await request(app)
                .post("/api/auth/register")
                .send(user);

            expect(response.status).toBe(409);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Email is already registered"
            );
        });

    });

    describe("POST /api/auth/login", () => {

        beforeEach(async () => {
            const hashedPassword = await bcrypt.hash("Password123", 12);

            await User.create({
                name: "Login User",
                email: "login@example.com",
                password: hashedPassword
            });
        });

        it("should reject login when required fields are missing", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "login@example.com"
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Email and password are required"
            );
        });

        it("should reject an incorrect password", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "login@example.com",
                    password: "WrongPassword"
                });

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.message).toBe(
                "Invalid email or password"
            );
        });

        it("should reject an email that does not exist", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "unknown@example.com",
                    password: "Password123"
                });

            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });

        it("should login successfully and return a valid JWT", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "login@example.com",
                    password: "Password123"
                });

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toBe("Login successful");

            const token = response.body.data.token;

            expect(token).toBeDefined();

            // Verify the returned JWT.
            const decoded = jwt.verify(
                token,
                TEST_JWT_SECRET
            ) as jwt.JwtPayload;

            const savedUser = await User.findOne({
                email: "login@example.com"
            });

            expect(decoded.userId).toBe(String(savedUser!._id));
            expect(response.body.data.user.email).toBe(
                "login@example.com"
            );
        });

    });

});
