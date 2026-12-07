
import React, { useEffect, useState } from "react";

const TABS = [
  {
    id: "lead-conversion",
    label: "Lead Conversion",
    endpoint: "lead-conversion/",
  },
  {
    id: "clv",
    label: "Customer Lifetime Value",
    endpoint: "customer-lifetime-value/",
  },
  {
    id: "churn",
    label: "Churn Risk",
    endpoint: "churn-risk/",
  },
  {
    id: "quote-conversion",
    label: "Quote Conversion",
    endpoint: "quote-conversion/",
  },
];

const money = (v) =>
  v == null
    ? "—"
    : `₹${Number(v).toLocaleString("en-IN", {
        maximumFractionDigits: 2,
      })}`;

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold text-slate-900">
        {value ?? "—"}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function PriorityBadge({ priority }) {
  const level = (priority || "low").toLowerCase();

  const styles = {
    high: "bg-red-100 text-red-700",
    medium: "bg-amber-100 text-amber-700",
    low: "bg-emerald-100 text-emerald-700",
  };

  return (
    <span
      className={`rounded-full px-2 py-1 text-xs font-bold ${
        styles[level] || styles.low
      }`}
    >
      {level.toUpperCase()}
    </span>
  );
}

export default function AiAnalyticsPage() {
  const [tab, setTab] = useState("lead-conversion");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const active = TABS.find((x) => x.id === tab) || TABS[0];

  useEffect(() => {
    let alive = true;

    const token =
      localStorage.getItem("access") ||
      localStorage.getItem("access_token") ||
      localStorage.getItem("token") ||
      "";

    const baseApi =
      import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";

    const loadAnalytics = async () => {
      setLoading(true);
      setError("");
      setData(null);

      try {
        const res = await fetch(
          `${baseApi}/api/ai-analytics/${active.endpoint}`,
          {
            headers: token
              ? { Authorization: `Bearer ${token}` }
              : {},
          }
        );

        const body = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(
            body.detail || body.error || `Request failed (${res.status})`
          );
        }

        if (!alive) return;

        setData(body);
      } catch (e) {
        if (alive) {
          setError(e.message || "Unable to load analytics.");
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      alive = false;
    };
  }, [tab, active.endpoint]);

  return (
    <div className="min-h-full bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">
        <div>
          <div className="flex items-center gap-2 text-blue-700">
            <span className="text-xl">✦</span>
            <span className="text-xs font-bold uppercase tracking-widest">
              Customer Intelligence
            </span>
          </div>

          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            AI Analytics
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            CRM insights based on the records and fields currently available.
          </p>
        </div>

        {/* Analytics tabs */}
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          {TABS.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === item.id
                  ? "bg-blue-600 text-white shadow"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-500">
            Loading analytics…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            {error}
          </div>
        ) : data ? (
          <>
            {/* 1. Lead Conversion */}
            {tab === "lead-conversion" && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label="Total leads" value={data.total_leads} />
                  <Stat label="Converted" value={data.converted} />
                  <Stat label="Open" value={data.open} />
                  <Stat
                    label="Conversion rate"
                    value={`${data.conversion_rate ?? 0}%`}
                    hint="Based on recorded close-win outcomes"
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    ["Conversion by lead source", data.by_source],
                    ["Conversion by industry", data.by_industry],
                  ].map(([title, rows]) => (
                    <section
                      key={title}
                      className="rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <h2 className="mb-3 font-bold text-slate-800">
                        {title}
                      </h2>

                      {!Array.isArray(rows) || !rows.length ? (
                        <p className="text-sm text-slate-500">
                          No records available.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {rows.map((r, index) => {
                            const rate = Number(r.conversion_rate) || 0;

                            return (
                              <div key={`${r.name}-${index}`}>
                                <div className="mb-1 flex justify-between gap-3 text-sm">
                                  <span className="font-medium text-slate-700">
                                    {r.name || "Not specified"}
                                  </span>
                                  <span className="text-slate-500">
                                    {r.converted ?? 0}/{r.total ?? 0} · {rate}%
                                  </span>
                                </div>

                                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full rounded-full bg-blue-600"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.max(0, rate)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              </>
            )}

            {/* 2. Customer Lifetime Value */}
            {tab === "clv" && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat label="Customers" value={data.customer_count} />
                  <Stat
                    label="With value recorded"
                    value={data.customers_with_value}
                  />
                  <Stat
                    label="Total recorded project value"
                    value={money(data.total_recorded_project_value)}
                  />
                  <Stat
                    label="Average recorded value"
                    value={money(data.average_recorded_project_value)}
                  />
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b p-4 font-bold text-slate-800">
                    Customer value indicators
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-3">Customer</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Project value</th>
                          <th className="p-3">Projects</th>
                          <th className="p-3">Basis</th>
                        </tr>
                      </thead>

                      <tbody>
                        {(Array.isArray(data.customers)
                          ? data.customers
                          : []
                        ).map((c) => (
                          <tr key={c.id} className="border-t">
                            <td className="p-3 font-medium text-slate-800">
                              {c.name || "—"}
                            </td>
                            <td className="p-3">
                              {c.customer_status || "—"}
                            </td>
                            <td className="p-3">
                              {money(c.project_value)}
                            </td>
                            <td className="p-3">{c.project_count ?? 0}</td>
                            <td className="p-3 text-xs text-slate-500">
                              {c.indicator || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* 3. Churn Risk */}
            {tab === "churn" && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Stat
                    label="High retention risk"
                    value={data.risk_counts?.high ?? 0}
                  />
                  <Stat
                    label="Medium retention risk"
                    value={data.risk_counts?.medium ?? 0}
                  />
                  <Stat
                    label="Low retention risk"
                    value={data.risk_counts?.low ?? 0}
                  />
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b p-4 font-bold text-slate-800">
                    Customer retention indicators
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-3">Customer</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Risk level</th>
                          <th className="p-3">AMC</th>
                          <th className="p-3">Reason</th>
                        </tr>
                      </thead>

                      <tbody>
                        {(Array.isArray(data.customers)
                          ? data.customers
                          : []
                        ).map((c) => {
                          const reasons = Array.isArray(c.reasons)
                            ? c.reasons.join("; ")
                            : typeof c.reasons === "string"
                              ? c.reasons
                              : "No specific reason recorded";

                          const risk = c.risk_level || "low";

                          return (
                            <tr key={c.id} className="border-t">
                              <td className="p-3 font-medium text-slate-800">
                                {c.name || "—"}
                              </td>

                              <td className="p-3">
                                {c.customer_status || "—"}
                              </td>

                              <td className="p-3">
                                <span
                                  className={`rounded-full px-2 py-1 text-xs font-bold ${
                                    risk === "high"
                                      ? "bg-red-100 text-red-700"
                                      : risk === "medium"
                                        ? "bg-amber-100 text-amber-700"
                                        : "bg-emerald-100 text-emerald-700"
                                  }`}
                                >
                                  {risk}
                                </span>
                              </td>

                              <td className="p-3">
                                {c.active_contracts ?? 0} active /{" "}
                                {c.expired_contracts ?? 0} expired
                              </td>

                              <td className="p-3 text-xs text-slate-600">
                                {reasons}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* 4. Quote Conversion Prediction */}
            {tab === "quote-conversion" && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat
                    label="Total quotations"
                    value={data.total_quotations ?? 0}
                  />
                  <Stat
                    label="Finalized"
                    value={data.finalized ?? 0}
                  />
                  <Stat
                    label="Dropped"
                    value={data.dropped ?? 0}
                  />
                  <Stat
                    label="Open quotations"
                    value={data.open ?? 0}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <Stat
                    label="High priority"
                    value={data.priority_counts?.high ?? 0}
                  />
                  <Stat
                    label="Medium priority"
                    value={data.priority_counts?.medium ?? 0}
                  />
                  <Stat
                    label="Low priority"
                    value={data.priority_counts?.low ?? 0}
                  />
                </div>

                {/* Model status */}
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-bold text-amber-900">
                      Logistic Regression Model
                    </h2>

                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                      {data.model_status === "trained"
                        ? "Trained"
                        : data.model_status === "dependency_missing"
                          ? "Dependency missing"
                          : data.model_status === "training_error"
                            ? "Training error"
                            : "Insufficient data"}
                    </span>
                  </div>

                  <p className="mt-2 text-sm leading-6 text-amber-900">
                    {data.method_note ||
                      "Historical quotation outcomes are required before training."}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-amber-800">
                    <span>
                      Labelled records: {data.training_records ?? 0}
                    </span>
                    <span>
                      Minimum required: {data.minimum_training_records ?? 20}
                    </span>
                  </div>
                </section>

                {/* Quotation table */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b p-4">
                    <h2 className="font-bold text-slate-800">
                      Quotation Conversion Analysis
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Quotation details, available features and priority indicators.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-3">Quotation No.</th>
                          <th className="p-3">Company</th>
                          <th className="p-3">Quote value</th>
                          <th className="p-3">Discount</th>
                          <th className="p-3">Versions</th>
                          <th className="p-3">Follow-ups</th>
                          <th className="p-3">Age (days)</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Priority</th>
                          <th className="p-3">Conversion probability</th>
                        </tr>
                      </thead>

                      <tbody>
                        {(Array.isArray(data.quotations)
                          ? data.quotations
                          : []
                        ).map((q) => (
                          <tr key={q.id} className="border-t">
                            <td className="p-3 font-medium text-slate-800">
                              {q.quotation_no || "—"}
                            </td>

                            <td className="p-3">
                              {q.company_name || "—"}
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              {money(q.quote_value)}
                            </td>

                            <td className="p-3">
                              {q.discount_percentage ?? 0}%
                            </td>

                            <td className="p-3">
                              {q.version_count ?? 0}
                            </td>

                            <td className="p-3">
                              {q.followup_count ?? 0}
                            </td>

                            <td className="p-3">
                              {q.days_since_quote ?? 0}
                            </td>

                            <td className="p-3 capitalize">
                              {q.status || "—"}
                            </td>

                            <td className="p-3">
                              <PriorityBadge priority={q.priority} />
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              {q.conversion_probability == null
                                ? "Not available"
                                : `${q.conversion_probability}%`}
                            </td>
                          </tr>
                        ))}

                        {(!Array.isArray(data.quotations) ||
                          data.quotations.length === 0) && (
                          <tr>
                            <td
                              colSpan={10}
                              className="p-6 text-center text-slate-500"
                            >
                              No quotation records available.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Priority explanations */}
                {Array.isArray(data.quotations) &&
                  data.quotations.length > 0 && (
                    <section className="rounded-xl border border-slate-200 bg-white p-4">
                      <h2 className="mb-3 font-bold text-slate-800">
                        Priority explanations
                      </h2>

                      <div className="space-y-3">
                        {data.quotations.map((q) => (
                          <div
                            key={q.id}
                            className="border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-800">
                                {q.quotation_no}
                              </span>
                              <PriorityBadge priority={q.priority} />
                            </div>

                            <p className="mt-1 text-xs text-slate-500">
                              {Array.isArray(q.priority_reasons) &&
                              q.priority_reasons.length
                                ? q.priority_reasons.join("; ")
                                : "No priority explanation available."}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
              </>
            )}

            {data.method_note && tab !== "quote-conversion" && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                {data.method_note}
              </p>
            )}
          </>
        ) : (
          <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-500">
            No analytics data available.
          </div>
        )}
      </div>
    </div>
  );
}
