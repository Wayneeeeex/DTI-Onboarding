import { useState, useEffect } from "react";
import { Users, Calendar, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

export default function SupervisorDashboardPage({ user, token, onNavigate }) {
  const [supervisees, setSupervisees] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const { isDark } = useTheme();

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const [superviseesRes, meetingsRes] = await Promise.all([
          api.supervisor.getSupervisees(token),
          api.supervisor.getMeetings(token)
        ]);
        if (!cancelled) {
          setSupervisees(superviseesRes.supervisees || []);
          setMeetings(meetingsRes.meetings || []);
        }
      } catch (err) {
        console.warn("[supervisor] failed to load dashboard metrics:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, [token]);

  const activeSuperviseesCount = supervisees.length;
  const completedMeetingsCount = meetings.filter(m => m.completedAt).length;
  const pendingMeetingsCount = meetings.filter(m => !m.completedAt).length;

  const statCards = [
    { label: "Active Supervisees", value: activeSuperviseesCount, icon: Users, color: C.signal },
    { label: "Scheduled Meetings", value: pendingMeetingsCount, icon: Calendar, color: C.teal },
    { label: "Completed Milestones", value: completedMeetingsCount, icon: CheckCircle2, color: C.midnight }
  ];

  const actionCards = [
    {
      id: "supervisees",
      title: "Supervisee Progress Tracker",
      desc: "Check requirement checklists and trigger automatic phase advancement for onboarding employees.",
      icon: Users,
      accent: C.signal
    },
    {
      id: "meetings",
      title: "Schedule & Complete Coaching",
      desc: "Log target setting and recurring coaching milestones to unblock progress criteria.",
      icon: Calendar,
      accent: C.teal
    }
  ];

  const getIconBg = (colorVal) => {
    if (colorVal === C.signal) {
      return isDark ? "rgba(109, 180, 240, 0.16)" : "rgba(78, 154, 217, 0.12)";
    }
    if (colorVal === C.teal) {
      return isDark ? "rgba(91, 201, 199, 0.16)" : "rgba(66, 179, 177, 0.12)";
    }
    return isDark ? "rgba(232, 240, 248, 0.16)" : "rgba(11, 54, 88, 0.12)";
  };

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 4 }}>
          {new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h1 style={{ fontSize: 30, fontWeight: 800, color: C.midnight, letterSpacing: "-0.04em", margin: 0, lineHeight: 1.1 }}>
            Welcome, {(user.fullName || "Supervisor").split(" ")[0]}.
          </h1>
          <span style={{
            background: C.ice,
            color: C.signal,
            padding: "4px 10px",
            borderRadius: 20,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.03em",
            textTransform: "uppercase",
            display: "inline-flex",
            alignItems: "center",
            gap: 4
          }}>
            <ShieldCheck size={12} />
            Supervisor Mode
          </span>
        </div>
        <p style={{ fontSize: 14, color: C.slate, marginTop: 8, fontWeight: 400 }}>
          Track and mentor your onboarding team through target setting, journals, and phase advancement.
        </p>
      </div>

      {/* Stats strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18, marginBottom: 32 }}>
        {statCards.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.label} style={{
              background: C.canvas,
              borderRadius: 18,
              padding: "20px 24px",
              boxShadow: shadow.card,
              border: `1px solid ${C.seaFog}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between"
            }}>
              <div>
                <div style={{ fontSize: 32, fontWeight: 800, color: s.color, letterSpacing: "-0.04em", lineHeight: 1, marginBottom: 6 }}>
                  {loading ? "—" : s.value}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.slate }}>{s.label}</div>
              </div>
              <div style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: getIconBg(s.color),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: s.color
              }}>
                <Icon size={20} strokeWidth={2.2} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Action panel */}
      <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
        Quick Management Tools
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 18 }}>
        {actionCards.map(({ id, icon: Icon, title, desc, accent }) => (
          <div key={id} onClick={() => onNavigate(id)} style={{
            background: C.canvas,
            borderRadius: 20,
            border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card,
            padding: "24px 28px",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 20,
            transition: "all 0.2s ease"
          }} onMouseEnter={e => {
            e.currentTarget.style.boxShadow = shadow.md;
            e.currentTarget.style.transform = "translateY(-2px)";
          }} onMouseLeave={e => {
            e.currentTarget.style.boxShadow = shadow.card;
            e.currentTarget.style.transform = "translateY(0)";
          }}>
            <div style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: getIconBg(accent),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}>
              <Icon size={22} color={accent} strokeWidth={2} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>{title}</div>
              <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.5 }}>{desc}</div>
            </div>
            <ArrowRight size={18} color={C.slate} />
          </div>
        ))}
      </div>
    </div>
  );
}
