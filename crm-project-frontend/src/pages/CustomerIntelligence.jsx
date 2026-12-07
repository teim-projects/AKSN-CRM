
import React, { useCallback, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChartLine,
  faUsers,
  faUserTie,
  faBullseye,
  faPhone,
  faDiagramProject,
  faFileContract,
  faLayerGroup,
  faFileInvoiceDollar,
  faFileInvoice,
  faExclamationTriangle,
  faChartPie,
  faBrain,
  faSyncAlt,
  faSpinner,
  faExclamationCircle,
  faChartBar,
  faInfoCircle,
  faTable,
  faLightbulb,
  faArrowRight,
  faCheckCircle,
  faBell,
  faStar,
  faSearch,
  faFilter,
} from "@fortawesome/free-solid-svg-icons";

const FAIcon = ({ name, ...props }) => {
  const icons = {
    "fa-chart-line": faChartLine,
    "fa-users": faUsers,
    "fa-user-tie": faUserTie,
    "fa-bullseye": faBullseye,
    "fa-phone-alt": faPhone,
    "fa-project-diagram": faDiagramProject,
    "fa-file-contract": faFileContract,
    "fa-layer-group": faLayerGroup,
    "fa-file-invoice-dollar": faFileInvoiceDollar,
    "fa-file-invoice": faFileInvoice,
    "fa-exclamation-triangle": faExclamationTriangle,
    "fa-chart-pie": faChartPie,
    "fa-brain": faBrain,
    "fa-sync-alt": faSyncAlt,
    "fa-spinner": faSpinner,
    "fa-exclamation-circle": faExclamationCircle,
    "fa-chart-bar": faChartBar,
    "fa-info-circle": faInfoCircle,
    "fa-table": faTable,
    "fa-lightbulb": faLightbulb,
    "fa-arrow-right": faArrowRight,
    "fa-check-circle": faCheckCircle,
    "fa-bell": faBell,
    "fa-star": faStar,
    "fa-search": faSearch,
    "fa-filter": faFilter,
  };

  return <FontAwesomeIcon icon={icons[name] || faChartLine} {...props} />;
};

const API_BASE =
  import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";

/* =========================================================
   REUSABLE UI COMPONENTS
========================================================= */

