import Dialog from "../../components/ui/Dialog";
import { currentMeetingYear, meetingDateError } from "../../../shared/meetingDatePolicy.js";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import { Calendar, Plus, CheckCircle2, AlertCircle, X, ChevronRight, Check, Clock, User, Trash, Trash2, Loader2, AlertTriangle, CalendarRange, SlidersHorizontal } from "lucide-react";
import { usePagedList } from "../../hooks/usePagedList";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

// Fallback only — loadMeetingTypes() fetches the real list from
// GET /api/supervisor/meeting-types (CustomMeetingType table, migrations/005).
// Codes must match CustomMeetingType.code or a scheduled Meeting will not
// match any MEETING_COMPLETED criterion.
const defaultMeetingTypes = [
  { value: "ORIENTATION", label: "Orientation for New Employees", isSystem: true },
  { value: "ORIENTATION_1ON1", label: "1 on 1 Orientation with Onboarding Partner", isSystem: true },
  { value: "TARGET_SETTING", label: "Target Setting Meeting", isSystem: true },
  { value: "COACHING_1MO", label: "1st Month Coaching", isSystem: true },
  { value: "COACHING_3MO", label: "3rd Month Coaching", isSystem: true },
  { value: "COACHING_6MO", label: "6th Month Coaching", isSystem: true },
  { value: "COACHING_1YR", label: "1st Year Coaching", isSystem: true },
  { value: "OATH_TAKING", label: "Oath Taking ceremony", isSystem: true }
];

