import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, FileText, X, Star, Bell, Trash2, Loader2, Plus } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Groups modules, meetings, and personal events by date ("YYYY-MM-DD").
// Modules without a dueDate are collected separately under "No date set".
function groupByDate(modules, meetings = [], events = []) {
  const map = {};
  const undated = [];
  for (const mod of modules) {
    if (mod.dueDate) {
      (map[mod.dueDate] ||= []).push({ type: "module", item: mod });
    } else {
      undated.push(mod);
    }
  }
  for (const meet of meetings) {
    if (meet.scheduledAt) {
      const dateKey = new Date(meet.scheduledAt).toISOString().slice(0, 10);
      (map[dateKey] ||= []).push({ type: "meeting", item: meet });
    }
  }
  for (const ev of events) {
    if (ev.eventDate) {
      (map[ev.eventDate] ||= []).push({ type: "personal", item: ev });
    }
  }
  return { map, undated };
}

export default function CalendarPage({
  token,
  modules,
  meetings = [],
  events = [],
  onEventsChanged
}) {
  const { isDark } = useTheme();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [activeDay, setActiveDay] = useState(null); // "YYYY-MM-DD" | null
  const [newTitle, setNewTitle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newImportant, setNewImportant] = useState(false);
  const [newReminder, setNewReminder] = useState(false);
  const [newReminderTime, setNewReminderTime] = useState("08:00");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [formError, setFormError] = useState(null);

  const { map: eventsByDate, undated } = useMemo(
    () => groupByDate(modules, meetings, events),
    [modules, meetings, events]
  );

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = new Date().toISOString().slice(0, 10);

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  function dateKey(day) {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
  }

  function goPrevMonth() {
    setCursor(new Date(year, month - 1, 1));
  }
  function goNextMonth() {
    setCursor(new Date(year, month + 1, 1));
  }

  function openDay(key) {
    setActiveDay(key);
    setNewTitle("");
    setNewNotes("");
    setNewImportant(false);
    setNewReminder(false);
    setNewReminderTime("08:00");
    setFormError(null);
  }

  function closeDay() {
    setActiveDay(null);
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError("Please enter a title.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.employee.createCalendarEvent(token, {
        title: newTitle.trim(),
        notes: newNotes.trim() || null,
        eventDate: activeDay,
        isImportant: newImportant,
        reminderAt: newReminder ? `${activeDay}T${newReminderTime}:00` : null
      });
      setNewTitle("");
      setNewNotes("");
      setNewImportant(false);
      setNewReminder(false);
      setNewReminderTime("08:00");
      onEventsChanged?.();
    } catch (err) {
      setFormError("Unable to save this note. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvent(id) {
    setDeletingId(id);
    try {
      await api.employee.deleteCalendarEvent(token, id);
      onEventsChanged?.();
    } catch (err) {
      alert("Failed to delete this note.");
    } finally {
      setDeletingId(null);
    }
  }

  const activeDayEvents = activeDay ? (eventsByDate[activeDay] || []).filter(e => e.type === "personal") : [];

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, margin: "0 0 6px", letterSpacing: "-0.03em" }}>
          Calendar
        </h1>
        <p style={{ fontSize: 13.5, color: C.slate, margin: 0, fontWeight: 400 }}>
          Deadlines, scheduled meetings, and your own notes — click any day to add one.
        </p>
      </div>

      {/* month nav */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
          {monthLabel}
        </h2>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={goPrevMonth} style={navBtnStyle}>
            <ChevronLeft size={15} />
          </button>
          <button onClick={goNextMonth} style={navBtnStyle}>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* weekday header */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, marginBottom: 8 }}>
        {WEEKDAYS.map(w => (
          <div key={w} style={{ fontSize: 11, fontWeight: 700, color: C.slate, textAlign: "center", letterSpacing: "0.04em", textTransform: "uppercase" }}>
            {w}
          </div>
        ))}
      </div>

      {/* grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, marginBottom: 32 }}>
        {cells.map((day, i) => {
          if (day === null) return <div key={i} />;
          const key = dateKey(day);
          const dayEvents = eventsByDate[key] || [];
          const isToday = key === todayKey;
          return (
            <div
              key={i}
              onClick={() => openDay(key)}
              style={{
                minHeight: 88,
                borderRadius: 14,
                border: `1px solid ${isToday ? C.signal : C.seaFog}`,
                background: C.canvas,
                padding: "8px 8px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
                cursor: "pointer",
                transition: "border-color 0.15s ease"
              }}
            >
              <span style={{ fontSize: 11, fontWeight: isToday ? 800 : 600, color: isToday ? C.signal : C.midnight }}>
                {day}
              </span>
              {dayEvents.map(event => {
                if (event.type === "module") {
                  const mod = event.item;
                  const accent = moduleAccent(mod.status);
                  return (
                    <div key={mod.id} title={mod.title} style={{ ...chipStyle, color: accent.color, background: accent.bg }}>
                      {mod.title}
                    </div>
                  );
                }
                if (event.type === "meeting") {
                  const meet = event.item;
                  const isCompleted = meet.completedAt !== null;
                  return (
                    <div key={meet.id} title={`Meeting: ${meet.meetingType}`} style={{
                      ...chipStyle,
                      color: isCompleted ? C.teal : C.signal,
                      background: isCompleted ? "#eaf7f6" : C.ice,
                      border: `1px solid ${isCompleted ? C.teal : C.signal}33`
                    }}>
                      📅 {meet.meetingType.replace("_", " ")}
                    </div>
                  );
                }
                // personal note
                const ev = event.item;
                return (
                  <div key={ev.id} title={ev.title} style={{
                    ...chipStyle,
                    color: ev.isImportant ? C.red : C.signal,
                    background: ev.isImportant ? C.redTint : C.ice,
                    border: `1px solid ${ev.isImportant ? C.red : C.signal}33`,
                    display: "flex",
                    alignItems: "center",
                    gap: 3
                  }}>
                    {ev.isImportant ? <Star size={9} fill="currentColor" /> : "📝"} {ev.title}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* undated modules list */}
      {undated.length > 0 && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 12 }}>
            No Date Set
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {undated.map(mod => {
              const Icon = moduleIconMap[mod.iconKey] || FileText;
              const accent = moduleAccent(mod.status);
              return (
                <div key={mod.id} style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
                  borderRadius: 14, border: `1px solid ${C.seaFog}`, background: C.canvas, boxShadow: shadow.card
                }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 10, background: accent.bg,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                  }}>
                    <Icon size={16} color={accent.color} strokeWidth={1.8} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{mod.title}</div>
                    <div style={{ fontSize: 11.5, color: C.slate }}>{mod.dueLabel || "No deadline specified"}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day detail / add-note modal */}
      {activeDay && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)",
          zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16
        }}>
          <div style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`, boxShadow: shadow.md,
            width: "100%", maxWidth: 460, padding: 24, fontFamily: "Figtree, sans-serif",
            maxHeight: "85vh", overflowY: "auto"
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                {new Date(activeDay + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
              </h3>
              <button onClick={closeDay} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}>
                <X size={18} />
              </button>
            </div>

            {/* existing personal notes for this day */}
            {activeDayEvents.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 18 }}>
                {activeDayEvents.map(({ item: ev }) => (
                  <div key={ev.id} style={{
                    padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                    background: ev.isImportant ? C.redTint : C.bg, display: "flex", alignItems: "flex-start", gap: 8
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        {Boolean(ev.isImportant) && <Star size={12} color={C.red} fill={C.red} />}
                        {ev.reminderAt && (
                          <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 700, color: C.signal }}>
                            <Bell size={12} />
                            {new Date(ev.reminderAt.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                          </span>
                        )}
                        <span style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{ev.title}</span>
                      </div>
                      {ev.notes && (
                        <div style={{ fontSize: 12, color: C.slate, marginTop: 4, lineHeight: 1.4 }}>{ev.notes}</div>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      disabled={deletingId === ev.id}
                      style={{ background: "none", border: "none", cursor: "pointer", color: C.red, padding: 2, flexShrink: 0 }}
                      title="Delete note"
                    >
                      {deletingId === ev.id ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : <Trash2 size={13} />}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* add new note form */}
            <form onSubmit={handleAddEvent} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Title (e.g. Submit COE, Team huddle)"
                style={inputStyle}
              />
              <textarea
                value={newNotes}
                onChange={e => setNewNotes(e.target.value)}
                placeholder="Notes (optional)"
                rows={2}
                style={{ ...inputStyle, resize: "vertical", fontFamily: "Figtree, sans-serif" }}
              />
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setNewImportant(v => !v)}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "8px 14px", borderRadius: 20,
                    border: `1.5px solid ${newImportant ? C.red : C.seaFog}`,
                    background: newImportant ? C.redTint : C.canvas,
                    color: newImportant ? C.red : C.slate,
                    fontSize: 12, fontWeight: 700, cursor: "pointer",
                    fontFamily: "Figtree, sans-serif", transition: "all 0.15s ease"
                  }}
                >
                  <Star size={13} fill={newImportant ? "currentColor" : "none"} />
                  Important
                </button>
                <button
                  type="button"
                  onClick={() => setNewReminder(v => !v)}
                  style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "8px 14px", borderRadius: 20,
                    border: `1.5px solid ${newReminder ? C.signal : C.seaFog}`,
                    background: newReminder ? C.ice : C.canvas,
                    color: newReminder ? C.signal : C.slate,
                    fontSize: 12, fontWeight: 700, cursor: "pointer",
                    fontFamily: "Figtree, sans-serif", transition: "all 0.15s ease"
                  }}
                >
                  <Bell size={13} fill={newReminder ? "currentColor" : "none"} />
                  Reminder
                </button>
                {newReminder && (
                  <input
                    type="time"
                    value={newReminderTime}
                    onChange={e => setNewReminderTime(e.target.value)}
                    style={{
                      padding: "7px 10px", borderRadius: 10, border: `1px solid ${C.signal}`,
                      fontSize: 12, color: C.midnight, background: C.canvas,
                      fontFamily: "Figtree, sans-serif", outline: "none",
                      colorScheme: isDark ? "dark" : "light"
                    }}
                  />
                )}
              </div>

              {formError && <div style={{ fontSize: 12, color: C.red, fontWeight: 600 }}>{formError}</div>}

              <button
                type="submit"
                disabled={saving}
                style={{
                  marginTop: 4, padding: "10px 0", borderRadius: 12, border: "none",
                  background: C.signal, color: C.canvas, fontFamily: "Figtree, sans-serif",
                  fontSize: 13, fontWeight: 700, cursor: saving ? "default" : "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6
                }}
              >
                {saving ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={14} />}
                Add Note
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

const navBtnStyle = {
  width: 32, height: 32, borderRadius: "50%", border: `1px solid ${C.seaFog}`,
  background: C.canvas, color: C.slate, cursor: "pointer",
  display: "flex", alignItems: "center", justifyContent: "center"
};

const chipStyle = {
  fontSize: 10.5, fontWeight: 600, borderRadius: 6, padding: "3px 6px",
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
};

const inputStyle = {
  width: "100%", padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
  fontSize: 13, color: C.midnight, background: C.canvas, boxSizing: "border-box", outline: "none"
};