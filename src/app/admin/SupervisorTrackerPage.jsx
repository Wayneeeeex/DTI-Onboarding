import Dialog from "../../components/ui/Dialog";
import { useState, useEffect, useMemo } from "react";
import {
  Users,
  Search,
  Calendar,
  CheckCircle2,
  Clock,
  TrendingUp,
  ChevronRight,
  X,
  FileText,
  AlertTriangle,
  ArrowUpDown,
  Filter,
  Layers,
  Award,
  Loader2,
  Check,
  Building
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { usePagedList } from "../../hooks/usePagedList";

export default function SupervisorTrackerPage({ token, onNavigate }) {
  const { isDark } = useTheme();
  // Server-paged (opt-in ?page=): 10 supervisor cards per batch with a
  // "Show more" row. The summary metrics are computed globally by the server
  // and stay constant across pages.
  const trackerList = usePagedList({
    loaderFn: (page, pageSize) => api.admin.getSupervisorTracker(token, { page, pageSize }),
    itemsKey: "supervisors",
    pageSize: 10
  });
  const loading = trackerList.loading && trackerList.items.length === 0;
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState({});

  async function loadTrackerData(reset) {
    setError(null);
    const res = await (reset ? trackerList.reset() : trackerList.loadMore());
    if (!res) {
      setError("Failed to load supervisor tracker statistics.");
      return;
    }
    setSummary(res.summary || {});
    return res;
  }

  useEffect(() => {
    loadTrackerData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("ALL");
  const [menteeFilter, setMenteeFilter] = useState("ALL"); // ALL | WITH_MENTEES | NO_MENTEES
  const [sortBy, setSortBy] = useState("MENTEES_DESC"); // MENTEES_DESC | PROGRESS_DESC | MEETINGS_DESC | NAME_ASC

  // Drilldown Modal
  const [selectedSupervisor, setSelectedSupervisor] = useState(null);
  const [modalTab, setModalTab] = useState("mentees"); // mentees | meetings

  // Extract all distinct divisions
  const divisions = useMemo(() => {
    const set = new Set();
    (trackerList.items || []).forEach(s => {
      if (s.division) set.add(s.division);
    });
    return Array.from(set).sort();
  }, [trackerList.items]);

  // Filtered and sorted supervisors
  const filteredSupervisors = useMemo(() => {
    let list = [...(trackerList.items || [])];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        s =>
          (s.fullName || "").toLowerCase().includes(q) ||
          (s.email || "").toLowerCase().includes(q) ||
          (s.employeeId || "").toLowerCase().includes(q) ||
          (s.division || "").toLowerCase().includes(q) ||
          (s.mentees || []).some(m => (m.fullName || "").toLowerCase().includes(q))
      );
    }

    if (divisionFilter !== "ALL") {
      list = list.filter(s => s.division === divisionFilter);
    }

    if (menteeFilter === "WITH_MENTEES") {
      list = list.filter(s => s.menteesCount > 0);
    } else if (menteeFilter === "NO_MENTEES") {
      list = list.filter(s => s.menteesCount === 0);
    }

    list.sort((a, b) => {
      if (sortBy === "MENTEES_DESC") return b.menteesCount - a.menteesCount;
      if (sortBy === "PROGRESS_DESC") return b.avgProgress - a.avgProgress;
      if (sortBy === "MEETINGS_DESC") return (b.meetingStats?.completed || 0) - (a.meetingStats?.completed || 0);
      if (sortBy === "NAME_ASC") return (a.fullName || "").localeCompare(b.fullName || "");
      return 0;
    });

    return list;
  }, [trackerList.items, searchQuery, divisionFilter, menteeFilter, sortBy]);

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
          Admin Operations & Monitoring
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
          Supervisor & Mentee Tracker
        </h1>
        <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
          Track supervisor mentee allocations, coaching session compliance, document reviews, and supervisee progress across all divisions.
        </p>
      </div>

      {error && (
        <div style={{
          background: C.redTint, border: "1px solid rgba(212,24,61,0.2)", color: C.red,
          padding: "12px 18px", borderRadius: 14, fontSize: 12, marginBottom: 20,
          display: "flex", alignItems: "center", gap: 8
        }}>
          <AlertTriangle size={15} />
          {error}
        </div>
      )}

      {/* KPI Stats Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 26 }}>
        <div className="glass-card-elevated" style={{ padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Total Supervisors
            </span>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: `${C.signal}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Users size={15} color={C.signal} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.midnight, lineHeight: 1, marginBottom: 6 }}>
            {summary.totalSupervisors || 0}
          </div>
          <div style={{ fontSize: 11, color: C.slate }}>
            <strong>{summary.activeSupervisors || 0}</strong> active with mentees
          </div>
        </div>

        <div className="glass-card-elevated" style={{ padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Assigned Mentees
            </span>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: `${C.teal}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Award size={15} color={C.teal} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.teal, lineHeight: 1, marginBottom: 6 }}>
            {summary.totalMenteesAssigned || 0}
          </div>
          <div style={{ fontSize: 11, color: C.slate }}>
            Supervised employee onboarding cohorts
          </div>
        </div>

        <div className="glass-card-elevated" style={{ padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Mentee Avg. Progress
            </span>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: `${C.midnight}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={15} color={C.midnight} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.midnight, lineHeight: 1, marginBottom: 6 }}>
            {summary.overallMenteesAvgProgress || 0}%
          </div>
          <div style={{ width: "100%", height: 5, background: isDark ? "#263b4d" : "#eceff1", borderRadius: 99, overflow: "hidden" }}>
            <div style={{ width: `${summary.overallMenteesAvgProgress || 0}%`, height: "100%", background: C.teal, borderRadius: 99 }} />
          </div>
        </div>

        <div className="glass-card-elevated" style={{ padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Coaching Sessions
            </span>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: `${C.signal}15`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Calendar size={15} color={C.signal} />
            </div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.signal, lineHeight: 1, marginBottom: 6 }}>
            {summary.totalMeetingsConducted || 0}
          </div>
          <div style={{ fontSize: 11, color: C.slate }}>
            <strong>{summary.totalMeetingsScheduled || 0}</strong> upcoming / scheduled
          </div>
        </div>
      </div>

      {/* Filter & Controls Bar */}
      <div style={{
        background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 16,
        padding: "16px 20px", marginBottom: 22, boxShadow: shadow.card,
        display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between"
      }}>
        {/* Search */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 240px", minWidth: 200 }}>
          <div style={{
            position: "relative", width: "100%", display: "flex", alignItems: "center"
          }}>
            <Search size={15} color={C.slate} style={{ position: "absolute", left: 12 }} />
            <input
              type="text"
              placeholder="Search supervisor, mentee, email, or division..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                width: "100%", padding: "9px 12px 9px 34px", borderRadius: 10,
                border: `1px solid ${C.seaFog}`, background: isDark ? "#142436" : "#f8f9fa",
                fontSize: 12, color: C.midnight, outline: "none", boxSizing: "border-box"
              }}
            />
            {searchQuery && (
              <X size={14} color={C.slate} onClick={() => setSearchQuery("")} style={{ position: "absolute", right: 12, cursor: "pointer" }} />
            )}
          </div>
        </div>

        {/* Division Filter */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Building size={14} color={C.slate} />
          <select
            value={divisionFilter}
            onChange={e => setDivisionFilter(e.target.value)}
            style={{
              padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
              background: C.canvas, fontSize: 12, color: C.midnight, outline: "none", cursor: "pointer"
            }}
          >
            <option value="ALL">All Divisions</option>
            {divisions.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        {/* Allocation Filter */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Filter size={14} color={C.slate} />
          <select
            value={menteeFilter}
            onChange={e => setMenteeFilter(e.target.value)}
            style={{
              padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
              background: C.canvas, fontSize: 12, color: C.midnight, outline: "none", cursor: "pointer"
            }}
          >
            <option value="ALL">All Allocations</option>
            <option value="WITH_MENTEES">With Assigned Mentees</option>
            <option value="NO_MENTEES">Unassigned / No Mentees</option>
          </select>
        </div>

        {/* Sort */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ArrowUpDown size={14} color={C.slate} />
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            style={{
              padding: "8px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
              background: C.canvas, fontSize: 12, color: C.midnight, outline: "none", cursor: "pointer"
            }}
          >
            <option value="MENTEES_DESC">Sort: Most Mentees</option>
            <option value="PROGRESS_DESC">Sort: Highest Avg. Progress</option>
            <option value="MEETINGS_DESC">Sort: Most Sessions Done</option>
            <option value="NAME_ASC">Sort: Name (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Supervisors List Grid */}
      {loading ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 280, gap: 10, color: C.slate }}>
          <Loader2 className="animate-spin" size={24} />
          <span>Loading supervisor tracking data...</span>
        </div>
      ) : filteredSupervisors.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "50px 24px", background: C.canvas,
          borderRadius: 18, border: `1px solid ${C.seaFog}`, color: C.slate
        }}>
          <Users size={44} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>
            No Supervisors Found
          </h3>
          <p style={{ fontSize: 13, margin: 0 }}>
            {searchQuery || divisionFilter !== "ALL" || menteeFilter !== "ALL"
              ? "Try adjusting your search criteria or filter selections."
              : "No supervisor accounts have been configured yet."}
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: 16 }}>
          {filteredSupervisors.map(sup => {
            const hasMentees = sup.menteesCount > 0;
            return (
              <div
                key={sup.id}
                onClick={() => setSelectedSupervisor(sup)}
                className="glass-card-elevated"
                style={{
                  padding: "22px", borderRadius: 18, cursor: "pointer",
                  display: "flex", flexDirection: "column", justifyContent: "space-between",
                  transition: "all 0.2s ease"
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = "translateY(-3px)";
                  e.currentTarget.style.boxShadow = shadow.lg;
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = shadow.card;
                }}
              >
                <div>
                  {/* Top Row: Info & Mentee Badge */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <div>
                      <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: "0 0 3px" }}>
                        {sup.fullName}
                      </h3>
                      <div style={{ fontSize: 11, color: C.slate }}>
                        {sup.email} • {sup.division || "Unassigned Division"}
                      </div>
                    </div>
                    <span style={{
                      padding: "4px 10px", borderRadius: 12, fontSize: 10, fontWeight: 800,
                      background: hasMentees ? `${C.teal}16` : `${C.slate}15`,
                      color: hasMentees ? C.teal : C.slate,
                      textTransform: "uppercase"
                    }}>
                      {sup.menteesCount} {sup.menteesCount === 1 ? "Mentee" : "Mentees"}
                    </span>
                  </div>

                  {/* Progress Bar of Mentees */}
                  <div style={{ margin: "14px 0 16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: C.slate, marginBottom: 6 }}>
                      <span>Mentees Cohort Progress</span>
                      <span style={{ color: sup.avgProgress === 100 ? C.teal : C.signal }}>
                        {sup.avgProgress}% avg.
                      </span>
                    </div>
                    <div style={{ height: 6, background: isDark ? "#263b4d" : "#eceff1", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{
                        width: `${sup.avgProgress}%`, height: "100%",
                        background: sup.avgProgress === 100 ? C.teal : C.signal,
                        borderRadius: 99, transition: "width 0.4s ease"
                      }} />
                    </div>
                  </div>

                  {/* Stats Chips Row */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
                    <div style={{
                      background: isDark ? "#142436" : "#f8fafc", padding: "8px 10px", borderRadius: 10,
                      border: `1px solid ${C.seaFog}`, fontSize: 11
                    }}>
                      <div style={{ color: C.slate, fontSize: 10, textTransform: "uppercase", fontWeight: 700 }}>Mentees Status</div>
                      <div style={{ color: C.midnight, fontWeight: 700, marginTop: 2 }}>
                        {sup.completedMenteesCount} Done • {sup.inProgressMenteesCount} In Progress
                      </div>
                    </div>

                    <div style={{
                      background: isDark ? "#142436" : "#f8fafc", padding: "8px 10px", borderRadius: 10,
                      border: `1px solid ${C.seaFog}`, fontSize: 11
                    }}>
                      <div style={{ color: C.slate, fontSize: 10, textTransform: "uppercase", fontWeight: 700 }}>Coaching Sessions</div>
                      <div style={{ color: C.midnight, fontWeight: 700, marginTop: 2 }}>
                        {sup.meetingStats?.completed || 0} Done • {sup.meetingStats?.scheduled || 0} Sched.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer Link */}
                <div style={{
                  borderTop: `1px solid ${C.seaFog}`, paddingTop: "12px", display: "flex",
                  justifyContent: "space-between", alignItems: "center", fontSize: 11, color: C.slate
                }}>
                  <span>Employee ID: {sup.employeeId}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 700, color: C.signal }}>
                    View Stats & Mentees <ChevronRight size={13} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && trackerList.meta.hasMore && (
        <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 4px" }}>
          <button
            onClick={() => loadTrackerData(false)}
            disabled={trackerList.loadingMore}
            style={{
              padding: "9px 20px", borderRadius: 999, border: `1px solid ${C.seaFog}`,
              background: C.canvas, color: C.midnight, fontSize: 12.5, fontWeight: 700,
              fontFamily: "Figtree, sans-serif", cursor: trackerList.loadingMore ? "wait" : "pointer",
              display: "inline-flex", alignItems: "center", gap: 6
            }}
          >
            {trackerList.loadingMore
              ? <Loader2 className="animate-spin" size={14} />
              : <Users size={14} />}
            Show more supervisors{trackerList.meta.total > trackerList.items.length
              ? ` (${Math.min(10, trackerList.meta.total - trackerList.items.length)} of ${trackerList.meta.total - trackerList.items.length} remaining)`
              : ""}
          </button>
        </div>
      )}

      {/* Drill-down Modal */}
      {selectedSupervisor && (
        <Dialog label="Supervisor details" onClose={() => setSelectedSupervisor(null)} busy={false} backdropStyle={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1200, padding: 16,
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 22, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.xl, width: "100%", maxWidth: 860, maxHeight: "90vh",
            display: "flex", flexDirection: "column", overflow: "hidden"
          }}>
            {/* Modal Header */}
            <div style={{
              padding: "20px 26px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "flex-start", background: isDark ? "#162638" : "#f8fafc"
            }}>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{
                  width: 48, height: 48, borderRadius: "50%", background: `${C.signal}18`,
                  display: "flex", alignItems: "center", justifyContent: "center", color: C.signal, fontWeight: 800, fontSize: 18
                }}>
                  {selectedSupervisor.fullName?.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0 }}>
                    {selectedSupervisor.fullName}
                  </h3>
                  <p style={{ fontSize: 12, color: C.slate, margin: "2px 0 0" }}>
                    {selectedSupervisor.email} • {selectedSupervisor.division || "No Division"} • ID: {selectedSupervisor.employeeId}
                  </p>
                </div>
              </div>
              <button aria-label="Close supervisor details"
                onClick={() => setSelectedSupervisor(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Quick Stat Bar inside Modal */}
            <div style={{
              padding: "14px 26px", background: isDark ? "#122030" : "#f1f5f9",
              borderBottom: `1px solid ${C.seaFog}`, display: "flex", flexWrap: "wrap", gap: 24, fontSize: 12
            }}>
              <div>
                <span style={{ color: C.slate }}>Total Mentees:</span>{" "}
                <strong style={{ color: C.midnight }}>{selectedSupervisor.menteesCount}</strong>
              </div>
              <div>
                <span style={{ color: C.slate }}>Avg. Mentee Progress:</span>{" "}
                <strong style={{ color: selectedSupervisor.avgProgress === 100 ? C.teal : C.signal }}>
                  {selectedSupervisor.avgProgress}%
                </strong>
              </div>
              <div>
                <span style={{ color: C.slate }}>Coaching Completed:</span>{" "}
                <strong style={{ color: C.teal }}>{selectedSupervisor.meetingStats?.completed || 0}</strong>
              </div>
              <div>
                <span style={{ color: C.slate }}>Upcoming Sessions:</span>{" "}
                <strong style={{ color: C.signal }}>{selectedSupervisor.meetingStats?.scheduled || 0}</strong>
              </div>
              <div>
                <span style={{ color: C.slate }}>Pending Reviews:</span>{" "}
                <strong style={{ color: selectedSupervisor.submissionStats?.pending > 0 ? C.red : C.slate }}>
                  {selectedSupervisor.submissionStats?.pending || 0}
                </strong>
              </div>
            </div>

            {/* Tab Buttons */}
            <div style={{ display: "flex", borderBottom: `1px solid ${C.seaFog}`, padding: "0 26px" }}>
              <button
                onClick={() => setModalTab("mentees")}
                style={{
                  padding: "12px 18px", border: "none", background: "none",
                  borderBottom: modalTab === "mentees" ? `2px solid ${C.signal}` : "2px solid transparent",
                  color: modalTab === "mentees" ? C.signal : C.slate,
                  fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6
                }}
              >
                <Users size={15} />
                Assigned Mentees ({selectedSupervisor.mentees?.length || 0})
              </button>

              <button
                onClick={() => setModalTab("meetings")}
                style={{
                  padding: "12px 18px", border: "none", background: "none",
                  borderBottom: modalTab === "meetings" ? `2px solid ${C.signal}` : "2px solid transparent",
                  color: modalTab === "meetings" ? C.signal : C.slate,
                  fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6
                }}
              >
                <Calendar size={15} />
                Coaching & Meeting Log ({selectedSupervisor.recentMeetings?.length || 0})
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "20px 26px", overflowY: "auto", flex: 1 }}>
              {modalTab === "mentees" && (
                <div>
                  {(!selectedSupervisor.mentees || selectedSupervisor.mentees.length === 0) ? (
                    <div style={{ textAlign: "center", padding: "40px 16px", color: C.slate }}>
                      <Users size={36} style={{ margin: "0 auto 8px", opacity: 0.4 }} />
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>No mentees assigned yet</div>
                      <div style={{ fontSize: 12 }}>You can assign employees to this supervisor in Users & Assignments.</div>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {selectedSupervisor.mentees.map(m => (
                        <div
                          key={m.id}
                          style={{
                            padding: "16px 18px", borderRadius: 14, border: `1px solid ${C.seaFog}`,
                            background: isDark ? "#142436" : "#ffffff", display: "flex",
                            flexDirection: "column", gap: 10
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
                            <div>
                              <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight }}>{m.fullName}</div>
                              <div style={{ fontSize: 11, color: C.slate }}>
                                {m.email} • {m.position} • Start: {m.startDate}
                              </div>
                            </div>
                            <span style={{
                              padding: "3px 8px", borderRadius: 10, fontSize: 10, fontWeight: 800,
                              background: m.isCompleted ? `${C.teal}16` : `${C.signal}14`,
                              color: m.isCompleted ? C.teal : C.signal,
                              textTransform: "uppercase"
                            }}>
                              {m.isCompleted ? "Completed" : m.currentPhase}
                            </span>
                          </div>

                          {/* Progress */}
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.slate, fontWeight: 600, marginBottom: 4 }}>
                              <span>Overall Progress</span>
                              <span>{m.stepsComplete} of {m.stepsTotal} steps ({m.progressPercent}%)</span>
                            </div>
                            <div style={{ height: 6, background: isDark ? "#263b4d" : "#eceff1", borderRadius: 99, overflow: "hidden" }}>
                              <div style={{
                                width: `${m.progressPercent}%`, height: "100%",
                                background: m.progressPercent === 100 ? C.teal : C.signal,
                                borderRadius: 99
                              }} />
                            </div>
                          </div>

                          {/* Mentee meeting info */}
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.slate, paddingTop: 4 }}>
                            <span>Sessions with supervisor: <strong>{m.meetingsCount}</strong> ({m.completedMeetingsCount} done)</span>
                            {m.completedAt && <span style={{ color: C.teal, fontWeight: 700 }}>Graduated Onboarding</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {modalTab === "meetings" && (
                <div>
                  {(!selectedSupervisor.recentMeetings || selectedSupervisor.recentMeetings.length === 0) ? (
                    <div style={{ textAlign: "center", padding: "40px 16px", color: C.slate }}>
                      <Calendar size={36} style={{ margin: "0 auto 8px", opacity: 0.4 }} />
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>No coaching meetings recorded</div>
                      <div style={{ fontSize: 12 }}>Meetings scheduled by or for this supervisor will be shown here.</div>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {selectedSupervisor.recentMeetings.map(mtg => {
                        const isDone = mtg.status === "COMPLETED" || mtg.completedAt !== null;
                        const isMissed = mtg.status === "MISSED";
                        const isPostponed = mtg.status === "POSTPONED";

                        const statusBg = isDone ? `${C.teal}14` : isMissed ? `${C.red}14` : isPostponed ? "#fef3c7" : `${C.signal}14`;
                        const statusColor = isDone ? C.teal : isMissed ? C.red : isPostponed ? "#d97706" : C.signal;

                        return (
                          <div
                            key={mtg.id}
                            style={{
                              padding: "14px 16px", borderRadius: 12, border: `1px solid ${C.seaFog}`,
                              background: isDark ? "#142436" : "#ffffff", display: "flex",
                              justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                {mtg.meetingType?.replace(/_/g, " ")}
                              </div>
                              <div style={{ fontSize: 11, color: C.slate, marginTop: 2 }}>
                                Mentee: <strong>{mtg.employeeName}</strong> ({mtg.employeeEmail})
                              </div>
                              <div style={{ fontSize: 11, color: C.slate, marginTop: 2 }}>
                                Scheduled: {new Date(mtg.scheduledAt).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                {mtg.completedAt && ` • Completed: ${new Date(mtg.completedAt).toLocaleDateString()}`}
                              </div>
                            </div>

                            <span style={{
                              padding: "4px 10px", borderRadius: 10, fontSize: 10, fontWeight: 800,
                              background: statusBg, color: statusColor, textTransform: "uppercase"
                            }}>
                              {mtg.status || "SCHEDULED"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: "16px 26px", borderTop: `1px solid ${C.seaFog}`, display: "flex",
              justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8fafc"
            }}>
              <span style={{ fontSize: 12, color: C.slate }}>
                Supervisor record registered {new Date(selectedSupervisor.createdAt).toLocaleDateString()}
              </span>
              <button aria-label="Close supervisor details"
                onClick={() => setSelectedSupervisor(null)}
                style={{
                  padding: "8px 18px", borderRadius: 10, border: "none",
                  background: C.signal, color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer"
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
