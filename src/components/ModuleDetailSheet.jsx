import { useFeedback } from "../lib/feedback";
import { useState } from "react";
import { FileText, X, ChevronRight, Download, Loader2 } from "lucide-react";
import { C, shadow } from "../lib/theme";
import { moduleIconMap, moduleAccent } from "../lib/utils";
import StatusBadge from "./ui/StatusBadge";
import VideoWatchGate, { getModuleVideoUrl } from "./VideoWatchGate";
import { api } from "../lib/api";
import Dialog from "./ui/Dialog";

export default function ModuleDetailSheet({
  token,
  module,
  onClose,
  onViewFullDetails,
  onStartQuiz,
  onRefreshModules
}) {
  const { notify } = useFeedback();
  const [completing, setCompleting] = useState(false);
  const [watchedVideoId, setWatchedVideoId] = useState(null);

  if (!module) return null;
  const contentObj = typeof module.content === "string" 
    ? (() => { try { return JSON.parse(module.content); } catch { return {}; } })()
    : (module.content || {});

  const Icon = moduleIconMap[module.iconKey] || moduleIconMap[module.type?.toLowerCase()] || FileText;
  const accent = moduleAccent(module.status) || { color: C.signal, bg: C.ice };

  const rawLessons = module.lessons || contentObj.lessons || module.tasks || contentObj.tasks || [];
  const lessonsList = Array.isArray(rawLessons) ? rawLessons : [];

  const attachedFile = contentObj.attachedFile || (contentObj.fileName ? { fileName: contentObj.fileName, fileUrl: contentObj.fileUrl, fileSize: contentObj.fileSize } : null);

  // Video-ended gate: VIDEO modules with a playable file stay locked until watched.
  const videoGateBlocking = !!getModuleVideoUrl(module) && watchedVideoId !== module.id;

  const handleCompleteModule = async () => {
    if (!module || completing || module.status === "locked") return;
    setCompleting(true);
    try {
      if (token) {
        await api.onboarding.updateProgress(token, module.id, { status: "COMPLETED" });
      }
      await onRefreshModules?.();
      onClose?.();
      notify(`🎉 "${module.title}" marked as completed!`, "success");
    } catch (err) {
      console.warn("Failed to update progress:", err);
      notify(err?.message || "Unable to mark module as complete. Please try again.", "error");
    } finally {
      setCompleting(false);
    }
  };

  return <Dialog label={module.title} onClose={onClose} busy={completing}
      backdropStyle={{ padding: 0, background: "rgba(11,54,88,0.32)" }} style={{
        background: C.canvas,
        borderRadius: "24px 24px 0 0",
        boxShadow: shadow.xxl,
        maxHeight: "78vh",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Figtree, sans-serif",
        margin: "auto auto 0",
        maxWidth: 720,
        width: "100%",
        overflow: "hidden"
      }}>
        {/* drag handle */}
        <div style={{
          display: "flex",
          justifyContent: "center",
          padding: "10px 0 0"
        }}>
          <div style={{
            width: 40,
            height: 4,
            borderRadius: 99,
            background: C.seaFog
          }} />
        </div>

        {/* header */}
        <div style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          padding: "16px 24px 0"
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 14
          }}>
            <div style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: accent.bg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}>
              <Icon size={22} color={accent.color} strokeWidth={1.8} />
            </div>
            <div>
              <h2 tabIndex={-1} data-dialog-title style={{
                fontSize: 19,
                fontWeight: 800,
                color: C.midnight,
                margin: "0 0 4px",
                letterSpacing: "-0.02em"
              }}>
                {module.title}
              </h2>
              <StatusBadge type={module.status} />
            </div>
          </div>
          <button type="button" aria-label="Close module details" onClick={onClose} disabled={completing} style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            border: "none",
            background: C.bg,
            color: C.slate,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <X size={16} />
          </button>
        </div>

        {/* scrollable body */}
        <div style={{
          overflowY: "auto",
          padding: "22px 24px 28px"
        }}>
          <p style={{
            fontSize: 13.5,
            color: C.slate,
            lineHeight: 1.65,
            margin: "0 0 22px",
            fontWeight: 400
          }}>
            {module.desc || module.description}
          </p>

          {/* Embedded video player (VIDEO type only; gated until watched) */}
          <VideoWatchGate key={module.id} module={module} onWatched={setWatchedVideoId} />

          {/* progress stats */}
          <div style={{
            background: C.bg,
            border: `1px solid ${C.seaFog}`,
            borderRadius: 16,
            padding: "16px 18px",
            marginBottom: 20
          }}>
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginBottom: 10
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
                fontSize: 22,
                fontWeight: 800,
                color: accent.color,
                letterSpacing: "-0.03em"
              }}>
                {module.progress ?? 0}%
              </span>
            </div>
            <div style={{
              height: 6,
              background: C.seaFog,
              borderRadius: 99,
              overflow: "hidden"
            }}>
              <div style={{
                width: `${module.progress ?? 0}%`,
                height: "100%",
                background: accent.color,
                borderRadius: 99,
                transition: "width 0.5s ease"
              }} />
            </div>
          </div>

          {/* Attached Material */}
          {attachedFile && (
            <div style={{ marginBottom: 20 }}>
              <div style={{
                fontSize: 11, fontWeight: 700, color: C.slate,
                letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 10
              }}>
                Attached Material
              </div>
              <div style={{
                padding: "14px 16px", borderRadius: 14,
                border: `1px solid ${C.seaFog}`, background: C.canvas,
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 10, background: C.ice, color: C.signal,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                  }}>
                    <FileText size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {typeof attachedFile === "string" ? "Attached Orientation Document" : (attachedFile.fileName || "Attached Orientation Document")}
                    </div>
                    <div style={{ fontSize: 11, color: C.slate }}>
                      Orientation Resource {typeof attachedFile === "object" && attachedFile?.fileSize ? `(${Math.round(attachedFile.fileSize / 1024)} KB)` : ""}
                    </div>
                  </div>
                </div>
                {(typeof attachedFile === "string" ? attachedFile : attachedFile?.fileUrl) && (
                  <a
                    href={typeof attachedFile === "string" ? attachedFile : attachedFile.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      padding: "6px 12px", borderRadius: 8, background: C.signal,
                      color: C.canvas, fontSize: 11.5, fontWeight: 600, textDecoration: "none", flexShrink: 0
                    }}
                  >
                    <Download size={12} /> Download
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Lessons / contents */}
          <div style={{ marginBottom: 24 }}>
            <div style={{
              fontSize: 11, fontWeight: 700, color: C.slate,
              letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 10
            }}>
              Module Contents ({lessonsList.length} Lessons)
            </div>
            {lessonsList.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {lessonsList.map((task, i) => {
                  const title = typeof task === "string" ? task : (task?.title || task?.name || task?.label || task?.text || String(task || ""));
                  const lessonFile = typeof task === "object" ? (task.file || task.attachedFile) : null;
                  return (
                    <div key={i} style={{
                      padding: "10px 14px", borderRadius: 12, border: `1px solid ${C.seaFog}`,
                      fontSize: 13, color: C.midnight, fontWeight: 600,
                      display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <div style={{
                          width: 22, height: 22, borderRadius: 6, background: C.ice, color: C.signal,
                          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0
                        }}>
                          {i + 1}
                        </div>
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
                      </div>

                      {lessonFile && (
                        <a
                          href={typeof lessonFile === "string" ? lessonFile : lessonFile.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-flex", alignItems: "center", gap: 4,
                            padding: "4px 10px", borderRadius: 8, background: C.ice, border: `1px solid ${C.seaFog}`,
                            color: C.signal, fontSize: 11.5, fontWeight: 600, textDecoration: "none", flexShrink: 0
                          }}
                        >
                          <Download size={12} /> {typeof lessonFile === "object" && lessonFile.fileName ? lessonFile.fileName : "File"}
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{
                padding: "18px 16px", borderRadius: 14, border: `1px dashed ${C.seaFog}`,
                textAlign: "center", fontSize: 12, color: C.slate
              }}>
                No individual lessons listed for this module yet.
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
            <button onClick={() => onViewFullDetails(module)} style={{
              flex: 1, padding: "13px 20px", borderRadius: 24,
              border: `1px solid ${C.seaFog}`, background: C.canvas,
              color: C.midnight, fontFamily: "Figtree, sans-serif",
              fontSize: 13.5, fontWeight: 600, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 6
            }}>
              View Full Details
              <ChevronRight size={14} />
            </button>
            {module.status !== "completed" && (
              <button 
                onClick={() => {
                  if (module.status === "locked") return;
                  if (videoGateBlocking) return;
                  if (module.type === "QUIZ") {
                    onStartQuiz?.(module.id);
                  } else {
                    handleCompleteModule();
                  }
                }}
                disabled={completing || module.status === "locked" || videoGateBlocking}
                title={videoGateBlocking ? "Watch the full video to unlock completion" : undefined}
                style={{
                  flex: 1, padding: "13px 20px", borderRadius: 24,
                  border: "none",
                  background: (module.status === "locked" || videoGateBlocking) ? C.seaFog : module.status === "action-required" ? C.red : C.signal,
                  color: (module.status === "locked" || videoGateBlocking) ? C.slate : C.canvas,
                  fontFamily: "Figtree, sans-serif",
                  fontSize: 13.5, fontWeight: 600, cursor: (completing || module.status === "locked" || videoGateBlocking) ? "default" : "pointer",
                  textAlign: "center", opacity: (completing || videoGateBlocking) ? 0.7 : 1,
                  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6
                }}
              >
                {completing ? (
                  <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} />
                ) : module.status === "locked" ? (
                  "🔒 Locked Module"
                ) : videoGateBlocking ? (
                  "▶ Watch Video to Unlock"
                ) : module.type === "QUIZ" ? (
                  "Take Quiz"
                ) : module.status === "action-required" ? (
                  "Take Action"
                ) : (
                  "Complete Module & Continue"
                )}
              </button>
            )}
          </div>
        </div>
    </Dialog>;
}
