
import { describe, it, expect } from "vitest";
import request from "supertest";

import app from "../src/app";

describe("PulseOps API Health Checks", () => {

    it("should return a successful welcome response", async () => {
        const response = await request(app).get("/");

        expect(response.status).toBe(200);

        expect(response.body.success).toBe(true);

        expect(response.body.message).toBe(
            "Welcome to PulseOps API!"
        );
    });

    it("should return backend health status", async () => {
        const response = await request(app).get("/api/health");

        expect(response.status).toBe(200);

        expect(response.body.success).toBe(true);

        expect(response.body.status).toBe("UP");

        expect(response.body.message).toBe(
            "PulseOps backend is running!"
        );

        expect(response.body.timestamp).toBeDefined();
    });

});
