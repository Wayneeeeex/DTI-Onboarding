import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { requirementStatusLabel } from "../../lib/employeeJourney";
import { useState, useEffect } from "react";
import { Users, FileText, CheckCircle2, AlertCircle, X, ChevronRight, Check, PlayCircle, Loader2, Eye, Filter } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { usePagedList } from "../../hooks/usePagedList";
import { formatShortDate, monthYearOf, MONTH_NAMES } from "../../lib/utils";

// Human labels for the phase criterion types. The raw targetRef is a UUID for
// REQUIREMENT_APPROVED / MODULE_COMPLETED, so it must never be rendered alone.
const CRITERION_LABELS = {
  REQUIREMENT_APPROVED: "Admin review of document:",
  MODULE_COMPLETED: "Module:",
  MILESTONE_COMPLETED: "Milestone:",
  MEETING_COMPLETED: "Coaching session:",
  JOURNAL_MIN_COUNT: "Journal entries:"
};

const MEETING_LABELS = {
  ORIENTATION: "Orientation for New Employees",
  ORIENTATION_1ON1: "1 on 1 Orientation with Onboarding Partner",
  TARGET_SETTING: "Target Setting Meeting",
  COACHING_1MO: "1st Month Coaching",
  COACHING_3MO: "3rd Month Coaching",
  COACHING_6MO: "6th Month Coaching",
  COACHING_1YR: "1st Year Coaching",
  OATH_TAKING: "Oath Taking ceremony"
};

const MODULE_VERB = { QUIZ: "take & pass", VIDEO: "watch & complete", DOCUMENT: "read & complete" };

function critTypeLabel(type) {
  return CRITERION_LABELS[type] || `${type}:`;
}

function critTargetLabel(crit) {
  if (crit.type === "JOURNAL_MIN_COUNT") {
    return `at least ${crit.minCount || 0}`;
  }
  if (crit.type === "REQUIREMENT_APPROVED") {
    return crit.requirementTitle || crit.targetRef;
  }
  if (crit.type === "MODULE_COMPLETED") {
    const verb = MODULE_VERB[crit.moduleType] || "complete";
    return `${crit.moduleTitle || crit.targetRef} (${verb})`;
  }
  if (crit.type === "MEETING_COMPLETED") {
    return MEETING_LABELS[crit.targetRef] || (crit.targetRef || "").replace(/_/g, " ");
  }
  return (crit.targetRef || "").replace(/_/g, " ");
}

