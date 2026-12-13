
import { useCallback, useEffect, useState } from "react";

import {
    Activity,
    AlertCircle,
    CheckCircle2,
    Clock3,
    RefreshCw,
    ShieldCheck,
    TrendingUp,
    XCircle,
} from "lucide-react";

import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import api from "./lib/api";

interface Analytics {
    totalMonitors: number;
    totalChecks: number;
    successfulChecks: number;
    failedChecks: number;
    uptimePercentage: number;
    downtimePercentage: number;
    averageResponseTime: number;
    openIncidents: number;
    resolvedIncidents: number;
}

interface Monitor {
    _id: string;
    name: string;
    status: "UP" | "DOWN" | "PENDING";
}

interface ApiResponse<T> {
    success: boolean;
    data: T;
}

type TimeRange = "24h" | "7d" | "30d";

const ranges: { label: string; value: TimeRange }[] = [
    { label: "24 hours", value: "24h" },
    { label: "7 days", value: "7d" },
    { label: "30 days", value: "30d" },
];

function Analytics() {
    const [analytics, setAnalytics] = useState<Analytics | null>(null);
    const [monitors, setMonitors] = useState<Monitor[]>([]);
    const [range, setRange] = useState<TimeRange>("24h");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchAnalytics = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const [analyticsResponse, monitorsResponse] = await Promise.all([
                api.get<ApiResponse<Analytics>>(
                    `/analytics/overview?range=${range}`
                ),
                api.get<ApiResponse<Monitor[]>>("/monitors"),
            ]);

            setAnalytics(analyticsResponse.data.data);
            setMonitors(monitorsResponse.data.data);
        } catch (err: unknown) {
            if (
                typeof err === "object" &&
                err !== null &&
                "response" in err
            ) {
                const axiosError = err as {
                    response?: {
                        status?: number;
                        data?: {
                            message?: string;
                        };
                    };
                };

                if (axiosError.response?.status === 401) {
                    localStorage.removeItem("pulseops_token");
                    localStorage.removeItem("pulseops_user");
                    window.location.reload();
                    return;
                }

                setError(
                    axiosError.response?.data?.message ||
                    "Unable to load analytics data."
                );
            } else {
                setError("Unable to connect to the PulseOps backend.");
            }
        } finally {
            setLoading(false);
        }
    }, [range]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const monitorDistribution = [
        {
            name: "Operational",
            value: monitors.filter((monitor) => monitor.status === "UP").length,
            color: "#34d399",
        },
        {
            name: "Down",
            value: monitors.filter((monitor) => monitor.status === "DOWN").length,
            color: "#f87171",
        },
        {
            name: "Pending",
            value: monitors.filter((monitor) => monitor.status === "PENDING").length,
            color: "#fbbf24",
        },
    ].filter((item) => item.value > 0);

    const checkDistribution = [
        {
            name: "Successful",
            successful: analytics?.successfulChecks ?? 0,
            failed: analytics?.failedChecks ?? 0,
        },
    ];

    const hasChecks = (analytics?.totalChecks ?? 0) > 0;
    const hasMonitors = monitors.length > 0;

    return (
        <div className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">

            {/* Page heading */}
            <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold">
                        Analytics Overview
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500">
                        Monitor the reliability and performance of your endpoints.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {ranges.map((item) => (
                        <button
                            key={item.value}
                            onClick={() => setRange(item.value)}
                            disabled={loading}
                            className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                range === item.value
                                    ? "bg-indigo-500 text-white"
                                    : "border border-white/10 text-zinc-400 hover:bg-white/5 hover:text-white"
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}

                    <button
                        onClick={fetchAnalytics}
                        disabled={loading}
                        title="Refresh analytics"
                        className="rounded-lg border border-white/10 p-2.5 text-zinc-400 transition hover:bg-white/5 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={17}
                            className={loading ? "animate-spin" : ""}
                        />
                    </button>
                </div>
            </section>

            {/* Error state */}
            {error && (
                <div className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-sm text-red-400">
                        <AlertCircle size={18} />
                        {error}
                    </div>

                    <button
                        onClick={fetchAnalytics}
                        className="text-left text-sm font-medium text-red-300 underline"
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* Metric cards */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <AnalyticsCard
                    title="Total checks"
                    value={loading ? "..." : String(analytics?.totalChecks ?? 0)}
                    description={`Monitoring activity in the last ${range}`}
                    icon={<Activity size={19} />}
                />

                <AnalyticsCard
                    title="Successful checks"
                    value={loading ? "..." : String(analytics?.successfulChecks ?? 0)}
                    description="Endpoints responding successfully"
                    icon={<CheckCircle2 size={19} />}
                    positive
                />

                <AnalyticsCard
                    title="Failed checks"
                    value={loading ? "..." : String(analytics?.failedChecks ?? 0)}
                    description="Checks that returned a failure"
                    icon={<XCircle size={19} />}
                    warning={(analytics?.failedChecks ?? 0) > 0}
                />

                <AnalyticsCard
                    title="Average response time"
                    value={
                        loading
                            ? "..."
                            : `${analytics?.averageResponseTime ?? 0} ms`
                    }
                    description="Average endpoint response time"
                    icon={<Clock3 size={19} />}
                />
            </section>

            {/* Uptime and downtime */}
            <section className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="font-semibold">
                                Service availability
                            </h3>
                            <p className="mt-1 text-xs text-zinc-500">
                                Uptime percentage during the selected period
                            </p>
                        </div>

                        <ShieldCheck className="text-emerald-400" size={21} />
                    </div>

                    <div className="mt-7">
                        <div className="flex items-end justify-between">
                            <div>
                                <p className="text-4xl font-bold tracking-tight">
                                    {loading
                                        ? "..."
                                        : `${analytics?.uptimePercentage ?? 0}%`}
                                </p>
                                <p className="mt-2 text-xs text-zinc-500">
                                    Overall uptime
                                </p>
                            </div>

                            <div className="text-right">
                                <p className="text-lg font-semibold text-red-400">
                                    {loading
                                        ? "..."
                                        : `${analytics?.downtimePercentage ?? 0}%`}
                                </p>
                                <p className="text-xs text-zinc-500">
                                    Downtime
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-zinc-800">
                            <div
                                className="bg-emerald-400 transition-all"
                                style={{
                                    width: `${Math.min(
                                        100,
                                        Math.max(
                                            0,
                                            analytics?.uptimePercentage ?? 0
                                        )
                                    )}%`,
                                }}
                            />
                            <div
                                className="bg-red-400 transition-all"
                                style={{
                                    width: `${Math.min(
                                        100,
                                        Math.max(
                                            0,
                                            analytics?.downtimePercentage ?? 0
                                        )
                                    )}%`,
                                }}
                            />
                        </div>

                        <div className="mt-5 flex flex-wrap gap-5 text-xs text-zinc-400">
                            <div className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                                Uptime
                            </div>

                            <div className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                                Downtime
                            </div>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="font-semibold">
                                Incident summary
                            </h3>
                            <p className="mt-1 text-xs text-zinc-500">
                                Current incident statistics
                            </p>
                        </div>

                        <AlertCircle className="text-amber-400" size={21} />
                    </div>

                    <div className="mt-7 grid grid-cols-2 gap-4">
                        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.05] p-4">
                            <p className="text-sm text-zinc-400">
                                Open incidents
                            </p>
                            <p className="mt-3 text-3xl font-bold text-red-400">
                                {loading ? "..." : analytics?.openIncidents ?? 0}
                            </p>
                            <p className="mt-2 text-xs text-zinc-500">
                                Require attention
                            </p>
                        </div>

                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
                            <p className="text-sm text-zinc-400">
                                Resolved incidents
                            </p>
                            <p className="mt-3 text-3xl font-bold text-emerald-400">
                                {loading ? "..." : analytics?.resolvedIncidents ?? 0}
                            </p>
                            <p className="mt-2 text-xs text-zinc-500">
                                Successfully recovered
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Charts */}
            <section className="grid gap-5 xl:grid-cols-2">

                {/* Check results chart */}
                <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
                    <div>
                        <h3 className="font-semibold">
                            Check results
                        </h3>
                        <p className="mt-1 text-xs text-zinc-500">
                            Successful versus failed monitoring checks
                        </p>
                    </div>

                    <div className="mt-6 h-64">
                        {loading ? (
                            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                                Loading check statistics...
                            </div>
                        ) : hasChecks ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={checkDistribution}
                                    margin={{
                                        top: 15,
                                        right: 15,
                                        left: 0,
                                        bottom: 5,
                                    }}
                                >
                                    <CartesianGrid
                                        stroke="#27272a"
                                        strokeDasharray="4 4"
                                        vertical={false}
                                    />

                                    <XAxis
                                        dataKey="name"
                                        stroke="#71717a"
                                        tickLine={false}
                                        axisLine={false}
                                    />

                                    <YAxis
                                        stroke="#71717a"
                                        tickLine={false}
                                        axisLine={false}
                                        allowDecimals={false}
                                    />

                                    <Tooltip
                                        contentStyle={{
                                            background: "#18181b",
                                            border: "1px solid #3f3f46",
                                            borderRadius: "10px",
                                            color: "#fff",
                                        }}
                                    />

                                    <Legend />

                                    <Bar
                                        dataKey="successful"
                                        name="Successful"
                                        fill="#34d399"
                                        radius={[5, 5, 0, 0]}
                                    />

                                    <Bar
                                        dataKey="failed"
                                        name="Failed"
                                        fill="#f87171"
                                        radius={[5, 5, 0, 0]}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <EmptyChart message="No check data available for this period." />
                        )}
                    </div>
                </div>

                {/* Monitor health chart */}
                <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
                    <div>
                        <h3 className="font-semibold">
                            Monitor health distribution
                        </h3>
                        <p className="mt-1 text-xs text-zinc-500">
                            Current status of your registered endpoints
                        </p>
                    </div>

                    <div className="mt-6 h-64">
                        {loading ? (
                            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                                Loading monitor statistics...
                            </div>
                        ) : hasMonitors && monitorDistribution.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={monitorDistribution}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={65}
                                        outerRadius={95}
                                        paddingAngle={4}
                                    >
                                        {monitorDistribution.map((item) => (
                                            <Cell
                                                key={item.name}
                                                fill={item.color}
                                            />
                                        ))}
                                    </Pie>

                                    <Tooltip
                                        contentStyle={{
                                            background: "#18181b",
                                            border: "1px solid #3f3f46",
                                            borderRadius: "10px",
                                            color: "#fff",
                                        }}
                                    />

                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <EmptyChart message="Add a monitor to see its health distribution." />
                        )}
                    </div>
                </div>
            </section>

            {/* Monitor status table */}
            <section className="overflow-hidden rounded-xl border border-white/10 bg-[#111115]">
                <div className="border-b border-white/10 p-5">
                    <h3 className="font-semibold">
                        Endpoint health
                    </h3>
                    <p className="mt-1 text-xs text-zinc-500">
                        Current status of all registered monitors
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[500px] text-left text-sm">
                        <thead className="bg-white/[0.02] text-xs text-zinc-500">
                            <tr>
                                <th className="px-5 py-4 font-medium">
                                    Monitor
                                </th>
                                <th className="px-5 py-4 font-medium">
                                    Status
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {monitors.map((monitor) => (
                                <tr
                                    key={monitor._id}
                                    className="border-t border-white/5"
                                >
                                    <td className="px-5 py-4 font-medium">
                                        {monitor.name}
                                    </td>

                                    <td className="px-5 py-4">
                                        <span
                                            className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs ${
                                                monitor.status === "UP"
                                                    ? "bg-emerald-500/10 text-emerald-400"
                                                    : monitor.status === "DOWN"
                                                        ? "bg-red-500/10 text-red-400"
                                                        : "bg-amber-500/10 text-amber-400"
                                            }`}
                                        >
                                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                            {monitor.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}

                            {!loading && monitors.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={2}
                                        className="px-5 py-10 text-center text-zinc-500"
                                    >
                                        No monitors registered yet.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <footer className="pb-3 text-center text-xs text-zinc-600">
                PulseOps · Analytics & Performance Monitoring
            </footer>
        </div>
    );
}

interface AnalyticsCardProps {
    title: string;
    value: string;
    description: string;
    icon: React.ReactNode;
    positive?: boolean;
    warning?: boolean;
}

function AnalyticsCard({
    title,
    value,
    description,
    icon,
    positive,
    warning,
}: AnalyticsCardProps) {
    return (
        <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
            <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">
                    {title}
                </span>

                <span
                    className={`rounded-lg p-2 ${
                        warning
                            ? "bg-red-500/10 text-red-400"
                            : positive
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-indigo-500/10 text-indigo-300"
                    }`}
                >
                    {icon}
                </span>
            </div>

            <p className="mt-5 text-2xl font-bold tracking-tight">
                {value}
            </p>

            <p className="mt-2 text-xs text-zinc-500">
                {description}
            </p>
        </div>
    );
}

function EmptyChart({ message }: { message: string }) {
    return (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <TrendingUp size={28} className="text-zinc-600" />
            <p className="text-sm text-zinc-500">
                {message}
            </p>
        </div>
    );
}

export default Analytics;
