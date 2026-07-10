import { UserPlus, ClipboardList, ArrowRight } from "lucide-react";
import { C, shadow } from "../../lib/theme";

// Admin dashboard landing page.
// Metrics strip is intentionally omitted for now — GET /api/admin/dashboard/metrics
// is still a 501 stub on the backend (see adminController.js). Once that endpoint
// returns real data, add a stat strip here following the same pattern used in
// the employee DashboardPage.jsx (loading / error / real value, never hardcoded).
export default function AdminDashboardPage({ user, onNavigate }) {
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

    {/* placeholder banner instead of fake metrics */}
    <div style={{
      background: C.ice, border: `1px solid ${C.seaFog}`, borderRadius: 16,
      padding: "14px 18px", fontSize: 12, color: C.slate, marginBottom: 28
    }}>
      Dashboard metrics aren't available from the backend yet — this section will populate automatically once <code>GET /api/admin/dashboard/metrics</code> is implemented.
    </div>

    <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
      Admin Tools
    </h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 18 }}>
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