
import axios from "axios";
import mongoose from "mongoose";
import dns from "node:dns/promises";
import ipaddr from "ipaddr.js";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";

import Monitor from "../models/monitor.model";
import Check from "../models/check.model";
import Incident from "../models/incident.model";

// Validate URL format and literal IP addresses.
const isSafeUrl = (url: string): boolean => {
    try {
        const parsedUrl = new URL(url);

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
            return false;
        }

        if (parsedUrl.username || parsedUrl.password) {
            return false;
        }

        const hostname = parsedUrl.hostname
            .toLowerCase()
            .replace(/^\[|\]$/g, "");

        if (
            hostname === "localhost" ||
            hostname.endsWith(".localhost")
        ) {
            return false;
        }

        if (ipaddr.isValid(hostname)) {
            if (ipaddr.parse(hostname).range() !== "unicast") {
                return false;
            }
        }

        return true;
    } catch {
        return false;
    }
};

// Resolve DNS and validate all returned addresses.
const resolveSafeAddresses = async (
    url: string
): Promise<Array<{ address: string; family: number }> | null> => {
    try {
        if (!isSafeUrl(url)) {
            return null;
        }

        const parsedUrl = new URL(url);
        const hostname = parsedUrl.hostname
            .toLowerCase()
            .replace(/^\[|\]$/g, "");

        if (ipaddr.isValid(hostname)) {
            const address = ipaddr.parse(hostname);

            if (address.range() !== "unicast") {
                return null;
            }

            return [{
                address: hostname,
                family: address.kind() === "ipv4" ? 4 : 6
            }];
        }

        const addresses = await dns.lookup(hostname, {
            all: true,
            verbatim: true
        });

        if (addresses.length === 0) {
            return null;
        }

        const allAddressesAreSafe = addresses.every(({ address }) => {
            return (
                ipaddr.isValid(address) &&
                ipaddr.parse(address).range() === "unicast"
            );
        });

        if (!allAddressesAreSafe) {
            return null;
        }

        return addresses;
    } catch {
        return null;
    }
};

// Use only previously validated DNS addresses.
const createPinnedLookup = (
    addresses: Array<{ address: string; family: number }>
): LookupFunction => {
    return (hostname, options, callback) => {
        const requestedFamily =
            typeof options === "number" ? options : options.family;

        const candidates = requestedFamily
            ? addresses.filter(item => item.family === requestedFamily)
            : addresses;

        if (candidates.length === 0) {
            return callback(
                new Error("No validated address available"),
                "",
                0
            );
        }

        if (typeof options === "object" && options.all) {
            return callback(null, candidates);
        }

        const selected = candidates[0];

        return callback(
            null,
            selected.address,
            selected.family
        );
    };
};

// Execute one monitoring request.
const getMonitorResult = async (url: string) => {
    const startTime = Date.now();

    try {
        const addresses = await resolveSafeAddresses(url);

        if (!addresses) {
            throw new Error(
                "URL is unsafe or resolves to a restricted IP address"
            );
        }

        const lookup = createPinnedLookup(addresses);

        const response = await axios.get(url, {
            timeout: 10000,
            maxRedirects: 0,
            proxy: false,
            validateStatus: () => true,
            responseType: "text",

            httpAgent: new http.Agent({ lookup }),
            httpsAgent: new https.Agent({ lookup })
        });

        const responseTime = Date.now() - startTime;

        const isUp =
            response.status >= 200 &&
            response.status < 400;

        return {
            status: isUp ? "UP" as const : "DOWN" as const,
            statusCode: response.status,
            responseTime,
            errorMessage: isUp
                ? undefined
                : `HTTP error: ${response.status}`
        };

    } catch (error) {
        return {
            status: "DOWN" as const,
            statusCode: null,
            responseTime: Date.now() - startTime,
            errorMessage: error instanceof Error
                ? error.message
                : "Unknown monitoring error"
        };
    }
};

// Create an incident if one is not already open.
const createIncidentIfNeeded = async (
    monitorId: mongoose.Types.ObjectId,
    userId: mongoose.Types.ObjectId,
    startedAt: Date
): Promise<void> => {
    const existingIncident = await Incident.findOne({
        monitorId,
        userId,
        status: "OPEN"
    });

    if (existingIncident) {
        return;
    }

    try {
        await Incident.create({
            monitorId,
            userId,
            status: "OPEN",
            startedAt,
            resolvedAt: null,
            duration: null
        });

        console.log(`Incident opened for monitor ${monitorId}`);

    } catch (error) {
        // Another simultaneous check may have created the incident.
        const isDuplicateKey =
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 11000;

        if (!isDuplicateKey) {
            throw error;
        }
    }
};

// Resolve an existing open incident.
const resolveOpenIncident = async (
    monitorId: mongoose.Types.ObjectId,
    userId: mongoose.Types.ObjectId,
    resolvedAt: Date
): Promise<void> => {
    const incident = await Incident.findOne({
        monitorId,
        userId,
        status: "OPEN"
    });

    if (!incident) {
        return;
    }

    const duration =
        resolvedAt.getTime() - incident.startedAt.getTime();

    await Incident.updateOne(
        {
            _id: incident._id,
            status: "OPEN"
        },
        {
            $set: {
                status: "RESOLVED",
                resolvedAt,
                duration: Math.max(0, duration)
            }
        }
    );

    console.log(`Incident resolved for monitor ${monitorId}`);
};

// Check a monitor and save its result.
export const checkMonitor = async (
    monitorId: string,
    userId: string
) => {
    if (
        !mongoose.Types.ObjectId.isValid(monitorId) ||
        !mongoose.Types.ObjectId.isValid(userId)
    ) {
        throw new Error("Invalid monitor or user ID");
    }

    // Find only a monitor owned by this user.
    const monitor = await Monitor.findOne({
        _id: monitorId,
        userId
    });

    if (!monitor) {
        throw new Error("Monitor not found");
    }

    // Perform the actual API check.
    const result = await getMonitorResult(monitor.url);

    const checkedAt = new Date();

    // Save monitoring history.
    const check = await Check.create({
        monitorId: monitor._id,
        userId: monitor.userId,
        status: result.status,
        statusCode: result.statusCode,
        responseTime: result.responseTime,
        errorMessage: result.errorMessage,
        checkedAt
    });

    // Manage incidents based on the check result.
    if (result.status === "DOWN") {
        await createIncidentIfNeeded(
            monitor._id,
            monitor.userId,
            checkedAt
        );
    } else {
        await resolveOpenIncident(
            monitor._id,
            monitor.userId,
            checkedAt
        );
    }

    // Update the monitor's current status.
    await Monitor.updateOne(
        {
            _id: monitor._id,
            userId
        },
        {
            status: result.status
        }
    );

    return check;
};
