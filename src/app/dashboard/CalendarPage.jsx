import { useFeedback } from "../../lib/feedback";
import { useState, useMemo } from "react";
import { 
  ChevronLeft, ChevronRight, FileText, X, Star, Bell, Trash2, Loader2, Plus, 
  Calendar as CalendarIcon, BookOpen, BookMarked, CheckCircle, Clock, MapPin, ExternalLink
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Groups modules, meetings, personal events, and journals by date ("YYYY-MM-DD").
// Modules without a dueDate are collected separately under "No date set".
function groupByDate(modules = [], meetings = [], events = [], journals = []) {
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
      const dateKey = typeof meet.scheduledAt === "string" 
        ? meet.scheduledAt.slice(0, 10) 
        : new Date(meet.scheduledAt).toISOString().slice(0, 10);
      (map[dateKey] ||= []).push({ type: "meeting", item: meet });
    }
  }

  for (const ev of events) {
    if (ev.eventDate) {
      (map[ev.eventDate] ||= []).push({ type: "personal", item: ev });
    }
  }

  for (const j of journals) {
    if (j.createdAt) {
      const dateKey = typeof j.createdAt === "string"
        ? j.createdAt.slice(0, 10)
        : new Date(j.createdAt).toISOString().slice(0, 10);
      (map[dateKey] ||= []).push({ type: "journal", item: j });
    }
  }

  return { map, undated };
}

