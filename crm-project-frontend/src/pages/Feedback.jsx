import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import {
  MdOutlineRemoveRedEye,
  MdEdit,
  MdDelete,
  MdSearch,
  MdRefresh,
  MdClose,
  MdStar,
  MdCheckCircle,
  MdWarning,
  MdTrendingUp,
} from "react-icons/md";
import Base from "../components/Base";
import TableView from "../components/TableView";
import AddFeedbackForm from "../components/feedback/AddFeedbackForm";
import { useUserRole } from "../hooks/useAuth";

const OVERALL_BADGE_MAP = {
  5: "bg-emerald-100 text-emerald-800 border-emerald-200",
  4: "bg-blue-100 text-blue-800 border-blue-200",
  3: "bg-amber-100 text-amber-800 border-amber-200",
  2: "bg-orange-100 text-orange-800 border-orange-200",
  1: "bg-rose-100 text-rose-800 border-rose-200",
};

const INTENT_BADGE_MAP = {
  interested_upgrading: "bg-emerald-100 text-emerald-800",
  likely_renew: "bg-blue-100 text-blue-800",
  budget_timing_hold: "bg-amber-100 text-amber-800",
  at_risk: "bg-rose-100 text-rose-800 font-semibold",
};

const INTENT_SHORT_LABEL = {
  interested_upgrading: "Interested in Upgrading",
  likely_renew: "Likely to Renew",
  budget_timing_hold: "Budget / Timing Hold",
  at_risk: "At Risk / Hesitant",
};

