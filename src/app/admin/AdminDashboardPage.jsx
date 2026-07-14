import { useState, useEffect } from "react";
import { UserPlus, ClipboardList, ArrowRight, Users, LayoutGrid, AlertTriangle } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";

// Admin dashboard landing page.
// Backend contract:
//   Ready to hit: GET /api/admin/dashboard/metrics
//   -> { metrics: { totalEmployees, totalSupervisors, totalModules, avgCompletion, overdueTrainings } }
// NOTE: avgCompletion is currently a temporary proxy based on
// OnboardingRecord.completedAt, NOT real Phase/PhaseCriterion progress.
// Once phase/criterion-based completion calculation is built, this value
// will become accurate automatically — no frontend change needed.
export default function AdminDashboardPage({ user, token, onNavigate }) {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadMetrics() {
      setLoading(true);
      setError(null);
      try {
        const { metrics: fetched } = await api.admin.getMetrics(token);
        if (!cancelled) setMetrics(fetched || null);
      } catch (err) {
        console.warn("[admin] metrics endpoint failed:", err);
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Dashboard metrics aren't available right now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadMetrics();
    return () => { cancelled = true; };
  }, [token]);

  const statCards = [
    { label: "Total Employees", value: metrics?.totalEmployees, color: C.signal },
    { label: "Total Supervisors", value: metrics?.totalSupervisors, color: C.teal },
    { label: "Onboarding Modules", value: metrics?.totalModules, color: C.midnight },
    { label: "Avg. Completion", value: metrics?.avgCompletion != null ? `${metrics.avgCompletion}%` : null, color: C.signal, note: "temporary estimate" },
    { label: "Pending Trainings", value: metrics?.pendingTrainings, color: C.red }
  ];

  const actionCards = [
    {
      id: "users",
      icon: UserPlus,
      title: "Users & Assignments",
      desc: "Create accounts and assign supervisors or peer partners.",
      accent: C.signal
    },
    {
      id: "phases",
      icon: ClipboardList,
      title: "Phases & Criteria",
      desc: "Build and manage the onboarding phases every employee moves through.",
      accent: C.teal
    },
    {
      id: "homepageConfig",
      icon: LayoutGrid,
      title: "Homepage Config",
      desc: "Configure welcome videos, tour video, DTI history, and HRIS portal links.",
      accent: C.midnight
    }
  ];

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <div style={{ marginBottom: 28 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 4 }}>
        {new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
      </div>
      <h1 style={{ fontSize: 30, fontWeight: 800, color: C.midnight, letterSpacing: "-0.04em", margin: 0, lineHeight: 1.1 }}>
        Admin overview, {(user.fullName || "there").split(" ")[0]}.
      </h1>
      <p style={{ fontSize: 14, color: C.slate, marginTop: 6, fontWeight: 400 }}>
        Manage users, assignments, and onboarding phases.
      </p>
    </div>

    {error && <div style={{
      display: "flex", alignItems: "center", gap: 8,
      background: C.redTint, border: "1px solid rgba(212,24,61,0.22)", borderRadius: 16,
      padding: "12px 18px", fontSize: 12, color: C.red, marginBottom: 20
    }}>
      <AlertTriangle size={14} />
      {error}
    </div>}

    {/* metrics strip */}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 28 }}>
      {statCards.map(s => <div key={s.label} style={{
        background: C.canvas, borderRadius: 18, padding: "16px 18px",
        boxShadow: shadow.card, border: `1px solid ${C.seaFog}`
      }}>
        <div style={{ fontSize: 26, fontWeight: 800, color: loading ? C.slate : s.color, letterSpacing: "-0.03em", lineHeight: 1, marginBottom: 4 }}>
          {loading ? "—" : (s.value ?? "—")}
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.midnight }}>{s.label}</div>
        {s.note && !loading && metrics && <div style={{ fontSize: 9, color: C.slate, marginTop: 2, fontStyle: "italic" }}>{s.note}</div>}
      </div>)}
    </div>

    {/* action cards */}
    <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
      Admin Tools
    </h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
      {actionCards.map(({ id, icon: Icon, title, desc, accent }) => (
        <div key={id} onClick={() => onNavigate?.(id)} style={{
          background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card, padding: "22px 24px", cursor: "pointer",
          display: "flex", alignItems: "center", gap: 16, transition: "box-shadow 0.2s, transform 0.2s"
        }} onMouseEnter={e => {
          e.currentTarget.style.boxShadow = shadow.md;
          e.currentTarget.style.transform = "translateY(-2px)";
        }} onMouseLeave={e => {
          e.currentTarget.style.boxShadow = shadow.card;
          e.currentTarget.style.transform = "translateY(0)";
        }}>
          <div style={{
            width: 46, height: 46, borderRadius: 13, background: `${accent}18`,
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <Icon size={21} color={accent} strokeWidth={1.8} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, marginBottom: 2 }}>{title}</div>
            <div style={{ fontSize: 12, color: C.slate, lineHeight: 1.5 }}>{desc}</div>
          </div>
          <ArrowRight size={16} color={C.slate} />
        </div>
      ))}
    </div>
  </div>;
}