export default function CalendarPage({
  token,
  modules = [],
  meetings = [],
  events = [],
  journals = [],
  onEventsChanged
}) {
  const { notify } = useFeedback();
  const { isDark } = useTheme();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [activeDay, setActiveDay] = useState(null); // "YYYY-MM-DD" | null
  const [selectedItem, setSelectedItem] = useState(null); // { type, item } | null
  const [newTitle, setNewTitle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newImportant, setNewImportant] = useState(false);
  const [newReminder, setNewReminder] = useState(false);
  const [newReminderTime, setNewReminderTime] = useState("08:00");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [formError, setFormError] = useState(null);

  const { map: eventsByDate, undated } = useMemo(
    () => groupByDate(modules, meetings, events, journals),
    [modules, meetings, events, journals]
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

  async function handleDeleteEvent(id, e) {
    e?.stopPropagation();
    setDeletingId(id);
    try {
      await api.employee.deleteCalendarEvent(token, id);
      if (selectedItem?.type === "personal" && selectedItem.item.id === id) {
        setSelectedItem(null);
      }
      onEventsChanged?.();
    } catch (err) {
      notify("Failed to delete this note.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  const allActiveDayEvents = activeDay ? (eventsByDate[activeDay] || []) : [];

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, margin: "0 0 6px", letterSpacing: "-0.03em" }}>
          Calendar & Schedule
        </h1>
        <p style={{ fontSize: 13.5, color: C.slate, margin: 0, fontWeight: 400 }}>
          Track onboarding milestones, scheduled coaching meetings, reflective journals, and personal notes. Click any item for full details or click a day to add notes.
        </p>
      </div>

      {/* month nav */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
          {monthLabel}
        </h2>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={goPrevMonth} style={navBtnStyle} title="Previous month">
            <ChevronLeft size={15} />
          </button>
          <button onClick={goNextMonth} style={navBtnStyle} title="Next month">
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
                minHeight: 96,
                borderRadius: 14,
                border: `1px solid ${isToday ? C.signal : C.seaFog}`,
                background: C.canvas,
                padding: "8px 8px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
                cursor: "pointer",
                transition: "all 0.15s ease",
                position: "relative"
              }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = C.signal}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = isToday ? C.signal : C.seaFog}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11, fontWeight: isToday ? 800 : 600, color: isToday ? C.signal : C.midnight }}>
                  {day}
                </span>
                {dayEvents.length > 3 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); openDay(key); }}
                    title={`View all ${dayEvents.length} items for this day`}
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: C.signal,
                      background: C.ice,
                      border: `1px solid C.seaFog`,
                      borderRadius: 6,
                      padding: "2px 6px",
                      cursor: "pointer",
                      transition: "all 0.15s ease"
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = C.ice}
                    onMouseLeave={(e) => e.currentTarget.style.background = C.ice}
                  >
                    +{dayEvents.length - 3} more
                  </button>
                )}
              </div>

              {dayEvents.slice(0, 3).map(event => {
                if (event.type === "module") {
                  const mod = event.item;
                  const accent = moduleAccent(mod.status);
                  return (
                    <div 
                      key={mod.id} 
                      onClick={(e) => { e.stopPropagation(); setSelectedItem(event); }}
                      title={`Module: ${mod.title}`} 
                      style={{ ...chipStyle, color: accent.color, background: accent.bg, cursor: "pointer" }}
                    >
                      📚 {mod.title}
                    </div>
                  );
                }
                if (event.type === "meeting") {
                  const meet = event.item;
                  const isCompleted = meet.completedAt !== null;
                  return (
                    <div 
                      key={meet.id} 
                      onClick={(e) => { e.stopPropagation(); setSelectedItem(event); }}
                      title={`Meeting: ${meet.meetingType}`} 
                      style={{
                        ...chipStyle,
                        color: isCompleted ? C.teal : C.signal,
                        background: isCompleted ? C.tealTint : C.ice,
                        border: `1px solid ${isCompleted ? C.teal : C.signal}33`,
                        cursor: "pointer"
                      }}
                    >
                      📅 {meet.meetingType.replace(/_/g, " ")}
                    </div>
                  );
                }
                if (event.type === "journal") {
                  const j = event.item;
                  return (
                    <div 
                      key={j.id} 
                      onClick={(e) => { e.stopPropagation(); setSelectedItem(event); }}
                      title={`Journal: ${j.content}`} 
                      style={{
                        ...chipStyle,
                        color: C.signalText,
                        background: C.ice,
                        border: `1px solid ${C.seaFog}`,
                        cursor: "pointer"
                      }}
                    >
                      📖 {j.content ? (j.content.length > 18 ? j.content.slice(0, 18) + "..." : j.content) : "Journal"}
                    </div>
                  );
                }
                // personal note
                const ev = event.item;
                return (
                  <div 
                    key={ev.id} 
                    onClick={(e) => { e.stopPropagation(); setSelectedItem(event); }}
                    title={ev.title} 
                    style={{
                      ...chipStyle,
                      color: ev.isImportant ? C.red : C.signal,
                      background: ev.isImportant ? C.redTint : C.ice,
                      border: `1px solid ${ev.isImportant ? C.red : C.signal}33`,
                      display: "flex",
                      alignItems: "center",
                      gap: 3,
                      cursor: "pointer"
                    }}
                  >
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
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 12 }}>
            No Date Set ({undated.length})
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
            {undated.map(mod => {
              const Icon = moduleIconMap[mod.iconKey] || FileText;
              const accent = moduleAccent(mod.status);
              return (
                <div 
                  key={mod.id} 
                  onClick={() => setSelectedItem({ type: "module", item: mod })}
                  style={{
                    display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
                    borderRadius: 14, border: `1px solid ${C.seaFog}`, background: C.canvas, boxShadow: shadow.card,
                    cursor: "pointer", transition: "transform 0.15s ease"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-2px)"}
                  onMouseLeave={(e) => e.currentTarget.style.transform = "none"}
                >
                  <div style={{
                    width: 34, height: 34, borderRadius: 10, background: accent.bg,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                  }}>
                    <Icon size={16} color={accent.color} strokeWidth={1.8} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {mod.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: C.slate }}>
                      {mod.dueLabel || "No deadline specified"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day detail / add-note modal (enlarged prompt) */}
      {activeDay && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(5px)",
          zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 20
        }}>
          <div style={{
            background: C.canvas, borderRadius: 22, border: `1px solid ${C.seaFog}`, boxShadow: shadow.md,
            width: "100%", maxWidth: 720, padding: "28px 32px", fontFamily: "Figtree, sans-serif",
            maxHeight: "88vh", overflowY: "auto"
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, borderBottom: `1px solid ${C.seaFog}`, paddingBottom: 16 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <h3 style={{ fontSize: 20, fontWeight: 800, color: C.midnight, margin: 0, letterSpacing: "-0.02em" }}>
                    {new Date(activeDay + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                  </h3>
                  <span style={{
                    padding: "3px 8px", borderRadius: 12, background: C.ice, color: C.signal,
                    fontSize: 11, fontWeight: 700
                  }}>
                    {allActiveDayEvents.length} {allActiveDayEvents.length === 1 ? "Item" : "Items"}
                  </span>
                </div>
                <p style={{ fontSize: 13, color: C.slate, margin: "4px 0 0" }}>
                  Items scheduled on this day. Click any item card for complete details, or add personal notes below.
                </p>
              </div>
              <button onClick={closeDay} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 6, borderRadius: "50%" }}>
                <X size={20} />
              </button>
            </div>

            {/* list all items for this day */}
            {allActiveDayEvents.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
                {allActiveDayEvents.map((ev, idx) => {
                  if (ev.type === "module") {
                    const mod = ev.item;
                    const accent = moduleAccent(mod.status);
                    return (
                      <div 
                        key={idx}
                        onClick={() => setSelectedItem(ev)}
                        style={{
                          padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                          background: C.bg, display: "flex", alignItems: "center", justifyContent: "space-between",
                          cursor: "pointer"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <BookOpen size={15} color={accent.color} />
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{mod.title}</div>
                            <div style={{ fontSize: 11, color: C.slate }}>Module • Status: {mod.status}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: accent.color }}>View →</span>
                      </div>
                    );
                  }
                  if (ev.type === "meeting") {
                    const meet = ev.item;
                    return (
                      <div 
                        key={idx}
                        onClick={() => setSelectedItem(ev)}
                        style={{
                          padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                          background: C.bg, display: "flex", alignItems: "center", justifyContent: "space-between",
                          cursor: "pointer"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <CalendarIcon size={15} color={C.signal} />
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{meet.meetingType?.replace(/_/g, " ")}</div>
                            <div style={{ fontSize: 11, color: C.slate }}>Coaching Session • {meet.completedAt ? "Completed" : "Scheduled"}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: C.signal }}>View →</span>
                      </div>
                    );
                  }
                  if (ev.type === "journal") {
                    const j = ev.item;
                    return (
                      <div 
                        key={idx}
                        onClick={() => setSelectedItem(ev)}
                        style={{
                          padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                          background: C.bg, display: "flex", alignItems: "center", justifyContent: "space-between",
                          cursor: "pointer"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <BookMarked size={15} color="#9333ea" />
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>Reflective Journal Log</div>
                            <div style={{ fontSize: 11, color: C.slate, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {j.content}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 700, color: C.signalText }}>View →</span>
                      </div>
                    );
                  }
                  // personal note
                  const item = ev.item;
                  return (
                    <div 
                      key={idx}
                      onClick={() => setSelectedItem(ev)}
                      style={{
                        padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                        background: item.isImportant ? C.redTint : C.bg, display: "flex", alignItems: "flex-start", gap: 8,
                        cursor: "pointer"
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          {Boolean(item.isImportant) && <Star size={12} color={C.red} fill={C.red} />}
                          {item.reminderAt && (
                            <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 700, color: C.signal }}>
                              <Bell size={12} />
                              {new Date(item.reminderAt.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                            </span>
                          )}
                          <span style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{item.title}</span>
                        </div>
                        {item.notes && (
                          <div style={{ fontSize: 12, color: C.slate, marginTop: 4, lineHeight: 1.4 }}>{item.notes}</div>
                        )}
                      </div>
                      <button
                        onClick={(e) => handleDeleteEvent(item.id, e)}
                        disabled={deletingId === item.id}
                        style={{ background: "none", border: "none", cursor: "pointer", color: C.red, padding: 2, flexShrink: 0 }}
                        title="Delete note"
                      >
                        {deletingId === item.id ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : <Trash2 size={13} />}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: "16px 0", textAlign: "center", color: C.slate, fontSize: 13, marginBottom: 16 }}>
                No events or deadlines for this date yet.
              </div>
            )}

            {/* add new note form */}
            <div style={{ borderTop: `1px solid ${C.seaFog}`, paddingTop: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: C.midnight, marginBottom: 10 }}>
                Add Personal Note or Reminder
              </div>
              <form onSubmit={handleAddEvent} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <input
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="Title (e.g. Submit COE, Follow-up HR)"
                  style={inputStyle}
                />
                <textarea
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  placeholder="Notes or description (optional)"
                  rows={2}
                  style={{ ...inputStyle, resize: "vertical", fontFamily: "Figtree, sans-serif" }}
                />
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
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
        </div>
      )}

      {/* Full Event Details Modal (enlarged prompt) */}
      {selectedItem && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(5px)",
          zIndex: 1400, display: "flex", alignItems: "center", justifyContent: "center", padding: 20
        }}>
          <div style={{
            background: C.canvas, borderRadius: 22, border: `1px solid ${C.seaFog}`, boxShadow: shadow.md,
            width: "100%", maxWidth: 640, padding: "28px 32px", fontFamily: "Figtree, sans-serif"
          }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <span style={{
                  display: "inline-block", fontSize: 11, fontWeight: 800, textTransform: "uppercase",
                  padding: "3px 8px", borderRadius: 6, marginBottom: 8,
                  background: selectedItem.type === "module" ? C.ice :
                              selectedItem.type === "meeting" ? C.tealTint :
                              selectedItem.type === "journal" ? C.ice : C.redTint,
                  color: selectedItem.type === "module" ? C.signalText :
                         selectedItem.type === "meeting" ? C.teal :
                         selectedItem.type === "journal" ? C.signalText : C.red
                }}>
                  {selectedItem.type === "module" ? "Onboarding Module" :
                   selectedItem.type === "meeting" ? "Coaching Meeting" :
                   selectedItem.type === "journal" ? "Reflective Journal Log" : "Personal Note"}
                </span>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0, lineHeight: 1.3 }}>
                  {selectedItem.type === "module" ? selectedItem.item.title :
                   selectedItem.type === "meeting" ? selectedItem.item.meetingType?.replace(/_/g, " ") :
                   selectedItem.type === "journal" ? (selectedItem.item.phaseName ? `Phase: ${selectedItem.item.phaseName}` : "Onboarding Journal Entry") :
                   selectedItem.item.title}
                </h3>
              </div>
              <button 
                onClick={() => setSelectedItem(null)} 
                style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
              {selectedItem.type === "module" && (
                <>
                  <div style={detailRowStyle}>
                    <span style={detailLabelStyle}>Status:</span>
                    <span style={{ fontWeight: 700, color: C.midnight }}>{selectedItem.item.status || "IN_PROGRESS"}</span>
                  </div>
                  {selectedItem.item.dueDate && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Due Date:</span>
                      <span style={{ color: C.midnight }}>{selectedItem.item.dueDate}</span>
                    </div>
                  )}
                  {selectedItem.item.dueLabel && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Timeline:</span>
                      <span style={{ color: C.midnight }}>{selectedItem.item.dueLabel}</span>
                    </div>
                  )}
                  {selectedItem.item.description && (
                    <div style={{ marginTop: 6, fontSize: 13, color: C.slate, lineHeight: 1.5 }}>
                      {selectedItem.item.description}
                    </div>
                  )}
                </>
              )}

              {selectedItem.type === "meeting" && (
                <>
                  <div style={detailRowStyle}>
                    <span style={detailLabelStyle}>Scheduled Date:</span>
                    <span style={{ fontWeight: 700, color: C.midnight }}>
                      {new Date(selectedItem.item.scheduledAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}
                    </span>
                  </div>
                  <div style={detailRowStyle}>
                    <span style={detailLabelStyle}>Status:</span>
                    <span style={{ fontWeight: 700, color: selectedItem.item.completedAt ? C.teal : C.signal }}>
                      {selectedItem.item.completedAt ? `Completed on ${selectedItem.item.completedAt}` : "Scheduled / Upcoming"}
                    </span>
                  </div>
                  {selectedItem.item.location && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Location:</span>
                      <span style={{ color: C.midnight }}>{selectedItem.item.location}</span>
                    </div>
                  )}
                  {selectedItem.item.notes && (
                    <div style={{ marginTop: 6, padding: 12, borderRadius: 10, background: C.bg, fontSize: 13, color: C.midnight, lineHeight: 1.5 }}>
                      <strong>Agenda / Notes:</strong> {selectedItem.item.notes}
                    </div>
                  )}
                </>
              )}

              {selectedItem.type === "journal" && (
                <>
                  <div style={detailRowStyle}>
                    <span style={detailLabelStyle}>Logged Date:</span>
                    <span style={{ fontWeight: 700, color: C.midnight }}>
                      {new Date(selectedItem.item.createdAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}
                    </span>
                  </div>
                  {selectedItem.item.phaseName && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Onboarding Phase:</span>
                      <span style={{ color: C.midnight }}>{selectedItem.item.phaseName}</span>
                    </div>
                  )}
                  <div style={{ marginTop: 8, padding: 14, borderRadius: 12, background: C.bg, fontSize: 13.5, color: C.midnight, lineHeight: 1.6, border: `1px solid ${C.seaFog}` }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase", marginBottom: 6 }}>
                      Reflection & Key Learnings
                    </div>
                    {selectedItem.item.content}
                  </div>
                </>
              )}

              {selectedItem.type === "personal" && (
                <>
                  <div style={detailRowStyle}>
                    <span style={detailLabelStyle}>Date:</span>
                    <span style={{ fontWeight: 700, color: C.midnight }}>{selectedItem.item.eventDate}</span>
                  </div>
                  {selectedItem.item.reminderAt && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Reminder:</span>
                      <span style={{ color: C.signal, fontWeight: 700 }}>
                        {new Date(selectedItem.item.reminderAt.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                      </span>
                    </div>
                  )}
                  {selectedItem.item.isImportant && (
                    <div style={detailRowStyle}>
                      <span style={detailLabelStyle}>Priority:</span>
                      <span style={{ color: C.red, fontWeight: 700 }}>Marked as Important ⭐</span>
                    </div>
                  )}
                  {selectedItem.item.notes && (
                    <div style={{ marginTop: 8, padding: 12, borderRadius: 10, background: C.bg, fontSize: 13, color: C.midnight, lineHeight: 1.5 }}>
                      {selectedItem.item.notes}
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                onClick={() => setSelectedItem(null)}
                style={{
                  padding: "8px 18px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, fontSize: 13, fontWeight: 700, cursor: "pointer"
                }}
              >
                Close
              </button>
            </div>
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
  fontSize: 10.5, fontWeight: 700, borderRadius: 6, padding: "3px 6px",
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
  cursor: "pointer", transition: "all 0.15s ease", display: "block"
};

const inputStyle = {
  width: "100%", padding: "9px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
  fontSize: 13, color: C.midnight, background: C.canvas, boxSizing: "border-box", outline: "none"
};

const detailRowStyle = {
  display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, padding: "4px 0"
};

const detailLabelStyle = {
  color: C.slate, fontWeight: 600
};