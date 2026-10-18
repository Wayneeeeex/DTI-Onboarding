import { useState, useEffect } from "react";
import { UserPlus, ClipboardList, ArrowRight, Users, LayoutGrid, AlertTriangle, Award, CheckCircle2, XCircle, Clock, X, Loader2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

export default function AdminDashboardPage({ user, token, onNavigate }) {
  const { isDark } = useTheme();
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Training Review Modal State
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  const [trainings, setTrainings] = useState([]);
  const [loadingTrainings, setLoadingTrainings] = useState(false);
  const [updatingTrainingId, setUpdatingTrainingId] = useState(null);

  async function loadMetrics() {
    setLoading(true);
    setError(null);
    try {
      const { metrics: fetched } = await api.admin.getMetrics(token);
      setMetrics(fetched || null);
    } catch (err) {
      console.warn("[admin] metrics endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "Dashboard metrics aren't available right now.");
    } finally {
      setLoading(false);
    }
  }

  async function loadTrainings() {
    setLoadingTrainings(true);
    try {
      const res = await api.admin.getTrainingRecords(token);
      setTrainings(res.records || []);
    } catch (err) {
      console.error("[admin] failed to fetch training records:", err);
    } finally {
      setLoadingTrainings(false);
    }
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
      alert(err.message || "Failed to update training record.");
    } finally {
      setUpdatingTrainingId(null);
    }
  }

  const statCards = [
    { label: "Total Employees", value: metrics?.totalEmployees, color: C.signal, route: "users" },
    { label: "Total Supervisors", value: metrics?.totalSupervisors, color: C.teal, route: "supervisor-tracker" },
    { label: "Onboarding Modules", value: metrics?.totalModules, color: C.midnight, route: "phases" },
    { label: "Avg. Completion", value: metrics?.avgCompletion != null ? `${metrics.avgCompletion}%` : null, color: C.signal, route: "supervisees", note: "cohort average" },
    { label: "Pending Trainings", value: metrics?.pendingTrainings, color: C.red, onClick: openTrainingReview }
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
      id: "phases",
      icon: ClipboardList,
      title: "Phases & Criteria",
      desc: "Build and manage the onboarding phases every employee moves through.",
      accent: C.signal
    },
    {
      id: "homepageConfig",
      icon: LayoutGrid,
      title: "System Config & Feedback",
      desc: "Manage orientation videos, dynamic meeting types, supervisor guides, and feedback surveys.",
      accent: C.midnight
    }
  ];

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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 28 }}>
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
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 1100,
            background: "rgba(6, 13, 23, 0.7)", backdropFilter: "blur(6px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}
          onClick={() => setShowTrainingModal(false)}
        >
          <div
            style={{
              width: "100%", maxWidth: 760, maxHeight: "85vh",
              background: isDark ? "#101d2b" : "#ffffff",
              borderRadius: 22, border: `1px solid ${C.seaFog}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.3)",
              display: "flex", flexDirection: "column", overflow: "hidden"
            }}
            onClick={e => e.stopPropagation()}
          >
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
              <button
                onClick={() => setShowTrainingModal(false)}
                style={{ background: "none", border: "none", color: C.slate, cursor: "pointer", padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
              {loadingTrainings ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40, gap: 10, color: C.slate }}>
                  <Loader2 className="animate-spin" size={20} />
                  <span>Loading training requests...</span>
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
                            background: isApproved ? "#eaf7f6" : isRejected ? C.redTint : C.ice,
                            color: isApproved ? C.teal : isRejected ? C.red : C.signal
                          }}>
                            {t.status}
                          </span>

                          {isPending && (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                disabled={isUpdating}
                                onClick={() => handleTrainingDecision(t.id, "APPROVED")}
                                style={{
                                  padding: "6px 12px", borderRadius: 8, border: "none",
                                  background: C.teal, color: "#fff", fontSize: 12, fontWeight: 700,
                                  cursor: "pointer", display: "flex", alignItems: "center", gap: 4
                                }}
                              >
                                {isUpdating ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                                Approve
                              </button>
                              <button
                                disabled={isUpdating}
                                onClick={() => handleTrainingDecision(t.id, "REJECTED")}
                                style={{
                                  padding: "6px 12px", borderRadius: 8, border: "none",
                                  background: C.red, color: "#fff", fontSize: 12, fontWeight: 700,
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
                              disabled={isUpdating}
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
            </div>

            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "flex-end" }}>
              <button
                onClick={() => setShowTrainingModal(false)}
                style={{
                  padding: "8px 18px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, fontWeight: 600, fontSize: 13, cursor: "pointer"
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