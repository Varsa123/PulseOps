
import { useCallback, useEffect, useState } from "react";

import {
    Activity,
    AlertCircle,
    ArrowUpRight,
    Bell,
    CheckCircle2,
    Clock3,
    Globe,
    LayoutDashboard,
    Plus,
    RefreshCw,
    Settings,
    ShieldCheck,
    Zap,
    X,
    Trash2,
    Pencil,
    Eye,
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
import MonitorDetails from "./MonitorDetails";
import Incidents from "./Incidents";

interface Monitor {
    _id: string;
    name: string;
    url: string;
    status: "UP" | "DOWN" | "PENDING";
    interval: number;
}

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

interface CheckRecord {
    _id: string;
    status: "UP" | "DOWN";
    statusCode: number | null;
    responseTime: number;
    checkedAt: string;
}

interface Incident {
    _id: string;
    status: "OPEN" | "RESOLVED";
    startedAt: string;
    monitorId?: {
        name: string;
        url: string;
    };
}

interface ApiResponse<T> {
    success: boolean;
    data: T;
}

interface ChartPoint {
    time: string;
    response: number;
}

function AppDashboard() {
    const [activePage, setActivePage] = useState<
        "overview" | "incidents"
    >("overview");

    const [analytics, setAnalytics] = useState<Analytics | null>(null);
    const [monitors, setMonitors] = useState<Monitor[]>([]);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [chartData, setChartData] = useState<ChartPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Monitor Details state
    const [selectedMonitor, setSelectedMonitor] = useState<Monitor | null>(null);

    // Add Monitor state
    const [showAddModal, setShowAddModal] = useState(false);
    const [monitorName, setMonitorName] = useState("");
    const [monitorUrl, setMonitorUrl] = useState("");
    const [monitorInterval, setMonitorInterval] = useState("60");
    const [creatingMonitor, setCreatingMonitor] = useState(false);
    const [formError, setFormError] = useState("");

    // Edit Monitor state
    const [editingMonitor, setEditingMonitor] = useState<Monitor | null>(null);
    const [editName, setEditName] = useState("");
    const [editUrl, setEditUrl] = useState("");
    const [editInterval, setEditInterval] = useState("60");
    const [savingMonitor, setSavingMonitor] = useState(false);
    const [editError, setEditError] = useState("");

    // Delete Monitor state
    const [deletingMonitorId, setDeletingMonitorId] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState("");

    const handleUnauthorized = () => {
        localStorage.removeItem("pulseops_token");
        localStorage.removeItem("pulseops_user");
        window.location.reload();
    };

    const fetchDashboard = useCallback(async () => {
        try {
            setError("");

            const [analyticsResponse, monitorsResponse, incidentsResponse] =
                await Promise.all([
                    api.get<ApiResponse<Analytics>>(
                        "/analytics/overview?range=24h"
                    ),
                    api.get<ApiResponse<Monitor[]>>("/monitors"),
                    api.get<ApiResponse<Incident[]>>(
                        "/monitors/incidents?status=OPEN&limit=5"
                    ),
                ]);

            const analyticsData = analyticsResponse.data.data;
            const monitorData = monitorsResponse.data.data;
            const incidentData = incidentsResponse.data.data;

            setAnalytics(analyticsData);
            setMonitors(monitorData);
            setIncidents(incidentData);

            const historyResponses = await Promise.all(
                monitorData.map(async (monitor) => {
                    try {
                        const response = await api.get<
                            ApiResponse<CheckRecord[]>
                        >(`/monitors/${monitor._id}/checks?limit=24`);

                        return response.data.data;
                    } catch {
                        return [];
                    }
                })
            );

            const allChecks = historyResponses
                .flat()
                .sort(
                    (a, b) =>
                        new Date(a.checkedAt).getTime() -
                        new Date(b.checkedAt).getTime()
                )
                .slice(-24);

            setChartData(
                allChecks.map((check) => ({
                    time: new Date(check.checkedAt).toLocaleTimeString(
                        [],
                        {
                            hour: "2-digit",
                            minute: "2-digit",
                        }
                    ),
                    response: check.responseTime,
                }))
            );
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
                    handleUnauthorized();
                    return;
                }

                setError(
                    axiosError.response?.data?.message ||
                    "Unable to load dashboard data."
                );
            } else {
                setError("Unable to connect to the PulseOps backend.");
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    // Create a new monitor.
    const handleAddMonitor = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        setFormError("");

        const trimmedName = monitorName.trim();
        const trimmedUrl = monitorUrl.trim();
        const interval = Number(monitorInterval);

        if (!trimmedName || !trimmedUrl) {
            setFormError("Please fill in all the fields.");
            return;
        }

        if (!Number.isInteger(interval) || interval < 10) {
            setFormError("Check interval must be at least 10 seconds.");
            return;
        }

        try {
            const parsedUrl = new URL(trimmedUrl);

            if (
                parsedUrl.protocol !== "http:" &&
                parsedUrl.protocol !== "https:"
            ) {
                setFormError("Only HTTP and HTTPS URLs are supported.");
                return;
            }
        } catch {
            setFormError("Please enter a valid URL, including https://.");
            return;
        }

        try {
            setCreatingMonitor(true);

            await api.post("/monitors", {
                name: trimmedName,
                url: trimmedUrl,
                interval,
            });

            setMonitorName("");
            setMonitorUrl("");
            setMonitorInterval("60");
            setShowAddModal(false);

            await fetchDashboard();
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
                    handleUnauthorized();
                    return;
                }

                setFormError(
                    axiosError.response?.data?.message ||
                    "Unable to create monitor. Please try again."
                );
            } else {
                setFormError("Unable to connect to the backend.");
            }
        } finally {
            setCreatingMonitor(false);
        }
    };

    // Open the Edit Monitor modal with existing values.
    const openEditModal = (monitor: Monitor) => {
        setEditingMonitor(monitor);
        setEditName(monitor.name);
        setEditUrl(monitor.url);
        setEditInterval(String(monitor.interval));
        setEditError("");
    };

    // Save updated monitor details.
    const handleUpdateMonitor = async (
        event: React.FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        setEditError("");

        if (!editingMonitor) {
            return;
        }

        const trimmedName = editName.trim();
        const trimmedUrl = editUrl.trim();
        const interval = Number(editInterval);

        if (!trimmedName || !trimmedUrl) {
            setEditError("Please fill in all the fields.");
            return;
        }

        if (!Number.isInteger(interval) || interval < 10) {
            setEditError("Check interval must be at least 10 seconds.");
            return;
        }

        try {
            const parsedUrl = new URL(trimmedUrl);

            if (
                parsedUrl.protocol !== "http:" &&
                parsedUrl.protocol !== "https:"
            ) {
                setEditError("Only HTTP and HTTPS URLs are supported.");
                return;
            }
        } catch {
            setEditError("Please enter a valid URL, including https://.");
            return;
        }

        try {
            setSavingMonitor(true);

            await api.put(`/monitors/${editingMonitor._id}`, {
                name: trimmedName,
                url: trimmedUrl,
                interval,
            });

            setEditingMonitor(null);

            await fetchDashboard();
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
                    handleUnauthorized();
                    return;
                }

                setEditError(
                    axiosError.response?.data?.message ||
                    "Unable to update monitor. Please try again."
                );
            } else {
                setEditError("Unable to connect to the backend.");
            }
        } finally {
            setSavingMonitor(false);
        }
    };

    // Delete a monitor after user confirmation.
    const handleDeleteMonitor = async (monitor: Monitor) => {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${monitor.name}"?\n\nThis will remove the monitor from your workspace.`
        );

        if (!confirmed) {
            return;
        }

        try {
            setDeletingMonitorId(monitor._id);
            setDeleteError("");

            await api.delete(`/monitors/${monitor._id}`);

            await fetchDashboard();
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
                    handleUnauthorized();
                    return;
                }

                setDeleteError(
                    axiosError.response?.data?.message ||
                    "Unable to delete monitor."
                );
            } else {
                setDeleteError("Unable to connect to the backend.");
            }
        } finally {
            setDeletingMonitorId(null);
        }
    };

    // Open the details view for a selected monitor.
    const openMonitorDetails = (monitor: Monitor) => {
        setSelectedMonitor(monitor);
    };

    // Close monitor details and refresh dashboard data.
    const closeMonitorDetails = async () => {
        setSelectedMonitor(null);
        await fetchDashboard();
    };

    const userData = localStorage.getItem("pulseops_user");
    const user = userData ? JSON.parse(userData) : null;
    const firstName = user?.name?.split(" ")[0] || "User";

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100">
            <div className="flex min-h-screen">

                {/* Sidebar */}
                <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#0d0d10] p-5 md:flex md:flex-col">
                    <div className="mb-10 flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500">
                            <Activity size={22} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold">PulseOps</h1>
                            <p className="text-xs text-zinc-500">
                                API Monitoring Platform
                            </p>
                        </div>
                    </div>

                    <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Workspace
                    </p>

                    <nav className="space-y-2">
                        <button
                            onClick={() => setActivePage("overview")}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition ${
                                activePage === "overview"
                                    ? "bg-indigo-500/15 text-indigo-300"
                                    : "text-zinc-400 hover:bg-white/5"
                            }`}
                        >
                            <LayoutDashboard size={18} />
                            Overview
                        </button>

                        <button
                            onClick={() => setActivePage("overview")}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-zinc-400 hover:bg-white/5"
                        >
                            <Globe size={18} />
                            Monitors
                        </button>

                        <button
                            onClick={() => setActivePage("incidents")}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition ${
                                activePage === "incidents"
                                    ? "bg-indigo-500/15 text-indigo-300"
                                    : "text-zinc-400 hover:bg-white/5"
                            }`}
                        >
                            <AlertCircle size={18} />
                            Incidents
                        </button>

                        <button
                            onClick={() => setActivePage("overview")}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-zinc-400 hover:bg-white/5"
                        >
                            <Activity size={18} />
                            Analytics
                        </button>
                    </nav>

                    <div className="mt-auto space-y-2">
                        <button
                            onClick={() => setActivePage("overview")}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-zinc-400 hover:bg-white/5"
                        >
                            <Settings size={18} />
                            Settings
                        </button>

                        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                            <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                                <ShieldCheck size={17} className="text-emerald-400" />
                                System status
                            </div>
                            <p className="text-xs text-zinc-500">
                                Your monitoring workspace is active.
                            </p>
                            <div className="mt-3 flex items-center gap-2 text-xs text-emerald-400">
                                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                Monitoring enabled
                            </div>
                        </div>
                    </div>
                </aside>

                {/* Main content */}
                <main className="min-w-0 flex-1">

                    {/* Header */}
                    <header className="flex h-20 items-center justify-between border-b border-white/10 px-5 md:px-8">
                        <div>
                            <p className="text-xs text-zinc-500">
                                Workspace / {activePage === "overview" ? "Overview" : "Incidents"}
                            </p>
                            <h2 className="mt-1 text-lg font-semibold">
                                {activePage === "overview" ? "Dashboard" : "Incident Management"}
                            </h2>
                        </div>

                        <div className="flex items-center gap-3">
                            <button
                                onClick={fetchDashboard}
                                disabled={loading}
                                title="Refresh dashboard"
                                className="rounded-lg border border-white/10 p-2.5 text-zinc-400 hover:bg-white/5"
                            >
                                <RefreshCw
                                    size={18}
                                    className={loading ? "animate-spin" : ""}
                                />
                            </button>

                            <button className="relative rounded-lg border border-white/10 p-2.5 text-zinc-400">
                                <Bell size={18} />
                            </button>

                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-semibold text-indigo-300">
                                {firstName.charAt(0).toUpperCase()}
                            </div>
                        </div>
                    </header>

                    {activePage === "incidents" ? (
                        <Incidents />
                    ) : (
                        <div className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">

                            {/* Welcome */}
                            <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                <div>
                                    <h1 className="text-2xl font-bold">
                                        Welcome, {firstName}
                                    </h1>
                                    <p className="mt-1 text-sm text-zinc-500">
                                        Here's your real-time monitoring overview.
                                    </p>
                                </div>

                                <button
                                    onClick={() => {
                                        setFormError("");
                                        setShowAddModal(true);
                                    }}
                                    className="flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400"
                                >
                                    <Plus size={17} />
                                    Add monitor
                                </button>
                            </section>

                            {error && (
                                <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
                                    {error}
                                    <button
                                        onClick={fetchDashboard}
                                        className="ml-3 underline"
                                    >
                                        Try again
                                    </button>
                                </div>
                            )}

                            {deleteError && (
                                <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
                                    {deleteError}
                                    <button
                                        onClick={() => setDeleteError("")}
                                        className="ml-3 underline"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                            )}

                            {/* Metrics */}
                            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                <MetricCard
                                    title="Total monitors"
                                    value={loading ? "..." : String(analytics?.totalMonitors ?? 0)}
                                    detail="Your registered endpoints"
                                    icon={<Globe size={19} />}
                                />

                                <MetricCard
                                    title="Uptime"
                                    value={loading ? "..." : `${analytics?.uptimePercentage ?? 0}%`}
                                    detail="Based on checks in last 24 hours"
                                    icon={<CheckCircle2 size={19} />}
                                />

                                <MetricCard
                                    title="Avg. response time"
                                    value={loading ? "..." : `${analytics?.averageResponseTime ?? 0} ms`}
                                    detail="Based on recent monitoring checks"
                                    icon={<Zap size={19} />}
                                />

                                <MetricCard
                                    title="Open incidents"
                                    value={loading ? "..." : String(analytics?.openIncidents ?? 0)}
                                    detail="Incidents requiring attention"
                                    icon={<AlertCircle size={19} />}
                                    warning={(analytics?.openIncidents ?? 0) > 0}
                                />
                            </section>

                            {/* Chart and incidents */}
                            <section className="grid gap-5 xl:grid-cols-3">

                                <div className="rounded-xl border border-white/10 bg-[#111115] p-5 xl:col-span-2">
                                    <div>
                                        <h3 className="font-semibold">
                                            Response time
                                        </h3>
                                        <p className="mt-1 text-xs text-zinc-500">
                                            Recent monitoring checks across your endpoints
                                        </p>
                                    </div>

                                    <div className="mt-6 h-64 w-full">
                                        {chartData.length > 0 ? (
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={chartData}>
                                                    <defs>
                                                        <linearGradient id="responseGradient" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="0%" stopColor="#818cf8" stopOpacity={0.3} />
                                                            <stop offset="100%" stopColor="#818cf8" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>

                                                    <CartesianGrid
                                                        stroke="#27272a"
                                                        strokeDasharray="4 4"
                                                        vertical={false}
                                                    />

                                                    <XAxis
                                                        dataKey="time"
                                                        stroke="#71717a"
                                                        tickLine={false}
                                                        axisLine={false}
                                                        fontSize={11}
                                                    />

                                                    <YAxis
                                                        stroke="#71717a"
                                                        tickLine={false}
                                                        axisLine={false}
                                                        fontSize={11}
                                                        unit=" ms"
                                                    />

                                                    <Tooltip
                                                        contentStyle={{
                                                            background: "#18181b",
                                                            border: "1px solid #3f3f46",
                                                            borderRadius: "10px",
                                                            color: "#fff",
                                                        }}
                                                    />

                                                    <Area
                                                        type="monotone"
                                                        dataKey="response"
                                                        stroke="#818cf8"
                                                        strokeWidth={2}
                                                        fill="url(#responseGradient)"
                                                    />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        ) : (
                                            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                                                No monitoring history available yet.
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-semibold">
                                            Active incidents
                                        </h3>
                                        <span className="rounded-full bg-red-500/10 px-2.5 py-1 text-xs text-red-400">
                                            {incidents.length} open
                                        </span>
                                    </div>

                                    <div className="mt-5 space-y-3">
                                        {incidents.length === 0 ? (
                                            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
                                                <div className="flex items-center gap-2 text-sm text-emerald-400">
                                                    <CheckCircle2 size={17} />
                                                    No active incidents
                                                </div>
                                                <p className="mt-2 text-xs text-zinc-500">
                                                    All your monitored services are currently without open incidents.
                                                </p>
                                            </div>
                                        ) : (
                                            incidents.map((incident) => (
                                                <div
                                                    key={incident._id}
                                                    className="rounded-lg border border-red-500/20 bg-red-500/[0.05] p-4"
                                                >
                                                    <div className="flex items-center gap-2 text-sm font-medium text-red-400">
                                                        <AlertCircle size={17} />
                                                        Service unavailable
                                                    </div>

                                                    <p className="mt-3 text-sm font-medium">
                                                        {incident.monitorId?.name || "Monitor"}
                                                    </p>

                                                    <p className="mt-1 break-all text-xs text-zinc-500">
                                                        {incident.monitorId?.url || "Endpoint unavailable"}
                                                    </p>

                                                    <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
                                                        <Clock3 size={14} />
                                                        Started {new Date(incident.startedAt).toLocaleString()}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* Monitor table */}
                            <section className="overflow-hidden rounded-xl border border-white/10 bg-[#111115]">
                                <div className="flex items-center justify-between border-b border-white/10 p-5">
                                    <div>
                                        <h3 className="font-semibold">
                                            Your monitors
                                        </h3>
                                        <p className="mt-1 text-xs text-zinc-500">
                                            Actual registered monitoring endpoints
                                        </p>
                                    </div>

                                    <button
                                        onClick={fetchDashboard}
                                        className="text-sm text-indigo-400 hover:text-indigo-300"
                                    >
                                        Refresh
                                    </button>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[760px] text-left text-sm">
                                        <thead className="bg-white/[0.02] text-xs text-zinc-500">
                                            <tr>
                                                <th className="px-5 py-4 font-medium">Monitor</th>
                                                <th className="px-5 py-4 font-medium">Status</th>
                                                <th className="px-5 py-4 font-medium">Interval</th>
                                                <th className="px-5 py-4 font-medium">URL</th>
                                                <th className="px-5 py-4 text-center font-medium">Actions</th>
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

                                                    <td className="px-5 py-4 text-zinc-300">
                                                        {monitor.interval}s
                                                    </td>

                                                    <td className="max-w-xs truncate px-5 py-4 text-zinc-500">
                                                        {monitor.url}
                                                    </td>

                                                    <td className="px-5 py-4 text-center">
                                                        <div className="flex items-center justify-center gap-2">

                                                            {/* View Details */}
                                                            <button
                                                                onClick={() => openMonitorDetails(monitor)}
                                                                title={`View ${monitor.name} details`}
                                                                aria-label={`View ${monitor.name} details`}
                                                                className="inline-flex items-center justify-center rounded-lg p-2 text-zinc-500 transition hover:bg-blue-500/10 hover:text-blue-400"
                                                            >
                                                                <Eye size={17} />
                                                            </button>

                                                            {/* Edit */}
                                                            <button
                                                                onClick={() => openEditModal(monitor)}
                                                                disabled={deletingMonitorId !== null || savingMonitor}
                                                                title={`Edit ${monitor.name}`}
                                                                aria-label={`Edit ${monitor.name}`}
                                                                className="inline-flex items-center justify-center rounded-lg p-2 text-zinc-500 transition hover:bg-indigo-500/10 hover:text-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
                                                            >
                                                                <Pencil size={17} />
                                                            </button>

                                                            {/* Delete */}
                                                            <button
                                                                onClick={() => handleDeleteMonitor(monitor)}
                                                                disabled={deletingMonitorId !== null || savingMonitor}
                                                                title={`Delete ${monitor.name}`}
                                                                aria-label={`Delete ${monitor.name}`}
                                                                className="inline-flex items-center justify-center rounded-lg p-2 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-40"
                                                            >
                                                                {deletingMonitorId === monitor._id ? (
                                                                    <RefreshCw size={17} className="animate-spin" />
                                                                ) : (
                                                                    <Trash2 size={17} />
                                                                )}
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}

                                            {!loading && monitors.length === 0 && (
                                                <tr>
                                                    <td
                                                        colSpan={5}
                                                        className="px-5 py-10 text-center text-zinc-500"
                                                    >
                                                        No monitors added yet. Add your first monitor to get started.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <footer className="pb-3 text-center text-xs text-zinc-600">
                                PulseOps · API Monitoring & Incident Management
                            </footer>
                        </div>
                    )}
                </main>
            </div>

            {/* Add Monitor Modal */}
            {showAddModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !creatingMonitor
                        ) {
                            setShowAddModal(false);
                        }
                    }}
                >
                    <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111115] p-6 shadow-2xl">
                        <div className="mb-6 flex items-start justify-between">
                            <div>
                                <h2 className="text-xl font-bold">
                                    Add a new monitor
                                </h2>
                                <p className="mt-1 text-sm text-zinc-500">
                                    Register an endpoint for automatic monitoring.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                disabled={creatingMonitor}
                                className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white"
                                aria-label="Close modal"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAddMonitor} className="space-y-5">
                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Monitor name
                                </label>
                                <input
                                    type="text"
                                    value={monitorName}
                                    onChange={(event) => setMonitorName(event.target.value)}
                                    placeholder="e.g. Google API"
                                    required
                                    maxLength={100}
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-500"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Endpoint URL
                                </label>
                                <input
                                    type="url"
                                    value={monitorUrl}
                                    onChange={(event) => setMonitorUrl(event.target.value)}
                                    placeholder="https://www.example.com"
                                    required
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-indigo-500"
                                />
                                <p className="mt-2 text-xs text-zinc-500">
                                    Enter a public HTTP or HTTPS endpoint.
                                </p>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Check interval
                                </label>
                                <select
                                    value={monitorInterval}
                                    onChange={(event) => setMonitorInterval(event.target.value)}
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none focus:border-indigo-500"
                                >
                                    <option value="10">Every 10 seconds</option>
                                    <option value="30">Every 30 seconds</option>
                                    <option value="60">Every 1 minute</option>
                                    <option value="300">Every 5 minutes</option>
                                    <option value="600">Every 10 minutes</option>
                                    <option value="1800">Every 30 minutes</option>
                                    <option value="3600">Every 1 hour</option>
                                </select>
                            </div>

                            {formError && (
                                <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                                    {formError}
                                </div>
                            )}

                            <div className="flex justify-end gap-3 border-t border-white/10 pt-5">
                                <button
                                    type="button"
                                    onClick={() => setShowAddModal(false)}
                                    disabled={creatingMonitor}
                                    className="rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/5 disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={creatingMonitor}
                                    className="flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {creatingMonitor ? (
                                        <>
                                            <RefreshCw size={16} className="animate-spin" />
                                            Creating...
                                        </>
                                    ) : (
                                        <>
                                            <Plus size={16} />
                                            Create monitor
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Edit Monitor Modal */}
            {editingMonitor && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !savingMonitor
                        ) {
                            setEditingMonitor(null);
                        }
                    }}
                >
                    <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111115] p-6 shadow-2xl">
                        <div className="mb-6 flex items-start justify-between">
                            <div>
                                <h2 className="text-xl font-bold">
                                    Edit monitor
                                </h2>
                                <p className="mt-1 text-sm text-zinc-500">
                                    Update the endpoint details and monitoring interval.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setEditingMonitor(null)}
                                disabled={savingMonitor}
                                className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-50"
                                aria-label="Close modal"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateMonitor} className="space-y-5">
                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Monitor name
                                </label>
                                <input
                                    type="text"
                                    value={editName}
                                    onChange={(event) => setEditName(event.target.value)}
                                    required
                                    maxLength={100}
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none transition focus:border-indigo-500"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Endpoint URL
                                </label>
                                <input
                                    type="url"
                                    value={editUrl}
                                    onChange={(event) => setEditUrl(event.target.value)}
                                    required
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none transition focus:border-indigo-500"
                                />
                                <p className="mt-2 text-xs text-zinc-500">
                                    Only public HTTP and HTTPS endpoints are supported.
                                </p>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-medium text-zinc-300">
                                    Check interval
                                </label>
                                <select
                                    value={editInterval}
                                    onChange={(event) => setEditInterval(event.target.value)}
                                    className="w-full rounded-lg border border-white/10 bg-[#09090b] px-4 py-3 text-sm text-white outline-none focus:border-indigo-500"
                                >
                                    <option value="10">Every 10 seconds</option>
                                    <option value="30">Every 30 seconds</option>
                                    <option value="60">Every 1 minute</option>
                                    <option value="300">Every 5 minutes</option>
                                    <option value="600">Every 10 minutes</option>
                                    <option value="1800">Every 30 minutes</option>
                                    <option value="3600">Every 1 hour</option>
                                </select>
                            </div>

                            {editError && (
                                <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                                    {editError}
                                </div>
                            )}

                            <div className="flex justify-end gap-3 border-t border-white/10 pt-5">
                                <button
                                    type="button"
                                    onClick={() => setEditingMonitor(null)}
                                    disabled={savingMonitor}
                                    className="rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/5 disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={savingMonitor}
                                    className="flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {savingMonitor ? (
                                        <>
                                            <RefreshCw size={16} className="animate-spin" />
                                            Saving...
                                        </>
                                    ) : (
                                        "Save changes"
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Monitor Details */}
            {selectedMonitor && (
                <MonitorDetails
                    monitor={selectedMonitor}
                    onClose={closeMonitorDetails}
                />
            )}
        </div>
    );
}

interface MetricCardProps {
    title: string;
    value: string;
    detail: string;
    icon: React.ReactNode;
    warning?: boolean;
}

function MetricCard({
    title,
    value,
    detail,
    icon,
    warning,
}: MetricCardProps) {
    return (
        <div className="rounded-xl border border-white/10 bg-[#111115] p-5">
            <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">{title}</span>
                <span
                    className={`rounded-lg p-2 ${
                        warning
                            ? "bg-red-500/10 text-red-400"
                            : "bg-indigo-500/10 text-indigo-300"
                    }`}
                >
                    {icon}
                </span>
            </div>

            <div className="mt-5 flex items-end justify-between">
                <p className="text-2xl font-bold tracking-tight">
                    {value}
                </p>
                <ArrowUpRight size={16} className="text-emerald-400" />
            </div>

            <p className="mt-2 text-xs text-zinc-500">
                {detail}
            </p>
        </div>
    );
}

export default AppDashboard;
