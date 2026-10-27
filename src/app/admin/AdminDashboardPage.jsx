import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import { UserPlus, ArrowRight, Users, LayoutGrid, AlertTriangle, Award, CheckCircle2, XCircle, Clock, X, Loader2, KeyRound } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { usePagedList } from "../../hooks/usePagedList";

// Minimal dependency-free donut chart matching the app's theme tokens.
// Segments get a small canvas-colored gap so adjacent slices stay readable
// on both light and dark canvases.
function Donut({ segments, size = 132, stroke = 16 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const total = segments.reduce((a, s) => a + s.value, 0);
  const filled = segments.filter(s => s.value > 0);
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.seaFog} strokeWidth={stroke} />
      {total > 0 && filled.map(s => {
        // Single 100% segment draws as a full ring; otherwise leave a 2.5px gap
        const isSingle = filled.length === 1;
        const dash = isSingle ? circ : Math.max((s.value / total) * circ - 2.5, 0.5);
        const el = (
          <circle
            key={s.key}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ - dash}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        );
        offset += isSingle ? 0 : (s.value / total) * circ;
        return el;
      })}
    </svg>
  );
}

export default function AdminDashboardPage({ user, token, onNavigate }) {
  const { notify } = useFeedback();
  const { isDark } = useTheme();
  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [phases, setPhases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Training Review Modal State
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  // Server-paged training records (opt-in ?page=): 10 per batch, refreshed
  // after every approve/reject decision.
  const trainingList = usePagedList({
    loaderFn: (page, pageSize) => api.admin.getTrainingRecords(token, { page, pageSize }),
    itemsKey: "records",
    pageSize: 10
  });
  const trainings = trainingList.items;
  const [trainingLoadError, setTrainingLoadError] = useState(false);
  const [updatingTrainingId, setUpdatingTrainingId] = useState(null);

  async function loadMetrics() {
    setLoading(true);
    setError(null);
    try {
      // Charts and attention cards only need list data; if those lag or fail,
      // the KPI strip still works off the metrics endpoint alone.
      const [metricsRes, usersRes, phasesRes] = await Promise.allSettled([
        api.admin.getMetrics(token),
        api.admin.getUsers(token),
        api.admin.getPhases(token)
      ]);
      if (metricsRes.status === "fulfilled") setMetrics(metricsRes.value.metrics || null);
      if (usersRes.status === "fulfilled") setUsers(usersRes.value.users || []);
      if (phasesRes.status === "fulfilled") setPhases(phasesRes.value.phases || []);
      if (metricsRes.status === "rejected") {
        const err = metricsRes.reason;
        console.warn("[admin] metrics endpoint failed:", err);
        setError(err instanceof ApiError ? err.message : "Dashboard metrics aren't available right now.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadTrainings() {
    setTrainingLoadError(false);
    const res = await trainingList.reset();
    if (!res) {
      console.error("[admin] failed to fetch training records:", res);
      setTrainingLoadError(true);
    }
    return res;
  }

  useEffect(() => {
    loadMetrics();
  }, [token]);

  function openTrainingReview() {
    setShowTrainingModal(true);
    loadTrainings();
  }

  async function handleTrainingDecision(id, status) {
    setUpdatingTrainingId(id);
    try {
      await api.admin.reviewTrainingRecord(token, id, { status });
      await loadTrainings();
      await loadMetrics();
    } catch (err) {
      notify(err.message || "Failed to update training record.", "error");
    } finally {
      setUpdatingTrainingId(null);
    }
  }

  const statCards = [
    { label: "Total Employees", value: metrics?.totalEmployees, color: C.signal, route: "users" },
    { label: "Total Supervisors", value: metrics?.totalSupervisors, color: C.signal, route: "supervisor-tracker" },
    { label: "Onboarding Modules", value: metrics?.totalModules, color: C.signal, route: "phases" },
    { label: "Avg. Completion", value: metrics?.avgCompletion != null ? `${metrics.avgCompletion}%` : null, color: C.signal, route: "supervisees", note: "cohort average" },
    // Red only when there is actually something to review — zero pending is
    // good news, not an alert.
    { label: "Pending Trainings", value: metrics?.pendingTrainings, color: (metrics?.pendingTrainings || 0) > 0 ? C.red : C.signal, onClick: openTrainingReview }
  ];

  const actionCards = [
    {
      id: "supervisor-tracker",
      icon: Users,
      title: "Supervisor Tracker",
      desc: "Track supervisor mentee allocations, coaching completion, and supervisor stats.",
      accent: C.teal
    },
    {
      id: "supervisees",
      icon: Users,
      title: "Employee Tracking",
      desc: "Monitor staff onboarding progress, requirements, and completion status.",
      accent: C.teal
    },
    {
      id: "homepageConfig",
      icon: LayoutGrid,
      title: "System Config & Feedback",
      desc: "Manage orientation videos, dynamic meeting types, supervisor guides, and feedback surveys.",
      accent: C.midnight
    }
  ];

  // ── Derived data for charts + attention cards (client-side from list data) ──
  const employees = users.filter(u => u.role === "EMPLOYEE");
  const missingSupervisor = employees.filter(u => !u.supervisor);
  const missingPeerPartner = employees.filter(u => !u.peerPartner);
  const tempPasswordUsers = users.filter(u => u.mustChangePassword);
  const completedEmployees = employees.filter(u => u.onboardingRecord?.completedAt);
  const inProgressEmployees = employees.filter(
    u => u.onboardingRecord && !u.onboardingRecord.completedAt
  );

  const phaseCounts = [
    ...phases.map(p => ({
      key: p.id,
      name: p.name,
      count: employees.filter(e => e.onboardingRecord?.phaseId === p.id).length
    })),
    { key: "no-record", name: "Not started", count: employees.filter(e => !e.onboardingRecord).length }
  ].filter(p => p.count > 0);

  const donutPalette = [C.signal, C.teal, C.midnight, C.slate];
  const donutSegments = phaseCounts.map((p, i) => ({
    ...p,
    color: donutPalette[i % donutPalette.length]
  }));

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginBottom: 4 }}>
          {new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </div>
        <h1 style={{ fontSize: 30, fontWeight: 800, color: C.midnight, letterSpacing: "-0.04em", margin: 0, lineHeight: 1.1 }}>
          Admin overview, {(user.fullName || "there").split(" ")[0]}.
        </h1>
        <p style={{ fontSize: 14, color: C.slate, marginTop: 6, fontWeight: 400 }}>
          Manage users, assignments, onboarding phases, and review training requests.
        </p>
      </div>

      {error && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          background: C.redTint, border: "1px solid rgba(212,24,61,0.22)", borderRadius: 16,
          padding: "12px 18px", fontSize: 12, color: C.red, marginBottom: 20
        }}>
          <AlertTriangle size={14} />
          {error}
        </div>
      )}

      {/* Clickable Metrics Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 14, marginBottom: 28 }}>
        {statCards.map(s => {
          const handleClick = () => {
            if (s.onClick) {
              s.onClick();
            } else if (s.route && onNavigate) {
              onNavigate(s.route);
            }
          };

          return (
            <div
              key={s.label}
              onClick={handleClick}
              style={{
                background: C.canvas, borderRadius: 18, padding: "16px 18px",
                boxShadow: shadow.card, border: `1px solid ${C.seaFog}`,
                cursor: "pointer", transition: "all 0.2s ease"
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = "translateY(-2px)";
                e.currentTarget.style.boxShadow = shadow.md;
                e.currentTarget.style.borderColor = s.color;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = shadow.card;
                e.currentTarget.style.borderColor = C.seaFog;
              }}
              title={`Click to view ${s.label}`}
            >
              <div style={{ fontSize: 26, fontWeight: 800, color: loading ? C.slate : s.color, letterSpacing: "-0.03em", lineHeight: 1, marginBottom: 4 }}>
                {loading ? "—" : (s.value ?? "—")}
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span>{s.label}</span>
                <ArrowRight size={12} color={C.slate} style={{ opacity: 0.6 }} />
              </div>
              {s.note && !loading && metrics && (
                <div style={{ fontSize: 9, color: C.slate, marginTop: 2, fontStyle: "italic" }}>{s.note}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Charts ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 14, marginBottom: 28 }}>
        {/* Phase distribution donut */}
        <div style={{
          background: C.canvas, borderRadius: 18, padding: "20px 22px",
          boxShadow: shadow.card, border: `1px solid ${C.seaFog}`
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 16 }}>
            Employees by phase
          </div>
          {loading ? (
            <div style={{ padding: 24, textAlign: "center", fontSize: 12, color: C.slate }}>Loading…</div>
          ) : employees.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", fontSize: 12, color: C.slate }}>
              No employees yet — the chart fills in as cohorts start.
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ position: "relative" }}>
                <Donut segments={donutSegments.map(s => ({ key: s.key, value: s.count, color: s.color }))} />
                <div style={{
                  position: "absolute", inset: 0, display: "flex",
                  flexDirection: "column", alignItems: "center", justifyContent: "center"
                }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: C.midnight, lineHeight: 1 }}>
                    {employees.length}
                  </div>
                  <div style={{ fontSize: 9, fontWeight: 600, color: C.slate, textTransform: "uppercase", letterSpacing: "0.06em", marginTop: 2 }}>
                    employees
                  </div>
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
                {donutSegments.map(s => (
                  <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <span style={{
                      width: 12, height: 12, borderRadius: 3.5, background: s.color, flexShrink: 0,
                      boxShadow: `0 0 0 2px ${C.canvas}`
                    }} />
                    <span style={{ flex: 1, color: C.slate, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span>
                    <span style={{ fontWeight: 700, color: C.midnight }}>{s.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Completion split bar */}
        <div style={{
          background: C.canvas, borderRadius: 18, padding: "20px 22px",
          boxShadow: shadow.card, border: `1px solid ${C.seaFog}`,
          display: "flex", flexDirection: "column"
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 16 }}>
            Onboarding status
          </div>
          {loading ? (
            <div style={{ padding: 24, textAlign: "center", fontSize: 12, color: C.slate }}>Loading…</div>
          ) : employees.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", fontSize: 12, color: C.slate }}>
              No active cohorts to show.
            </div>
          ) : (
            <>
              {/* Segmented bar with canvas-colored gaps so the segments stay
                  separable on the dark canvas, not one continuous strip */}
              <div style={{ display: "flex", gap: 3, height: 14, marginBottom: 16 }}>
                {[
                  { key: "done", count: completedEmployees.length, color: C.teal },
                  { key: "prog", count: inProgressEmployees.length, color: C.signal },
                  { key: "none", count: employees.length - completedEmployees.length - inProgressEmployees.length, color: C.seaFog }
                ].filter(s => s.count > 0).map((s, i, arr) => (
                  <div key={s.key} title={`${s.key === "done" ? "Completed" : s.key === "prog" ? "In progress" : "Not started"}: ${s.count}`}
                    style={{
                      flexBasis: `${(s.count / employees.length) * 100}%`,
                      background: s.color,
                      borderRadius: i === 0 ? "99px 5px 5px 99px" : i === arr.length - 1 ? "5px 99px 99px 5px" : 5
                    }} />
                ))}
              </div>
              {[
                { label: "Completed", count: completedEmployees.length, color: C.teal },
                { label: "In progress", count: inProgressEmployees.length, color: C.signal },
                { label: "Not started", count: employees.length - completedEmployees.length - inProgressEmployees.length, color: C.seaFog }
              ].filter(r => r.count > 0).map(r => (
                <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginBottom: 7 }}>
                  <span style={{
                    width: 12, height: 12, borderRadius: 3.5, background: r.color, flexShrink: 0,
                    boxShadow: `0 0 0 2px ${C.canvas}`
                  }} />
                  <span style={{ flex: 1, color: C.slate }}>{r.label}</span>
                  <span style={{ fontWeight: 700, color: C.midnight }}>
                    {r.count} <span style={{ fontWeight: 500, color: C.slate }}>
                      ({Math.round((r.count / employees.length) * 100)}%)
                    </span>
                  </span>
                </div>
              ))}
              <div style={{ marginTop: "auto", paddingTop: 10, fontSize: 11, color: C.slate, fontStyle: "italic" }}>
                Cohort average completion: {metrics?.avgCompletion ?? "—"}%
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Needs attention ── */}
      <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
        Needs attention
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 28 }}>
        {[
          {
            key: "trainings",
            label: "Training requests pending review",
            count: metrics?.pendingTrainings ?? 0,
            onClick: openTrainingReview,
            icon: Award
          },
          {
            key: "supervisor",
            label: "Employees missing a supervisor",
            count: missingSupervisor.length,
            route: "users",
            icon: UserPlus
          },
          {
            key: "peer",
            label: "Employees missing a peer partner",
            count: missingPeerPartner.length,
            route: "users",
            icon: Users
          },
          {
            key: "temppw",
            label: "Accounts still on temporary password",
            count: tempPasswordUsers.length,
            route: "users",
            icon: KeyRound
          }
        ].map(c => {
          const Icon = c.icon;
          const alert = c.count > 0;
          return (
            <div
              key={c.key}
              onClick={() => (c.onClick ? c.onClick() : onNavigate?.(c.route))}
              style={{
                background: C.canvas, borderRadius: 16, padding: "16px 18px",
                boxShadow: shadow.card, border: `1px solid ${alert ? "rgba(212,24,61,0.22)" : C.seaFog}`,
                cursor: "pointer", transition: "all 0.2s ease", display: "flex", gap: 14, alignItems: "center"
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = "translateY(-2px)";
                e.currentTarget.style.boxShadow = shadow.md;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = shadow.card;
              }}
            >
              <div style={{
                width: 38, height: 38, borderRadius: 11,
                background: alert ? C.redTint : C.tealTint, flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center"
              }}>
                <Icon size={18} color={alert ? C.red : C.teal} strokeWidth={1.8} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: alert ? C.red : C.teal, lineHeight: 1.1 }}>
                  {loading ? "—" : c.count}
                </div>
                <div style={{ fontSize: 11, color: C.slate, lineHeight: 1.4 }}>{c.label}</div>
              </div>
              <ArrowRight size={14} color={C.slate} style={{ flexShrink: 0, opacity: 0.6 }} />
            </div>
          );
        })}
      </div>

      {/* Action Cards */}
      <h2 style={{ fontSize: 17, fontWeight: 700, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
        Admin Tools
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
        {actionCards.map(({ id, icon: Icon, title, desc, accent }) => (
          <div
            key={id}
            onClick={() => onNavigate?.(id)}
            style={{
              background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
              boxShadow: shadow.card, padding: "22px 24px", cursor: "pointer",
              display: "flex", alignItems: "center", gap: 16, transition: "box-shadow 0.2s, transform 0.2s"
            }}
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = shadow.md;
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = shadow.card;
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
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

      {/* ── Training Request Approvals Review Modal (Section 3.4 Glitch Fix) ── */}
      {showTrainingModal && (
        <Dialog label="Training request reviews" onClose={() => setShowTrainingModal(false)} busy={Boolean(updatingTrainingId)} backdropStyle={{
            position: "fixed", inset: 0, zIndex: 1100,
            background: "rgba(6, 13, 23, 0.7)", backdropFilter: "blur(6px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }} style={{
              width: "100%", maxWidth: 760, maxHeight: "85vh",
              background: C.canvas,
              borderRadius: 22, border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.3)",
              display: "flex", flexDirection: "column", overflow: "hidden"
            }}>
            <div style={{
              padding: "20px 24px", borderBottom: `1px solid ${C.seaFog}`,
              display: "flex", alignItems: "center", justifyContent: "space-between"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: C.ice, color: C.signal, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Award size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 800, color: C.midnight, margin: 0 }}>Training Request Approvals</h3>
                  <div style={{ fontSize: 12, color: C.slate }}>Review and approve employee professional training submissions</div>
                </div>
              </div>
              <button aria-label="Close training request reviews" disabled={Boolean(updatingTrainingId)}
                onClick={() => setShowTrainingModal(false)}
                style={{ background: "none", border: "none", color: C.slate, cursor: "pointer", padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
              {trainingList.loading && trainings.length === 0 ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40, gap: 10, color: C.slate }}>
                  <Loader2 className="animate-spin" size={20} />
                  <span>Loading training requests...</span>
                </div>
              ) : trainingLoadError ? (
                <div style={{ textAlign: "center", padding: "40px 20px", color: C.red }}>
                  <Award size={36} style={{ margin: "0 auto 8px", opacity: 0.5 }} />
                  <div style={{ fontWeight: 700, color: C.midnight, marginBottom: 4 }}>Couldn't load requests</div>
                  <div style={{ fontSize: 13 }}>Please close the panel and try again.</div>
                </div>
              ) : trainings.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 20px", color: C.slate }}>
                  <Award size={36} style={{ margin: "0 auto 8px", opacity: 0.5 }} />
                  <div style={{ fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No Pending Training Requests</div>
                  <div style={{ fontSize: 13 }}>Employees have not submitted any training requests yet.</div>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {trainings.map(t => {
                    const isUpdating = updatingTrainingId === t.id;
                    const isPending = t.status === "REQUESTED";
                    const isApproved = t.status === "APPROVED" || t.status === "ATTENDED";
                    const isRejected = t.status === "REJECTED";

                    return (
                      <div
                        key={t.id}
                        style={{
                          padding: 16, borderRadius: 14, border: `1px solid ${C.seaFog}`,
                          background: isDark ? "rgba(255,255,255,0.03)" : C.bg,
                          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap"
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 240 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>
                            {t.title}
                          </div>
                          <div style={{ fontSize: 12, color: C.slate, marginTop: 4 }}>
                            <strong>{t.employeeName || "Employee"}</strong> {t.employeeEmail ? `(${t.employeeEmail})` : ""}
                            {" • "}Requested: {new Date(t.requestedAt).toLocaleDateString()}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{
                            padding: "4px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700,
                            background: isApproved ? C.tealTint : isRejected ? C.redTint : C.ice,
                            color: isApproved ? C.teal : isRejected ? C.red : C.signal
                          }}>
                            {t.status}
                          </span>

                          {isPending && (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                disabled={(Boolean(updatingTrainingId)) || (isUpdating)}
                                onClick={() => handleTrainingDecision(t.id, "APPROVED")}
                                style={{
                                  padding: "6px 12px", borderRadius: 8, border: "none",
                                  background: C.teal, color: C.canvas, fontSize: 12, fontWeight: 700,
                                  cursor: "pointer", display: "flex", alignItems: "center", gap: 4
                                }}
                              >
                                {isUpdating ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                                Approve
                              </button>
                              <button
                                disabled={(Boolean(updatingTrainingId)) || (isUpdating)}
                                onClick={() => handleTrainingDecision(t.id, "REJECTED")}
                                style={{
                                  padding: "6px 12px", borderRadius: 8, border: "none",
                                  background: C.red, color: C.canvas, fontSize: 12, fontWeight: 700,
                                  cursor: "pointer", display: "flex", alignItems: "center", gap: 4
                                }}
                              >
                                <XCircle size={12} />
                                Reject
                              </button>
                            </div>
                          )}

                          {t.status === "APPROVED" && (
                            <button
                              disabled={(Boolean(updatingTrainingId)) || (isUpdating)}
                              onClick={() => handleTrainingDecision(t.id, "ATTENDED")}
                              style={{
                                padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.teal}`,
                                background: "none", color: C.teal, fontSize: 12, fontWeight: 700,
                                cursor: "pointer"
                              }}
                            >
                              Mark Attended
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {!trainingList.loading && trainings.length > 0 && trainingList.meta.hasMore && (
                <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 0" }}>
                  <button
                    onClick={() => trainingList.loadMore()}
                    disabled={(Boolean(updatingTrainingId)) || (trainingList.loadingMore)}
                    style={{
                      padding: "8px 18px", borderRadius: 999, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, color: C.midnight, fontSize: 12.5, fontWeight: 700,
                      fontFamily: "Figtree, sans-serif", cursor: trainingList.loadingMore ? "wait" : "pointer",
                      display: "inline-flex", alignItems: "center", gap: 6
                    }}
                  >
                    {trainingList.loadingMore
                      ? <Loader2 className="animate-spin" size={13} />
                      : <Award size={13} />}
                    Show more{trainingList.meta.total > trainings.length
                      ? ` (${Math.min(10, trainingList.meta.total - trainings.length)} of ${trainingList.meta.total - trainings.length} remaining)`
                      : ""}
                  </button>
                </div>
              )}
            </div>

            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "flex-end" }}>
              <button aria-label="Close training request reviews" disabled={Boolean(updatingTrainingId)}
                onClick={() => setShowTrainingModal(false)}
                style={{
                  padding: "8px 18px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, fontWeight: 600, fontSize: 13, cursor: "pointer"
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