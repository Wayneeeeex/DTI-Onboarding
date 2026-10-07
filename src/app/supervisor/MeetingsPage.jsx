import { useState, useEffect } from "react";
import { Calendar, Plus, CheckCircle2, AlertCircle, X, ChevronRight, Check, Clock, User, Trash, Loader2, AlertTriangle, CalendarRange } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

// Fallback only — loadMeetingTypes() fetches the real list from
// GET /api/supervisor/meeting-types (CustomMeetingType table, migrations/005).
// Codes must match CustomMeetingType.code or a scheduled Meeting will not
// match any MEETING_COMPLETED criterion.
const defaultMeetingTypes = [
  { value: "ORIENTATION", label: "Orientation for New Employees" },
  { value: "TARGET_SETTING", label: "Target Setting Meeting" },
  { value: "COACHING_1MO", label: "1st Month Coaching" },
  { value: "COACHING_3MO", label: "3rd Month Coaching" },
  { value: "COACHING_6MO", label: "6th Month Coaching" },
  { value: "COACHING_1YR", label: "1st Year Coaching" },
  { value: "OATH_TAKING", label: "Oath Taking ceremony" }
];

export default function MeetingsPage({ token, user }) {
  const [meetings, setMeetings] = useState([]);
  const [supervisees, setSupervisees] = useState([]);
  const [meetingTypes, setMeetingTypes] = useState(defaultMeetingTypes);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionMeetingId, setActionMeetingId] = useState(null);
  const { isDark } = useTheme();

  // Schedule Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [meetingType, setMeetingType] = useState("ORIENTATION");
  const [scheduledAt, setScheduledAt] = useState("");

  // Postpone Modal State
  const [postponingMeeting, setPostponingMeeting] = useState(null);
  const [postponeDate, setPostponeDate] = useState("");
  const [postponing, setPostponing] = useState(false);

  async function loadMeetings() {
    try {
      const res = await api.supervisor.getMeetings(token);
      setMeetings(res.meetings || []);
    } catch (err) {
      console.warn("[supervisor] failed to load meetings:", err);
    }
  }

  async function loadMeetingTypes() {
    try {
      const res = await api.supervisor.getMeetingTypes(token);
      if (res.meetingTypes && res.meetingTypes.length > 0) {
        setMeetingTypes(res.meetingTypes.map(m => ({ value: m.code, label: m.label })));
      }
    } catch (err) {
      console.warn("[supervisor] failed to load dynamic meeting types:", err);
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

  async function handleSchedule(e) {
    e.preventDefault();
    if (!employeeId || !meetingType || !scheduledAt) {
      alert("Please fill in all fields.");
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
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to schedule meeting:", err);
      alert(err.message || "Failed to schedule meeting.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComplete(meetingId) {
    if (actionMeetingId) return;
    if (!confirm("Mark this meeting as completed? This will update the employee's onboarding progress and evaluate phase criteria.")) {
      return;
    }
    setActionMeetingId(meetingId);
    try {
      await api.supervisor.completeMeeting(token, meetingId);
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to complete meeting:", err);
      alert(err.message || "Failed to complete meeting. Please try again.");
    } finally {
      setActionMeetingId(null);
    }
  }

  async function handleMarkMissed(meetingId) {
    if (actionMeetingId) return;
    if (!confirm("Mark this meeting as missed by the employee?")) {
      return;
    }
    setActionMeetingId(meetingId);
    try {
      await api.supervisor.markMeetingMissed(token, meetingId);
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to mark meeting as missed:", err);
      alert(err.message || "Failed to mark meeting as missed. Please try again.");
    } finally {
      setActionMeetingId(null);
    }
  }

  function openPostponeModal(m) {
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

  async function handlePostponeSubmit(e) {
    e.preventDefault();
    if (!postponingMeeting || !postponeDate) return;
    setPostponing(true);
    try {
      await api.supervisor.postponeMeeting(token, postponingMeeting.id, new Date(postponeDate).toISOString());
      setPostponingMeeting(null);
      await loadMeetings();
    } catch (err) {
      console.error("[supervisor] failed to postpone meeting:", err);
      alert(err.message || "Failed to postpone meeting. Please try again.");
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

                const badgeBg = isCompleted ? "#eaf7f6" : isMissed ? "#fdf2f2" : isPostponed ? "#fef3c7" : C.ice;
                const badgeColor = isCompleted ? C.teal : isMissed ? C.red : isPostponed ? "#d97706" : C.signal;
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
        </div>
      )}

      {/* Schedule Modal */}
      {isModalOpen && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(4px)", zIndex: 110,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Figtree, sans-serif"
        }}>
          <div style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 460, overflow: "hidden"
          }}>
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
            }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Schedule Coaching Session</h3>
              <button onClick={() => setIsModalOpen(false)} style={{
                background: "none", border: "none", cursor: "pointer", color: C.slate,
                padding: 4, borderRadius: "50%"
              }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSchedule} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  Select Employee
                </label>
                <select
                  value={employeeId}
                  onChange={e => setEmployeeId(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                >
                  {supervisees.map(s => (
                    <option key={s.id} value={s.id}>{s.fullName} - {s.position || "Employee"}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  Meeting Type
                </label>
                <select
                  value={meetingType}
                  onChange={e => setMeetingType(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                >
                  {meetingTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  Scheduled Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={scheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                <button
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
                  disabled={submitting}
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
          </div>
        </div>
      )}

      {/* Postpone Modal */}
      {postponingMeeting && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0, 0, 0, 0.4)", backdropFilter: "blur(4px)", zIndex: 110,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "Figtree, sans-serif"
        }}>
          <div style={{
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
              <button onClick={() => setPostponingMeeting(null)} style={{
                background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4
              }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePostponeSubmit} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ fontSize: 13, color: C.slate }}>
                Postponing session for <strong>{postponingMeeting.employee?.fullName}</strong> ({meetingTypes.find(t => t.value === postponingMeeting.meetingType)?.label || postponingMeeting.meetingType}).
              </div>

              <div>
                <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                  New Date & Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={postponeDate}
                  onChange={e => setPostponeDate(e.target.value)}
                  style={{
                    width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, fontSize: 13, fontFamily: "Figtree, sans-serif", color: C.midnight
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                <button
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
                  disabled={postponing}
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
          </div>
        </div>
      )}
    </div>
  );
}