function Metric({
  label,
  value,
  icon = "fa-chart-line",
  color = "blue",
}) {
  const themes = {
    blue: "bg-blue-50 text-blue-600",
    indigo: "bg-indigo-50 text-indigo-600",
    cyan: "bg-cyan-50 text-cyan-600",
    emerald: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value ?? "�"}
          </p>
        </div>

        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
            themes[color] || themes.blue
          }`}
        >
          <FAIcon name={icon} className="text-lg" />
        </div>
      </div>
    </div>
  );
}

function Table({ columns, rows }) {
  if (!rows?.length) {
    return (
      <p className="py-4 text-sm text-slate-500">
        No data available.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            {columns.map(([key, label]) => (
              <th
                key={key}
                className="whitespace-nowrap px-4 py-3 font-semibold"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.customer_id ?? row.cluster ?? index}
              className="border-t border-slate-100 transition-colors hover:bg-blue-50/50"
            >
              {columns.map(([key]) => {
                const value = row[key];

                return (
                  <td
                    key={key}
                    className="whitespace-nowrap px-4 py-3 text-slate-700"
                  >
                    {value == null
                      ? "�"
                      : typeof value === "object"
                        ? JSON.stringify(value)
                        : String(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionTitle({ icon, children, description }) {
  return (
    <div className="mb-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <FAIcon name={icon} className="text-base" />
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {children}
          </h2>

          {description && (
            <p className="mt-1 text-sm text-slate-500">
              {description}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Panel({ children, className = "" }) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

function getPartyRecommendation(party) {
  const frequency = Number(party.frequency || 0);
  const customerValue = party.customer_value;

  if (customerValue === "High Value") {
    return {
      title: "Prioritize relationship management",
      insight:
        "This party has a high relative RFM classification within the available invoice data.",
      recommendation:
        "Contact the party to understand current requirements, confirm satisfaction, review service needs, and explore relevant repeat-business opportunities.",
      priority: "High priority",
      priorityClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }

  if (frequency >= 2) {
    return {
      title: "Encourage repeat business",
      insight:
        "Multiple recorded invoices indicate repeat transaction activity.",
      recommendation:
        "Review previous purchases, follow up on current requirements, and identify suitable products, services, or maintenance opportunities.",
      priority: "Follow-up opportunity",
      priorityClass: "bg-blue-50 text-blue-700 border-blue-200",
    };
  }

  return {
    title: "Build the relationship",
    insight:
      "Only one recorded invoice is available, so repeat-purchase behavior cannot yet be established.",
    recommendation:
      "Follow up to understand current requirements, provide post-sale support, and monitor future purchases before drawing firm conclusions.",
    priority: "Relationship building",
    priorityClass: "bg-amber-50 text-amber-700 border-amber-200",
  };
}

/* =========================================================
   MAIN CUSTOMER INTELLIGENCE COMPONENT
========================================================= */

export default function CustomerIntelligence() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("All segments");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const token =
      localStorage.getItem("access") ||
      localStorage.getItem("access_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("authToken");

    if (!token) {
      setError("Session token not found. Please sign in again.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/customer-intelligence/overview/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error(
          `API request failed with HTTP ${response.status}.`
        );
      }

      const result = await response.json();

      if (result.status !== "success") {
        throw new Error("Unexpected API response.");
      }

      setData(result);
    } catch (err) {
      setError(err.message || "Unable to load customer analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = data?.summary ?? {};
  const rfmSummary = data?.rfm_summary ?? {};
  const customers = data?.customers ?? [];
  const invoicePartyResults = data?.invoice_party_results ?? [];

  const segmentNames = [
    "All segments",
    ...new Set(
      customers
        .map((customer) => customer.engagement_segment)
        .filter(Boolean)
    ),
  ];

  const filteredCustomers = customers.filter((customer) => {
    const search = customerSearch.trim().toLowerCase();

    const matchesSearch =
      !search ||
      [
        customer.customer_name,
        customer.customer_id,
        customer.city,
        customer.industry,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(search)
      );

    const matchesSegment =
      segmentFilter === "All segments" ||
      customer.engagement_segment === segmentFilter;

    return matchesSearch && matchesSegment;
  });
  const getClusterName = (clusterId) => {
  const names = {
    0: "Project-Engaged Customers",
    1: "Follow-up Engaged Customers",
    2: "Project & AMC Customers",
    3: "Active Lead Customers",
    4: "No Recorded Activity",
  };

  return names[Number(clusterId)] || `Cluster ${clusterId}`;
};

  const profiles = data?.cluster_profiles ?? [];

  const totalClusterCustomers = profiles.reduce(
    (sum, cluster) => sum + Number(cluster.customer_count || 0),
    0
  );

  const largestCluster = profiles.reduce(
    (largest, cluster) =>
      Number(cluster.customer_count || 0) >
      Number(largest?.customer_count || 0)
        ? cluster
        : largest,
    null
  );

  const singletonClusters = profiles.filter(
    (cluster) => Number(cluster.customer_count || 0) === 1
  );

  const getNumber = (cluster, key) =>
    Number(cluster[key] || 0);

  const formatMetric = (value, singular, plural) =>
    `${value} ${
      Number(value) === 1 ? singular : plural || `${singular}s`
    }`;

  const clusterInsights = [
    largestCluster && {
      title: `${getClusterName(largestCluster.cluster)} is the largest group`,
      detail: `${
        largestCluster.customer_count
      } ${
        Number(largestCluster.customer_count) === 1
          ? "customer belongs"
          : "customers belong"
      } to this cluster (${
        totalClusterCustomers
          ? Math.round(
              (Number(largestCluster.customer_count) /
                totalClusterCustomers) *
                100
            )
          : 0
      }% of customers).`,
    },

    ...profiles
      .filter(
        (cluster) => getNumber(cluster, "avg_active_leads") > 0
      )
      .map((cluster) => ({
        title: `${getClusterName(cluster.cluster)} has active lead activity`,
        detail: `This cluster averages ${formatMetric(
          getNumber(cluster, "avg_active_leads"),
          "active lead"
        )} per customer. Review open opportunities and confirm the next action and follow-up date.`,
      })),

    ...profiles
      .filter(
        (cluster) => getNumber(cluster, "avg_project_count") > 0
      )
      .map((cluster) => ({
        title: `${getClusterName(cluster.cluster)} has project activity`,
        detail: `This cluster averages ${formatMetric(
          getNumber(cluster, "avg_project_count"),
          "project"
        )} per customer. Review project progress and outstanding customer follow-ups.`,
      })),

    ...profiles
      .filter(
        (cluster) =>
          getNumber(cluster, "avg_amc_contract_count") > 0
      )
      .map((cluster) => ({
        title: `${getClusterName(cluster.cluster)} has AMC contracts`,
        detail: `This cluster averages ${formatMetric(
          getNumber(cluster, "avg_amc_contract_count"),
          "AMC contract"
        )} per customer. Review contract status, service needs, and renewal dates.`,
      })),

    ...singletonClusters.map((cluster) => {
      const noRecordedActivity = [
        "avg_lead_count",
        "avg_active_leads",
        "avg_followup_count",
        "avg_project_count",
        "avg_amc_contract_count",
      ].every((key) => getNumber(cluster, key) === 0);

      return {
        title: noRecordedActivity
          ? `${getClusterName(cluster.cluster)} has no recorded activity`
          : `${getClusterName(cluster.cluster)} is an exploratory segment`,
        detail: noRecordedActivity
          ? "Verify this customer's CRM records before classifying them as inactive."
          : "Treat this as an exploratory pattern, not a reliable customer segment, because it contains only one customer.",
      };
    }),
  ].filter(Boolean);

  const segmentCounts = summary.segment_counts ?? {};

  return (
    <main className="min-h-full bg-[#f3f7fc] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* PAGE HEADER */}
        <div className="overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="max-w-3xl">
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                  <FAIcon name="fa-brain" className="text-lg" />
                </div>
                <span className="text-sm font-semibold uppercase tracking-wider text-blue-100">
                  Customer Intelligence
                </span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Customer Analytics Overview
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
                Understand customer engagement, explore customer
                segments, analyze provisional invoice-party RFM
                results and discover patterns through K-Means clustering.
              </p>
            </div>

            <button
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/15 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FAIcon name={loading ? "fa-spinner" : "fa-sync-alt"} spin={loading} />
              {loading ? "Loading..." : "Refresh Data"}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap gap-3 border-t border-white/20 pt-5 text-xs text-blue-100 sm:text-sm">
            <span className="flex items-center gap-2">
              <FAIcon name="fa-users" />
              Customer overview
            </span>
            <span className="hidden text-blue-300 sm:inline">�</span>
            <span className="flex items-center gap-2">
              <FAIcon name="fa-chart-pie" />
              Engagement analysis
            </span>
            <span className="hidden text-blue-300 sm:inline">�</span>
            <span className="flex items-center gap-2">
              <FAIcon name="fa-project-diagram" />
              ML clustering
            </span>
          </div>
        </div>

        {/* LOADING STATE */}
        {loading && !data && (
          <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-white p-6 text-sm text-slate-600 shadow-sm">
            <FAIcon name="fa-spinner" className="fa-spin text-lg text-blue-600" />
            Loading customer analytics...
          </div>
        )}

        {/* ERROR STATE */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <FAIcon name="fa-exclamation-circle" className="mt-0.5 text-lg" />
            <div>
              <p className="font-semibold">Unable to load customer intelligence</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {data && (
          <>
            {/* OVERVIEW METRICS */}
            <div>
              <div className="mb-4 flex items-center gap-2">
                <FAIcon name="fa-chart-bar" className="text-blue-600" />
                <h2 className="text-base font-bold text-slate-800">
                  Business Overview
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                <Metric
                  label="CRM Customers"
                  value={summary.total_customers}
                  icon="fa-users"
                  color="blue"
                />

                <Metric
                  label="Linked Leads"
                  value={summary.total_leads_linked}
                  icon="fa-user-tie"
                  color="indigo"
                />

                <Metric
                  label="Active Linked Leads"
                  value={summary.active_leads_linked}
                  icon="fa-bullseye"
                  color="emerald"
                />

                <Metric
                  label="Linked Follow-ups"
                  value={summary.total_followups_linked}
                  icon="fa-phone-alt"
                  color="cyan"
                />

                <Metric
                  label="Projects"
                  value={summary.total_projects}
                  icon="fa-project-diagram"
                  color="violet"
                />

                <Metric
                  label="Customers with AMC"
                  value={summary.customers_with_amc}
                  icon="fa-file-contract"
                  color="amber"
                />

                <Metric
                  label="Provisional K"
                  value={summary.selected_k ?? "Unavailable"}
                  icon="fa-layer-group"
                  color="indigo"
                />
              </div>
            </div>

            {/* PROVISIONAL TALLY INVOICE-PARTY RFM */}
            <Panel>
              <SectionTitle
                icon="fa-file-invoice-dollar"
                description="Invoice-based customer value analysis using available Tally Sales invoice records."
              >
                Tally Invoice-Party RFM Analysis
              </SectionTitle>

              <div className="mb-5 rounded-lg border border-blue-100 bg-blue-50/70 p-4">
                <div className="flex items-start gap-3">
                  <FAIcon name="fa-info-circle" className="mt-0.5 text-blue-600" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">
                      Provisional RFM Analysis
                    </p>
                    <p className="mt-1 text-sm leading-6 text-blue-800">
                      RFM scores are calculated from Sales invoices grouped
                      by normalized Tally party name. These results are not
                      verified CRM-customer matches.
                    </p>
                    <p className="mt-2 text-xs text-blue-700">
                      <strong>Grouping method:</strong>{" "}
                      {data.invoice_party_matching_method ||
                        "Provisional normalized Tally party-name grouping"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <Metric
                  label="Sales Invoices"
                  value={rfmSummary.sales_invoice_count ?? 0}
                  icon="fa-file-invoice"
                  color="blue"
                />

                <Metric
                  label="Invoice Parties with RFM"
                  value={
                    rfmSummary.invoice_parties_with_rfm ??
                    invoicePartyResults.length
                  }
                  icon="fa-users"
                  color="violet"
                />

                <Metric
                  label="Invoices Missing Party Name"
                  value={rfmSummary.invoices_missing_party ?? 0}
                  icon="fa-exclamation-triangle"
                  color="amber"
                />
              </div>

              {/* RFM TABLE */}
              <div className="mb-6">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FAIcon name="fa-table" className="text-blue-600" />
                  Invoice-Party RFM Results
                </h3>

                {invoicePartyResults.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                    No provisional invoice-party RFM results are available.
                    Check that the backend returns invoice_party_results.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-full text-left text-sm">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          {[
                            "Tally Party",
                            "Recency (days)",
                            "Frequency",
                            "Monetary",
                            "RFM Score",
                            "Customer Value",
                          ].map((heading) => (
                            <th
                              key={heading}
                              className="whitespace-nowrap px-4 py-3 font-semibold"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {invoicePartyResults.map((party, index) => (
                          <tr
                            key={
                              party.party_key ??
                              `${party.party_name}-${index}`
                            }
                            className="border-t border-slate-100 transition-colors hover:bg-blue-50/50"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                              {party.party_name || "Unknown party"}
                            </td>

                            <td className="px-4 py-3 text-slate-700">
                              {party.recency ?? "�"}
                            </td>

                            <td className="px-4 py-3 text-slate-700">
                              {party.frequency ?? "�"}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                              {party.monetary == null
                                ? "�"
                                : formatCurrency(party.monetary)}
                            </td>

                            <td className="px-4 py-3 font-medium text-slate-700">
                              {party.rfm_score ?? "�"}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                  party.customer_value === "High Value"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : party.customer_value === "Medium Value"
                                      ? "border-amber-200 bg-amber-50 text-amber-700"
                                      : "border-slate-200 bg-slate-100 text-slate-700"
                                }`}
                              >
                                {party.customer_value ?? "Unclassified"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* PARTY INSIGHTS AND RECOMMENDATIONS */}
              <div className="border-t border-slate-100 pt-5">
                <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                  <FAIcon name="fa-lightbulb" className="text-amber-500" />
                  Customer Insights & Recommendations
                </h3>

                {invoicePartyResults.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Insights will appear when invoice-party RFM data is available.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {invoicePartyResults.map((party, index) => {
                      const recommendation = getPartyRecommendation(party);

                      return (
                        <div
                          key={
                            party.party_key ??
                            `${party.party_name}-${index}`
                          }
                          className="rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-blue-200 hover:shadow-md"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-bold text-slate-900">
                              {party.party_name || "Unknown party"}
                            </h4>

                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${recommendation.priorityClass}`}
                            >
                              {recommendation.priority}
                            </span>
                          </div>

                          <div className="mt-4">
                            <p className="text-sm font-semibold text-slate-800">
                              {recommendation.title}
                            </p>

                            <p className="mt-1 text-sm leading-6 text-slate-600">
                              {recommendation.insight}
                            </p>
                          </div>

                          <div className="mt-4 rounded-lg bg-blue-50/70 p-3">
                            <p className="flex items-center gap-2 text-sm font-semibold text-blue-900">
                              <FAIcon name="fa-arrow-right" className="text-blue-600" />
                              Recommended Action
                            </p>

                            <p className="mt-2 text-sm leading-6 text-slate-700">
                              {recommendation.recommendation}
                            </p>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-3">
                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                              <p className="text-xs font-medium text-slate-500">
                                Recorded invoices
                              </p>
                              <p className="mt-1 text-lg font-bold text-slate-900">
                                {party.frequency ?? 0}
                              </p>
                            </div>

                            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                              <p className="text-xs font-medium text-slate-500">
                                Total invoice value
                              </p>
                              <p className="mt-1 text-base font-bold text-slate-900">
                                {formatCurrency(party.monetary)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <FAIcon name="fa-exclamation-triangle" className="mt-0.5 text-amber-600" />
                  <div>
                    <p className="font-bold text-amber-900">
                      Important Data Limitation
                    </p>
                    <p className="mt-1 text-sm leading-6 text-amber-800">
                      These are provisional Tally-party results. A matching
                      party name does not establish that the party is a
                      particular CRM customer. Recommendations are based only
                      on the available invoice history and must not be
                      interpreted as verified CRM-customer scores.
                    </p>
                  </div>
                </div>
              </div>
            </Panel>

            {/* ENGAGEMENT SEGMENTS */}
            <Panel>
              <SectionTitle
                icon="fa-chart-pie"
                description="Distribution of customers based on their recorded CRM engagement."
              >
                Engagement Segments
              </SectionTitle>

              {Object.keys(segmentCounts).length === 0 ? (
                <p className="text-sm text-slate-500">
                  No segment data available.
                </p>
              ) : (
                <div className="space-y-5">
                  {Object.entries(segmentCounts).map(([name, count], index) => {
                    const percentage = Math.min(
                      100,
                      (Number(count) /
                        Math.max(summary.total_customers || 1, 1)) *
                        100
                    );

                    const barColors = [
                      "bg-blue-500",
                      "bg-emerald-500",
                      "bg-amber-500",
                      "bg-violet-500",
                      "bg-cyan-500",
                    ];

                    return (
                      <div key={name}>
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-700">
                            {name}
                          </span>

                          <div className="flex items-center gap-3">
                            <span className="text-sm font-bold text-slate-900">
                              {count}
                            </span>
                            <span className="w-12 text-right text-xs text-slate-500">
                              {percentage.toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              barColors[index % barColors.length]
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            {/* ENGAGEMENT RECOMMENDATIONS */}
            <Panel>
              <SectionTitle
                icon="fa-bullseye"
                description="Suggested actions based on customer engagement categories."
              >
                Engagement Recommendations
              </SectionTitle>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                      <FAIcon name="fa-check-circle" className="text-lg" />
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      Maintain
                    </span>
                  </div>

                  <h3 className="mt-4 font-bold text-emerald-900">
                    Active Engagement
                  </h3>

                  <p className="mt-2 text-3xl font-bold text-emerald-700">
                    {segmentCounts["Active Engagement"] ?? 0}
                  </p>

                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    Maintain regular contact, review open leads and
                    quotations, and identify relevant opportunities based
                    on customer needs.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                      <FAIcon name="fa-bell" className="text-lg" />
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                      Follow up
                    </span>
                  </div>

                  <h3 className="mt-4 font-bold text-amber-900">
                    Needs Attention
                  </h3>

                  <p className="mt-2 text-3xl font-bold text-amber-700">
                    {segmentCounts["Needs Attention"] ?? 0}
                  </p>

                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    Review pending follow-ups and unresolved queries.
                    Assign a clear next action and follow-up date where
                    needed.
                  </p>
                </div>

                <div className="rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                      <FAIcon name="fa-star" className="text-lg" />
                    </div>
                    <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700">
                      Strengthen
                    </span>
                  </div>

                  <h3 className="mt-4 font-bold text-violet-900">
                    High Engagement
                  </h3>

                  <p className="mt-2 text-3xl font-bold text-violet-700">
                    {segmentCounts["High Engagement"] ?? 0}
                  </p>

                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    Maintain personalized communication and review
                    relevant opportunities before proposing additional
                    products or services.
                  </p>
                </div>
              </div>
            </Panel>

            {/* K-MEANS CLUSTER PROFILES */}
            <Panel>
              <SectionTitle
                icon="fa-project-diagram"
                description="Exploratory K-Means clustering based on recorded customer CRM activity."
              >
                K-Means Customer Cluster Analysis
              </SectionTitle>

              {/* CLUSTER SUMMARY */}
              <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-indigo-700">
                      Total Clusters
                    </p>
                    <FAIcon name="fa-layer-group" className="text-indigo-500" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-indigo-950">
                    {profiles.length}
                  </p>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50 p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-blue-700">
                      Customers Profiled
                    </p>
                    <FAIcon name="fa-users" className="text-blue-500" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-blue-950">
                    {totalClusterCustomers}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50 p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-amber-700">
                      Singleton Clusters
                    </p>
                    <FAIcon name="fa-exclamation-circle" className="text-amber-500" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-amber-950">
                    {singletonClusters.length}
                  </p>
                </div>
              </div>

              {/* CUSTOMERS PER CLUSTER */}
              <div className="mb-7">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FAIcon name="fa-chart-bar" className="text-blue-600" />
                  Customers per Cluster
                </h3>

                {profiles.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Cluster profile data is not available.
                  </p>
                ) : (
                  <div className="space-y-4 rounded-xl border border-slate-100 bg-slate-50/70 p-5">
                    {profiles.map((cluster, index) => {
                      const count = Number(cluster.customer_count || 0);
                      const percentage = totalClusterCustomers
                        ? (count / totalClusterCustomers) * 100
                        : 0;

                      const clusterColors = [
                        "bg-blue-500",
                        "bg-indigo-500",
                        "bg-violet-500",
                        "bg-cyan-500",
                        "bg-emerald-500",
                        "bg-amber-500",
                      ];

                      return (
                        <div key={cluster.cluster}>
                          <div className="mb-2 flex justify-between gap-3 text-sm">
                            <span className="font-semibold text-slate-700">
                              {getClusterName(cluster.cluster)}
                            </span>

                            <span className="text-slate-500">
                              <strong className="text-slate-800">{count}</strong>{" "}
                              {count === 1 ? "customer" : "customers"} �{" "}
                              {Math.round(percentage)}%
                            </span>
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                clusterColors[index % clusterColors.length]
                              }`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* CLUSTER INSIGHTS */}
              <div className="mb-7">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FAIcon name="fa-lightbulb" className="text-amber-500" />
                  Key Cluster Insights
                </h3>

                {clusterInsights.length ? (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {clusterInsights.map((insight, index) => (
                      <div
                        key={`${insight.title}-${index}`}
                        className="rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-blue-200 hover:shadow-sm"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            <FAIcon name="fa-chart-line" className="text-sm" />
                          </div>

                          <div>
                            <p className="font-semibold text-slate-900">
                              {insight.title}
                            </p>
                            <p className="mt-1 text-sm leading-6 text-slate-600">
                              {insight.detail}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    Cluster insights will appear when profile data is available.
                  </p>
                )}
              </div>

              {/* CLUSTER STATISTICS */}
              <div className="border-t border-slate-100 pt-5">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FAIcon name="fa-table" className="text-blue-600" />
                  Cluster Statistics
                </h3>

                <Table
                  columns={[
                    ["cluster", "Cluster"],
                    ["customer_count", "Customers"],
                    ["avg_lead_count", "Avg. Leads"],
                    ["avg_active_leads", "Avg. Active Leads"],
                    ["avg_followup_count", "Avg. Follow-ups"],
                    ["avg_project_count", "Avg. Projects"],
                    ["avg_amc_contract_count", "Avg. AMC Contracts"],
                  ]}
                  rows={profiles.map((cluster) => ({
                  ...cluster,
                  cluster: getClusterName(cluster.cluster),
                  }))}
                />

                <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3">
                  <FAIcon name="fa-info-circle" className="mt-0.5 text-slate-500" />
                  <p className="text-xs leading-5 text-slate-500">
                    Cluster IDs are arbitrary labels, not rankings. Small
                    clusters may be unstable, and these insights describe
                    recorded activity rather than predicted customer value.
                  </p>
                </div>
              </div>
            </Panel>

            {/* CUSTOMER DIRECTORY */}
            <Panel>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <SectionTitle
                  icon="fa-address-book"
                  description="Search customer records and review their engagement signals."
                >
                  Customer Directory
                </SectionTitle>

                <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700">
                  {filteredCustomers.length} of {customers.length} customers
                </span>
              </div>

              {/* SEARCH AND FILTER */}
              <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="relative md:col-span-2">
                  <FAIcon name="fa-filter" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />

                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(event) =>
                      setCustomerSearch(event.target.value)
                    }
                    placeholder="Search name, ID, city or industry..."
                    aria-label="Search customers"
                    className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div className="relative">
                  <FAIcon name="fa-filter" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />

                  <select
                    value={segmentFilter}
                    onChange={(event) =>
                      setSegmentFilter(event.target.value)
                    }
                    aria-label="Filter by engagement segment"
                    className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    {segmentNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* CUSTOMER TABLE */}
              {filteredCustomers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <FAIcon name="fa-search" className="mb-3 text-2xl text-slate-400" />
                  <p className="font-semibold text-slate-700">
                    No customers found
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    No customers match the selected search and segment filter.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        {[
                          "Customer",
                          "Status",
                          "City / Industry",
                          "Leads",
                          "Active Leads",
                          "Follow-ups",
                          "Projects",
                          "AMC",
                          "Engagement Segment",
                          "K-Means Cluster",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap px-4 py-3 font-semibold"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredCustomers.map((customer) => (
                        <tr
                          key={customer.customer_id}
                          className="border-t border-slate-100 transition-colors hover:bg-blue-50/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <p className="font-semibold text-slate-800">
                              {customer.customer_name ||
                                `Customer ${customer.customer_id}`}
                            </p>
                            <p className="text-xs text-slate-500">
                              ID: {customer.customer_id ?? "�"}
                            </p>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                            {customer.customer_status ?? "�"}
                          </td>

                          <td className="px-4 py-3">
                            <p className="text-slate-700">
                              {customer.city || "�"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {customer.industry || "Industry not set"}
                            </p>
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-700">
                            {customer.lead_count ?? 0}
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-700">
                            {customer.active_leads ?? 0}
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-700">
                            {customer.followup_count ?? 0}
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-700">
                            {customer.project_count ?? 0}
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-700">
                            {customer.amc_contract_count ?? 0}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="inline-flex rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                              {customer.engagement_segment ||
                                "Unclassified"}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            {customer.cluster == null ? (
                              <span className="text-slate-400">�</span>
                            ) : (
                              <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                {getClusterName(customer.cluster)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            {/* DATA LIMITATIONS */}
            <div className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <FAIcon name="fa-exclamation-triangle" className="text-lg" />
                </div>

                <div>
                  <h3 className="font-bold text-amber-900">
                    Data Limitations & Interpretation
                  </h3>

                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-amber-900/80">
                    <li>
                      RFM scores in this dashboard are provisional and grouped
                      by Tally party name, not verified CRM-customer identity.
                    </li>

                    <li>
                      Invoice revenue is not attributed to CRM customers
                      unless customer identity can be verified separately.
                    </li>

                    <li>
                      Party-level recommendations are preliminary because only
                      a small invoice dataset is currently available.
                    </li>

                    <li>
                      K-Means results are exploratory; singleton clusters
                      require caution.
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}