export default function MeetingsPage({ token, user }) {
  const { notify, confirmAction } = useFeedback();
  // Meetings table is server-paged ("Show more"); every mutation just calls
  // list.reset() to reload page 1 with fresh data.
  const list = usePagedList({
    loaderFn: (page, pageSize) => api.supervisor.getMeetings(token, { page, pageSize }),
    itemsKey: "meetings",
    pageSize: 15
  });
  const meetings = list.items;
  const setMeetings = list.setItems;
  const [supervisees, setSupervisees] = useState([]);
  const [meetingTypes, setMeetingTypes] = useState(defaultMeetingTypes);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [postponeError, setPostponeError] = useState("");
  const [actionMeetingId, setActionMeetingId] = useState(null);
  const { isDark } = useTheme();

  // Schedule Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [meetingType, setMeetingType] = useState("ORIENTATION");
  const [scheduledAt, setScheduledAt] = useState("");
  const [showInlineAddType, setShowInlineAddType] = useState(false);
  const [inlineTypeLabel, setInlineTypeLabel] = useState("");
  const [addingInlineType, setAddingInlineType] = useState(false);

  // Manage Meeting Types Modal State
  const [isTypesModalOpen, setIsTypesModalOpen] = useState(false);
  const [newTypeLabel, setNewTypeLabel] = useState("");
  const [addingMeetingType, setAddingMeetingType] = useState(false);
  const [deletingTypeId, setDeletingTypeId] = useState(null);

  // Postpone Modal State
  const [postponingMeeting, setPostponingMeeting] = useState(null);
  const [postponeDate, setPostponeDate] = useState("");
  const [postponing, setPostponing] = useState(false);

  async function loadMeetings() {
    return list.reset();
  }

  async function loadMeetingTypes() {
    try {
      const res = await api.supervisor.getMeetingTypes(token);
      if (res.meetingTypes && res.meetingTypes.length > 0) {
        setMeetingTypes(res.meetingTypes.map(m => ({
          id: m.id,
          value: m.code,
          label: m.label,
          isSystem: !!m.isSystem
        })));
      }
    } catch (err) {
      console.warn("[supervisor] failed to load dynamic meeting types:", err);
    }
  }

  async function handleCreateMeetingType(labelToCreate, andSelect = false) {
    if (!labelToCreate || !labelToCreate.trim()) {
      notify("Please enter a meeting type title.", "error");
      return null;
    }
    const clean = labelToCreate.trim();
    try {
      const res = await api.supervisor.createMeetingType(token, { label: clean });
      const created = res.meetingType;
      await loadMeetingTypes();
      if (andSelect && created?.code) {
        setMeetingType(created.code);
      }
      return created;
    } catch (err) {
      console.error("[supervisor] failed to create meeting type:", err);
      notify(err.message || "Failed to create meeting type.", "error");
      return null;
    }
  }

  async function handleDeleteMeetingType(id) {
    const type = meetingTypes.find(t => t.id === id);
    if (!(await confirmAction({ title: "Delete meeting type?", message: `Delete "${type?.label || "this custom meeting type"}"? Existing completed meetings with this type will keep their record.`, confirmLabel: "Delete meeting type", danger: true }))) return;
    setDeletingTypeId(id);
    try {
      await api.supervisor.deleteMeetingType(token, id);
      await loadMeetingTypes();
    } catch (err) {
      console.error("[supervisor] failed to delete meeting type:", err);
      notify(err.message || "Failed to delete meeting type.", "error");
    } finally {
      setDeletingTypeId(null);
    }
  }

  async function handleInlineAdd() {
    if (!inlineTypeLabel.trim()) return;
    setAddingInlineType(true);
    try {
      const created = await handleCreateMeetingType(inlineTypeLabel, true);
      if (created) {
        setInlineTypeLabel("");
        setShowInlineAddType(false);
      }
    } finally {
      setAddingInlineType(false);
    }
  }

  async function loadSupervisees() {
    try {
      const res = await api.supervisor.getSupervisees(token);
      setSupervisees(res.supervisees || []);
      if (res.supervisees?.length > 0) {
        setEmployeeId(res.supervisees[0].id);
      }
    } catch (err) {
      console.warn("[supervisor] failed to load supervisees for dropdown:", err);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([loadMeetings(), loadSupervisees(), loadMeetingTypes()]);
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [token]);

  const getMinDateInfo = (emp, type) => {
    const rawDate = emp?.rawStartDate || emp?.employmentDate || emp?.startDate;
    if (!rawDate) return null;
    const baseDate = new Date(rawDate);
    if (isNaN(baseDate.getTime())) return null;

    const norm = String(type || '').toUpperCase().replace(/[\s_-]+/g, '');
    let monthsToAdd = 0;
    let milestoneLabel = "Employment Date";

    if (norm.includes('COACHING1') || norm.includes('1STMONTH') || norm.includes('1MONTH') || norm === 'COACHING1MO') {
      monthsToAdd = 1;
      milestoneLabel = "1-Month Coaching Milestone";
    } else if (norm.includes('COACHING3') || norm.includes('3RDMONTH') || norm.includes('3MONTH') || norm === 'COACHING3MO') {
      monthsToAdd = 3;
      milestoneLabel = "3-Month Coaching Milestone";
    } else if (norm.includes('COACHING6') || norm.includes('6THMONTH') || norm.includes('6MONTH') || norm === 'COACHING6MO') {
      monthsToAdd = 6;
      milestoneLabel = "6-Month Coaching Milestone";
    } else if (norm.includes('COACHING1YR') || norm.includes('1STYEAR') || norm.includes('1YEAR') || norm.includes('COACHING1YEAR')) {
      monthsToAdd = 12;
      milestoneLabel = "1-Year Coaching Milestone";
    }

    const minDate = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthsToAdd, baseDate.getDate(), 0, 0, 0);
    const minIso = new Date(minDate.getTime() - minDate.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const formatted = minDate.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const formattedEmp = baseDate.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

    return { minDate, minIso, milestoneLabel, formatted, formattedEmp, monthsToAdd };
  };

  const selectedEmp = supervisees.find(s => s.id === employeeId);
  const meetingYear = currentMeetingYear();
  const yearStart = `${meetingYear}-01-01T00:00`;
  const yearEnd = `${meetingYear}-12-31T23:59`;
  const yearError = `Meetings can only be scheduled within ${meetingYear}. Previous and future years are not allowed.`;
  const isOutsideYear = value => Boolean(value && (value < yearStart || value > yearEnd));
  const minDateInfo = getMinDateInfo(selectedEmp, meetingType);
  const scheduleMin = minDateInfo?.minIso > yearStart ? minDateInfo.minIso : yearStart;
  const scheduleUnavailable = scheduleMin > yearEnd;
  const isScheduleDateInvalid = Boolean(
    scheduledAt && minDateInfo && new Date(scheduledAt) < minDateInfo.minDate
  );

  async function handleSchedule(e) {
    e.preventDefault();
    if (submitting || addingInlineType) return;
    setScheduleError("");
    if (!employeeId || !meetingType || !scheduledAt) {
      notify("Please fill in all fields.", "error");
      return;
    }
    const dateError = isOutsideYear(scheduledAt) ? yearError : meetingDateError(scheduledAt);
    if (dateError || scheduleUnavailable) {
      setScheduleError(dateError || `This employee is not eligible for this session within ${meetingYear}.`);
      return;
    }
    if (isScheduleDateInvalid) {
      notify(`Date Validation Error: ${minDateInfo.milestoneLabel} cannot be scheduled earlier than ${minDateInfo.formatted} (based on employee start date ${minDateInfo.formattedEmp}).`, "error");
      return;
    }
    setSubmitting(true);
    try {
      await api.supervisor.scheduleMeeting(token, {
        employeeId,
        meetingType,
        scheduledAt: new Date(scheduledAt).toISOString()
      });
      setIsModalOpen(false);
      setScheduledAt("");
      notify("Meeting scheduled.", "success");
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to schedule meeting:", err);
      setScheduleError(err.message || "Failed to schedule meeting. Your selections are preserved; please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComplete(meetingId) {
    if (actionMeetingId) return;
    if (!(await confirmAction({ title: "Complete this meeting?", message: "Mark this meeting as completed? This will update the employee's onboarding progress and evaluate phase criteria.", confirmLabel: "Mark completed", danger: false }))) {
      return;
    }
    setActionMeetingId(meetingId);
    try {
      await api.supervisor.completeMeeting(token, meetingId);
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to complete meeting:", err);
      notify(err.message || "Failed to complete meeting. Please try again.", "error");
    } finally {
      setActionMeetingId(null);
    }
  }

  async function handleMarkMissed(meetingId) {
    if (actionMeetingId) return;
    if (!(await confirmAction({ title: "Mark this meeting as missed?", message: "Mark this meeting as missed by the employee?", confirmLabel: "Mark missed", danger: false }))) {
      return;
    }
    setActionMeetingId(meetingId);
    try {
      await api.supervisor.markMeetingMissed(token, meetingId);
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to mark meeting as missed:", err);
      notify(err.message || "Failed to mark meeting as missed. Please try again.", "error");
    } finally {
      setActionMeetingId(null);
    }
  }

  function openPostponeModal(m) {
    setPostponeError("");
    setPostponingMeeting(m);
    // Format existing scheduledAt date for datetime-local input
    if (m.scheduledAt) {
      const d = new Date(m.scheduledAt);
      const isoLocal = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setPostponeDate(isoLocal);
    } else {
      setPostponeDate("");
    }
  }

  const postponeEmp = supervisees.find(s => s.id === postponingMeeting?.employeeId) || postponingMeeting?.employee;
  const postponeMinDateInfo = getMinDateInfo(postponeEmp, postponingMeeting?.meetingType);
  const postponeMin = postponeMinDateInfo?.minIso > yearStart ? postponeMinDateInfo.minIso : yearStart;
  const postponeUnavailable = postponeMin > yearEnd;
  const isPostponeDateInvalid = Boolean(
    postponeDate && postponeMinDateInfo && new Date(postponeDate) < postponeMinDateInfo.minDate
  );

  async function handlePostponeSubmit(e) {
    e.preventDefault();
    if (postponing) return;
    setPostponeError("");
    if (!postponingMeeting || !postponeDate) return;
    const dateError = isOutsideYear(postponeDate) ? yearError : meetingDateError(postponeDate);
    if (dateError || postponeUnavailable) {
      setPostponeError(dateError || `This employee is not eligible for this session within ${meetingYear}.`);
      return;
    }
    if (isPostponeDateInvalid) {
      notify(`Date Validation Error: ${postponeMinDateInfo.milestoneLabel} cannot be rescheduled earlier than ${postponeMinDateInfo.formatted} (based on employee start date ${postponeMinDateInfo.formattedEmp}).`, "error");
      return;
    }
    setPostponing(true);
    try {
      await api.supervisor.postponeMeeting(token, postponingMeeting.id, new Date(postponeDate).toISOString());
      setPostponingMeeting(null);
      setPostponeDate("");
      notify("Meeting rescheduled.", "success");
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to postpone meeting:", err);
      setPostponeError(err.message || "Failed to reschedule meeting. Your chosen date is preserved; please retry.");
    } finally {
      setPostponing(false);
    }
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300, gap: 10, color: C.slate }}>
        <Loader2 className="animate-spin" size={24} />
        <span>Loading meetings scheduler...</span>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
            Meetings & Coaching Sessions
          </h1>
          <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
            Schedule orientations and target setting/coaching milestones with onboarding employees.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            onClick={() => setIsTypesModalOpen(true)}
            style={{
              background: isDark ? "rgba(255,255,255,0.08)" : "#f8fafc",
              color: C.midnight,
              border: `1px solid ${C.seaFog}`,
              borderRadius: 12,
              padding: "10px 16px",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
              boxShadow: shadow.md
            }}
            title="Configure and add custom meeting types for scheduling dropdowns"
          >
            <SlidersHorizontal size={15} />
            Configure Meeting Types
          </button>

          {supervisees.length > 0 && (
            <button onClick={() => setIsModalOpen(true)} style={{
              background: C.signal, color: C.white, border: "none", borderRadius: 12,
              padding: "10px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 8px rgba(78,154,217,0.22)"
            }}>
              <Plus size={16} />
              Schedule Meeting
            </button>
          )}
        </div>
      </div>

      {meetings.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "48px 24px", background: C.canvas, borderRadius: 16,
          border: `1px solid ${C.seaFog}`, color: C.slate
        }}>
          <Calendar size={40} style={{ margin: "0 auto 12px", color: C.slate, opacity: 0.5 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>No Meetings Scheduled</h3>
          <p style={{ fontSize: 13, margin: 0 }}>
            {supervisees.length === 0 
              ? "You do not have any assigned supervisees to schedule meetings with." 
              : "Use the button above to schedule your first target setting or coaching session."}
          </p>
        </div>
      ) : (
        <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, boxShadow: shadow.card, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
            <thead>
              <tr style={{ background: isDark ? "#162638" : "#f8f9fa", borderBottom: `1px solid ${C.seaFog}` }}>
                <th style={{ padding: "14px 18px", fontWeight: 700, color: C.slate }}>Supervisee</th>
                <th style={{ padding: "14px 18px", fontWeight: 700, color: C.slate }}>Session Type</th>
                <th style={{ padding: "14px 18px", fontWeight: 700, color: C.slate }}>Scheduled Date</th>
                <th style={{ padding: "14px 18px", fontWeight: 700, color: C.slate }}>Status</th>
                <th style={{ padding: "14px 18px", fontWeight: 700, color: C.slate, textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((m, idx) => {
                const isCompleted = !!m.completedAt || m.status === "COMPLETED";
                const isMissed = m.status === "MISSED";
                const isPostponed = m.status === "POSTPONED";

                const formattedDate = new Date(m.scheduledAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short"
                });

                const badgeBg = isCompleted ? C.tealTint : isMissed ? C.redTint : isPostponed ? C.redTint : C.ice;
                const badgeColor = isCompleted ? C.teal : isMissed ? C.red : isPostponed ? C.red : C.signal;
                const badgeText = isCompleted ? "Completed" : isMissed ? "Missed" : isPostponed ? "Postponed" : "Scheduled";

                return (
                  <tr key={m.id} style={{ borderBottom: idx === meetings.length - 1 ? "none" : `1px solid ${C.seaFog}` }}>
                    <td style={{ padding: "14px 18px", fontWeight: 700, color: C.midnight }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{
                          width: 28, height: 28, borderRadius: "50%", background: C.ice,
                          display: "flex", alignItems: "center", justifyContent: "center", color: C.signal
                        }}>
                          <User size={13} />
                        </div>
                        <div>
                          <div>{m.employee.fullName}</div>
                          <div style={{ fontSize: 10, color: C.slate, fontWeight: 400 }}>{m.employee.email}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: "14px 18px", color: C.midnight, fontWeight: 500 }}>
                      {meetingTypes.find(t => t.value === m.meetingType)?.label || m.meetingType}
                    </td>
                    <td style={{ padding: "14px 18px", color: C.slate }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Clock size={13} />
                        {formattedDate}
                      </div>
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      <span style={{
                        background: badgeBg,
                        color: badgeColor,
                        padding: "4px 10px", borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                        border: `1px solid ${badgeColor}22`
                      }}>
                        {badgeText}
                      </span>
                    </td>
                    <td style={{ padding: "14px 18px", textAlign: "right" }}>
                      {isCompleted ? (
                        <span style={{ fontSize: 11, color: C.slate, fontStyle: "italic" }}>
                          Completed on {m.completedAt ? new Date(m.completedAt).toLocaleDateString() : "Record"}
                        </span>
                      ) : isMissed ? (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                          <button
                            onClick={() => openPostponeModal(m)}
                            disabled={actionMeetingId === m.id}
                            style={{
                              background: "none", border: `1px solid ${C.seaFog}`, color: C.midnight,
                              borderRadius: 8, padding: "5px 12px", fontSize: 11, fontWeight: 600,
                              cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4
                            }}
                            title="Postpone meeting to new date"
                          >
                            <CalendarRange size={13} />
                            Postpone
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
                          <button
                            onClick={() => handleComplete(m.id)}
                            disabled={actionMeetingId === m.id}
                            style={{
                              background: C.teal, color: C.white, border: "none",
                              borderRadius: 8, padding: "6px 12px", fontSize: 11, fontWeight: 700,
                              cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4
                            }}
                            title="Mark meeting as completed"
                          >
                            <Check size={13} />
                            Complete
                          </button>

                          <button
                            onClick={() => handleMarkMissed(m.id)}
                            disabled={actionMeetingId === m.id}
                            style={{
                              background: "none", border: `1px solid ${C.red}`, color: C.red,
                              borderRadius: 8, padding: "5px 10px", fontSize: 11, fontWeight: 700,
                              cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4
                            }}
                            title="Mark meeting as missed by employee"
                          >
                            <AlertTriangle size={13} />
                            Missed
                          </button>

                          <button
                            onClick={() => openPostponeModal(m)}
                            disabled={actionMeetingId === m.id}
                            style={{
                              background: "none", border: `1px solid ${C.seaFog}`, color: C.midnight,
                              borderRadius: 8, padding: "5px 10px", fontSize: 11, fontWeight: 600,
                              cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4
                            }}
                            title="Postpone meeting to new date"
                          >
                            <CalendarRange size={13} />
                            Postpone
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.meta.hasMore && (
            <button
              onClick={() => list.loadMore()}
              disabled={list.loadingMore}
              style={{
                width: "100%", padding: "11px 20px", border: "none",
                borderTop: `1px solid ${C.seaFog}`, background: C.bg,
                color: C.signalText, fontSize: 12, fontWeight: 700,
                cursor: list.loadingMore ? "default" : "pointer", fontFamily: "Figtree, sans-serif",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8
              }}
            >
              {list.loadingMore
                ? <><Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> Loading…</>
                : <>Show more ({list.meta.total - meetings.length} older remaining)</>}
            </button>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      {isModalOpen && (
        <Dialog label="Schedule meeting" onClose={() => setIsModalOpen(false)} busy={submitting || addingInlineType} backdropStyle={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(4px)", zIndex: 110,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 460, overflow: "hidden"
          }}>
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
            }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Schedule Coaching Session</h3>
              <button aria-label="Close schedule meeting" disabled={submitting || addingInlineType} onClick={() => setIsModalOpen(false)} style={{
                background: "none", border: "none", cursor: "pointer", color: C.slate,
                padding: 4, borderRadius: "50%"
              }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSchedule} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 16 }}>
              <p style={{ fontSize: 12, color: C.slate, margin: 0 }}>Select an employee and session type, then choose a date and time in your computer’s local time zone. Any start-date restriction appears below.</p>
              {scheduleError && <p role="alert" style={{ fontSize: 12, color: C.red }}>{scheduleError}</p>}
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  Select Employee
                </label>
                <select aria-label="Select employee" required disabled={submitting || addingInlineType}
                  value={employeeId}
                  onChange={e => setEmployeeId(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                >
                  {supervisees.map(s => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.position || "Employee"})</option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>
                    Meeting Type
                  </label>
                  <button disabled={submitting || addingInlineType}
                    type="button"
                    onClick={() => setShowInlineAddType(!showInlineAddType)}
                    style={{
                      background: "none", border: "none", color: C.signal, fontSize: 11, fontWeight: 700,
                      cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, padding: 0
                    }}
                  >
                    <Plus size={13} />
                    {showInlineAddType ? "Hide Quick Add" : "Add Custom Type"}
                  </button>
                </div>
                <select aria-label="Meeting type" required disabled={submitting || addingInlineType}
                  value={meetingType}
                  onChange={e => {
                    if (e.target.value === "__ADD_NEW__") {
                      setShowInlineAddType(true);
                    } else {
                      setMeetingType(e.target.value);
                    }
                  }}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                >
                  {meetingTypes.map(type => (
                    <option key={type.value} value={type.value}>
                      {type.label} {type.isSystem === false ? "(Custom)" : ""}
                    </option>
                  ))}
                  <option value="__ADD_NEW__">+ Add Custom Meeting Type...</option>
                </select>

                {showInlineAddType && (
                  <div style={{
                    marginTop: 8, padding: "12px", borderRadius: 8,
                    background: isDark ? "rgba(255,255,255,0.04)" : "#f1f5f9",
                    border: `1px dashed ${C.signal}`
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: C.midnight, marginBottom: 6 }}>
                      Quick Add Meeting Type to Dropdown
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input disabled={submitting || addingInlineType}
                        type="text"
                        placeholder="e.g. Mid-Probationary Evaluation"
                        value={inlineTypeLabel}
                        onChange={e => setInlineTypeLabel(e.target.value)}
                        onKeyDown={async e => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            await handleInlineAdd();
                          }
                        }}
                        style={{
                          flex: 1, padding: "8px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                          background: C.canvas, fontSize: 12, color: C.midnight
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleInlineAdd}
                        disabled={(submitting || addingInlineType) || (addingInlineType || !inlineTypeLabel.trim())}
                        style={{
                          padding: "8px 12px", borderRadius: 6, border: "none",
                          background: C.signal, color: C.canvas, fontSize: 12, fontWeight: 700,
                          cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4,
                          opacity: addingInlineType || !inlineTypeLabel.trim() ? 0.6 : 1
                        }}
                      >
                        {addingInlineType ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                        Save & Select
                      </button>
                      <button disabled={submitting || addingInlineType}
                        type="button"
                        onClick={() => { setShowInlineAddType(false); setInlineTypeLabel(""); }}
                        style={{
                          padding: "8px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                          background: "none", color: C.slate, fontSize: 12, cursor: "pointer"
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Date & Time validation indicator */}
              {minDateInfo && (
                <div style={{
                  background: isDark ? "rgba(37,99,235,0.12)" : "#eff6ff",
                  border: `1px solid ${isScheduleDateInvalid ? C.red : C.signal}44`,
                  borderRadius: 10, padding: "10px 14px", fontSize: 12,
                  color: isScheduleDateInvalid ? C.red : (isDark ? "#93c5fd" : "#1e40af"),
                  display: "flex", flexDirection: "column", gap: 3
                }}>
                  <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                    <Calendar size={14} color={isScheduleDateInvalid ? C.red : C.signal} />
                    <span>Employment Date Validation</span>
                  </div>
                  <div>
                    Start Date: <strong>{minDateInfo.formattedEmp}</strong>
                  </div>
                  <div>
                    Eligible from: <strong>{minDateInfo.formatted}</strong> ({minDateInfo.milestoneLabel})
                  </div>
                  {isScheduleDateInvalid && (
                    <div style={{ color: C.red, fontWeight: 700, marginTop: 4 }}>
                      ⚠️ Selected date is prior to the {minDateInfo.milestoneLabel}. Please choose a date on or after {minDateInfo.formatted}.
                    </div>
                  )}
                </div>
              )}

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  Scheduled Date & Time
                </label>
                <input aria-label="Scheduled date and time" disabled={submitting || addingInlineType}
                  type="datetime-local"
                  required
                  min={scheduleMin}
                  max={yearEnd}
                  aria-describedby="schedule-year-limit"
                  value={scheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8,
                    border: `1px solid ${isScheduleDateInvalid ? C.red : C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                />
                <p id="schedule-year-limit" role={isOutsideYear(scheduledAt) || scheduleUnavailable ? "alert" : undefined} style={{ fontSize: 12, color: isOutsideYear(scheduledAt) || scheduleUnavailable ? C.red : C.slate, marginBottom: 0 }}>
                  {scheduleUnavailable ? `This employee is not eligible for this session within ${meetingYear}.` : isOutsideYear(scheduledAt) ? yearError : `Choose a date within ${meetingYear} only. The employee's eligibility date still applies.`}
                </p>
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                <button aria-label="Close schedule meeting" disabled={submitting || addingInlineType}
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    flex: 1, padding: "10px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || addingInlineType || scheduleUnavailable || isOutsideYear(scheduledAt) || isScheduleDateInvalid}
                  style={{
                    flex: 1, padding: "10px", borderRadius: 8, border: "none",
                    background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 6
                  }}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin" size={14} />
                      Scheduling...
                    </>
                  ) : (
                    "Schedule"
                  )}
                </button>
              </div>
            </form>
          </Dialog>
      )}

      {/* Postpone Modal */}
      {postponingMeeting && (
        <Dialog label="Reschedule meeting" onClose={() => setPostponingMeeting(null)} busy={postponing} backdropStyle={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(4px)", zIndex: 110,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 440, overflow: "hidden"
          }}>
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
            }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                Postpone Meeting
              </h3>
              <button aria-label="Close reschedule meeting" disabled={postponing} onClick={() => setPostponingMeeting(null)} style={{
                background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4
              }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePostponeSubmit} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              <p style={{ fontSize: 12, color: C.slate, margin: 0 }}>Choose the replacement date and time in your computer’s local time zone. The employee will see the updated schedule.</p>
              {postponeError && <p role="alert" style={{ fontSize: 12, color: C.red }}>{postponeError}</p>}
              <div style={{ fontSize: 13, color: C.slate }}>
                Postponing session for <strong>{postponingMeeting.employee?.fullName}</strong> ({meetingTypes.find(t => t.value === postponingMeeting.meetingType)?.label || postponingMeeting.meetingType}).
              </div>

              {postponeMinDateInfo && (
                <div style={{
                  background: isDark ? "rgba(37,99,235,0.12)" : "#eff6ff",
                  border: `1px solid ${isPostponeDateInvalid ? C.red : C.signal}44`,
                  borderRadius: 10, padding: "10px 14px", fontSize: 12,
                  color: isPostponeDateInvalid ? C.red : (isDark ? "#93c5fd" : "#1e40af"),
                  display: "flex", flexDirection: "column", gap: 3
                }}>
                  <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                    <Calendar size={14} color={isPostponeDateInvalid ? C.red : C.signal} />
                    <span>Employment Date Validation</span>
                  </div>
                  <div>
                    Start Date: <strong>{postponeMinDateInfo.formattedEmp}</strong>
                  </div>
                  <div>
                    Eligible from: <strong>{postponeMinDateInfo.formatted}</strong> ({postponeMinDateInfo.milestoneLabel})
                  </div>
                  {isPostponeDateInvalid && (
                    <div style={{ color: C.red, fontWeight: 700, marginTop: 4 }}>
                      ⚠️ Selected date is prior to the {postponeMinDateInfo.milestoneLabel}. Please choose a date on or after {postponeMinDateInfo.formatted}.
                    </div>
                  )}
                </div>
              )}

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  New Date & Time
                </label>
                <input aria-label="New date and time" disabled={postponing}
                  type="datetime-local"
                  required
                  min={postponeMin}
                  max={yearEnd}
                  aria-describedby="postpone-year-limit"
                  value={postponeDate}
                  onChange={e => setPostponeDate(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8,
                    border: `1px solid ${isPostponeDateInvalid ? C.red : C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                />
                <p id="postpone-year-limit" role={isOutsideYear(postponeDate) || postponeUnavailable ? "alert" : undefined} style={{ fontSize: 12, color: isOutsideYear(postponeDate) || postponeUnavailable ? C.red : C.slate, marginBottom: 0 }}>
                  {postponeUnavailable ? `This employee is not eligible for this session within ${meetingYear}.` : isOutsideYear(postponeDate) ? yearError : `Choose a date within ${meetingYear} only. The employee's eligibility date still applies.`}
                </p>
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                <button aria-label="Close reschedule meeting" disabled={postponing}
                  type="button"
                  onClick={() => setPostponingMeeting(null)}
                  style={{
                    flex: 1, padding: "10px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={postponing || postponeUnavailable || isOutsideYear(postponeDate) || isPostponeDateInvalid}
                  style={{
                    flex: 1, padding: "10px", borderRadius: 8, border: "none",
                    background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 6
                  }}
                >
                  {postponing ? (
                    <>
                      <Loader2 className="animate-spin" size={14} />
                      Postponing...
                    </>
                  ) : (
                    "Save New Schedule"
                  )}
                </button>
              </div>
            </form>
          </Dialog>
      )}

      {/* Configure Meeting Types Modal */}
      {isTypesModalOpen && (
        <Dialog label="Configure meeting types" onClose={() => setIsTypesModalOpen(false)} busy={addingMeetingType || Boolean(deletingTypeId)} backdropStyle={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(4px)", zIndex: 120,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Figtree, sans-serif", padding: 16
        }} style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 540, maxHeight: "90vh",
            display: "flex", flexDirection: "column", overflow: "hidden"
          }}>
            {/* Modal Header */}
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
            }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                  <SlidersHorizontal size={18} color={C.signal} />
                  Meeting & Coaching Types Settings
                </h3>
                <p style={{ fontSize: 12, color: C.slate, margin: "4px 0 0" }}>
                  Add custom meeting types to the scheduling dropdown list as much as needed.
                </p>
              </div>
              <button aria-label="Close configure meeting types" disabled={addingMeetingType || Boolean(deletingTypeId)}
                onClick={() => { setIsTypesModalOpen(false); setNewTypeLabel(""); }}
                style={{
                  background: "none", border: "none", cursor: "pointer", color: C.slate,
                  padding: 4, borderRadius: "50%"
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div style={{ padding: "20px 24px", overflowY: "auto", display: "flex", flexDirection: "column", gap: 18 }}>
              {/* Add New Type Form */}
              <div style={{
                background: isDark ? "rgba(255,255,255,0.03)" : "#f8fafc",
                border: `1px solid ${C.seaFog}`, borderRadius: 14, padding: "16px"
              }}>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 8 }}>
                  Add New Meeting Type
                </label>
                <form
                  onSubmit={async e => {
                    e.preventDefault();
                    if (!newTypeLabel.trim()) return;
                    setAddingMeetingType(true);
                    try {
                      await handleCreateMeetingType(newTypeLabel);
                      setNewTypeLabel("");
                    } finally {
                      setAddingMeetingType(false);
                    }
                  }}
                  style={{ display: "flex", gap: 8 }}
                >
                  <input disabled={addingMeetingType || Boolean(deletingTypeId)}
                    type="text"
                    placeholder="e.g. 90-Day Alignment, Department Check-in, Project Review"
                    value={newTypeLabel}
                    onChange={e => setNewTypeLabel(e.target.value)}
                    style={{
                      flex: 1, padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                    }}
                  />
                  <button
                    type="submit"
                    disabled={(addingMeetingType || Boolean(deletingTypeId)) || (addingMeetingType || !newTypeLabel.trim())}
                    style={{
                      padding: "10px 16px", borderRadius: 8, border: "none",
                      background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13,
                      cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
                      opacity: addingMeetingType || !newTypeLabel.trim() ? 0.6 : 1
                    }}
                  >
                    {addingMeetingType ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    Add Type
                  </button>
                </form>
              </div>

              {/* Active Meeting Types List */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: C.midnight, margin: 0 }}>
                    Active Dropdown Options ({meetingTypes.length})
                  </h4>
                  <span style={{ fontSize: 11, color: C.slate }}>
                    {meetingTypes.filter(m => !m.isSystem).length} custom added
                  </span>
                </div>

                <div style={{
                  display: "flex", flexDirection: "column", gap: 8, maxHeight: 280,
                  overflowY: "auto", paddingRight: 4
                }}>
                  {meetingTypes.map(m => (
                    <div
                      key={m.id || m.value}
                      style={{
                        padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                        background: isDark ? "rgba(255,255,255,0.02)" : C.canvas,
                        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {m.label}
                        </div>
                        <div style={{ fontSize: 10, color: C.slate, fontFamily: "monospace", marginTop: 2 }}>
                          {m.value}
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{
                          padding: "2px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700,
                          background: m.isSystem ? C.ice : C.tealTint,
                          color: m.isSystem ? C.signal : C.teal
                        }}>
                          {m.isSystem ? "System Default" : "Custom"}
                        </span>

                        {!m.isSystem && m.id && (
                          <button
                            onClick={() => handleDeleteMeetingType(m.id)}
                            disabled={(addingMeetingType || Boolean(deletingTypeId)) || (deletingTypeId === m.id)}
                            style={{
                              background: "none", border: "none", color: C.red,
                              cursor: "pointer", padding: 4, display: "flex", alignItems: "center",
                              borderRadius: 4
                            }}
                            title="Delete custom meeting type"
                          >
                            {deletingTypeId === m.id ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: "14px 24px", borderTop: `1px solid ${C.seaFog}`,
              display: "flex", justifyContent: "flex-end", background: isDark ? "#162638" : "#f8f9fa"
            }}>
              <button aria-label="Close configure meeting types" disabled={addingMeetingType || Boolean(deletingTypeId)}
                type="button"
                onClick={() => { setIsTypesModalOpen(false); setNewTypeLabel(""); }}
                style={{
                  padding: "8px 18px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, fontWeight: 700, fontSize: 13, cursor: "pointer"
                }}
              >
                Close
              </button>
            </div>
          </Dialog>
      )}
    </div>
  );
}