export default function Feedback({ initialModalMode = null }) {
  const navigate = useNavigate();
  const { id: routeFeedbackId } = useParams();
  const BASE_API = import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";
  const API_URL = `${BASE_API.replace(/\/$/, "")}/api/ai-feedback/feedbacks/`;

  const { hasPermission } = useUserRole(BASE_API);
  const canCreate = hasPermission("feedback", "create");
  const canEdit = hasPermission("feedback", "edit");
  const canDelete = hasPermission("feedback", "delete");

  const token = useMemo(
    () =>
      localStorage.getItem("access") ||
      localStorage.getItem("access_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      "",
    []
  );

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [intentFilter, setIntentFilter] = useState("");
  const [issueFilter, setIssueFilter] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const itemsPerPage = 15;

  const [viewingFeedback, setViewingFeedback] = useState(null);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);
  const [editingFeedback, setEditingFeedback] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchFeedbacks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(itemsPerPage),
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (stageFilter) params.set("feedback_stage", stageFilter);
      if (intentFilter) params.set("renewal_or_upgrade_intent", intentFilter);
      if (issueFilter !== "") params.set("issue_resolved", issueFilter);

      const res = await fetch(`${API_URL}?${params.toString()}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`${res.status} ${res.statusText}${body ? " — " + body : ""}`);
      }

      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
      const count = typeof data.count === "number" ? data.count : results.length;

      setRows(results);
      setTotalCount(count);
      setTotalPages(Math.max(1, Math.ceil(count / itemsPerPage)));
    } catch (err) {
      setError(err.message || "Failed to load customer feedback records.");
      setRows([]);
      setTotalCount(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [API_URL, token, currentPage, itemsPerPage, debouncedSearch, stageFilter, intentFilter, issueFilter]);

  useEffect(() => {
    fetchFeedbacks();
  }, [fetchFeedbacks]);

  useEffect(() => {
    if (initialModalMode === "add") {
      setEditingFeedback(null);
      setShowFeedbackForm(true);
    } else if (initialModalMode === "edit" && routeFeedbackId) {
      fetch(`${API_URL}${routeFeedbackId}/`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.id) {
            setEditingFeedback(data);
            setShowFeedbackForm(true);
          }
        })
        .catch(() => {});
    }
  }, [initialModalMode, routeFeedbackId, API_URL, token]);

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "Delete feedback?",
      text: "This feedback entry will be permanently removed.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Yes, delete it!",
    });
    if (!result.isConfirmed) return;

    try {
      const res = await fetch(`${API_URL}${id}/`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) throw new Error("Failed to delete feedback.");
      Swal.fire("Deleted!", "Feedback record has been deleted.", "success");
      fetchFeedbacks();
    } catch (err) {
      Swal.fire("Error", err.message || "Could not delete feedback.", "error");
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const summaryStats = useMemo(() => {
    if (!rows.length) {
      return { avgOverall: "—", pendingIssues: 0, upgradeSignals: 0 };
    }
    const avg = (
      rows.reduce((sum, r) => sum + Number(r.overall_rating || 0), 0) / rows.length
    ).toFixed(1);
    const pendingIssues = rows.filter((r) => r.issue_resolved === false).length;
    const upgradeSignals = rows.filter(
      (r) => r.renewal_or_upgrade_intent === "interested_upgrading"
    ).length;
    return { avgOverall: `${avg} / 5`, pendingIssues, upgradeSignals };
  }, [rows]);

  const columns = [
    {
      key: "sr",
      label: "Sr.No",
      render: (_r, idx) => (
        <span className="text-slate-600 font-medium text-xs whitespace-nowrap">
          {(currentPage - 1) * itemsPerPage + (idx + 1)}
        </span>
      ),
      className: "w-14 whitespace-nowrap",
    },
    {
      key: "customer_id",
      label: "Customer",
      render: (r) => {
        const cust = r.customer_details;
        const name = cust?.name || `Customer #${r.customer_id}`;
        return (
          <span
            className="text-slate-900 font-semibold text-xs block max-w-[160px] truncate mx-auto cursor-default"
            title={cust?.customer_code ? `${cust.customer_code} — ${name}` : name}
          >
            {name}
          </span>
        );
      },
      className: "min-w-[130px] max-w-[170px]",
    },
    {
      key: "contact_name",
      label: "Contact Person",
      render: (r) => {
        const person = r.contact_name || r.customer_details?.contact_person || "-";
        return (
          <span
            className="text-slate-700 text-xs block max-w-[130px] truncate mx-auto cursor-default"
            title={person}
          >
            {person}
          </span>
        );
      },
      className: "min-w-[115px] max-w-[145px]",
    },
    {
      key: "feedback_stage",
      label: "Stage",
      render: (r) => {
        const label = r.feedback_stage_display || r.feedback_stage || "-";
        return (
          <span
            className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap inline-block max-w-[150px] truncate"
            title={label}
          >
            {label}
          </span>
        );
      },
      className: "whitespace-nowrap",
    },
    {
      key: "product_id",
      label: "Product",
      render: (r) => {
        const prodName = r.product_details?.name || "General Account";
        return (
          <span
            className="text-slate-800 font-medium text-xs block max-w-[140px] truncate mx-auto cursor-default"
            title={prodName}
          >
            {prodName}
          </span>
        );
      },
      className: "min-w-[115px] max-w-[150px]",
    },
    {
      key: "overall_rating",
      label: "Rating",
      render: (r) => (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
            OVERALL_BADGE_MAP[r.overall_rating] || "bg-slate-100 text-slate-700 border-slate-200"
          }`}
          title={r.overall_rating_display || `${r.overall_rating} / 5`}
        >
          <MdStar className="text-xs" />
          {r.overall_rating}/5
        </span>
      ),
      className: "whitespace-nowrap",
    },
    {
      key: "issue_resolved",
      label: "Issue Status",
      render: (r) =>
        r.issue_resolved ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            <MdCheckCircle className="text-xs" />
            Resolved
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
            <MdWarning className="text-xs" />
            Pending
          </span>
        ),
      className: "whitespace-nowrap",
    },
    {
      key: "renewal_or_upgrade_intent",
      label: "Renewal Intent",
      render: (r) => {
        const label = INTENT_SHORT_LABEL[r.renewal_or_upgrade_intent] || r.renewal_or_upgrade_intent_display || "-";
        return (
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap inline-block ${
              INTENT_BADGE_MAP[r.renewal_or_upgrade_intent] || "bg-slate-100 text-slate-700"
            }`}
            title={r.renewal_or_upgrade_intent_display || label}
          >
            {label}
          </span>
        );
      },
      className: "whitespace-nowrap",
    },
    {
      key: "created_at",
      label: "Date",
      render: (r) => (
        <span className="text-slate-600 text-xs whitespace-nowrap block" title={r.created_by_details?.full_name || ""}>
          {formatDate(r.created_at)}
        </span>
      ),
      className: "whitespace-nowrap",
    },
  ];

  const actionsRenderer = (row) => (
    <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
      <button
        onClick={() => setViewingFeedback(row)}
        className="p-1 bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
        title="View Details"
      >
        <MdOutlineRemoveRedEye />
      </button>
      {canEdit && (
        <button
          onClick={() => {
            setEditingFeedback(row);
            setShowFeedbackForm(true);
          }}
          className="p-1 bg-amber-50 hover:bg-amber-100 text-amber-600 hover:text-amber-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
          title="Edit Feedback"
        >
          <MdEdit />
        </button>
      )}
      {canDelete && (
        <button
          onClick={() => handleDelete(row.id)}
          className="p-1 bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 rounded transition-all duration-150 text-sm shadow-sm cursor-pointer"
          title="Delete Feedback"
        >
          <MdDelete />
        </button>
      )}
    </div>
  );

  return (
    <Base title="">
      <div className="w-full space-y-4 font-sans antialiased text-slate-800 pt-1 sm:pt-2 px-1">
        {/* TOP HEADER WITH BLUE ACCENT & ADD FEEDBACK BUTTON */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1 pt-1">
          <div className="flex items-center gap-3">
            <span className="w-1.5 h-10 bg-blue-600 rounded-full block"></span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                Customer Feedback
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {loading
                  ? "Loading customer feedback records..."
                  : `Total ${totalCount} feedback entries recorded across accounts`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button
              onClick={fetchFeedbacks}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Refresh"
            >
              <MdRefresh className="text-slate-500 text-sm" />
              Refresh
            </button>

            {canCreate && (
              <button
                onClick={() => {
                  setEditingFeedback(null);
                  setShowFeedbackForm(true);
                }}
                className="px-3.5 sm:px-4 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-xs shadow-blue-500/15 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                </svg>
                Add Feedback
              </button>
            )}
          </div>
        </div>

        {/* SUMMARY METRIC CARDS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Feedbacks</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{totalCount}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <MdOutlineRemoveRedEye className="text-lg" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Avg Overall Rating</p>
              <p className="text-xl font-bold text-slate-900 mt-1">{summaryStats.avgOverall}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MdStar className="text-lg" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pending Issues (Page)</p>
              <p className="text-xl font-bold text-rose-600 mt-1">{summaryStats.pendingIssues}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <MdWarning className="text-lg" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Upgrade Signals (Page)</p>
              <p className="text-xl font-bold text-indigo-600 mt-1">{summaryStats.upgradeSignals}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <MdTrendingUp className="text-lg" />
            </div>
          </div>
        </div>

        {/* SEARCH & FILTER BAR */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-xs flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <MdSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, contact, product, contract, comments..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">All Stages</option>
            <option value="post_setup">Post-Setup / Onboarding</option>
            <option value="after_support">After Support / Training / Visit</option>
            <option value="renewal_check_in">During AMC / TSS Renewal Check-In</option>
            <option value="routine_check_in">Routine Account Check-In</option>
          </select>

          <select
            value={intentFilter}
            onChange={(e) => {
              setIntentFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">All Renewal Intents</option>
            <option value="interested_upgrading">Interested in Upgrading</option>
            <option value="likely_renew">Likely to Renew</option>
            <option value="budget_timing_hold">Budget / Timing Hold</option>
            <option value="at_risk">At Risk / Hesitant</option>
          </select>

          <select
            value={issueFilter}
            onChange={(e) => {
              setIssueFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">All Issue Status</option>
            <option value="true">Resolved</option>
            <option value="false">Pending Attention</option>
          </select>

          {(searchQuery || stageFilter || intentFilter || issueFilter) && (
            <button
              onClick={() => {
                setSearchQuery("");
                setStageFilter("");
                setIntentFilter("");
                setIssueFilter("");
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-medium cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* FEEDBACK TABLE */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
          <TableView
            columns={columns}
            rows={rows}
            loading={loading}
            error={error}
            page={currentPage}
            totalPages={totalPages}
            onPageChange={(p) => {
              if (p < 1 || p > totalPages) return;
              setCurrentPage(p);
            }}
            pageSize={itemsPerPage}
            actions={actionsRenderer}
            emptyMessage="No customer feedback records found."
          />
        </div>
      </div>

      {/* VIEW DETAILS MODAL */}
      {viewingFeedback && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Feedback #{viewingFeedback.id} — {viewingFeedback.customer_details?.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Submitted on {formatDate(viewingFeedback.created_at)} by{" "}
                  {viewingFeedback.created_by_details?.full_name || "System"}
                </p>
              </div>
              <button
                onClick={() => setViewingFeedback(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <MdClose className="text-lg" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-2">
                  Part A — Context & Contact
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200/70">
                  <div>
                    <span className="text-slate-500 block">Customer</span>
                    <span className="font-semibold text-slate-900">
                      {viewingFeedback.customer_details?.customer_code
                        ? `${viewingFeedback.customer_details.customer_code} — `
                        : ""}
                      {viewingFeedback.customer_details?.name || `#${viewingFeedback.customer_id}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Feedback Stage</span>
                    <span className="font-semibold text-slate-900">
                      {viewingFeedback.feedback_stage_display || viewingFeedback.feedback_stage}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Product</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.product_details?.name || "General / Whole Account"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">AMC Contract</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.amc_contract_details?.contract_id || "Not tied to an AMC contract"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Contact Person</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.contact_name || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Designation</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.designation_display || "—"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-2">
                  Part B — Experience Ratings
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200/70">
                  <div>
                    <span className="text-slate-500 block">Overall Satisfaction</span>
                    <span className="font-semibold text-slate-900">
                      {viewingFeedback.overall_rating_display || `${viewingFeedback.overall_rating} / 5`}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Support / Onboarding / Visit Rating</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.support_rating_display || "Not applicable"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Product Fit Rating</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.product_fit_rating_display || "Not applicable"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Issue Resolved</span>
                    <span
                      className={`font-semibold ${
                        viewingFeedback.issue_resolved ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {viewingFeedback.issue_resolved
                        ? "Yes — No pending issue"
                        : "No — Issue still pending / needs attention"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-2">
                  Part C — Future Need & Renewal Signal
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200/70">
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">Renewal / Expansion Intent</span>
                    <span className="font-semibold text-slate-900">
                      {viewingFeedback.renewal_or_upgrade_intent_display}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Primary Need Area</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.primary_need_area_display || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Budget Sentiment</span>
                    <span className="font-medium text-slate-800">
                      {viewingFeedback.budget_sentiment_display || "—"}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block mb-1">Comments / Customer Notes</span>
                    <p className="text-slate-800 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200">
                      {viewingFeedback.comments || "No additional comments recorded."}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-slate-50/70">
              {canEdit && (
                <button
                  onClick={() => {
                    const targetRow = viewingFeedback;
                    setViewingFeedback(null);
                    setEditingFeedback(targetRow);
                    setShowFeedbackForm(true);
                  }}
                  className="px-4 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-lg cursor-pointer"
                >
                  Edit Feedback
                </button>
              )}
              <button
                onClick={() => setViewingFeedback(null)}
                className="px-4 py-1.5 text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT FEEDBACK POPUP MODAL */}
      <AddFeedbackForm
        open={showFeedbackForm}
        feedback={editingFeedback}
        onClose={() => {
          setShowFeedbackForm(false);
          setEditingFeedback(null);
          if (initialModalMode) navigate("/feedback");
        }}
        onSuccess={() => {
          fetchFeedbacks();
          if (initialModalMode) navigate("/feedback");
        }}
      />
    </Base>
  );
}
