import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { moduleIconMap, moduleAccent } from "../../lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Groups modules by their dueDate (expects "YYYY-MM-DD"). Modules without
// a dueDate are collected separately and listed under "No date set".
function groupByDate(modules, meetings = []) {
  const map = {};
  const undated = [];
  for (const mod of modules) {
    if (mod.dueDate) {
      (map[mod.dueDate] ||= []).push({ type: 'module', item: mod });
    } else {
      undated.push(mod);
    }
  }
  for (const meet of meetings) {
    if (meet.scheduledAt) {
      const dateKey = new Date(meet.scheduledAt).toISOString().slice(0, 10);
      (map[dateKey] ||= []).push({ type: 'meeting', item: meet });
    }
  }
  return {
    map,
    undated
  };
}

export default function CalendarPage({
  modules,
  meetings = []
}) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const {
    map: eventsByDate,
    undated
  } = useMemo(() => groupByDate(modules, meetings), [modules, meetings]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric"
  });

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

  return <div style={{
    fontFamily: "Figtree, sans-serif"
  }}>
      <div style={{
      marginBottom: 24
    }}>
        <h1 style={{
        fontSize: 24,
        fontWeight: 800,
        color: C.midnight,
        margin: "0 0 6px",
        letterSpacing: "-0.03em"
      }}>
          Calendar
        </h1>
        <p style={{
        fontSize: 13.5,
        color: C.slate,
        margin: 0,
        fontWeight: 400
      }}>
          Deadlines for your onboarding modules and scheduled meetings, laid out by day.
        </p>
      </div>

      {/* month nav */}
      <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 16
    }}>
        <h2 style={{
        fontSize: 16,
        fontWeight: 700,
        color: C.midnight,
        margin: 0,
        letterSpacing: "-0.02em"
      }}>
          {monthLabel}
        </h2>
        <div style={{
        display: "flex",
        gap: 6
      }}>
          <button onClick={goPrevMonth} style={{
          width: 32,
          height: 32,
          borderRadius: "50%",
          border: `1px solid ${C.seaFog}`,
          background: C.canvas,
          color: C.slate,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}>
            <ChevronLeft size={15} />
          </button>
          <button onClick={goNextMonth} style={{
          width: 32,
          height: 32,
          borderRadius: "50%",
          border: `1px solid ${C.seaFog}`,
          background: C.canvas,
          color: C.slate,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* weekday header */}
      <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(7, 1fr)",
      gap: 8,
      marginBottom: 8
    }}>
        {WEEKDAYS.map(w => <div key={w} style={{
        fontSize: 11,
        fontWeight: 700,
        color: C.slate,
        textAlign: "center",
        letterSpacing: "0.04em",
        textTransform: "uppercase"
      }}>
            {w}
          </div>)}
      </div>

      {/* grid */}
      <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(7, 1fr)",
      gap: 8,
      marginBottom: 32
    }}>
        {cells.map((day, i) => {
        if (day === null) return <div key={i} />;
        const key = dateKey(day);
        const dayEvents = eventsByDate[key] || [];
        const isToday = key === todayKey;
        return <div key={i} style={{
          minHeight: 88,
          borderRadius: 14,
          border: `1px solid ${isToday ? C.signal : C.seaFog}`,
          background: C.canvas,
          padding: "8px 8px",
          display: "flex",
          flexDirection: "column",
          gap: 4
        }}>
              <span style={{
            fontSize: 11,
            fontWeight: isToday ? 800 : 600,
            color: isToday ? C.signal : C.midnight
          }}>
                {day}
              </span>
              {dayEvents.map(event => {
                if (event.type === 'module') {
                  const mod = event.item;
                  const accent = moduleAccent(mod.status);
                  return <div key={mod.id} title={mod.title} style={{
                    fontSize: 10.5,
                    fontWeight: 600,
                    color: accent.color,
                    background: accent.bg,
                    borderRadius: 6,
                    padding: "3px 6px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap"
                  }}>
                    {mod.title}
                  </div>;
                } else {
                  const meet = event.item;
                  const isCompleted = meet.completedAt !== null;
                  return <div key={meet.id} title={`Meeting: ${meet.meetingType}`} style={{
                    fontSize: 10.5,
                    fontWeight: 600,
                    color: isCompleted ? C.teal : C.signal,
                    background: isCompleted ? "#eaf7f6" : C.ice,
                    borderRadius: 6,
                    padding: "3px 6px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    border: `1px solid ${isCompleted ? C.teal : C.signal}33`
                  }}>
                    📅 {meet.meetingType.replace('_', ' ')}
                  </div>;
                }
              })}
            </div>;
      })}
      </div>

      {/* undated list */}
      {undated.length > 0 && <div>
          <div style={{
        fontSize: 11,
        fontWeight: 700,
        color: C.slate,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        marginBottom: 12
      }}>
            No Date Set
          </div>
          <div style={{
        display: "flex",
        flexDirection: "column",
        gap: 8
      }}>
            {undated.map(mod => {
          const Icon = moduleIconMap[mod.iconKey] || FileText;
          const accent = moduleAccent(mod.status);
          return <div key={mod.id} style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 16px",
            borderRadius: 14,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            boxShadow: shadow.card
          }}>
                  <div style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: accent.bg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}>
                    <Icon size={16} color={accent.color} strokeWidth={1.8} />
                  </div>
                  <div style={{
              flex: 1
            }}>
                    <div style={{
                fontSize: 13,
                fontWeight: 700,
                color: C.midnight
              }}>
                      {mod.title}
                    </div>
                    <div style={{
                fontSize: 11.5,
                color: C.slate
              }}>
                      {mod.dueLabel || "No deadline specified"}
                    </div>
                  </div>
                </div>;
        })}
          </div>
        </div>}
    </div>;
}