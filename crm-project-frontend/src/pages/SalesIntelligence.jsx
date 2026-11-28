import React, { useEffect, useMemo, useState } from "react";
import { TrendingUp, Target } from "lucide-react";

const BASE_API =
  import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000";

export default function SalesIntelligence() {
  const [data, setData] = useState(null);
  const [conversionData, setConversionData] = useState(null);
  const [recommendationData, setRecommendationData] = useState(null);
  const [recommendationError, setRecommendationError] = useState("");
  const [recommendationLoading, setRecommendationLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPriority, setSelectedPriority] = useState("All");

  const [selectedPrediction, setSelectedPrediction] = useState("All");
  const [selectedConversionClass, setSelectedConversionClass] =
    useState("All");

  const fetchSalesIntelligence = async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("access");

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [scoringResponse, conversionResponse] =
        await Promise.all([
          fetch(
            `${BASE_API}/sales-intelligence/lead-scoring/`,
            { headers }
          ),
          fetch(
            `${BASE_API}/sales-intelligence/lead-conversion/`,
            { headers }
          ),
        ]);

      if (!scoringResponse.ok) {
        throw new Error(
          `Lead scoring request failed with status ${scoringResponse.status}`
        );
      }

      if (!conversionResponse.ok) {
        throw new Error(
          `Lead conversion request failed with status ${conversionResponse.status}`
        );
      }

      const scoringResult = await scoringResponse.json();
      const conversionResult = await conversionResponse.json();

      const scoringLeads = (scoringResult.leads || []).map((lead) => ({
        ...lead,
        priority: getScoreBand(lead.lead_score),
      }));

      setData({
        ...scoringResult,
        leads: scoringLeads,
        high: scoringLeads.filter((lead) => lead.priority === "High").length,
        medium: scoringLeads.filter((lead) => lead.priority === "Medium").length,
        low: scoringLeads.filter((lead) => lead.priority === "Low").length,
      });

      const predictions = (conversionResult.predictions || []).map((lead) => ({
        ...lead,
        conversion_class: getConversionBand(lead.conversion_probability),
      }));

      setConversionData({
        ...conversionResult,
        predictions,
      });
      // Load recommendations independently so an error here
      // does not break the existing scoring and conversion sections.
      try {
        setRecommendationLoading(true);
        setRecommendationError("");

        const recommendationResponse = await fetch(
          `${BASE_API}/sales-intelligence/lead-recommendations/`,
          { headers }
        );

        if (!recommendationResponse.ok) {
          throw new Error(
            `Recommendations request failed with status ${recommendationResponse.status}`
          );
        }

        const recommendationResult = await recommendationResponse.json();

        console.log("Recommendation API response:", recommendationResult);

        console.table(
          (recommendationResult.recommendations || []).slice(0, 10).map((lead) => ({
            name: lead.name,
            id: lead.id,
            score: lead.lead_score,
            reason: lead.reason,
            bucket: lead.bucket,
            activity_age_days: lead.activity_age_days,
            followup_count: lead.followup_count,
            engagement_level: lead.engagement_level,
          }))
        );

        const recommendations = (recommendationResult.buckets || []).flatMap(
  (group) =>
    (group.leads || []).map((lead) => ({
      ...lead,
      bucket: lead.bucket || group.bucket,
      priority: getScoreBand(lead.lead_score),
    }))
);

setRecommendationData({
  ...recommendationResult,
  recommendations,
});
      } catch (recommendationErr) {
        setRecommendationError(
          recommendationErr.message || "Could not load lead recommendations."
        );
      } finally {
        setRecommendationLoading(false);
      }
    } catch (err) {
      setError(
        err.message || "Failed to load sales intelligence."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalesIntelligence();
  }, []);

  const filteredLeads = useMemo(() => {
    if (!data?.leads) return [];

    if (selectedPriority === "All") {
      return data.leads;
    }

    return data.leads.filter(
      (lead) => lead.priority === selectedPriority
    );
  }, [data, selectedPriority]);

  const conversionPredictions =
    conversionData?.predictions ?? [];

  const filteredConversionPredictions = useMemo(() => {
    return conversionPredictions.filter((lead) => {
      const prediction =
        lead.conversion_prediction === 1
          ? "Likely"
          : "Unlikely";

      const matchesPrediction =
        selectedPrediction === "All" ||
        prediction === selectedPrediction;

      const matchesConversionClass =
        selectedConversionClass === "All" ||
        lead.conversion_class === selectedConversionClass;

      return (
        matchesPrediction &&
        matchesConversionClass
      );
    });
  }, [
    conversionPredictions,
    selectedPrediction,
    selectedConversionClass,
  ]);

  const getCustomerName = (leadId) => {
    const lead = data?.leads?.find(
      (item) => item.lead_id === leadId
    );

    return lead?.customer || "-";
  };

  const highConversionCount =
    conversionPredictions.filter(
      (lead) => lead.conversion_class === "High"
    ).length;

  const mediumConversionCount =
    conversionPredictions.filter(
      (lead) => lead.conversion_class === "Medium"
    ).length;

  const lowConversionCount =
    conversionPredictions.filter(
      (lead) => lead.conversion_class === "Low"
    ).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-slate-500 text-sm">
          Loading Sales Intelligence...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto bg-slate-50 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* ================================================== */}
        {/* LEAD SCORING */}
        {/* ================================================== */}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

          {/* Lead Scoring Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">

            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#0088ff]" />

              <div>
                <h2 className="font-bold text-slate-800">
                  Lead Scoring
                </h2>

                <p className="text-xs text-slate-500 mt-1">
                  Rule-based lead scoring and priority classification
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-600">
                Priority
              </label>

              <select
                value={selectedPriority}
                onChange={(e) =>
                  setSelectedPriority(e.target.value)
                }
                className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="All">All</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

          </div>

          {/* Lead Scoring KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-5">

            <KpiCard
              title="Total Leads"
              value={data?.total_leads ?? 0}
            />

            <KpiCard
              title="High Priority"
              value={data?.high ?? 0}
            />

            <KpiCard
              title="Medium Priority"
              value={data?.medium ?? 0}
            />

            <KpiCard
              title="Low Priority"
              value={data?.low ?? 0}
            />

          </div>

          {/* Lead Scoring Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">

              <thead className="bg-slate-50">
                <tr>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Lead ID
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Customer
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Lead Score
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Priority
                  </th>

                </tr>
              </thead>

              <tbody>
                {filteredLeads.length > 0 ? (
                  filteredLeads.map((lead) => (
                    <tr
                      key={lead.lead_id}
                      className="border-t border-slate-100 hover:bg-slate-50"
                    >

                      <td className="px-5 py-3 font-medium text-slate-700">
                        #{lead.lead_id}
                      </td>

                      <td className="px-5 py-3 font-medium text-slate-700">
                        {lead.customer || "-"}
                      </td>

                      <td className="px-5 py-3 font-semibold text-slate-800">
                        {lead.lead_score}
                      </td>

                      <td className="px-5 py-3">
                        <PriorityBadge
                          priority={lead.priority}
                        />
                      </td>

                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan="4"
                      className="px-5 py-8 text-center text-slate-500"
                    >
                      No leads found for{" "}
                      {selectedPriority} priority.
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>

        </div>


        {/* ================================================== */}
        {/* LEAD RECOMMENDATIONS */}
        {/* ================================================== */}


        {(() => {
          const recommendations =
            recommendationData?.recommendations ?? [];

          const lowLeads = recommendations.filter(
            (lead) => lead.priority === "Low"
          );

          const mediumLeads = recommendations.filter(
            (lead) => lead.priority === "Medium"
          );

          const highLeads = recommendations.filter(
            (lead) => lead.priority === "High"
          );

          const prioritySections = [
            {
              title: "Low Priority Leads",
              description: "Actions to help leads reach Medium priority.",
              target: 50,
              leads: lowLeads,
              color: "text-slate-700",
            },
            {
              title: "Medium Priority Leads",
              description: "Actions to help leads reach High priority.",
              target: 80,
              leads: mediumLeads,
              color: "text-amber-700",
            },
            {
              title: "High Priority Leads",
              description: "Focus on advancing qualified opportunities toward conversion.",
              target: null,
              leads: highLeads,
              color: "text-red-700",
            },
          ];


          return (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

              {/* Recommendations Header */}
              <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                <Target className="w-5 h-5 text-[#0088ff]" />

                <div>
                  <h2 className="font-bold text-slate-800">
                    Lead Recommendations
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Actionable sales recommendations based on lead scores and CRM activity
                  </p>
                </div>
              </div>

              {/* Recommendations Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5">

                <KpiCard title="High Priority" value={highLeads.length} />
                <KpiCard title="Medium Priority" value={mediumLeads.length} />
                <KpiCard title="Low Priority" value={lowLeads.length} />
              </div>

              <div className="px-5 pb-5 space-y-6">
                {prioritySections.map((section) => {
                  const groups = groupRecommendations(section.leads);

                  return (
                    <section key={section.title}>
                      <div className="mb-3">
                        <h3 className={`text-lg font-bold ${section.color}`}>
                          {section.title} ({section.leads.length})
                        </h3>
                        <p className="text-sm text-slate-500 mt-1">
                          {section.description}
                          {section.target != null
                            ? ` Target score: ${section.target}/100.`
                            : ""}
                        </p>
                      </div>

                      {section.leads.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 p-4 text-sm text-slate-500">
                          No leads in this priority group.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {groups.map((group) => (
                            <details
                              key={`${group.bucket}::${group.recommended_action}`}
                              className="group rounded-xl border border-slate-200 bg-white"
                            >
                              <summary className="cursor-pointer list-none p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                                <div className="flex-1">
                                  <h4 className="font-semibold text-slate-800">
                                    {group.bucket}
                                  </h4>
                                  <p className="text-sm text-slate-500 mt-1">
                                    {group.leads.length} lead
                                    {group.leads.length === 1 ? "" : "s"} Â·
                                    {" "}Click to view customers and scores
                                  </p>
                                </div>
                                <span className="text-sm font-medium text-blue-700">
                                  View leads â†“
                                </span>
                              </summary>

                              <div className="border-t border-slate-100 p-4">
                                <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 mb-4">
                                  <p className="text-xs uppercase tracking-wide font-semibold text-blue-800">
                                    Recommended action for this group
                                  </p>
                                  <p className="text-sm text-slate-700 mt-2">
                                    {group.recommended_action}
                                  </p>
                                </div>

                                <div className="overflow-x-auto">
                                  <table className="w-full text-sm">
                                    <thead className="bg-slate-50">
                                      <tr>
                                        <th className="text-left p-3">Lead ID</th>
                                        <th className="text-left p-3">Customer</th>
                                        <th className="text-left p-3">Score</th>
                                        <th className="text-left p-3">Priority</th>
                                        <th className="text-left p-3">Points to target</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {group.leads.map((lead, index) => {
                                        const score = Number(lead.lead_score ?? 0);
                                        const gap =
                                          section.target == null
                                            ? null
                                            : Math.max(0, section.target - score);

                                        return (
                                          <tr
                                            key={lead.lead_id ?? lead.id ?? index}
                                            className="border-t border-slate-100"
                                          >
                                            <td className="p-3">
                                              #{lead.lead_id ?? lead.id ?? "â€”"}
                                            </td>
                                            <td className="p-3 font-medium text-slate-800">
                                              {lead.customer ||
                                                lead.customer_name ||
                                                "Unnamed customer"}
                                            </td>
                                            <td className="p-3">{score}/100</td>
                                            <td className="p-3">
                                              <PriorityBadge priority={lead.priority} />
                                            </td>
                                            <td className="p-3">
                                              {gap == null
                                                ? "Focus on conversion"
                                                : gap === 0
                                                  ? "Target reached"
                                                  : `${gap} points`}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </details>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          );
        })()}





        {/* ================================================== */}
        {/* LEAD CONVERSION PREDICTION */}
        {/* ================================================== */}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">

          {/* Conversion Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">

            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-[#0088ff]" />

              <div>
                <h2 className="font-bold text-slate-800">
                  Lead Conversion Prediction
                </h2>

                <p className="text-xs text-slate-500 mt-1">
                  Logistic Regression based conversion probability
                </p>
              </div>
            </div>

            {/* Conversion Slicers */}
            <div className="flex items-center gap-3 flex-wrap">

              {/* Prediction Slicer */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-600">
                  Prediction
                </label>

                <select
                  value={selectedPrediction}
                  onChange={(e) =>
                    setSelectedPrediction(e.target.value)
                  }
                  className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="All">All</option>
                  <option value="Likely">Likely</option>
                  <option value="Unlikely">Unlikely</option>
                </select>
              </div>

              {/* Conversion Class Slicer */}
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-600">
                  Conversion Class
                </label>

                <select
                  value={selectedConversionClass}
                  onChange={(e) =>
                    setSelectedConversionClass(e.target.value)
                  }
                  className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="All">All</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

            </div>

          </div>

          {/* Conversion Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5">

            <ConversionCard
              title="High Conversion"
              value={highConversionCount}
            />

            <ConversionCard
              title="Medium Conversion"
              value={mediumConversionCount}
            />

            <ConversionCard
              title="Low Conversion"
              value={lowConversionCount}
            />

          </div>

          {/* Conversion Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">

              <thead className="bg-slate-50">
                <tr>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Lead ID
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Customer
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Conversion Probability
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Prediction
                  </th>

                  <th className="text-left px-5 py-3 font-semibold text-slate-600">
                    Conversion Class
                  </th>

                </tr>
              </thead>

              <tbody>
                {filteredConversionPredictions.length > 0 ? (
                  filteredConversionPredictions.map((lead) => (
                    <tr
                      key={lead.lead_id}
                      className="border-t border-slate-100 hover:bg-slate-50"
                    >

                      <td className="px-5 py-3 font-medium text-slate-700">
                        #{lead.lead_id}
                      </td>

                      <td className="px-5 py-3 font-medium text-slate-700">
                        {getCustomerName(lead.lead_id)}
                      </td>

                      <td className="px-5 py-3 font-semibold text-slate-800">
                        {(
                          lead.conversion_probability * 100
                        ).toFixed(2)}
                        %
                      </td>

                      <td className="px-5 py-3">
                        <PredictionBadge
                          prediction={
                            lead.conversion_prediction
                          }
                        />
                      </td>

                      <td className="px-5 py-3">
                        <ConversionBadge
                          classification={
                            lead.conversion_class
                          }
                        />
                      </td>

                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan="5"
                      className="px-5 py-8 text-center text-slate-500"
                    >
                      No conversion predictions found for the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>

        </div>

      </div>
    </div>
  );
}


/* ================================================== */
/* REUSABLE UI COMPONENTS */
/* ================================================== */

function KpiCard({ title, value }) {
  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
      <p className="text-sm font-medium text-slate-500">
        {title}
      </p>

      <p className="text-2xl font-bold text-slate-800 mt-2">
        {value}
      </p>
    </div>
  );
}


function ConversionCard({ title, value }) {
  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
      <p className="text-sm font-medium text-slate-500">
        {title}
      </p>

      <p className="text-2xl font-bold text-slate-800 mt-1">
        {value}
      </p>
    </div>
  );
}


function PriorityBadge({ priority }) {
  const classes = {
    High: "bg-red-50 text-red-700 border-red-200",
    Medium: "bg-amber-50 text-amber-700 border-amber-200",
    Low: "bg-slate-50 text-slate-600 border-slate-200",
  };

  return (
    <span
      className={`inline-flex px-3 py-1 rounded-full border text-xs font-semibold ${classes[priority] || classes.Low
        }`}
    >
      {priority}
    </span>
  );
}


function PredictionBadge({ prediction }) {
  return (
    <span
      className={`inline-flex px-3 py-1 rounded-full border text-xs font-semibold ${prediction === 1
        ? "bg-green-50 text-green-700 border-green-200"
        : "bg-slate-50 text-slate-600 border-slate-200"
        }`}
    >
      {prediction === 1 ? "Likely" : "Unlikely"}
    </span>
  );
}


function ConversionBadge({ classification }) {
  const classes = {
    High: "bg-red-50 text-red-700 border-red-200",
    Medium: "bg-amber-50 text-amber-700 border-amber-200",
    Low: "bg-slate-50 text-slate-600 border-slate-200",
  };

  return (
    <span
      className={`inline-flex px-3 py-1 rounded-full border text-xs font-semibold ${classes[classification] || classes.Low
        }`}
    >
      {classification}
    </span>
  );
}



function getScoreBand(score) {
  const value = Number(score ?? 0);
  if (value >= 70) return "High";
  if (value >= 40) return "Medium";
  return "Low";
}

function getConversionBand(probability) {
  const value = Number(probability ?? 0);
  if (value >= 0.70) return "High";
  if (value >= 0.40) return "Medium";
  return "Low";
}

function groupRecommendations(leads = []) {
  const groups = new Map();

  leads.forEach((lead) => {
    // Use the backend's bucket and recommended action.
    const bucket = lead.bucket || "Other Recommendations";
    const recommendedAction =
      lead.recommended_action ||
      "Review the lead record and determine the next sales step.";

    // Group by bucket and action so different actions are
    // never accidentally displayed as one group.
    const groupKey = `${bucket}::${recommendedAction}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        bucket,
        recommended_action: recommendedAction,
        leads: [],
      });
    }

    groups.get(groupKey).leads.push(lead);
  });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      leads: group.leads.sort(
        (a, b) =>
          Number(a.lead_score ?? 0) -
          Number(b.lead_score ?? 0)
      ),
    }))
    .sort((a, b) => b.leads.length - a.leads.length);
}
