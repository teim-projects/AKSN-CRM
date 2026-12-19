import React, { useState, useEffect, useMemo } from "react";
import { MdClose } from "react-icons/md";
import Swal from "sweetalert2";
import SearchableSelect from "../common/SearchableSelect";

const FEEDBACK_STAGE_OPTIONS = [
  { value: "post_setup", label: "Post-Setup / Onboarding" },
  { value: "after_support", label: "After Support / Training / Visit" },
  { value: "renewal_check_in", label: "During AMC / TSS Renewal Check-In" },
  { value: "routine_check_in", label: "Routine Account Check-In" },
];

const DESIGNATION_OPTIONS = [
  { value: "owner", label: "Owner / Proprietor / Director" },
  { value: "accountant", label: "Accountant / Accounts Team" },
  { value: "admin", label: "Admin / Operations / Purchase" },
  { value: "it_coordinator", label: "IT / System Coordinator" },
  { value: "other", label: "Other" },
];

const OVERALL_RATING_OPTIONS = [
  { value: 5, label: "5 – Very Satisfied (Seamless experience)" },
  { value: 4, label: "4 – Satisfied (Good overall, minor scope)" },
  { value: 3, label: "3 – Neutral / Average" },
  { value: 2, label: "2 – Dissatisfied (Facing friction or delays)" },
  { value: 1, label: "1 – Very Dissatisfied (Serious issue / unhappy)" },
];

const SUPPORT_RATING_OPTIONS = [
  { value: "", label: "Not applicable" },
  { value: 5, label: "5 – Very Fast & Helpful" },
  { value: 4, label: "4 – Good & Timely" },
  { value: 3, label: "3 – Acceptable / Average" },
  { value: 2, label: "2 – Slow / Needed Repeated Follow-Up" },
  { value: 1, label: "1 – Poor / Unresolved" },
];

const PRODUCT_FIT_OPTIONS = [
  { value: "", label: "Not applicable" },
  { value: 5, label: "5 – Fits Perfectly" },
  { value: 4, label: "4 – Mostly Fits" },
  { value: 3, label: "3 – Manageable, With Some Workarounds" },
  { value: 2, label: "2 – Tight / Limiting Daily Work" },
  { value: 1, label: "1 – Poor Fit" },
];

const RENEWAL_INTENT_OPTIONS = [
  {
    value: "interested_upgrading",
    label: "Interested in Upgrading (More users, higher tier, multi-year, or add-ons)",
  },
  { value: "likely_renew", label: "Likely to Renew Current Plan" },
  {
    value: "budget_timing_hold",
    label: "Budget / Timing Hold (Needs smaller/paced option, EMI, or later follow-up)",
  },
  {
    value: "at_risk",
    label: "At Risk / Hesitant to Renew (Dissatisfied or comparing alternatives)",
  },
];

const PRIMARY_NEED_OPTIONS = [
  { value: "no_specific_need", label: "No specific new requirement mentioned" },
  { value: "multi_user", label: "Multi-User / Simultaneous Office Access" },
  { value: "remote_cloud", label: "Remote / Cloud / Multi-Branch Access" },
  { value: "mobile_reports", label: "Mobile Reports & Live Tracking (Biz Analyst)" },
  { value: "whatsapp_sharing", label: "Direct WhatsApp Invoice / Reminder Sharing" },
  { value: "faster_entry", label: "Faster Invoice / Document Entry (Docs by Ira)" },
  { value: "cloud_backup", label: "Automated Cloud Data Backup (TallyDrive)" },
];

const BUDGET_SENTIMENT_OPTIONS = [
  { value: "not_discussed", label: "Not discussed" },
  { value: "budget_available", label: "Budget available / open to commercial discussion" },
  { value: "tight_budget", label: "Tight budget / prefers lower cost, phased steps, or EMI" },
  { value: "no_immediate_budget", label: "No immediate budget" },
];

const EMPTY_FORM = {
  customer_id: "",
  feedback_stage: "",
  product_id: "",
  amc_contract_id: "",
  contact_name: "",
  designation: "",
  overall_rating: "",
  support_rating: "",
  product_fit_rating: "",
  issue_resolved: true,
  renewal_or_upgrade_intent: "",
  primary_need_area: "",
  budget_sentiment: "",
  comments: "",
};

