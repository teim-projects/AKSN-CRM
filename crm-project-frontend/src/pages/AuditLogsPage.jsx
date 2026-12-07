import React, { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import Base from "../components/Base";
import TableView from "../components/TableView";
import {
  MdFilterList,
  MdZoomIn,
  MdDownload,
  MdRefresh,
  MdSecurity,
  MdDeleteOutline,
  MdStorage,
  MdWarning,
  MdContentCopy,
  MdCheck,
  MdPlayArrow,
  MdPause,
  MdDevices,
  MdPublic,
  MdClose
} from "react-icons/md";
import Swal from "sweetalert2";
import { useUserRole } from "../hooks/useAuth";
import AdvancedTableFilter from "../components/AdvancedTableFilter";
import { exportToExcel, formatExcelDate } from "../utils/excelExport";

export default function AuditLogsPage() {
  const BASE_API = import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";
  const API_URL = `${BASE_API}/api/audit-logs/`;

  const { hasPermission } = useUserRole(BASE_API);

  // Data states
  const [rows, setRows] = useState([]);
  const [allRows, setAllRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  // Filter states
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filteredData, setFilteredData] = useState([]);
  const [activeTab, setActiveTab] = useState("ALL"); // ALL, DELETES, DIRECT_DB, THREATS, AUTH
  const [searchQuery, setSearchQuery] = useState("");

  // Live Stream state
  const [isLiveStreaming, setIsLiveStreaming] = useState(true);
  const [livePulse, setLivePulse] = useState(false);
  const eventSourceRef = useRef(null);
  const latestLogIdRef = useRef(0);

  // Telemetry stats
  const [stats, setStats] = useState({
    total_logs: 0,
    today_count: 0,
    deletions_count: 0,
    direct_db_count: 0,
    security_threats_count: 0,
    auth_failures_count: 0,
  });

  // Modal inspection state
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [activeModalTab, setActiveModalTab] = useState("DIFF"); // DIFF, OVERVIEW, CLIENT, JSON

  const token = useMemo(() => (
    localStorage.getItem("access") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    ""
  ), []);

  // Fetch Telemetry KPI Stats
  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_API}/api/audit-logs/stats/`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.debug("Failed to fetch audit stats:", e);
    }
  }, [BASE_API, token]);

  // Fetch Audit Logs from backend
  const fetchLogs = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: 1000,
        offset: 0,
      });

      const res = await fetch(`${API_URL}?${params.toString()}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });

      if (!res.ok) {
        throw new Error(`Failed to load audit logs (status: ${res.status})`);
      }

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Server returned HTML instead of JSON. Ensure /api/audit-logs/ is routed to the backend API (check Nginx proxy config).");
      }

      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      setAllRows(results);
      setTotalCount(data.count ?? results.length);

      if (results.length > 0) {
        const maxId = Math.max(...results.map(r => r.id));
        if (maxId > latestLogIdRef.current) {
          latestLogIdRef.current = maxId;
        }
      }
    } catch (err) {
      console.error("Audit log fetch error:", err);
      setError(err.message || "Failed to load audit logs");
    } finally {
      if (!isBackground) setLoading(false);
    }
  }, [API_URL, token]);

  // Initial load
  useEffect(() => {
    fetchLogs();
    fetchStats();
  }, [fetchLogs, fetchStats]);

  // Real-time Server-Sent Events (SSE) Live Feed
  useEffect(() => {
    if (!isLiveStreaming || !token) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      return;
    }

    const streamUrl = `${BASE_API}/api/audit-logs/stream/?last_id=${latestLogIdRef.current}&token=${encodeURIComponent(token)}`;
    const es = new EventSource(streamUrl);
    eventSourceRef.current = es;

    es.onopen = () => {
      setLivePulse(true);
    };

    es.onerror = () => {
      // Prevent browser infinite rapid retries if endpoint returns non-SSE (e.g. text/html 404/SPA fallback)
      if (es.readyState === EventSource.CLOSED) {
        setLivePulse(false);
      }
    };

    es.onmessage = (event) => {
      try {
        const newLog = JSON.parse(event.data);
        if (newLog && newLog.id) {
          setLivePulse((prev) => !prev);

          setAllRows((prev) => {
            if (prev.some((item) => item.id === newLog.id)) return prev;
            return [newLog, ...prev];
          });

          setTotalCount((prev) => prev + 1);
          latestLogIdRef.current = Math.max(latestLogIdRef.current, newLog.id);
          fetchStats();

          // High priority alert for critical threats or direct DB deletions
          if (newLog.threat_level === "CRITICAL" || newLog.action === "DIRECT_DB_DELETE") {
            Swal.fire({
              toast: true,
              position: "top-end",
              icon: "warning",
              title: newLog.action === "DIRECT_DB_DELETE" ? "Direct DB Deletion Detected!" : "Critical Threat Blocked!",
              text: newLog.summary,
              showConfirmButton: false,
              timer: 5000,
              timerProgressBar: true,
            });
          }
        }
      } catch (err) {
        // Ping / heartbeat
      }
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
    };
  }, [BASE_API, isLiveStreaming, token, fetchStats]);

  // Filter and Search Pipeline
  useEffect(() => {
    let sourceData = filteredData && filteredData.length > 0 ? filteredData : allRows;

    // Apply Tab Filter
    if (activeTab === "DELETES") {
      sourceData = sourceData.filter(r => r.action === "DELETE" || r.action === "DIRECT_DB_DELETE");
    } else if (activeTab === "DIRECT_DB") {
      sourceData = sourceData.filter(r => r.source === "DATABASE_DIRECT" || r.action.startsWith("DIRECT_DB"));
    } else if (activeTab === "THREATS") {
      sourceData = sourceData.filter(r => r.action === "SECURITY_ALERT" || r.threat_level === "CRITICAL" || r.threat_level === "HIGH");
    } else if (activeTab === "AUTH") {
      sourceData = sourceData.filter(r => r.action === "AUTH_FAILURE" || r.action === "AUTH_SUCCESS");
    }

    // Apply Keyword Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      sourceData = sourceData.filter(r =>
        (r.user_email && r.user_email.toLowerCase().includes(q)) ||
        (r.summary && r.summary.toLowerCase().includes(q)) ||
        (r.model_name && r.model_name.toLowerCase().includes(q)) ||
        (r.ip_address && r.ip_address.toLowerCase().includes(q)) ||
        (r.object_repr && r.object_repr.toLowerCase().includes(q)) ||
        (r.location_city && r.location_city.toLowerCase().includes(q)) ||
        (r.location_country && r.location_country.toLowerCase().includes(q)) ||
        (r.action && r.action.toLowerCase().includes(q))
      );
    }

    setRows(sourceData);
    setTotalPages(Math.max(1, Math.ceil(sourceData.length / itemsPerPage)));
  }, [allRows, filteredData, activeTab, searchQuery, itemsPerPage]);

  // Paginated Rows for TableView
  const currentPageData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return rows.slice(startIndex, startIndex + itemsPerPage);
  }, [rows, currentPage, itemsPerPage]);

  const handleCopy = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Export to Excel
  const handleExportExcel = () => {
    const dataToExport = rows.length > 0 ? rows : allRows;
    const formatted = dataToExport.map((r, idx) => ({
      "Sr No": idx + 1,
      "Timestamp": r.timestamp_formatted || r.timestamp,
      "Action / Event": r.action,
      "Source": r.source,
      "Threat Level": r.threat_level,
      "Module / Model": r.model_name || "System",
      "Object ID": r.object_id || "-",
      "Record Description": r.object_repr || "-",
      "Summary": r.summary || "-",
      "Actor (User)": r.user_email || "Direct DB / Anonymous",
      "Role": r.user_role || "-",
      "Client IP": r.ip_address || "127.0.0.1",
      "City": r.location_city || "-",
      "Country": r.location_country || "-",
      "ISP": r.isp || "-",
      "Device Type": r.device_type || "-",
      "Operating System": r.os || "-",
      "Browser / Tool": r.browser || "-",
      "Request Method": r.request_method || "-",
      "Request Path": r.request_path || "-",
    }));

    exportToExcel({
      data: formatted,
      fileName: `Security_Audit_Logs_${new Date().toISOString().split("T")[0]}`,
      sheetName: "Audit Logs",
    });
  };

  // Action badge renderer
  const renderActionBadge = (action) => {
    switch (action) {
      case "DIRECT_DB_DELETE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse"></span>
            Direct DB Delete
          </span>
        );
      case "DIRECT_DB_UPDATE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
            Direct DB Edit
          </span>
        );
      case "DELETE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
            Deleted
          </span>
        );
      case "UPDATE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            Updated
          </span>
        );
      case "CREATE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Created
          </span>
        );
      case "SECURITY_ALERT":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse"></span>
            Threat Blocked
          </span>
        );
      case "AUTH_FAILURE":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-yellow-50 text-yellow-800 border border-yellow-200">
            Auth Failed
          </span>
        );
      case "AUTH_SUCCESS":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
            Login Success
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
            {action}
          </span>
        );
    }
  };

  // Threat badge renderer
  const renderThreatBadge = (level) => {
    switch (level) {
      case "CRITICAL":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 uppercase">
            Critical
          </span>
        );
      case "HIGH":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300 uppercase">
            High
          </span>
        );
      case "MEDIUM":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-300 uppercase">
            Medium
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200 uppercase">
            Info
          </span>
        );
    }
  };

  // TableView Column Definitions
  const columns = useMemo(() => [
    {
      key: "sr_no",
      label: "Sr.No.",
      render: (_, idx) => (
        <span className="text-slate-500 font-medium">
          {idx + 1 + (currentPage - 1) * itemsPerPage}
        </span>
      ),
      className: "w-12 text-center"
    },
    {
      key: "timestamp",
      label: "Timestamp",
      render: (r) => (
        <div className="flex flex-col text-left">
          <span className="font-mono text-xs text-slate-800 font-medium">
            {r.timestamp_formatted || (r.timestamp ? r.timestamp.substring(0, 19).replace("T", " ") : "-")}
          </span>
          <span className="text-[10px] text-slate-400">
            Source: <strong className="font-medium text-slate-600">{r.source === "DATABASE_DIRECT" ? "Direct DB" : "Web / API"}</strong>
          </span>
        </div>
      ),
      className: "min-w-[130px]"
    },
    {
      key: "action",
      label: "Event Type",
      render: (r) => renderActionBadge(r.action),
      className: "text-center whitespace-nowrap min-w-[120px]"
    },
    {
      key: "model_name",
      label: "Target Module",
      render: (r) => (
        <div className="flex flex-col text-left">
          <span className="font-semibold text-blue-700 text-xs">
            {r.model_name || "System"}
          </span>
          {r.object_id && (
            <span className="text-[10px] text-slate-500 font-mono">
              ID: {r.object_id}
            </span>
          )}
        </div>
      ),
      className: "min-w-[110px]"
    },
    {
      key: "summary",
      label: "Event Summary",
      render: (r) => (
        <div className="text-left max-w-xs truncate" title={r.summary}>
          <span className="text-xs text-slate-700 block truncate">{r.summary || "-"}</span>
          {r.request_path && (
            <span className="text-[10px] font-mono text-slate-400 block truncate">
              {r.request_method} {r.request_path}
            </span>
          )}
        </div>
      ),
      className: "max-w-[220px]"
    },
    {
      key: "user_email",
      label: "Actor / Identity",
      render: (r) => (
        <div className="flex flex-col text-left">
          <span className="text-xs font-medium text-slate-800">
            {r.user_email || (r.source === "DATABASE_DIRECT" ? "Direct DB Client" : "Anonymous")}
          </span>
          <span className="text-[10px] text-slate-500">
            {r.user_role || (r.source === "DATABASE_DIRECT" ? "MySQL User" : "Guest")}
          </span>
        </div>
      ),
      className: "min-w-[140px]"
    },
    {
      key: "ip_address",
      label: "Client IP & Location",
      render: (r) => (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs text-slate-700 font-semibold">{r.ip_address || "127.0.0.1"}</span>
            {r.ip_address && (
              <button
                onClick={() => handleCopy(r.ip_address, `ip_${r.id}`)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Copy IP Address"
              >
                {copiedKey === `ip_${r.id}` ? (
                  <MdCheck className="text-emerald-600 text-xs" />
                ) : (
                  <MdContentCopy className="text-xs" />
                )}
              </button>
            )}
          </div>
          <span className="text-[10px] text-slate-500 flex items-center gap-1">
            <MdPublic className="text-slate-400 text-xs" />
            {r.location_city && r.location_city !== "Unknown"
              ? `${r.location_city}, ${r.location_country || ""}`
              : r.location_country || "Local Network"}
          </span>
        </div>
      ),
      className: "min-w-[130px]"
    },
    {
      key: "browser",
      label: "Device & System",
      render: (r) => (
        <div className="flex flex-col text-left">
          <span className="text-xs font-medium text-slate-700 flex items-center gap-1">
            <MdDevices className="text-slate-400 text-xs" />
            {r.browser || (r.source === "DATABASE_DIRECT" ? "Direct SQL Client" : "Unknown Client")}
          </span>
          <span className="text-[10px] text-slate-500">{r.os || "Server OS"}</span>
        </div>
      ),
      className: "min-w-[120px]"
    },
    {
      key: "threat_level",
      label: "Threat Level",
      render: (r) => renderThreatBadge(r.threat_level),
      className: "text-center whitespace-nowrap min-w-[90px]"
    }
  ], [currentPage, itemsPerPage, copiedKey]);

  // Actions column renderer (matching Lead.jsx)
  const actionsRenderer = useCallback((row) => (
    <div className="flex items-center justify-center gap-1 whitespace-nowrap">
      <button
        onClick={() => {
          setSelectedRecord(row);
          setActiveModalTab("DIFF");
          setInspectModalOpen(true);
        }}
        className="p-1 bg-slate-100 hover:bg-purple-100 text-slate-600 hover:text-purple-700 rounded transition-all duration-150 text-sm shadow-xs cursor-pointer"
        title="Inspect Record Details"
      >
        <MdZoomIn />
      </button>
    </div>
  ), []);

  return (
    <Base title="">
      <div className="w-full space-y-4 font-sans antialiased text-slate-800 pt-1 sm:pt-2 px-1">

        {/* HEADER BLOCK WITH BLUE VERTICAL ACCENT LINE (MATCHING LEAD PAGE) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 pt-1">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-10 bg-blue-600 rounded-full block"></span>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                  Audit & Security Logs
                </h1>
                {isLiveStreaming ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className={`w-2 h-2 rounded-full bg-emerald-500 transition-all duration-300 ${livePulse ? "scale-125 opacity-100" : "scale-100 opacity-70"}`}></span>
                    Live Stream Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                    Paused
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {loading ? "Synchronizing audit events..." : `Total ${totalCount} security & operational records tracked`}
              </p>
            </div>
          </div>

          {/* ACTION BUTTONS (MATCHING LEAD PAGE) */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Live Toggle */}
            <button
              onClick={() => setIsLiveStreaming(!isLiveStreaming)}
              className={`px-3 py-1.5 border text-xs font-semibold rounded-lg transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer ${
                isLiveStreaming
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
              title={isLiveStreaming ? "Pause Live Stream" : "Resume Live Stream"}
            >
              {isLiveStreaming ? <MdPause className="text-emerald-700 text-sm" /> : <MdPlayArrow className="text-slate-600 text-sm" />}
              {isLiveStreaming ? "Stream Active" : "Resume Stream"}
            </button>

            {/* Filter */}
            <button
              onClick={() => setIsFilterOpen(true)}
              className="px-3 sm:px-4 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <MdFilterList className="text-slate-400" />
              Filter
            </button>

            {/* Export */}
            <button
              onClick={handleExportExcel}
              className="px-2.5 sm:px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Export Audit Logs to Excel"
            >
              <MdDownload className="text-emerald-600 text-sm" />
              Export
            </button>

            {/* Refresh */}
            <button
              onClick={() => {
                fetchLogs();
                fetchStats();
              }}
              disabled={loading}
              className="px-2.5 sm:px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 hover:text-blue-600 hover:border-blue-200 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              title="Refresh Records"
            >
              <MdRefresh className={`text-blue-600 text-sm ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* TELEMETRY KPI SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Total System Events</p>
              <h3 className="text-xl font-bold text-slate-900 mt-1">{stats.total_logs.toLocaleString()}</h3>
              <p className="text-[11px] text-emerald-600 font-medium mt-0.5">+{stats.today_count} recorded today</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <MdSecurity className="text-xl" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Deletions (App & DB)</p>
              <h3 className="text-xl font-bold text-rose-600 mt-1">{stats.deletions_count.toLocaleString()}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Preserved in snapshot</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
              <MdDeleteOutline className="text-xl" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Direct DB Operations</p>
              <h3 className="text-xl font-bold text-amber-600 mt-1">{stats.direct_db_count.toLocaleString()}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Bypassed Web App</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
              <MdStorage className="text-xl" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Threats Blocked</p>
              <h3 className="text-xl font-bold text-purple-600 mt-1">{stats.security_threats_count.toLocaleString()}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">SQLi & Malicious Scans</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
              <MdWarning className="text-xl" />
            </div>
          </div>
        </div>

        {/* TABS & SEARCH BAR CONTAINER */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Quick Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "ALL", label: "All Logs" },
              { key: "DELETES", label: "Deletions Only" },
              { key: "DIRECT_DB", label: "Direct DB Only" },
              { key: "THREATS", label: "Threats Blocked" },
              { key: "AUTH", label: "Auth Failures / Logins" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => {
                  setActiveTab(tab.key);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Quick Search */}
          <div className="relative w-full md:w-72">
            <input
              type="text"
              placeholder="Search user, summary, IP, module..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* REUSED TABLEVIEW COMPONENT (EXACT SAME AS LEAD / CUSTOMER PAGE) */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <TableView
            columns={columns}
            rows={currentPageData}
            loading={loading}
            error={error}
            page={currentPage}
            totalPages={totalPages}
            onPageChange={(p) => setCurrentPage(p)}
            pageSize={itemsPerPage}
            actions={actionsRenderer}
            emptyMessage="No audit records match the active criteria filters"
          />
        </div>
      </div>

      {/* FILTER DRAWER (EXACT SAME PORTAL PATTERN AS LEAD PAGE) */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {isFilterOpen && (
              <div
                className="fixed inset-0 w-screen h-screen bg-black/40 z-[9999]"
                onClick={() => setIsFilterOpen(false)}
              />
            )}

            <div
              className={`fixed top-0 right-0 h-screen w-full max-w-[380px] sm:w-[380px] bg-white shadow-2xl z-[10000] flex flex-col transition-transform duration-300 ease-in-out ${
                isFilterOpen ? "translate-x-0" : "translate-x-full"
              }`}
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-200 flex-shrink-0">
                <h3 className="text-lg font-bold text-slate-900">Filter Audit Logs</h3>
                <button
                  onClick={() => setIsFilterOpen(false)}
                  className="text-slate-400 hover:text-slate-600 text-2xl font-bold p-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                <AdvancedTableFilter
                  data={allRows}
                  onFilter={setFilteredData}
                  setItemsPerPage={setItemsPerPage}
                  columns={columns}
                />
              </div>
            </div>
          </>,
          document.body
        )}

      {/* RECORD INSPECTION MODAL (CLEAN CRM DIALOG STYLE) */}
      {inspectModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">

            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <MdSecurity className="text-xl" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    Audit Event #{selectedRecord.id}
                    {renderActionBadge(selectedRecord.action)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Recorded on {selectedRecord.timestamp_formatted || selectedRecord.timestamp}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-100 bg-white">
              {[
                { key: "DIFF", label: "Field Diffs / Changes" },
                { key: "OVERVIEW", label: "Event Overview" },
                { key: "CLIENT", label: "Network & Device" },
                { key: "JSON", label: "Raw JSON" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveModalTab(tab.key)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                    activeModalTab === tab.key
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Modal Content */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
              {activeModalTab === "DIFF" && (
                <div className="space-y-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                      Event Summary
                    </span>
                    <p className="text-slate-800 text-sm">{selectedRecord.summary || "-"}</p>
                  </div>

                  {selectedRecord.changes?.diff ? (
                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                      <table className="w-full text-left">
                        <thead className="bg-slate-100 text-slate-600 text-[11px] uppercase font-semibold">
                          <tr>
                            <th className="py-2 px-3">Field Name</th>
                            <th className="py-2 px-3">Previous Value (Old)</th>
                            <th className="py-2 px-3">Updated Value (New)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {Object.entries(selectedRecord.changes.diff).map(([field, delta]) => (
                            <tr key={field} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 font-semibold text-blue-700">{field}</td>
                              <td className="py-2.5 px-3 text-rose-600 font-mono line-through bg-rose-50/30">
                                {delta.old !== null ? String(delta.old) : "<empty>"}
                              </td>
                              <td className="py-2.5 px-3 text-emerald-700 font-mono font-medium bg-emerald-50/30">
                                {delta.new !== null ? String(delta.new) : "<empty>"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : selectedRecord.changes?.deleted_record ? (
                    <div className="border border-rose-200 rounded-xl p-4 bg-rose-50/30">
                      <h4 className="font-bold text-rose-800 mb-2">Deleted Record Snapshot:</h4>
                      <pre className="font-mono text-xs bg-white p-3 rounded border border-rose-100 text-slate-800 overflow-x-auto">
                        {JSON.stringify(selectedRecord.changes.deleted_record, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 font-mono text-xs text-slate-700 overflow-x-auto">
                      <pre>{JSON.stringify(selectedRecord.changes, null, 2)}</pre>
                    </div>
                  )}
                </div>
              )}

              {activeModalTab === "OVERVIEW" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Actor & Role</span>
                    <p className="font-bold text-slate-900">{selectedRecord.user_email || "Direct Database Client"}</p>
                    <p className="text-slate-500 text-xs mt-0.5">Role: {selectedRecord.user_role || "Database Engine"}</p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Target Module & ID</span>
                    <p className="font-bold text-blue-700">{selectedRecord.model_name || "System"}</p>
                    <p className="text-slate-500 text-xs mt-0.5">Object ID: {selectedRecord.object_id || "-"}</p>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 sm:col-span-2">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">HTTP Request Context</span>
                    <p className="font-mono text-xs text-slate-800">
                      <strong className="text-blue-600">{selectedRecord.request_method || "DIRECT"}</strong> {selectedRecord.request_path || "Direct Database Connection"}
                    </p>
                  </div>
                </div>
              )}

              {activeModalTab === "CLIENT" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">IP Address</span>
                      <p className="font-mono font-bold text-slate-900">{selectedRecord.ip_address || "127.0.0.1"}</p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Geolocation</span>
                      <p className="font-medium text-slate-800">
                        {selectedRecord.location_city || "Unknown City"}, {selectedRecord.location_country || "Local Network"}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">ISP: {selectedRecord.isp || "Private ISP"}</p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Browser / Client Tool</span>
                      <p className="font-medium text-slate-800">{selectedRecord.browser || "Direct SQL Tool"}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Device: {selectedRecord.device_type || "Direct Access"}</p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Operating System</span>
                      <p className="font-medium text-slate-800">{selectedRecord.os || "Server OS"}</p>
                    </div>
                  </div>

                  {selectedRecord.user_agent && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">Raw User-Agent Header</span>
                      <p className="font-mono text-xs text-slate-600 break-all">{selectedRecord.user_agent}</p>
                    </div>
                  )}
                </div>
              )}

              {activeModalTab === "JSON" && (
                <div className="relative">
                  <button
                    onClick={() => handleCopy(JSON.stringify(selectedRecord, null, 2), "modal_all_json")}
                    className="absolute top-2 right-2 px-2.5 py-1 bg-white border border-slate-200 rounded text-xs font-medium text-slate-600 hover:text-blue-600 cursor-pointer shadow-xs flex items-center gap-1"
                  >
                    {copiedKey === "modal_all_json" ? <MdCheck className="text-emerald-600" /> : <MdContentCopy />}
                    Copy JSON
                  </button>
                  <pre className="p-4 bg-slate-900 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto max-h-80">
                    {JSON.stringify(selectedRecord, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex justify-end">
              <button
                onClick={() => setInspectModalOpen(false)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </Base>
  );
}
