import { useState, useEffect } from "react";
import { ArrowLeft, FileText, ChevronRight } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";
import ModuleCard from "../../components/ModuleCard";

export default function ModulesPage({
  modules,
  loadingModules,
  modulesError,
  initialSelectedId,
  onFocusHandled,
  onStartQuiz
}) {
  const [selected, setSelected] = useState(null);

  // If we arrived here from "View Full Details" on the Dashboard's sheet,
  // jump straight into that module's detail view, then let the parent
  // know so it can clear the handoff (otherwise a later sidebar click
  // into Modules would re-open this same module).
  useEffect(() => {
    if (!initialSelectedId) return;
    const match = modules.find(m => m.id === initialSelectedId);
    if (match) setSelected(match);
    onFocusHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasModules = modules.length > 0;

  if (selected) {
    const Icon = moduleIconMap[selected.iconKey] || FileText;
    const accent = moduleAccent(selected.status);
    return <div style={{
      fontFamily: "Figtree, sans-serif"
    }}>
        <button onClick={() => setSelected(null)} style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "none",
        border: "none",
        color: C.signal,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        padding: 0,
        marginBottom: 22
      }}>
          <ArrowLeft size={15} />
          Back to all modules
        </button>

        {/* header */}
        <div style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 16,
        marginBottom: 24
      }}>
          <div style={{
          width: 54,
          height: 54,
          borderRadius: 16,
          background: accent.bg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0
        }}>
            <Icon size={24} color={accent.color} strokeWidth={1.8} />
          </div>
          <div>
            <h1 style={{
            fontSize: 24,
            fontWeight: 800,
            color: C.midnight,
            margin: "0 0 6px",
            letterSpacing: "-0.03em"
          }}>
              {selected.title}
            </h1>
            <StatusBadge type={selected.status} />
          </div>
        </div>

        <p style={{
        fontSize: 14,
        color: C.slate,
        lineHeight: 1.65,
        margin: "0 0 24px",
        maxWidth: 720,
        fontWeight: 400
      }}>
          {selected.desc}
        </p>

        {/* progress card */}
        <div style={{
        background: C.canvas,
        border: `1px solid ${C.seaFog}`,
        borderRadius: 18,
        boxShadow: shadow.card,
        padding: "20px 24px",
        marginBottom: 24,
        maxWidth: 720
      }}>
          <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          marginBottom: 12
        }}>
            <span style={{
            fontSize: 11,
            fontWeight: 700,
            color: C.slate,
            letterSpacing: "0.06em",
            textTransform: "uppercase"
          }}>
              Your Progress
            </span>
            <span style={{
            fontSize: 26,
            fontWeight: 800,
            color: accent.color,
            letterSpacing: "-0.03em"
          }}>
              {selected.progress}%
            </span>
          </div>
          <div style={{
          height: 6,
          background: C.seaFog,
          borderRadius: 99,
          overflow: "hidden"
        }}>
            <div style={{
            width: `${selected.progress}%`,
            height: "100%",
            background: accent.color,
            borderRadius: 99,
            transition: "width 0.5s ease"
          }} />
          </div>
          {selected.dueLabel && <div style={{
          fontSize: 12,
          color: C.slate,
          marginTop: 12,
          fontWeight: 500
        }}>
              {selected.dueLabel}
            </div>}
        </div>

        {/* contents */}
        {selected.type === "QUIZ" ? (
          <div style={{ maxWidth: 720, marginBottom: 28 }}>
            <div style={{
              padding: "20px 24px", borderRadius: 16,
              border: `1px solid ${C.signal}33`, background: `${C.signal}08`,
              display: "flex", alignItems: "center", gap: 16, marginBottom: 20
            }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12, background: C.signal,
                display: "flex", alignItems: "center", justifyContent: "center",
                flexShrink: 0, fontSize: 20
              }}>
                📝
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>
                  This module includes a quiz
                </div>
                <div style={{ fontSize: 12, color: C.slate }}>
                  Click "Take Quiz" below to start. Your answers will be auto-graded and your supervisor will be notified.
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ maxWidth: 720, marginBottom: 28 }}>
            <div style={{
              fontSize: 11, fontWeight: 700, color: C.slate,
              letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 12
            }}>
              Module Contents
            </div>
            {Array.isArray(selected.tasks) && selected.tasks.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {selected.tasks.map((task, i) => (
                  <div key={i} style={{
                    padding: "12px 16px", borderRadius: 12,
                    border: `1px solid ${C.seaFog}`, background: C.canvas,
                    fontSize: 13.5, color: C.midnight, fontWeight: 500
                  }}>
                    {typeof task === "string" ? task : task.title}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{
                padding: "20px 18px", borderRadius: 14,
                border: `1px dashed ${C.seaFog}`,
                textAlign: "center", fontSize: 12, color: C.slate
              }}>
                No individual lessons have been listed for this module yet.
              </div>
            )}
          </div>
        )}

        {selected.status !== "completed" && (
          <button
            onClick={() => {
              if (selected.type === "QUIZ") {
                onStartQuiz?.(selected.id);
              }
            }}
            style={{
              padding: "13px 28px", borderRadius: 24, border: "none",
              background: selected.status === "action-required" ? C.red : C.signal,
              color: C.canvas, fontFamily: "Figtree, sans-serif",
              fontSize: 13.5, fontWeight: 600, cursor: "pointer",
              display: "inline-flex", alignItems: "center", gap: 6
            }}
          >
            {selected.type === "QUIZ" ? "Take Quiz" : (selected.status === "action-required" ? "Take Action" : "Continue")}
            <ChevronRight size={14} />
          </button>
        )}
      </div>;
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
          Onboarding Modules
        </h1>
        <p style={{
        fontSize: 13.5,
        color: C.slate,
        margin: 0,
        fontWeight: 400
      }}>
          {loadingModules ? "Loading your modules…" : hasModules ? `${modules.length} module${modules.length === 1 ? "" : "s"} assigned to you.` : "No onboarding modules have been assigned to you yet."}
        </p>
      </div>

      {modulesError ? <div style={{
      background: C.redTint,
      border: "1px solid rgba(212,24,61,0.22)",
      borderRadius: 18,
      padding: "20px 24px",
      color: C.red,
      fontSize: 13,
      fontWeight: 500
    }}>
          {modulesError}
        </div> : !loadingModules && !hasModules ? <div style={{
      background: C.canvas,
      border: `1px dashed ${C.seaFog}`,
      borderRadius: 20,
      padding: "48px 24px",
      textAlign: "center"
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
      opacity: loadingModules ? 0.6 : 1,
      transition: "opacity 0.2s"
    }}>
          {modules.map(mod => <ModuleCard key={mod.id} mod={mod} onOpen={setSelected} />)}
        </div>}
    </div>;
}