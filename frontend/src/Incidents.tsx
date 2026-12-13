
import { useCallback, useEffect, useState } from "react";
import {
    AlertCircle,
    CheckCircle2,
    Clock3,
    ExternalLink,
    RefreshCw,
    ShieldAlert,
    X,
} from "lucide-react";

import api from "./lib/api";

interface MonitorInfo {
    _id: string;
    name: string;
    url: string;
}

interface Incident {
    _id: string;
    monitorId: MonitorInfo | string;
    status: "OPEN" | "RESOLVED";
    startedAt: string;
    resolvedAt: string | null;
    duration: number | null;
    createdAt?: string;
    updatedAt?: string;
}

interface Pagination {
    currentPage: number;
    pageSize: number;
    totalIncidents: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
}

interface IncidentResponse {
    success: boolean;
    message: string;
    pagination: Pagination;
    data: Incident[];
}

interface IncidentDetailResponse {
    success: boolean;
    message: string;
    data: Incident;
}

type FilterStatus = "ALL" | "OPEN" | "RESOLVED";

const formatDate = (date: string | null) => {
    if (!date) return "—";

    return new Date(date).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const formatDuration = (duration: number | null) => {
    if (duration === null || duration === undefined) {
        return "Ongoing";
    }

    const totalSeconds = Math.floor(duration / 1000);

    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;

    return `${seconds}s`;
};

const getMonitor = (incident: Incident): MonitorInfo | null => {
    return typeof incident.monitorId === "object"
        ? incident.monitorId
        : null;
};

const statusStyle = (status: Incident["status"]) => {
    return status === "OPEN"
        ? "bg-red-500/10 text-red-400 border-red-500/20"
        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
};

export default function Incidents() {
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [pagination, setPagination] = useState<Pagination | null>(null);

    const [filter, setFilter] = useState<FilterStatus>("ALL");
    const [page, setPage] = useState(1);

    const [totalOpen, setTotalOpen] = useState(0);
    const [totalResolved, setTotalResolved] = useState(0);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const [selectedIncident, setSelectedIncident] =
        useState<Incident | null>(null);

    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");

    const fetchIncidents = useCallback(async () => {
        try {
            setError("");

            const statusQuery =
                filter === "ALL" ? "" : `&status=${filter}`;

            const [listResponse, openResponse, resolvedResponse] =
                await Promise.all([
                    api.get<IncidentResponse>(
                        `/monitors/incidents?page=${page}&limit=10${statusQuery}`
                    ),
                    api.get<IncidentResponse>(
                        "/monitors/incidents?status=OPEN&page=1&limit=1"
                    ),
                    api.get<IncidentResponse>(
                        "/monitors/incidents?status=RESOLVED&page=1&limit=1"
                    ),
                ]);

            setIncidents(listResponse.data.data);
            setPagination(listResponse.data.pagination);

            setTotalOpen(
                openResponse.data.pagination.totalIncidents
            );

            setTotalResolved(
                resolvedResponse.data.pagination.totalIncidents
            );
        } catch (err: unknown) {
            console.error("Failed to fetch incidents:", err);

            setError(
                "Unable to load incidents. Please try again."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [filter, page]);

    useEffect(() => {
        void fetchIncidents();
    }, [fetchIncidents]);

    const handleRefresh = () => {
        setRefreshing(true);
        void fetchIncidents();
    };

    const handleFilterChange = (value: FilterStatus) => {
        setFilter(value);
        setPage(1);
    };

    const handleViewDetails = async (incident: Incident) => {
        setSelectedIncident(incident);
        setDetailError("");
        setDetailLoading(true);

        try {
            const response = await api.get<IncidentDetailResponse>(
                `/monitors/incidents/${incident._id}`
            );

            setSelectedIncident(response.data.data);
        } catch (err: unknown) {
            console.error("Failed to fetch incident details:", err);
            setDetailError("Unable to load the latest incident details.");
        } finally {
            setDetailLoading(false);
        }
    };

    const totalIncidents = pagination?.totalIncidents ?? 0;

    return (
        <div className="min-h-screen bg-[#09090b] p-4 text-zinc-100 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl space-y-7">

                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <div className="mb-2 flex items-center gap-2 text-sm text-zinc-500">
                            <ShieldAlert size={16} />
                            <span>Monitoring / Incidents</span>
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            Incident Management
                        </h1>

                        <p className="mt-2 text-sm text-zinc-400">
                            Track outages, monitor failures and recovery events.
                        </p>
                    </div>

                    <button
                        onClick={handleRefresh}
                        disabled={refreshing || loading}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-medium transition hover:bg-zinc-800 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={refreshing ? "animate-spin" : ""}
                        />
                        Refresh
                    </button>
                </div>

                {/* Summary cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

                    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-zinc-400">
                                Total Incidents
                            </p>
                            <ShieldAlert className="text-blue-400" size={20} />
                        </div>

                        <p className="mt-4 text-3xl font-bold">
                            {loading ? "—" : totalOpen + totalResolved}
                        </p>

                        <p className="mt-1 text-xs text-zinc-500">
                            All recorded incidents
                        </p>
                    </div>

                    <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-5">
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-zinc-400">
                                Open Incidents
                            </p>
                            <AlertCircle className="text-red-400" size={20} />
                        </div>

                        <p className="mt-4 text-3xl font-bold text-red-400">
                            {loading ? "—" : totalOpen}
                        </p>

                        <p className="mt-1 text-xs text-zinc-500">
                            Awaiting recovery
                        </p>
                    </div>

                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-5">
                        <div className="flex items-center justify-between">
                            <p className="text-sm text-zinc-400">
                                Resolved Incidents
                            </p>
                            <CheckCircle2 className="text-emerald-400" size={20} />
                        </div>

                        <p className="mt-4 text-3xl font-bold text-emerald-400">
                            {loading ? "—" : totalResolved}
                        </p>

                        <p className="mt-1 text-xs text-zinc-500">
                            Successfully recovered
                        </p>
                    </div>
                </div>

                {/* Incident list */}
                <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">

                    <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 p-5 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="font-semibold">
                                Incident History
                            </h2>
                            <p className="mt-1 text-xs text-zinc-500">
                                {totalIncidents} matching incidents
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {(["ALL", "OPEN", "RESOLVED"] as FilterStatus[]).map(
                                (status) => (
                                    <button
                                        key={status}
                                        onClick={() => handleFilterChange(status)}
                                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                                            filter === status
                                                ? "bg-blue-500 text-white"
                                                : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
                                        }`}
                                    >
                                        {status === "ALL"
                                            ? "All"
                                            : status === "OPEN"
                                                ? "Open"
                                                : "Resolved"}
                                    </button>
                                )
                            )}
                        </div>
                    </div>

                    {error && (
                        <div className="m-5 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
                            <AlertCircle size={17} />
                            {error}
                            <button
                                onClick={handleRefresh}
                                className="ml-auto underline"
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-20">
                            <RefreshCw className="animate-spin text-blue-400" size={25} />
                            <p className="mt-3 text-sm text-zinc-500">
                                Loading incidents...
                            </p>
                        </div>
                    ) : !error && incidents.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-5 py-20 text-center">
                            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950">
                                <CheckCircle2 size={30} className="text-emerald-400" />
                            </div>

                            <h3 className="mt-5 text-lg font-semibold">
                                {filter === "ALL"
                                    ? "No incidents recorded"
                                    : `No ${filter.toLowerCase()} incidents`}
                            </h3>

                            <p className="mt-2 max-w-sm text-sm text-zinc-500">
                                {filter === "ALL"
                                    ? "Your monitors haven't generated any incidents yet. If a monitor goes down, its incident will appear here."
                                    : "There are no incidents matching this status filter."}
                            </p>
                        </div>
                    ) : !error ? (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[850px] text-left text-sm">
                                    <thead className="bg-zinc-950/70 text-xs uppercase tracking-wider text-zinc-500">
                                        <tr>
                                            <th className="px-5 py-4">Monitor</th>
                                            <th className="px-5 py-4">Status</th>
                                            <th className="px-5 py-4">Started At</th>
                                            <th className="px-5 py-4">Resolved At</th>
                                            <th className="px-5 py-4">Duration</th>
                                            <th className="px-5 py-4 text-right">Action</th>
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y divide-zinc-800/80">
                                        {incidents.map((incident) => {
                                            const monitor = getMonitor(incident);

                                            return (
                                                <tr
                                                    key={incident._id}
                                                    className="transition hover:bg-zinc-800/30"
                                                >
                                                    <td className="px-5 py-4">
                                                        <p className="font-medium text-zinc-200">
                                                            {monitor?.name ?? "Unknown monitor"}
                                                        </p>
                                                        <p className="mt-1 max-w-[220px] truncate text-xs text-zinc-500">
                                                            {monitor?.url ?? "Monitor information unavailable"}
                                                        </p>
                                                    </td>

                                                    <td className="px-5 py-4">
                                                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyle(incident.status)}`}>
                                                            <span className={`h-1.5 w-1.5 rounded-full ${incident.status === "OPEN" ? "bg-red-400" : "bg-emerald-400"}`} />
                                                            {incident.status}
                                                        </span>
                                                    </td>

                                                    <td className="px-5 py-4 whitespace-nowrap text-zinc-400">
                                                        {formatDate(incident.startedAt)}
                                                    </td>

                                                    <td className="px-5 py-4 whitespace-nowrap text-zinc-400">
                                                        {formatDate(incident.resolvedAt)}
                                                    </td>

                                                    <td className="px-5 py-4 whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-1.5 text-zinc-300">
                                                            <Clock3 size={14} className="text-zinc-500" />
                                                            {formatDuration(incident.duration)}
                                                        </span>
                                                    </td>

                                                    <td className="px-5 py-4 text-right">
                                                        <button
                                                            onClick={() => void handleViewDetails(incident)}
                                                            className="rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-400"
                                                        >
                                                            View Details
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination */}
                            <div className="flex flex-col justify-between gap-3 border-t border-zinc-800 px-5 py-4 sm:flex-row sm:items-center">
                                <p className="text-xs text-zinc-500">
                                    Page {pagination?.currentPage ?? 1} of {pagination?.totalPages ?? 0}
                                </p>

                                <div className="flex gap-2">
                                    <button
                                        disabled={!pagination?.hasPreviousPage}
                                        onClick={() => setPage((current) => Math.max(1, current - 1))}
                                        className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        Previous
                                    </button>

                                    <button
                                        disabled={!pagination?.hasNextPage}
                                        onClick={() => setPage((current) => current + 1)}
                                        className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : null}
                </div>
            </div>

            {/* Incident details modal */}
            {selectedIncident && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedIncident(null)}
                >
                    <div
                        className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#111113] shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-zinc-800 p-5">
                            <div>
                                <h2 className="text-lg font-semibold">
                                    Incident Details
                                </h2>
                                <p className="mt-1 text-xs text-zinc-500">
                                    Incident ID: {selectedIncident._id}
                                </p>
                            </div>

                            <button
                                onClick={() => setSelectedIncident(null)}
                                className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                                aria-label="Close incident details"
                            >
                                <X size={19} />
                            </button>
                        </div>

                        <div className="space-y-5 p-5">
                            {detailLoading ? (
                                <div className="flex items-center justify-center gap-3 py-10 text-sm text-zinc-400">
                                    <RefreshCw size={18} className="animate-spin" />
                                    Loading details...
                                </div>
                            ) : (
                                <>
                                    {detailError && (
                                        <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
                                            {detailError}
                                        </p>
                                    )}

                                    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                                        <p className="text-xs text-zinc-500">
                                            Affected Monitor
                                        </p>

                                        <p className="mt-2 font-semibold">
                                            {getMonitor(selectedIncident)?.name ?? "Unknown monitor"}
                                        </p>

                                        {getMonitor(selectedIncident)?.url && (
                                            <a
                                                href={getMonitor(selectedIncident)!.url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-2 inline-flex items-center gap-1 break-all text-xs text-blue-400 hover:text-blue-300"
                                            >
                                                {getMonitor(selectedIncident)!.url}
                                                <ExternalLink size={12} />
                                            </a>
                                        )}
                                    </div>

                                    <div>
                                        <p className="mb-2 text-xs text-zinc-500">
                                            Incident Status
                                        </p>

                                        <span className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle(selectedIncident.status)}`}>
                                            {selectedIncident.status}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div className="rounded-xl border border-zinc-800 p-4">
                                            <p className="text-xs text-zinc-500">
                                                Started At
                                            </p>
                                            <p className="mt-2 text-sm font-medium">
                                                {formatDate(selectedIncident.startedAt)}
                                            </p>
                                        </div>

                                        <div className="rounded-xl border border-zinc-800 p-4">
                                            <p className="text-xs text-zinc-500">
                                                Resolved At
                                            </p>
                                            <p className="mt-2 text-sm font-medium">
                                                {formatDate(selectedIncident.resolvedAt)}
                                            </p>
                                        </div>

                                        <div className="rounded-xl border border-zinc-800 p-4 sm:col-span-2">
                                            <p className="text-xs text-zinc-500">
                                                Total Downtime
                                            </p>
                                            <p className="mt-2 text-xl font-bold">
                                                {formatDuration(selectedIncident.duration)}
                                            </p>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
