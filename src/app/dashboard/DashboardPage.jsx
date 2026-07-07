import { useState, useEffect } from "react";
import { Waves, FileText, ChevronRight, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";
import ModuleCard from "../../components/ModuleCard";

export default function DashboardPage({
  user,
  modules,
  loadingModules,
  modulesError,
  onOpenModule,
  onViewAllModules
}) {
  const hasModules = modules.length > 0;
  const urgentCount = modules.filter(m => m.status === "action-required").length;
  const completedCount = modules.filter(m => m.status === "completed").length;
  const firstUrgent = modules.find(m => m.status === "action-required");
  const hasProgress = typeof user.progressPercent === "number";
  return <div style={{
    fontFamily: "Figtree, sans-serif"
  }}>
      {/* welcome header */}
      <div style={{
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "space-between",
      marginBottom: 28,
      flexWrap: "wrap",
      gap: 12
    }}>
        <div>
          <div style={{
          fontSize: 12,
          fontWeight: 600,
          color: C.slate,
          marginBottom: 4
        }}>
            {new Date().toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
          })}
          </div>
          <h1 style={{
          fontSize: 30,
          fontWeight: 800,
          color: C.midnight,
          letterSpacing: "-0.04em",
          margin: 0,
          lineHeight: 1.1
        }}>
            Good morning, {(user.fullName || "there").split(" ")[0]}.
          </h1>
          <p style={{
          fontSize: 14,
          color: C.slate,
          marginTop: 6,
          fontWeight: 400
        }}>
            {loadingModules ? "Loading your onboarding status…" : hasModules ? <>
                You have{" "}
                <strong style={{
              color: C.red,
              fontWeight: 700
            }}>
                  {urgentCount} urgent action{urgentCount === 1 ? "" : "s"}
                </strong>{" "}
                requiring your attention.
              </> : "No onboarding modules have been assigned to you yet."}
          </p>
        </div>
        <div style={{
        padding: "10px 18px",
        borderRadius: 12,
        background: C.ice,
        border: `1px solid ${C.seaFog}`,
        fontSize: 12,
        color: C.midnight,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        gap: 7,
        whiteSpace: "nowrap"
      }}>
          <Waves size={14} color={C.signal} />
          Start Date: {user.startDate || "—"}
        </div>
      </div>

      {/* stat strip */}
      <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(4, 1fr)",
      gap: 14,
      marginBottom: 28
    }}>
        {[{
        label: "Tasks Complete",
        value: hasModules ? `${completedCount}` : "—",
        sub: hasModules ? `of ${modules.length} modules` : "no modules yet",
        color: C.teal,
        bar: hasModules ? completedCount / modules.length * 100 : 0
      }, {
        label: "Urgent Actions",
        value: hasModules ? `${urgentCount}` : "—",
        sub: hasModules ? "need attention" : "no modules yet",
        color: C.red,
        bar: hasModules ? urgentCount / modules.length * 100 : 0
      }, {
        label: "Completion Rate",
        value: hasProgress ? `${user.progressPercent}%` : "—",
        sub: hasProgress ? "above cohort avg." : "not available yet",
        color: C.midnight,
        bar: hasProgress ? user.progressPercent : 0
      }, {
        label: "Steps Complete",
        value: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? `${user.stepsComplete}/${user.stepsTotal}` : "—",
        sub: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? "overall onboarding" : "not available yet",
        color: C.signal,
        bar: typeof user.stepsComplete === "number" && typeof user.stepsTotal === "number" ? user.stepsComplete / Math.max(user.stepsTotal, 1) * 100 : 0
      }].map(s => <div key={s.label} style={{
        background: C.canvas,
        borderRadius: 18,
        padding: "18px 20px",
        boxShadow: shadow.card,
        border: `1px solid ${C.seaFog}`
      }}>
            <div style={{
          fontSize: 30,
          fontWeight: 800,
          color: loadingModules ? C.slate : s.color,
          letterSpacing: "-0.04em",
          lineHeight: 1,
          marginBottom: 4
        }}>
              {loadingModules ? "—" : s.value}
            </div>
            <div style={{
          fontSize: 12,
          fontWeight: 700,
          color: C.midnight
        }}>
              {s.label}
            </div>
            <div style={{
          fontSize: 11,
          color: C.slate,
          marginTop: 1,
          marginBottom: 10
        }}>
              {loadingModules ? "loading…" : s.sub}
            </div>
            <div style={{
          height: 3,
          background: C.seaFog,
          borderRadius: 99,
          overflow: "hidden"
        }}>
              <div style={{
            width: `${loadingModules ? 0 : s.bar}%`,
            height: "100%",
            background: s.color,
            borderRadius: 99,
            transition: "width 0.5s ease"
          }} />
            </div>
          </div>)}
      </div>

      {/* module grid heading */}
      <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 16
    }}>
        <h2 style={{
        fontSize: 17,
        fontWeight: 700,
        color: C.midnight,
        margin: 0,
        letterSpacing: "-0.02em"
      }}>
          Onboarding Modules
        </h2>
        <span onClick={onViewAllModules} style={{
        fontSize: 12,
        color: C.signal,
        fontWeight: 600,
        cursor: "pointer"
      }}>
          View all →
        </span>
      </div>

      {/* module cards */}
      {modulesError ? <div style={{
      background: "#fdf0f2",
      border: "1px solid rgba(212,24,61,0.22)",
      borderRadius: 18,
      padding: "20px 24px",
      color: C.red,
      fontSize: 13,
      fontWeight: 500,
      marginBottom: 28
    }}>
          {modulesError}
        </div> : !loadingModules && !hasModules ? <div style={{
      background: C.canvas,
      border: `1px dashed ${C.seaFog}`,
      borderRadius: 20,
      padding: "40px 24px",
      textAlign: "center",
      marginBottom: 28
    }}>
          <div style={{
        fontSize: 14,
        fontWeight: 700,
        color: C.midnight,
        marginBottom: 4
      }}>
            No onboarding modules yet
          </div>
          <div style={{
        fontSize: 12,
        color: C.slate
      }}>
            Once your modules are assigned, they'll show up here.
          </div>
        </div> : <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: 18,
      marginBottom: 28,
      opacity: loadingModules ? 0.6 : 1,
      transition: "opacity 0.2s"
    }}>
        {modules.map(mod => <ModuleCard key={mod.id} mod={mod} onOpen={onOpenModule} />)}
      </div>}

      {/* ── Dark CTA Banner ── */}
      <div style={{
      background: C.midnight,
      borderRadius: 20,
      padding: "0",
      display: "flex",
      alignItems: "stretch",
      overflow: "hidden",
      position: "relative",
      minHeight: 140,
      boxShadow: shadow.xxl
    }}>
        <div style={{
        width: 6,
        background: C.signal,
        flexShrink: 0
      }} />

        <div style={{
        flex: 1,
        padding: "32px 36px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24,
        position: "relative",
        zIndex: 1,
        flexWrap: "wrap"
      }}>
          {[280, 200, 130].map((d, i) => <div key={i} style={{
          position: "absolute",
          right: 60 + i * -20,
          top: "50%",
          transform: "translateY(-50%)",
          width: d,
          height: d,
          borderRadius: "50%",
          border: `1px solid rgba(78,154,217,${0.05 + i * 0.03})`,
          pointerEvents: "none"
        }} />)}

          <div style={{
          maxWidth: 560
        }}>
            <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 11px",
            borderRadius: 20,
            background: "rgba(212,24,61,0.18)",
            border: "1px solid rgba(212,24,61,0.25)",
            color: "#f8899e",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.10em",
            textTransform: "uppercase",
            marginBottom: 12
          }}>
              <AlertCircle size={9} />
              {firstUrgent ? `Action Required — ${firstUrgent.title}` : hasModules ? "You're all caught up" : "Nothing to show yet"}
            </div>
            <h2 style={{
            fontSize: 22,
            fontWeight: 800,
            color: C.canvas,
            letterSpacing: "-0.035em",
            margin: "0 0 8px",
            lineHeight: 1.2
          }}>
              {firstUrgent ? firstUrgent.title : hasModules ? "Every milestone is on track" : "Your onboarding modules will appear here"}
            </h2>
            <p style={{
            fontSize: 13,
            color: "rgba(255,255,255,0.55)",
            margin: 0,
            lineHeight: 1.6,
            fontWeight: 400
          }}>
              {firstUrgent ? firstUrgent.desc : hasModules ? "Keep checking back for new modules as your onboarding progresses." : "Once your team assigns onboarding tasks, they'll be listed above."}
              {user.startDate && <>
                  {" "}Your start date is{" "}
                  <strong style={{
                color: "rgba(255,255,255,0.80)",
                fontWeight: 600
              }}>
                    {user.startDate}
                  </strong>
                  .
                </>}
            </p>
          </div>

          {firstUrgent && <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flexShrink: 0
        }}>
            <button style={{
            padding: "14px 28px",
            borderRadius: 24,
            border: "none",
            background: C.signal,
            color: C.canvas,
            fontFamily: "Figtree, sans-serif",
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 4px 20px rgba(78,154,217,0.40)",
            whiteSpace: "nowrap",
            transition: "all 0.18s"
          }} onMouseEnter={e => {
            e.currentTarget.style.background = "#3a87c5";
          }} onMouseLeave={e => {
            e.currentTarget.style.background = C.signal;
          }}>
              Take Action <ArrowRight size={15} />
            </button>
            <button style={{
            padding: "10px 28px",
            borderRadius: 24,
            border: "1px solid rgba(255,255,255,0.16)",
            background: "transparent",
            color: "rgba(255,255,255,0.60)",
            fontFamily: "Figtree, sans-serif",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            whiteSpace: "nowrap"
          }}>
              Remind me later
            </button>
          </div>}
        </div>
      </div>
    </div>;
}