const mapCustomerOption = (c) => ({
  value: c.id,
  label: c.customer_code ? `${c.customer_code} — ${c.name}` : c.name || `Customer #${c.id}`,
  raw: c,
});

const mapProductOption = (p) => ({
  value: p.id,
  label: p.name || `Product #${p.id}`,
  raw: p,
});

export default function AddFeedbackForm({
  open,
  onClose,
  onSuccess,
  feedback = null,
}) {
  const isEdit = Boolean(feedback?.id);

  const BASE_API = (import.meta.env.VITE_BASE_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
  const FEEDBACK_API_URL = `${BASE_API}/api/ai-feedback/feedbacks/`;
  const CUSTOMER_API_URL = `${BASE_API}/lead/customer/`;
  const PRODUCT_API_URL = `${BASE_API}/product/products/?is_active=true`;
  const AMC_API_URL = `${BASE_API}/lead/amc/contracts/`;

  const token = useMemo(
    () =>
      localStorage.getItem("access") ||
      localStorage.getItem("access_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("authToken") ||
      "",
    []
  );

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [amcContracts, setAmcContracts] = useState([]);
  const [selectedCustomerOption, setSelectedCustomerOption] = useState(null);
  const [selectedProductOption, setSelectedProductOption] = useState(null);
  const [loadingAmc, setLoadingAmc] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Reset / populate form when modal opens
  useEffect(() => {
    if (!open) return;

    if (feedback) {
      setFormData({
        customer_id: feedback.customer_id ?? "",
        feedback_stage: feedback.feedback_stage ?? "",
        product_id: feedback.product_id ?? "",
        amc_contract_id: feedback.amc_contract_id ?? "",
        contact_name: feedback.contact_name ?? "",
        designation: feedback.designation ?? "",
        overall_rating: feedback.overall_rating ?? "",
        support_rating: feedback.support_rating ?? "",
        product_fit_rating: feedback.product_fit_rating ?? "",
        issue_resolved: feedback.issue_resolved ?? true,
        renewal_or_upgrade_intent: feedback.renewal_or_upgrade_intent ?? "",
        primary_need_area: feedback.primary_need_area ?? "",
        budget_sentiment: feedback.budget_sentiment ?? "",
        comments: feedback.comments ?? "",
      });
      setSelectedCustomerOption(
        feedback.customer_details ? mapCustomerOption(feedback.customer_details) : null
      );
      setSelectedProductOption(
        feedback.product_details ? mapProductOption(feedback.product_details) : null
      );
    } else {
      setFormData(EMPTY_FORM);
      setSelectedCustomerOption(null);
      setSelectedProductOption(null);
      setAmcContracts([]);
    }
  }, [open, feedback]);

  // Load initial 100 customers & active products when modal opens
  useEffect(() => {
    if (!open) return;

    fetch(`${CUSTOMER_API_URL}?limit=100`, { headers: authHeaders })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
        setCustomers(list);
      })
      .catch(() => setCustomers([]));

    fetch(`${PRODUCT_API_URL}&limit=100`, { headers: authHeaders })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
        setProducts(list);
      })
      .catch(() => setProducts([]));
  }, [open, CUSTOMER_API_URL, PRODUCT_API_URL, authHeaders]);

  // Fetch AMC contracts scoped to chosen customer
  useEffect(() => {
    if (!open || !formData.customer_id) {
      setAmcContracts([]);
      return;
    }
    setLoadingAmc(true);
    fetch(`${AMC_API_URL}?customer=${encodeURIComponent(formData.customer_id)}&limit=100`, {
      headers: authHeaders,
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
        setAmcContracts(list);
      })
      .catch(() => setAmcContracts([]))
      .finally(() => setLoadingAmc(false));
  }, [open, formData.customer_id, AMC_API_URL, authHeaders]);

  const handleCustomerChange = (opt) => {
    const newCustId = opt ? opt.value : "";
    const autoContact = opt?.raw?.contact_person || "";
    setSelectedCustomerOption(opt || null);
    setFormData((prev) => ({
      ...prev,
      customer_id: newCustId,
      amc_contract_id: "",
      contact_name: prev.contact_name && isEdit ? prev.contact_name : autoContact || prev.contact_name,
    }));
  };

  const handleProductChange = (opt) => {
    setSelectedProductOption(opt || null);
    setFormData((prev) => ({
      ...prev,
      product_id: opt ? opt.value : "",
    }));
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.customer_id) {
      Swal.fire("Required", "Please select a Customer.", "warning");
      return;
    }
    if (!formData.feedback_stage) {
      Swal.fire("Required", "Please select a Feedback Stage.", "warning");
      return;
    }
    if (!formData.overall_rating) {
      Swal.fire("Required", "Please provide an Overall Satisfaction rating.", "warning");
      return;
    }
    if (!formData.renewal_or_upgrade_intent) {
      Swal.fire("Required", "Please select the Customer's Renewal / Upgrade Intent.", "warning");
      return;
    }

    const payload = {
      customer_id: Number(formData.customer_id),
      feedback_stage: formData.feedback_stage,
      product_id: formData.product_id ? Number(formData.product_id) : null,
      amc_contract_id: formData.amc_contract_id ? Number(formData.amc_contract_id) : null,
      contact_name: formData.contact_name.trim(),
      designation: formData.designation || "",
      overall_rating: Number(formData.overall_rating),
      support_rating: formData.support_rating ? Number(formData.support_rating) : null,
      product_fit_rating: formData.product_fit_rating ? Number(formData.product_fit_rating) : null,
      issue_resolved: Boolean(formData.issue_resolved),
      renewal_or_upgrade_intent: formData.renewal_or_upgrade_intent,
      primary_need_area: formData.primary_need_area || "",
      budget_sentiment: formData.budget_sentiment || "",
      comments: formData.comments.trim(),
    };

    setSubmitting(true);
    try {
      const url = isEdit ? `${FEEDBACK_API_URL}${feedback.id}/` : FEEDBACK_API_URL;
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const firstMsg =
          typeof errData === "object" && errData !== null
            ? Object.entries(errData)
                .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
                .join(" | ")
            : "Failed to save feedback.";
        throw new Error(firstMsg || "Failed to save feedback.");
      }

      const savedData = await res.json();
      Swal.fire({
        icon: "success",
        text: isEdit ? "Customer feedback updated successfully" : "Customer feedback added successfully",
        timer: 1400,
        showConfirmButton: false,
      });

      if (onSuccess) onSuccess(savedData);
      if (onClose) onClose();
    } catch (err) {
      Swal.fire("Error", err.message || "Could not save customer feedback.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in font-sans">
      <div className="bg-white rounded-xl shadow-xl border border-slate-100 max-w-3xl w-full mx-auto my-8 relative max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Bar */}
        <div className="bg-white px-6 pt-5 pb-3 border-b border-slate-100 flex justify-between items-start shrink-0">
          <div>
            <h3 className="text-xl font-bold text-slate-900">
              {isEdit ? "Edit Customer Feedback" : "Add Customer Feedback"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Capture account context, service experience ratings, and renewal / expansion signals
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <MdClose size={20} />
          </button>
        </div>

        {/* Form Main Body */}
        <form id="add-feedback-modal-form" onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto flex-1 space-y-6 scrollbar-thin text-slate-800">
            {/* PART A */}
            <div className="space-y-3.5">
              <div className="border-b border-slate-100 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Part A: Context &amp; Who Answered
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Customer <span className="text-rose-500">*</span>
                  </label>
                  <SearchableSelect
                    value={formData.customer_id}
                    selectedOption={selectedCustomerOption}
                    onChange={handleCustomerChange}
                    fetchUrl={CUSTOMER_API_URL}
                    token={token}
                    initialOptions={customers.map(mapCustomerOption)}
                    mapOption={mapCustomerOption}
                    placeholder="Search customer by code or name..."
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Feedback Stage / Occasion <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="feedback_stage"
                    value={formData.feedback_stage}
                    onChange={handleFieldChange}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select feedback stage...</option>
                    {FEEDBACK_STAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Product Discussed <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <SearchableSelect
                    value={formData.product_id}
                    selectedOption={selectedProductOption}
                    onChange={handleProductChange}
                    fetchUrl={PRODUCT_API_URL}
                    token={token}
                    initialOptions={products.map(mapProductOption)}
                    mapOption={mapProductOption}
                    placeholder="General / Whole Account"
                    isClearable
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    AMC Contract <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="amc_contract_id"
                    value={formData.amc_contract_id}
                    onChange={handleFieldChange}
                    disabled={!formData.customer_id || loadingAmc}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">
                      {loadingAmc ? "Loading contracts..." : "Not tied to an AMC contract"}
                    </option>
                    {amcContracts.map((amc) => (
                      <option key={amc.id} value={amc.id}>
                        {amc.contract_id} ({amc.amc_type_display || amc.amc_type} · {amc.status_display || amc.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Contact Name <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    name="contact_name"
                    value={formData.contact_name}
                    onChange={handleFieldChange}
                    placeholder="e.g., Rajesh Sharma"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Respondent Role / Designation{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="designation"
                    value={formData.designation}
                    onChange={handleFieldChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select designation...</option>
                    {DESIGNATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* PART B */}
            <div className="space-y-3.5">
              <div className="border-b border-slate-100 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Part B: Experience Ratings
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Overall, how satisfied are you with our product and service?{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="overall_rating"
                    value={formData.overall_rating}
                    onChange={handleFieldChange}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select overall rating (1–5)...</option>
                    {OVERALL_RATING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Support / Onboarding / Visit Quality{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="support_rating"
                    value={formData.support_rating}
                    onChange={handleFieldChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {SUPPORT_RATING_OPTIONS.map((opt) => (
                      <option key={String(opt.value)} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Product Fit for Current Business Needs{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="product_fit_rating"
                    value={formData.product_fit_rating}
                    onChange={handleFieldChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {PRODUCT_FIT_OPTIONS.map((opt) => (
                      <option key={String(opt.value)} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Was your question or issue completely resolved?{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                        formData.issue_resolved === true
                          ? "border-emerald-500 bg-emerald-50/70 text-emerald-900"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="issue_resolved"
                        checked={formData.issue_resolved === true}
                        onChange={() => setFormData((prev) => ({ ...prev, issue_resolved: true }))}
                        className="accent-emerald-600"
                      />
                      <span className="text-xs font-semibold">Yes — No pending issue</span>
                    </label>

                    <label
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                        formData.issue_resolved === false
                          ? "border-rose-500 bg-rose-50/70 text-rose-900"
                          : "border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="issue_resolved"
                        checked={formData.issue_resolved === false}
                        onChange={() => setFormData((prev) => ({ ...prev, issue_resolved: false }))}
                        className="accent-rose-600"
                      />
                      <span className="text-xs font-semibold">
                        No — Issue still pending / needs attention
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* PART C */}
            <div className="space-y-3.5">
              <div className="border-b border-slate-100 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Part C: Future Need &amp; Renewal Signal
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Customer Plan for Upcoming Renewal / Expansion{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="renewal_or_upgrade_intent"
                    value={formData.renewal_or_upgrade_intent}
                    onChange={handleFieldChange}
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select renewal / upgrade intent...</option>
                    {RENEWAL_INTENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Biggest New Need / Challenge Mentioned{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="primary_need_area"
                    value={formData.primary_need_area}
                    onChange={handleFieldChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select primary need area...</option>
                    {PRIMARY_NEED_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Budget / Pricing Comfort{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    name="budget_sentiment"
                    value={formData.budget_sentiment}
                    onChange={handleFieldChange}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="">Select budget sentiment...</option>
                    {BUDGET_SENTIMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Customer Comments or Follow-Up Notes{" "}
                    <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    name="comments"
                    rows={3}
                    value={formData.comments}
                    onChange={handleFieldChange}
                    placeholder="Record exact customer remarks, pain points, or follow-up timing..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? isEdit
                  ? "Updating..."
                  : "Saving..."
                : isEdit
                ? "Update Feedback"
                : "Submit Feedback"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
