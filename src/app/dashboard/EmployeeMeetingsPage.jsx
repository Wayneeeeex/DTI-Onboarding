import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import { Video, Calendar, Clock, Save, User, CheckCircle2, AlertCircle, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { C, shadow, brand } from "../../lib/theme";
import { api } from "../../lib/api";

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

export default function EmployeeMeetingsPage({ token, user }) {
  const { notify } = useFeedback();
  const [meetings, setMeetings] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notesState, setNotesState] = useState({}); // { [meetingId]: string }
  const [savingState, setSavingState] = useState({}); // { [meetingId]: boolean }
  const [saveSuccess, setSaveSuccess] = useState({}); // { [meetingId]: boolean }

  // Pagination state: default 3, selectable 3 or 5 to keep scroll minimal.
  // Pages now come from the server (?page/?pageSize) instead of slicing the
  // full history client-side.
  const [pageSize, setPageSize] = useState(3);
  const [safePage, setSafePage] = useState(1);

  const loadMeetings = async (page = safePage, size = pageSize) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.employee.getMeetings(token, { page, pageSize: size });
      const fetchedMeetings = res.meetings || [];
      setMeetings(fetchedMeetings);
      setMeta({ page: res.page || page, total: res.total ?? 0 });
      setSafePage(res.page || page);

      // Initialize notes state for the visible page
      const initialNotes = {};
      fetchedMeetings.forEach(m => {
        initialNotes[m.id] = m.notes || "";
      });
      setNotesState(initialNotes);
    } catch (err) {
      console.error("Failed to load meetings:", err);
      setError("Failed to fetch meetings. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadMeetings(1, pageSize);
    }
  }, [token]);

  const handleSaveNotes = async (meetingId) => {
    const notesText = notesState[meetingId] || "";
    setSavingState(prev => ({ ...prev, [meetingId]: true }));
    setSaveSuccess(prev => ({ ...prev, [meetingId]: false }));
    try {
      await api.employee.updateMeetingNotes(token, meetingId, notesText);
      setSaveSuccess(prev => ({ ...prev, [meetingId]: true }));
      // Hide success message after 3 seconds
      setTimeout(() => {
        setSaveSuccess(prev => ({ ...prev, [meetingId]: false }));
      }, 3000);
    } catch (err) {
      notify("Failed to save notes. Please try again.", "error");
    } finally {
      setSavingState(prev => ({ ...prev, [meetingId]: false }));
    }
  };

  const getMeetingStatus = (m) => {
    const rawStatus = (m.status || "").toUpperCase();
    if (m.completedAt || rawStatus === "COMPLETED") {
      return { key: "completed", label: "Completed", color: C.teal, bg: C.tealTint, Icon: CheckCircle2 };
    }
    if (rawStatus === "MISSED") {
      return { key: "missed", label: "Missed", color: C.red, bg: C.redTint, Icon: AlertTriangle };
    }
    if (rawStatus === "POSTPONED") {
      return { key: "postponed", label: "Postponed", color: C.red, bg: C.redTint, Icon: Clock };
    }
    return { key: "scheduled", label: "Upcoming", color: C.signal, bg: C.ice, Icon: Clock };
  };

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <Clock size={32} className="animate-spin" color={C.signal} style={{ animation: "spin 1.5s linear infinite" }} />
        <span style={{ fontSize: 14, color: C.slate }}>Loading scheduled meetings...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <AlertCircle size={32} color={C.red} />
        <span style={{ fontSize: 14, color: C.red, fontWeight: 600 }}>{error}</span>
      </div>
    );
  }

  const totalItems = meta.total;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = startIndex + meetings.length;
  const currentMeetings = meetings;

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, margin: "0 0 6px", letterSpacing: "-0.03em" }}>
            Meetings & Onboarding Log
          </h1>
          <p style={{ fontSize: 13.5, color: C.slate, margin: 0, fontWeight: 400 }}>
            Review scheduled orientations, target-settings, and coaching sessions. Add personal reflections or notes to keep track of discussions.
          </p>
        </div>

        {totalItems > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: C.slate }}>Items per page:</span>
            <div style={{ display: "inline-flex", background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 10, padding: 3 }}>
              {[3, 5].map(size => (
                <button
                  key={size}
                  onClick={() => { setPageSize(size); loadMeetings(1, size); }}
                  style={{
                    padding: "4px 12px",
                    borderRadius: 8,
                    border: "none",
                    background: pageSize === size ? C.signal : "transparent",
                    color: pageSize === size ? "#fff" : C.midnight,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "all 0.15s ease"
                  }}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {meetings.length === 0 ? (
        <div style={{
          background: C.canvas,
          border: `1px dashed ${C.seaFog}`,
          borderRadius: 18,
          padding: "48px 24px",
          textAlign: "center",
          color: C.slate,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12
        }}>
          <Video size={36} color={C.slate} strokeWidth={1.5} />
          <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight }}>No meetings scheduled yet</div>
          <div style={{ fontSize: 12.5 }}>Meetings scheduled by your supervisor or organizer will appear here.</div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 24 }}>
            {currentMeetings.map(m => {
              const status = getMeetingStatus(m);
              const StatusIcon = status.Icon;
              const formattedDate = new Date(m.scheduledAt).toLocaleString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric"
              });
              const formattedTime = new Date(m.scheduledAt).toLocaleString(undefined, {
                hour: "2-digit",
                minute: "2-digit"
              });

              return (
                <div key={m.id} style={{
                  background: C.canvas,
                  border: `1px solid ${C.seaFog}`,
                  borderRadius: 20,
                  boxShadow: shadow.card,
                  padding: 24,
                  display: "flex",
                  flexDirection: "column",
                  gap: 18
                }}>
                  {/* Header block */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <span style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: C.slate,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em"
                      }}>
                        Onboarding Meeting
                      </span>
                      <h2 style={{ fontSize: 17, fontWeight: 800, color: C.midnight, margin: "2px 0 6px" }}>
                        {MEETING_LABELS[m.meetingType] || m.meetingType.replace(/_/g, ' ')}
                      </h2>
                      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", fontSize: 12.5, color: C.slate }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <Calendar size={14} color={C.signal} />
                          {formattedDate}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <Clock size={14} color={C.signal} />
                          {formattedTime}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <User size={14} color={C.signal} />
                          Organizer: {m.organizer?.fullName || "Supervisor"}
                        </div>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <span style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "6px 12px 6px 10px",
                      borderRadius: 6,
                      background: status.bg,
                      color: status.color,
                      fontSize: 11.5,
                      fontWeight: 700,
                      border: `1px solid ${status.color}22`
                    }}>
                      <StatusIcon size={12} />
                      {status.label}
                    </span>
                  </div>

                  {/* Divider */}
                  <div style={{ height: 1, background: C.seaFog }} />

                  {/* Notes Editor */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <label htmlFor={`notes-${m.id}`} style={{ fontSize: 12.5, fontWeight: 700, color: C.midnight }}>
                      Meeting Reflections & Notes (Post-Meeting Lookback)
                    </label>
                    <textarea
                      id={`notes-${m.id}`}
                      value={notesState[m.id] || ""}
                      onChange={(e) => setNotesState(prev => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder="Write down key takeaways, targets set, questions raised, or feedback received during this meeting..."
                      style={{
                        width: "100%",
                        minHeight: 100,
                        borderRadius: 12,
                        border: `1px solid ${C.seaFog}`,
                        padding: "12px 14px",
                        fontSize: 13,
                        fontFamily: "inherit",
                        background: C.canvas,
                        color: C.midnight,
                        resize: "vertical",
                        outline: "none",
                        boxSizing: "border-box",
                        transition: "border-color 0.15s"
                      }}
                      onFocus={(e) => e.target.style.borderColor = C.signal}
                      onBlur={(e) => e.target.style.borderColor = C.seaFog}
                    />

                    {/* Save action bar */}
                    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12 }}>
                      {saveSuccess[m.id] && (
                        <span style={{ fontSize: 12, color: C.teal, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                          <CheckCircle2 size={13} /> Notes saved successfully!
                        </span>
                      )}
                      <button
                        onClick={() => handleSaveNotes(m.id)}
                        disabled={savingState[m.id]}
                        style={{
                          background: C.signal,
                          color: C.canvas,
                          border: "none",
                          borderRadius: 8,
                          padding: "8px 16px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          boxShadow: "0 2px 8px rgba(78,154,217,0.18)",
                          opacity: savingState[m.id] ? 0.7 : 1
                        }}
                      >
                        <Save size={13} />
                        {savingState[m.id] ? "Saving..." : "Save Notes"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Pager Navigation Bar (Max 3 or 5 items per page) ── */}
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 14,
            padding: "16px 20px",
            background: C.canvas,
            borderRadius: 16,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            marginBottom: 40
          }}>
            <div style={{ fontSize: 12.5, color: C.slate }}>
              Showing <strong style={{ color: C.midnight }}>{totalItems > 0 ? startIndex + 1 : 0}</strong> to{" "}
              <strong style={{ color: C.midnight }}>{endIndex}</strong> of{" "}
              <strong style={{ color: C.midnight }}>{totalItems}</strong> meetings
            </div>

            {totalPages > 1 && (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  onClick={() => loadMeetings(safePage - 1)}
                  disabled={safePage === 1}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.seaFog}`,
                    background: C.canvas,
                    color: safePage === 1 ? C.slate : C.midnight,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: safePage === 1 ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    opacity: safePage === 1 ? 0.5 : 1
                  }}
                >
                  <ChevronLeft size={14} /> Previous
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
                  <button
                    key={pageNum}
                    onClick={() => loadMeetings(pageNum)}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      border: safePage === pageNum ? "none" : `1px solid ${C.seaFog}`,
                      background: safePage === pageNum ? C.signal : C.canvas,
                      color: safePage === pageNum ? "#fff" : C.midnight,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      transition: "all 0.15s ease"
                    }}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  onClick={() => loadMeetings(safePage + 1)}
                  disabled={safePage === totalPages}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.seaFog}`,
                    background: C.canvas,
                    color: safePage === totalPages ? C.slate : C.midnight,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: safePage === totalPages ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    opacity: safePage === totalPages ? 0.5 : 1
                  }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