export default function SuperviseesPage({ token, role }) {
  const { notify } = useFeedback();
  // Server-paged (opt-in ?page=): 25 supervisees per batch with a
  // "Show more" row. Client-side division/date filters still apply over the
  // accumulated pages, same as before.
  const superviseeList = usePagedList({
    loaderFn: (page, pageSize) => api.supervisor.getSupervisees(token, { page, pageSize }),
    itemsKey: "supervisees",
    pageSize: 25
  });
  const supervisees = superviseeList.items;
  const superviseeMeta = superviseeList.meta;
  const loading = superviseeList.loading && superviseeList.items.length === 0;
  const loadingMore = superviseeList.loadingMore;
  const [loadError, setLoadError] = useState(null);

  async function loadSupervisees(reset) {
    setLoadError(null);
    const res = await (reset ? superviseeList.reset() : superviseeList.loadMore());
    if (!res) {
      setLoadError("Could not load your supervisees. Please make sure they are assigned correctly.");
    }
    return res;
  }

  useEffect(() => {
    loadSupervisees(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  const { isDark } = useTheme();

  // Document approval is an Admin-only action. Supervisors get read-only
  // visibility of progress; ADMIN/DEVELOPER keep the review controls.
  const canApprove = role === "ADMIN" || role === "DEVELOPER";

  // Employee tracking filters (Division + month/year started)
  const [divisionFilter, setDivisionFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");

  // Selected supervisee details for the drill-down panel
  const [selectedId, setSelectedId] = useState(null);
  const [checklistData, setChecklistData] = useState(null);
  const [loadingChecklist, setLoadingChecklist] = useState(false);

  // Quiz Review Modal state
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  // Document Review state
  const [reviewingReq, setReviewingReq] = useState(null);
  const [reviewStatus, setReviewStatus] = useState("APPROVED");
  const [reviewFeedback, setReviewFeedback] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");

  // Milestone completion (admin only) — nothing else can create Milestone rows,
  // so without this a MILESTONE_COMPLETED criterion can never be satisfied.
  const [milestoneBusy, setMilestoneBusy] = useState(null);

  const handleToggleMilestone = async (targetRef, isMet) => {
    if (!selectedId || !targetRef) return;
    setMilestoneBusy(targetRef);
    try {
      await api.admin.setMilestone(token, selectedId, {
        type: targetRef,
        completed: !isMet
      });
      const [chkRes] = await Promise.all([
        api.supervisor.getSuperviseeChecklist(token, selectedId),
        // Refresh the supervisee cards (progress % changed) while keeping the
        // current list position.
        loadSupervisees(true)
      ]);
      setChecklistData(chkRes);
    } catch (err) {
      console.error("[supervisees] setMilestone error:", err);
      notify(err.message || "Failed to update milestone.", "error");
    } finally {
      setMilestoneBusy(null);
    }
  };

  const handleOpenQuizReview = (sub) => {
    setSelectedSubmission(sub);
  };

  const handleViewDocument = async (filePath) => {
    if (!filePath) return;
    try {
      const res = await api.files.getSignedUrl(token, filePath);
      if (res?.signedUrl) {
        window.open(res.signedUrl, "_blank", "noopener,noreferrer");
      } else {
        notify("Unable to create a download link. Please try again.", "error");
      }
    } catch (err) {
      console.warn("[supervisor] failed to get signed URL:", err);
      notify(err?.message || "Unable to open this document. Please try again.", "error");
    }
  };

  const handleOpenDocumentReview = (req) => {
    setReviewError("");
    setReviewingReq(req);
    setReviewStatus(req.status === "REJECTED_NEEDS_REVISION" ? "REJECTED_NEEDS_REVISION" : "APPROVED");
    setReviewFeedback(req.feedback || "");
  };

  const handleSaveReview = async () => {
    if (submittingReview || !canApprove) return;
    setReviewError("");
    if (reviewStatus === "REJECTED_NEEDS_REVISION" && !reviewFeedback.trim()) {
      setReviewError("Explain what the employee needs to correct before requesting a revision.");
      return;
    }
    if (!reviewingReq || !reviewingReq.submissionId) {
      notify("No submission record found for this requirement.", "error");
      return;
    }
    setSubmittingReview(true);
    try {
      // Approvals go through the admin endpoint; the supervisor route now
      // rejects SUPERVISOR with 403.
      await api.admin.reviewSubmission(token, reviewingReq.submissionId, {
        status: reviewStatus,
        feedback: reviewFeedback
      });
      setReviewingReq(null);
      notify(reviewStatus === "APPROVED" ? "Document approved." : "Revision requested. The employee can see your instructions.", "success");
      // A refresh failure must not report the saved review as a failed save.
      const [checklistResult] = await Promise.allSettled([
        api.supervisor.getSuperviseeChecklist(token, selectedId),
        loadSupervisees(true)
      ]);
      if (checklistResult.status === "fulfilled") setChecklistData(checklistResult.value);
      else notify("Review saved, but progress could not be refreshed. Reopen the employee details to retry.", "error");
    } catch (err) {
      console.error("[supervisor] reviewSubmission error:", err);
      setReviewError(err.message || "Failed to submit document review. Your feedback is preserved; please retry.");
    } finally {
      setSubmittingReview(false);
    }
  };

  useEffect(() => {
    if (!selectedId) {
      setChecklistData(null);
      return;
    }
    let cancelled = false;
    async function loadChecklist() {
      setLoadingChecklist(true);
      try {
        const res = await api.supervisor.getSuperviseeChecklist(token, selectedId);
        if (!cancelled) {
          setChecklistData(res);
        }
      } catch (err) {
        console.warn("[supervisor] failed to load checklist:", err);
        notify("Failed to load supervisee checklist details.", "error");
        setSelectedId(null);
      } finally {
        if (!cancelled) setLoadingChecklist(false);
      }
    }
    loadChecklist();
    return () => { cancelled = true; };
  }, [selectedId, token]);

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300, gap: 10, color: C.slate }}>
        <Loader2 className="animate-spin" size={24} />
        <span>Loading supervisees...</span>
      </div>
    );
  }

  // Filter options are derived from the loaded data so they never offer a
  // combination that matches nobody.
  const availableDivisions = [...new Set(supervisees.map(s => (s.division || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const availableYears = [...new Set(supervisees.map(s => monthYearOf(s.startDate).year).filter(Boolean))]
    .sort((a, b) => b - a);

  const filtered = supervisees.filter(s => {
    if (divisionFilter && (s.division || "").trim() !== divisionFilter) return false;
    const { month, year } = monthYearOf(s.startDate);
    // An employee with no recorded start date can only appear under "no filter";
    // filtering by month/year excludes them, which is the expected behaviour.
    if (monthFilter && month !== Number(monthFilter)) return false;
    if (yearFilter && year !== Number(yearFilter)) return false;
    return true;
  });

  const filtersActive = Boolean(divisionFilter || monthFilter || yearFilter);
  const clearFilters = () => { setDivisionFilter(""); setMonthFilter(""); setYearFilter(""); };

  const selectStyle = {
    padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
    fontSize: 12.5, fontFamily: "Figtree, sans-serif", color: C.midnight,
    background: C.canvas, cursor: "pointer", minWidth: 130
  };

  return (
    <div style={{ fontFamily: "Figtree, sans-serif", position: "relative" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
          Employee Progress Tracker
        </h1>
        <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
          {canApprove
            ? "Monitor employee progress, review submitted documents, and record completed milestones."
            : "Monitor your assigned employees, view their submissions, and track coaching progress. Administrators review documents and record milestones."}
        </p>
      </div>

      {loadError && (
        <div style={{
          background: C.redTint, border: "1px solid rgba(212,24,61,0.18)", color: C.red,
          padding: "12px 16px", borderRadius: 12, fontSize: 12, marginBottom: 20
        }}>
          {loadError}
        </div>
      )}

      {supervisees.length > 0 && (
        <div style={{
          display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
          padding: 14, marginBottom: 20, background: C.canvas,
          border: `1px solid ${C.seaFog}`, borderRadius: 14
        }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: C.slate }}>
            <Filter size={14} /> Filters
          </span>

          <select value={divisionFilter} onChange={e => setDivisionFilter(e.target.value)} style={selectStyle}>
            <option value="">All Divisions</option>
            {availableDivisions.map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <select value={monthFilter} onChange={e => setMonthFilter(e.target.value)} style={selectStyle}>
            <option value="">All Months</option>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>{name}</option>
            ))}
          </select>

          <select value={yearFilter} onChange={e => setYearFilter(e.target.value)} style={selectStyle}>
            <option value="">All Years</option>
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>

          {filtersActive && (
            <button
              onClick={clearFilters}
              style={{
                background: "none", border: "none", color: C.signal, cursor: "pointer",
                fontSize: 12, fontWeight: 700, fontFamily: "Figtree, sans-serif",
                display: "inline-flex", alignItems: "center", gap: 4, padding: 0
              }}
            >
              <X size={13} /> Clear
            </button>
          )}

          <span style={{ marginLeft: "auto", fontSize: 12, color: C.slate, fontWeight: 600 }}>
            Showing {filtered.length} of {superviseeMeta.total > supervisees.length ? superviseeMeta.total : supervisees.length}{" "}
            {filtered.length === 1 ? "employee" : "employees"}
          </span>
        </div>
      )}

      {supervisees.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "48px 24px", background: C.canvas, borderRadius: 16,
          border: `1px solid ${C.seaFog}`, color: C.slate
        }}>
          <Users size={40} style={{ margin: "0 auto 12px", color: C.slate, opacity: 0.5 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>No Supervisees Assigned</h3>
          <p style={{ fontSize: 13, margin: 0 }}>Ask an administrator to assign employees to your supervision record.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "48px 24px", background: C.canvas, borderRadius: 16,
          border: `1px solid ${C.seaFog}`, color: C.slate
        }}>
          <Filter size={36} style={{ margin: "0 auto 12px", color: C.slate, opacity: 0.5 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>No matching employees</h3>
          <p style={{ fontSize: 13, margin: 0 }}>No employees match the selected filters.</p>
          <button
            onClick={clearFilters}
            style={{
              marginTop: 14, background: C.signal, color: C.white, border: "none",
              borderRadius: 10, padding: "8px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer"
            }}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: 16 }}>
          {filtered.map(s => {
            const hasRecord = s.progressPercent != null;
            return (
              <div key={s.id} role="button" tabIndex={0} aria-label={`View progress for ${s.fullName}`} onClick={() => setSelectedId(s.id)} onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(s.id); }
              }} style={{
                background: C.canvas, borderRadius: 18, border: `1px solid ${C.seaFog}`,
                boxShadow: shadow.card, padding: "20px", cursor: "pointer", transition: "all 0.16s ease",
                display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%"
              }} onMouseEnter={e => {
                e.currentTarget.style.boxShadow = shadow.md;
                e.currentTarget.style.borderColor = C.signal;
              }} onMouseLeave={e => {
                e.currentTarget.style.boxShadow = shadow.card;
                e.currentTarget.style.borderColor = C.seaFog;
              }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <div>
                      <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 2px" }}>{s.fullName}</h3>
                      <p style={{ fontSize: 11, color: C.slate, margin: 0 }}>{s.email} • {s.division || "No Division"}</p>
                    </div>
                    <span style={{
                      background: s.completedAt ? C.tealTint : C.ice,
                      color: s.completedAt ? C.teal : C.signal,
                      padding: "4px 8px", borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: "uppercase"
                    }}>
                      {s.completedAt ? "Done" : s.currentPhase}
                    </span>
                  </div>

                  <div style={{ margin: "14px 0 16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 600, color: C.slate, marginBottom: 6 }}>
                      <span>Overall Progress</span>
                      <span>{s.stepsComplete} of {s.stepsTotal} steps ({s.progressPercent}%)</span>
                    </div>
                    <div style={{ height: 6, background: isDark ? "#263b4d" : "#eceff1", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{
                        width: `${s.progressPercent}%`, height: "100%", background: s.progressPercent === 100 ? C.teal : C.signal,
                        borderRadius: 99, transition: "width 0.4s ease"
                      }} />
                    </div>
                  </div>
                </div>

                <div style={{
                  borderTop: `1px solid ${C.seaFog}`, paddingTop: "12px", display: "flex",
                  justifyContent: "space-between", alignItems: "center", fontSize: 11, color: C.slate
                }}>
                  <span>Start Date: {s.startDate ? formatShortDate(s.startDate) : "Not yet set"}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 3, fontWeight: 700, color: C.signal }}>
                    Checklist Details <ChevronRight size={12} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!filtersActive && !loading && superviseeMeta.hasMore && (
        <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 4px" }}>
          <button
            onClick={() => loadSupervisees(false)}
            disabled={loadingMore}
            style={{
              padding: "9px 20px", borderRadius: 999, border: `1px solid ${C.seaFog}`,
              background: C.canvas, color: C.midnight, fontSize: 12.5, fontWeight: 700,
              fontFamily: "Figtree, sans-serif", cursor: loadingMore ? "wait" : "pointer",
              display: "inline-flex", alignItems: "center", gap: 6
            }}
          >
            {loadingMore ? <Loader2 className="animate-spin" size={14} /> : <ChevronRight size={14} />}
            Show more {Math.max(0, superviseeMeta.total - supervisees.length) > 0
              ? `(${Math.min(25, Math.max(0, superviseeMeta.total - supervisees.length))} remaining)`
              : ""}
          </button>
        </div>
      )}

      {/* Drill-down slide panel / modal */}
      {selectedId && (
        <Dialog label="Employee progress details" onClose={() => setSelectedId(null)} busy={submittingReview || Boolean(milestoneBusy)} backdropStyle={{ background: "transparent", padding: 0 }} style={{ ...{
          position: "fixed", top: 0, right: 0, width: "100%", maxWidth: 640, height: "100vh",
          background: C.canvas, boxShadow: "-6px 0 24px rgba(0,0,0,0.08)", zIndex: 100,
          borderLeft: `1px solid ${C.seaFog}`, display: "flex", flexDirection: "column",
          fontFamily: "Figtree, sans-serif"
        }, position: "relative", top: "auto", right: "auto", margin: "0 0 0 auto", maxHeight: "100vh", borderRadius: 0 }}>
          {/* Header */}
          <div style={{
            padding: "20px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
            justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
          }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0 }}>
                {loadingChecklist ? "Loading details..." : checklistData?.supervisee?.fullName}
              </h2>
              <p style={{ fontSize: 12, color: C.slate, margin: "2px 0 0" }}>
                {!loadingChecklist && `${checklistData?.supervisee?.employeeId || "—"} • ${checklistData?.supervisee?.division || "No Division"}`}
              </p>
            </div>
            <button aria-label="Close employee progress details" disabled={submittingReview || Boolean(milestoneBusy)} onClick={() => setSelectedId(null)} style={{
              background: "none", border: "none", cursor: "pointer", color: C.slate,
              padding: 4, borderRadius: "50%"
            }} onMouseEnter={e => e.currentTarget.style.background = isDark ? "#20344a" : "#e9ecef"}
               onMouseLeave={e => e.currentTarget.style.background = "none"}>
              <X size={20} />
            </button>
          </div>

          {/* Checklist content */}
          <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
            {loadingChecklist ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12, color: C.slate }}>
                <Loader2 className="animate-spin" size={24} />
                <span>Loading checklist details...</span>
              </div>
            ) : checklistData ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {/* Current phase info */}
                <div style={{
                  background: C.ice, border: `1px solid ${C.seaFog}`, borderRadius: 14,
                  padding: "14px 18px", display: "flex", alignItems: "center", gap: 10
                }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: C.signal }} />
                  <span style={{ fontSize: 13, color: C.midnight, fontWeight: 500 }}>
                    Current Active Phase: <strong>{checklistData.supervisee.currentPhase}</strong>
                  </span>
                </div>

                {/* Phases details */}
                {checklistData.checklist?.map(phase => (
                  <div key={phase.id} style={{
                    border: `1px solid ${phase.isCurrent ? C.signal : C.seaFog}`,
                    borderRadius: 16, overflow: "hidden", background: phase.isCurrent ? (isDark ? "#122a40" : "#fbfdff") : C.canvas
                  }}>
                    {/* Phase Header */}
                    <div style={{
                      padding: "16px 20px", borderBottom: `1px solid ${phase.isCurrent ? (isDark ? "#1e3b59" : "#e0eeff") : C.seaFog}`,
                      background: phase.isCurrent ? (isDark ? "#17314d" : C.ice) : (isDark ? "#142436" : C.canvas), display: "flex",
                      justifyContent: "space-between", alignItems: "center"
                    }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 800, color: C.midnight }}>{phase.name}</span>
                          {phase.isCurrent && (
                            <span style={{
                              background: C.signal, color: C.white, fontSize: 9, fontWeight: 700,
                              padding: "2px 6px", borderRadius: 10, textTransform: "uppercase"
                            }}>
                              Current
                            </span>
                          )}
                        </div>
                        {phase.description && <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>{phase.description}</p>}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, textAlign: "right" }}>
                        <div>Reqs: {phase.completedReqs}/{phase.totalReqs}</div>
                        <div>Criteria: {phase.completedCrits}/{phase.totalCrits}</div>
                      </div>
                    </div>

                    {/* Phase Items (Requirements and Criteria) */}
                    <div style={{ padding: "16px 20px" }}>
                      {/* Requirements */}
                      {phase.requirements.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                          <h4 style={{ fontSize: 12, fontWeight: 700, color: C.midnight, margin: "0 0 10px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                            Document Requirements
                          </h4>
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            {phase.requirements.map(req => {
                              const isApproved = req.status === "APPROVED";
                              const isPending = req.status === "PENDING";
                              const isRejected = req.status === "REJECTED_NEEDS_REVISION";

                              return (
                                <div key={req.id} style={{
                                  display: "flex", flexDirection: "column", gap: 8,
                                  padding: "12px 14px", background: isDark ? "#142436" : "#f8f9fa", borderRadius: 10, fontSize: 12
                                }}>
                                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                      <FileText size={16} color={isApproved ? C.teal : isPending ? C.signal : C.slate} />
                                      <span style={{ fontWeight: 600, color: C.midnight }}>{req.title}</span>
                                    </div>
                                    <span style={{
                                      fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10,
                                      background: isApproved ? C.tealTint : isPending ? C.ice : isRejected ? C.redTint : (isDark ? "#21364a" : "#e2e8f0"),
                                      color: isApproved ? C.teal : isPending ? C.signal : isRejected ? C.red : C.slate
                                    }}>
                                      {requirementStatusLabel(req.status, req.type)}
                                    </span>
                                  </div>

                                  {/* Read-only note for supervisors: approval moved to admins. */}
                                  {req.submissionId && !canApprove && isPending && (
                                    <div style={{ fontSize: 11, color: C.slate, fontStyle: "italic" }}>
                                      Awaiting admin approval
                                    </div>
                                  )}

                                  {req.filePath && (
                                    <div style={{
                                      display: "flex", alignItems: "center", justifyContent: "space-between",
                                      paddingTop: 6, borderTop: `1px solid ${isDark ? "#20344a" : "#e9ecef"}`
                                    }}>
                                      <button disabled={submittingReview || Boolean(milestoneBusy)}
                                        onClick={() => handleViewDocument(req.filePath)}
                                        style={{
                                          background: "none", border: "none", color: C.signal, cursor: "pointer",
                                          fontSize: 11, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4, padding: 0
                                        }}
                                      >
                                        <Eye size={13} /> View Uploaded PDF
                                      </button>

                                      {req.submissionId && canApprove && (
                                        <button disabled={submittingReview || Boolean(milestoneBusy)}
                                          onClick={() => handleOpenDocumentReview(req)}
                                          style={{
                                            background: isPending ? C.signal : (isDark ? "#21364a" : "#e2e8f0"),
                                            color: isPending ? C.white : C.midnight,
                                            border: "none", borderRadius: 6, padding: "4px 10px", fontSize: 11, fontWeight: 600,
                                            cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4
                                          }}
                                        >
                                          <CheckCircle2 size={12} /> {isPending ? "Review document" : "Edit review"}
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {req.feedback && (
                                    <div style={{
                                      fontSize: 11, color: isDark ? "#94a3b8" : "#64748b", fontStyle: "italic",
                                      background: isDark ? "#0f1c2a" : "#ffffff", padding: "6px 10px", borderRadius: 6,
                                      borderLeft: `3px solid ${isApproved ? C.teal : C.red}`
                                    }}>
                                      Feedback: "{req.feedback}"
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Criteria */}
                      {phase.criteria.length > 0 && (
                        <div>
                          <h4 style={{ fontSize: 12, fontWeight: 700, color: C.midnight, margin: "0 0 10px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                            Phase Advancement Criteria
                          </h4>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {phase.criteria.map(crit => {
                              const isMilestone = crit.type === "MILESTONE_COMPLETED";
                              return (
                              <div key={crit.id} style={{
                                display: "flex", alignItems: "center", justifyContent: "space-between",
                                gap: 10, padding: "8px 12px", background: isDark ? "#142436" : "#f8f9fa", borderRadius: 8, fontSize: 12
                              }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                                  {crit.isMet ? (
                                    <CheckCircle2 size={14} color={C.teal} style={{ flexShrink: 0 }} />
                                  ) : (
                                    <PlayCircle size={14} color={C.slate} style={{ flexShrink: 0 }} />
                                  )}
                                  <span style={{ color: C.midnight, minWidth: 0 }}>
                                    {critTypeLabel(crit.type)}{" "}
                                    <strong>{critTargetLabel(crit)}</strong>
                                  </span>
                                  {crit.orphan && (
                                    <span title={`No matching record for ${crit.targetRef}`} style={{
                                      fontSize: 9, fontWeight: 800, padding: "1px 6px", borderRadius: 8,
                                      background: C.redTint, color: C.red, flexShrink: 0
                                    }}>
                                      MISCONFIGURED
                                    </span>
                                  )}
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                                  {isMilestone && canApprove && (
                                    <button
                                      onClick={() => handleToggleMilestone(crit.targetRef, crit.isMet)}
                                      disabled={(submittingReview || Boolean(milestoneBusy)) || (milestoneBusy === crit.targetRef)}
                                      style={{
                                        background: crit.isMet ? (isDark ? "#21364a" : "#e2e8f0") : C.signal,
                                        color: crit.isMet ? C.midnight : C.white,
                                        border: "none", borderRadius: 6, padding: "3px 10px",
                                        fontSize: 10, fontWeight: 700, cursor: milestoneBusy === crit.targetRef ? "default" : "pointer",
                                        display: "inline-flex", alignItems: "center", gap: 4
                                      }}
                                    >
                                      {milestoneBusy === crit.targetRef
                                        ? <Loader2 size={11} className="animate-spin" />
                                        : (crit.isMet ? "Undo" : "Mark done")}
                                    </button>
                                  )}
                                  <span style={{
                                    fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10,
                                    background: crit.isMet ? C.tealTint : (isDark ? "#21364a" : "#e2e8f0"),
                                    color: crit.isMet ? C.teal : C.slate,
                                    whiteSpace: "nowrap"
                                  }}>
                                    {crit.isMet ? (crit.completedDate ? `Met · ${formatShortDate(crit.completedDate)}` : "Met") : "Unmet"}
                                  </span>
                                </div>
                              </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {phase.requirements.length === 0 && phase.criteria.length === 0 && (
                        <div style={{ fontSize: 12, color: C.slate, fontStyle: "italic", textAlign: "center", padding: "8px 0" }}>
                          No advancement criteria defined for this phase.
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Quiz Submissions Review */}
                {checklistData.quizSubmissions && checklistData.quizSubmissions.length > 0 && (
                  <div style={{
                    border: `1px solid ${C.seaFog}`, borderRadius: 16, overflow: "hidden", background: C.canvas
                  }}>
                    <div style={{
                      padding: "16px 20px", borderBottom: `1px solid ${C.seaFog}`, background: isDark ? "#142436" : C.canvas
                    }}>
                      <h3 style={{ fontSize: 14, fontWeight: 800, color: C.midnight, margin: 0 }}>
                        Modules
                      </h3>
                      <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>
                        Review details and double-check answers submitted by the employee.
                      </p>
                    </div>
                    <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
                      {checklistData.quizSubmissions.map(sub => (
                        <div key={sub.id} style={{
                          border: `1px solid ${C.seaFog}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10
                        }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                {sub.quiz?.title || "Orientation Quiz"}
                              </div>
                              <div style={{ fontSize: 11, color: C.slate, marginTop: 2 }}>
                                Completed on: {new Date(sub.submittedAt).toLocaleDateString()}
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <span style={{
                                fontSize: 12, fontWeight: 800, color: sub.passed ? C.teal : C.red
                              }}>
                                Score: {sub.score}% ({sub.passed ? "PASSED" : "FAILED"})
                              </span>
                              <button disabled={submittingReview || Boolean(milestoneBusy)}
                                onClick={() => handleOpenQuizReview(sub)}
                                style={{
                                  padding: "5px 10px", borderRadius: 6, border: `1px solid ${C.signal}`,
                                  background: "none", color: C.signal, fontSize: 11, fontWeight: 700, cursor: "pointer"
                                }}
                              >
                                Review Answers
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </Dialog>
      )}

      {/* Quiz Answers Review Modal */}
      {selectedSubmission && (
        <Dialog label="Quiz submission answers" onClose={() => setSelectedSubmission(null)} busy={false} backdropStyle={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100,
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 20, boxShadow: shadow.xl,
            width: "100%", maxWidth: 600, maxHeight: "80vh", display: "flex", flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                  Review Quiz Submission
                </h3>
                <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>
                  {selectedSubmission.quiz?.title || "Orientation Quiz"} — Score: {selectedSubmission.score}%
                </p>
              </div>
              <button aria-label="Close quiz submission answers" onClick={() => setSelectedSubmission(null)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate }}>
                ✕
              </button>
            </div>

            {/* Questions Review list */}
            <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              {(selectedSubmission.quiz?.questions || []).map((q, qIdx) => {
                const employeeAns = selectedSubmission.answers?.[qIdx];
                let isCorrect = false;
                
                if (q.type === 'multiple-choice' || !q.type) {
                  isCorrect = Number(employeeAns) === Number(q.answerIndex);
                } else {
                  isCorrect = employeeAns && q.correctAnswerText && String(employeeAns).trim().toLowerCase() === String(q.correctAnswerText).trim().toLowerCase();
                }

                return (
                  <div key={qIdx} style={{
                    padding: 14, border: `1px solid ${isCorrect ? C.teal : C.red}44`,
                    borderRadius: 12, background: isCorrect ? C.tealTint : C.redTint
                  }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ color: isCorrect ? C.teal : C.red, fontWeight: 800 }}>
                        {isCorrect ? "✓" : "✗"}
                      </span>
                      {qIdx + 1}. {q.question}
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 18 }}>
                        {q.options.map((opt, oIdx) => {
                          const isEmployeeSelected = Number(employeeAns) === oIdx;
                          const isAnswerKey = Number(q.answerIndex) === oIdx;
                          return (
                            <div key={oIdx} style={{
                              fontSize: 12, padding: "4px 8px", borderRadius: 6,
                              color: isAnswerKey ? C.teal : isEmployeeSelected ? C.red : C.slate,
                              background: isAnswerKey ? C.tealTint : isEmployeeSelected ? C.redTint : "none",
                              fontWeight: (isAnswerKey || isEmployeeSelected) ? 700 : 400
                            }}>
                              {opt} {isAnswerKey && " (Correct Key)"} {isEmployeeSelected && !isAnswerKey && " (Employee Selected)"}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ paddingLeft: 18, fontSize: 12 }}>
                        <div style={{ color: C.midnight }}>
                          <strong>Employee Answer:</strong> <span style={{ color: isCorrect ? C.teal : C.red }}>{employeeAns || "(No Answer)"}</span>
                        </div>
                        <div style={{ color: C.slate, marginTop: 4 }}>
                          <strong>Answer Key:</strong> <span style={{ color: C.teal }}>{q.correctAnswerText}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}` }}>
              <button aria-label="Close quiz submission answers" onClick={() => setSelectedSubmission(null)} style={{
                width: "100%", padding: 10, borderRadius: 10, border: "none",
                background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                Close Review
              </button>
            </div>
          </Dialog>
      )}

      {/* Document Review Modal */}
      {reviewingReq && (
        <Dialog label="Review employee document" onClose={() => setReviewingReq(null)} busy={submittingReview} backdropStyle={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh",
          background: "rgba(0, 0, 0, 0.45)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20
        }} style={{
            background: C.canvas, borderRadius: 20, maxWidth: 520, width: "100%",
            boxShadow: shadow.xl, border: `1px solid ${C.seaFog}`, overflow: "hidden",
            fontFamily: "Figtree, sans-serif"
          }}>
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`,
              display: "flex", justifyContent: "space-between", alignItems: "center"
            }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                  Review employee document
                </h3>
                <p style={{ fontSize: 12, color: C.slate, margin: "2px 0 0" }}>
                  {checklistData?.supervisee?.fullName} — {reviewingReq.title}
                </p>
              </div>
              <button aria-label="Close review employee document" disabled={submittingReview} onClick={() => setReviewingReq(null)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              {reviewingReq.filePath && (
                <div style={{
                  background: isDark ? "#142436" : C.ice, border: `1px solid ${C.seaFog}`, borderRadius: 12,
                  padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between"
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.midnight, fontWeight: 500 }}>
                    <FileText size={18} color={C.signal} />
                    <span>Uploaded Document File</span>
                  </div>
                  <button disabled={submittingReview}
                    onClick={() => handleViewDocument(reviewingReq.filePath)}
                    style={{
                      background: C.signal, color: C.white, border: "none", borderRadius: 8,
                      padding: "6px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer",
                      display: "inline-flex", alignItems: "center", gap: 6
                    }}
                  >
                    <Eye size={14} /> View File
                  </button>
                </div>
              )}

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: C.midnight, display: "block", marginBottom: 8 }}>
                  Review Status Decision
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <button disabled={submittingReview}
                    type="button"
                    onClick={() => setReviewStatus("APPROVED")}
                    aria-pressed={reviewStatus === "APPROVED"}
                    style={{
                      padding: "14px", borderRadius: 12, border: `2px solid ${reviewStatus === "APPROVED" ? C.teal : C.seaFog}`,
                      background: reviewStatus === "APPROVED" ? C.tealTint : C.canvas,
                      cursor: "pointer", textAlign: "left"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: reviewStatus === "APPROVED" ? C.teal : C.midnight, fontSize: 13 }}>
                      <CheckCircle2 size={16} /> Approve document
                    </div>
                    <div style={{ fontSize: 11, color: C.slate, marginTop: 4, lineHeight: 1.3 }}>
                      Accepts document and checks phase criteria advancement.
                    </div>
                  </button>

                  <button disabled={submittingReview}
                    type="button"
                    onClick={() => setReviewStatus("REJECTED_NEEDS_REVISION")}
                    aria-pressed={reviewStatus === "REJECTED_NEEDS_REVISION"}
                    style={{
                      padding: "14px", borderRadius: 12, border: `2px solid ${reviewStatus === "REJECTED_NEEDS_REVISION" ? C.red : C.seaFog}`,
                      background: reviewStatus === "REJECTED_NEEDS_REVISION" ? C.redTint : C.canvas,
                      cursor: "pointer", textAlign: "left"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, color: reviewStatus === "REJECTED_NEEDS_REVISION" ? C.red : C.midnight, fontSize: 13 }}>
                      <AlertCircle size={16} /> Request Revision
                    </div>
                    <div style={{ fontSize: 11, color: C.slate, marginTop: 4, lineHeight: 1.3 }}>
                      Rejects file and requests employee to re-upload.
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="review-feedback" style={{ fontSize: 12, fontWeight: 700, color: C.midnight, display: "block", marginBottom: 6 }}>
                  {reviewStatus === "REJECTED_NEEDS_REVISION" ? "Revision instructions (required)" : "Feedback (optional)"}
                </label>
                <textarea disabled={submittingReview}
                  id="review-feedback"
                  aria-required={reviewStatus === "REJECTED_NEEDS_REVISION"}
                  aria-invalid={Boolean(reviewError)}
                  aria-describedby={reviewError ? "review-error" : undefined}
                  value={reviewFeedback}
                  onChange={e => setReviewFeedback(e.target.value)}
                  placeholder="Add feedback or instructions for the supervisee..."
                  rows={3}
                  style={{
                    width: "100%", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                    padding: "10px 12px", fontSize: 13, background: C.canvas,
                    color: C.midnight, fontFamily: "inherit", outline: "none", resize: "vertical"
                  }}
                />
              </div>

              {reviewError && <p id="review-error" role="alert" style={{ color: C.red, fontSize: 12, margin: 0 }}>{reviewError}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
                <button aria-label="Close review employee document" disabled={submittingReview}
                  onClick={() => setReviewingReq(null)}
                  style={{
                    background: "none", border: `1px solid ${C.seaFog}`, color: C.slate,
                    borderRadius: 10, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveReview}
                  disabled={submittingReview}
                  style={{
                    background: C.signal, color: C.white, border: "none",
                    borderRadius: 10, padding: "8px 20px", fontSize: 13, fontWeight: 700,
                    cursor: submittingReview ? "wait" : "pointer", opacity: submittingReview ? 0.7 : 1,
                    display: "inline-flex", alignItems: "center", gap: 6
                  }}
                >
                  {submittingReview && <Loader2 className="animate-spin" size={14} />}
                  {submittingReview ? "Saving review…" : reviewStatus === "APPROVED" ? "Approve document" : "Request revision"}
                </button>
              </div>
            </div>
          </Dialog>
      )}
    </div>
  );
}
