
import { useCallback, useEffect, useState } from "react";
import {
    Activity,
    AlertCircle,
    CheckCircle2,
    Clock3,
    Globe,
    RefreshCw,
    X,
} from "lucide-react";

import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import api from "./lib/api";

interface Monitor {
    _id: string;
    name: string;
    url: string;
    status: "UP" | "DOWN" | "PENDING";
    interval: number;
}

interface CheckRecord {
    _id: string;
    monitorId: string;
    status: "UP" | "DOWN";
    statusCode: number | null;
    responseTime: number;
    errorMessage?: string | null;
    checkedAt: string;
}

interface HistoryResponse {
    success: boolean;
    pagination: {
        currentPage: number;
        pageSize: number;
        totalChecks: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
    };
    data: CheckRecord[];
}

interface ManualCheckResponse {
    success: boolean;
    message: string;
    data: CheckRecord;
}

interface Props {
    monitor: Monitor;
    onClose: () => void;
}

function MonitorDetails({ monitor, onClose }: Props) {
    const [checks, setChecks] = useState<CheckRecord[]>([]);
    const [currentStatus, setCurrentStatus] = useState(monitor.status);

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalChecks, setTotalChecks] = useState(0);

    const [loading, setLoading] = useState(true);
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState("");
    const [checkMessage, setCheckMessage] = useState("");

    const limit = 10;

    const fetchHistory = useCallback(
        async (pageNumber: number) => {
            try {
                setLoading(true);
                setError("");

                const response = await api.get<HistoryResponse>(
                    `/monitors/${monitor._id}/checks?page=${pageNumber}&limit=${limit}`
                );

                setChecks(response.data.data);
                setPage(response.data.pagination.currentPage);
                setTotalPages(
                    Math.max(1, response.data.pagination.totalPages)
                );
                setTotalChecks(response.data.pagination.totalChecks);

            } catch (err) {
                console.error("Failed to fetch monitoring history:", err);
                setError("Unable to load monitoring history. Please try again.");

            } finally {
                setLoading(false);
            }
        },
        [monitor._id]
    );

    useEffect(() => {
        setCurrentStatus(monitor.status);
        void fetchHistory(1);
    }, [monitor.status, fetchHistory]);

    const handleManualCheck = async () => {
        try {
            setChecking(true);
            setError("");
            setCheckMessage("");

            const response = await api.post<ManualCheckResponse>(
                `/monitors/${monitor._id}/check`
            );

            const newCheck = response.data.data;

            setCurrentStatus(newCheck.status);
            setCheckMessage(response.data.message || "Monitor check completed successfully.");

            await fetchHistory(1);

        } catch (err) {
            console.error("Manual monitor check failed:", err);
            setError("Unable to perform the check. Please try again.");

        } finally {
            setChecking(false);
        }
    };

    const latestCheck = checks.length > 0 ? checks[0] : null;

    const chartData = [...checks]
        .reverse()
        .map((check) => ({
            time: new Date(check.checkedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
            }),
            responseTime: check.responseTime,
        }));

    const formatDate = (date: string) => {
        return new Date(date).toLocaleString([], {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const statusColor =
        currentStatus === "UP"
            ? "text-emerald-400"
            : currentStatus === "DOWN"
                ? "text-red-400"
                : "text-yellow-400";

    const statusBackground =
        currentStatus === "UP"
            ? "bg-emerald-500/10 border-emerald-500/20"
            : currentStatus === "DOWN"
                ? "bg-red-500/10 border-red-500/20"
                : "bg-yellow-500/10 border-yellow-500/20";

    return (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/75 backdrop-blur-sm">
            <div className="min-h-screen px-4 py-8">
                <div className="mx-auto max-w-6xl rounded-2xl border border-white/10 bg-[#09090b] shadow-2xl">

                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5">
                        <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-blue-500/10 p-3">
                                <Activity className="text-blue-400" size={22} />
                            </div>

                            <div>
                                <h2 className="text-xl font-semibold text-white">
                                    Monitor Details
                                </h2>
                                <p className="mt-1 text-sm text-zinc-500">
                                    Endpoint performance and check history
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={onClose}
                            className="rounded-lg border border-white/10 p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                            title="Close details"
                            aria-label="Close details"
                        >
                            <X size={19} />
                        </button>
                    </div>

                    <div className="space-y-6 p-6">

                        {/* Monitor information */}
                        <div className="rounded-xl border border-white/10 bg-[#111113] p-5">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div>
                                    <h3 className="text-lg font-semibold text-white">
                                        {monitor.name}
                                    </h3>

                                    <a
                                        href={monitor.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="mt-2 flex items-center gap-2 break-all text-sm text-blue-400 hover:text-blue-300"
                                    >
                                        <Globe size={15} />
                                        {monitor.url}
                                    </a>
                                </div>

                                <div
                                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${statusBackground} ${statusColor}`}
                                >
                                    {currentStatus === "UP" ? (
                                        <CheckCircle2 size={16} />
                                    ) : (
                                        <AlertCircle size={16} />
                                    )}

                                    {currentStatus}
                                </div>
                            </div>

                            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-3">
                                <div>
                                    <p className="text-xs text-zinc-500">
                                        Check Interval
                                    </p>
                                    <p className="mt-1 font-medium text-white">
                                        {monitor.interval} seconds
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-zinc-500">
                                        Total Recorded Checks
                                    </p>
                                    <p className="mt-1 font-medium text-white">
                                        {totalChecks}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-zinc-500">
                                        Latest Check
                                    </p>
                                    <p className="mt-1 font-medium text-white">
                                        {latestCheck
                                            ? formatDate(latestCheck.checkedAt)
                                            : "No checks recorded"}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                onClick={handleManualCheck}
                                disabled={checking}
                                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <RefreshCw
                                    size={16}
                                    className={checking ? "animate-spin" : ""}
                                />
                                {checking ? "Checking..." : "Check Now"}
                            </button>

                            <button
                                onClick={() => void fetchHistory(page)}
                                disabled={loading}
                                className="flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-sm text-zinc-300 transition hover:bg-white/5 disabled:opacity-50"
                            >
                                <RefreshCw
                                    size={16}
                                    className={loading ? "animate-spin" : ""}
                                />
                                Refresh History
                            </button>
                        </div>

                        {/* Messages */}
                        {error && (
                            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                                {error}
                            </div>
                        )}

                        {checkMessage && !error && (
                            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
                                {checkMessage}
                            </div>
                        )}

                        {/* Latest check metrics */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div className="rounded-xl border border-white/10 bg-[#111113] p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-zinc-400">
                                        Latest Response Time
                                    </p>
                                    <Clock3 size={18} className="text-blue-400" />
                                </div>

                                <p className="mt-3 text-2xl font-semibold text-white">
                                    {latestCheck
                                        ? `${latestCheck.responseTime} ms`
                                        : "--"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-[#111113] p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-zinc-400">
                                        HTTP Status Code
                                    </p>
                                    <Activity size={18} className="text-purple-400" />
                                </div>

                                <p className="mt-3 text-2xl font-semibold text-white">
                                    {latestCheck?.statusCode ?? "--"}
                                </p>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-[#111113] p-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-zinc-400">
                                        Latest Check Result
                                    </p>

                                    {latestCheck?.status === "UP" ? (
                                        <CheckCircle2
                                            size={18}
                                            className="text-emerald-400"
                                        />
                                    ) : (
                                        <AlertCircle
                                            size={18}
                                            className="text-red-400"
                                        />
                                    )}
                                </div>

                                <p
                                    className={`mt-3 text-2xl font-semibold ${
                                        latestCheck?.status === "UP"
                                            ? "text-emerald-400"
                                            : latestCheck?.status === "DOWN"
                                                ? "text-red-400"
                                                : "text-zinc-400"
                                    }`}
                                >
                                    {latestCheck?.status ?? "No data"}
                                </p>
                            </div>
                        </div>

                        {/* Response time chart */}
                        <div className="rounded-xl border border-white/10 bg-[#111113] p-5">
                            <div className="mb-6">
                                <h3 className="font-semibold text-white">
                                    Response Time History
                                </h3>
                                <p className="mt-1 text-sm text-zinc-500">
                                    Response time for checks on the current page
                                </p>
                            </div>

                            {loading ? (
                                <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
                                    Loading chart...
                                </div>
                            ) : chartData.length === 0 ? (
                                <div className="flex h-64 items-center justify-center text-sm text-zinc-500">
                                    No response-time data available yet.
                                </div>
                            ) : (
                                <div className="h-64 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={chartData}>
                                            <defs>
                                                <linearGradient
                                                    id="responseGradient"
                                                    x1="0"
                                                    y1="0"
                                                    x2="0"
                                                    y2="1"
                                                >
                                                    <stop
                                                        offset="0%"
                                                        stopColor="#3b82f6"
                                                        stopOpacity={0.3}
                                                    />
                                                    <stop
                                                        offset="95%"
                                                        stopColor="#3b82f6"
                                                        stopOpacity={0}
                                                    />
                                                </linearGradient>
                                            </defs>

                                            <CartesianGrid
                                                stroke="#27272a"
                                                strokeDasharray="3 3"
                                                vertical={false}
                                            />

                                            <XAxis
                                                dataKey="time"
                                                stroke="#71717a"
                                                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                                                tickLine={false}
                                                axisLine={false}
                                            />

                                            <YAxis
                                                stroke="#71717a"
                                                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                                                tickLine={false}
                                                axisLine={false}
                                                unit=" ms"
                                            />

                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: "#18181b",
                                                    border: "1px solid #3f3f46",
                                                    borderRadius: "8px",
                                                    color: "#fff",
                                                }}
                                                formatter={(value) => [
                                                    `${value ?? 0} ms`,
                                                    "Response time",
                                                ]}
                                            />

                                            <Area
                                                type="monotone"
                                                dataKey="responseTime"
                                                stroke="#3b82f6"
                                                strokeWidth={2}
                                                fill="url(#responseGradient)"
                                                activeDot={{ r: 5 }}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        {/* Check history table */}
                        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111113]">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
                                <div>
                                    <h3 className="font-semibold text-white">
                                        Check History
                                    </h3>
                                    <p className="mt-1 text-sm text-zinc-500">
                                        Detailed history of endpoint checks
                                    </p>
                                </div>

                                <span className="text-xs text-zinc-500">
                                    Page {page} of {totalPages}
                                </span>
                            </div>

                            {loading ? (
                                <div className="p-10 text-center text-sm text-zinc-500">
                                    Loading check history...
                                </div>
                            ) : checks.length === 0 ? (
                                <div className="p-10 text-center text-sm text-zinc-500">
                                    No check history available.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[650px] text-left text-sm">
                                        <thead className="bg-white/[0.03] text-xs uppercase text-zinc-500">
                                            <tr>
                                                <th className="px-5 py-4 font-medium">
                                                    Status
                                                </th>
                                                <th className="px-5 py-4 font-medium">
                                                    HTTP Code
                                                </th>
                                                <th className="px-5 py-4 font-medium">
                                                    Response Time
                                                </th>
                                                <th className="px-5 py-4 font-medium">
                                                    Checked At
                                                </th>
                                            </tr>
                                        </thead>

                                        <tbody className="divide-y divide-white/5">
                                            {checks.map((check) => (
                                                <tr
                                                    key={check._id}
                                                    className="transition hover:bg-white/[0.02]"
                                                >
                                                    <td className="px-5 py-4">
                                                        <span
                                                            className={`inline-flex items-center gap-2 ${
                                                                check.status === "UP"
                                                                    ? "text-emerald-400"
                                                                    : "text-red-400"
                                                            }`}
                                                        >
                                                            {check.status === "UP" ? (
                                                                <CheckCircle2 size={15} />
                                                            ) : (
                                                                <AlertCircle size={15} />
                                                            )}
                                                            {check.status}
                                                        </span>
                                                    </td>

                                                    <td className="px-5 py-4 text-zinc-300">
                                                        {check.statusCode ?? "--"}
                                                    </td>

                                                    <td className="px-5 py-4 text-zinc-300">
                                                        {check.responseTime} ms
                                                    </td>

                                                    <td className="px-5 py-4 text-zinc-400">
                                                        {formatDate(check.checkedAt)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* Error details */}
                            {!loading && checks.some((check) => check.errorMessage) && (
                                <div className="border-t border-white/10 p-5">
                                    <h4 className="mb-3 text-sm font-medium text-white">
                                        Check Error Details
                                    </h4>

                                    <div className="space-y-2">
                                        {checks
                                            .filter((check) => check.errorMessage)
                                            .map((check) => (
                                                <div
                                                    key={check._id}
                                                    className="rounded-lg border border-red-500/10 bg-red-500/5 p-3"
                                                >
                                                    <p className="text-xs text-zinc-500">
                                                        {formatDate(check.checkedAt)}
                                                    </p>
                                                    <p className="mt-1 break-words text-sm text-red-400">
                                                        {check.errorMessage}
                                                    </p>
                                                </div>
                                            ))}
                                    </div>
                                </div>
                            )}

                            {/* Pagination */}
                            <div className="flex items-center justify-between border-t border-white/10 px-5 py-4">
                                <p className="text-xs text-zinc-500">
                                    Showing {checks.length} of {totalChecks} checks
                                </p>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => void fetchHistory(page - 1)}
                                        disabled={page <= 1 || loading}
                                        className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
                                    >
                                        Previous
                                    </button>

                                    <button
                                        onClick={() => void fetchHistory(page + 1)}
                                        disabled={page >= totalPages || loading}
                                        className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </div>

                    </div>

                    {/* Footer */}
                    <div className="flex justify-end border-t border-white/10 px-6 py-4">
                        <button
                            onClick={onClose}
                            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/5"
                        >
                            Close
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
}

export default MonitorDetails;
