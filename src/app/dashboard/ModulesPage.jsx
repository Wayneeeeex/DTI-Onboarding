import { useFeedback } from "../../lib/feedback";
import { useState, useEffect, useMemo, useRef } from "react";
import { ArrowLeft, FileText, ChevronRight, Download, Loader2, Lock } from "lucide-react";
import { useTheme } from "../../lib/ThemeContext";
import { C, shadow } from "../../lib/theme";
import { moduleIconMap, moduleAccent } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";
import ModuleCard from "../../components/ModuleCard";
import VideoWatchGate, { getModuleVideoUrl } from "../../components/VideoWatchGate";
import { api } from "../../lib/api";
import { readLearningProgress, writeLearningProgress } from "../../lib/learningProgress";
import FeedbackBanner from "../../components/ui/FeedbackBanner";

export default function ModulesPage({
  token,
  userId,
  modules,
  loadingModules,
  modulesError,
  initialSelectedId,
  onFocusHandled,
  onStartQuiz,
  onRefreshModules
}) {
  const { notify } = useFeedback();
  const { isDark } = useTheme();
  const [selectedId, setSelectedId] = useState(null);
  const [activeStep, setActiveStep] = useState(0); // 0 = Overview, 1..N = Lessons
  const [maxReachedStep, setMaxReachedStep] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [watchedVideoId, setWatchedVideoId] = useState(null);
  const [resumeStep, setResumeStep] = useState(0);
  const [localSaveProblem, setLocalSaveProblem] = useState(false);
  const [syncError, setSyncError] = useState(null);
  const [startedIds, setStartedIds] = useState(() => new Set());
  const statusRequest = useRef(null);
  const viewVersion = useRef(0);
  const rawSelected = modules.find(m => m.id === selectedId) || null;
  const selected = rawSelected && startedIds.has(rawSelected.id) && rawSelected.status === "not-started"
    ? { ...rawSelected, status: "in-progress" } : rawSelected;
  // Video-ended gate: VIDEO modules with a playable file stay locked until watched.
  const videoGateBlocking = !!selected && selected.status !== "completed" && !!getModuleVideoUrl(selected) && watchedVideoId !== selected.id;

  function getLessonsList(mod) {
    if (!mod) return [];
    const contentObj = typeof mod.content === "string"
      ? (() => { try { return JSON.parse(mod.content); } catch { return {}; } })()
      : (mod.content || {});
    const raw = mod.lessons || contentObj.lessons || mod.tasks || contentObj.tasks || [];
    return Array.isArray(raw) ? raw : [];
  }

  const selectedLessons = useMemo(() => getLessonsList(rawSelected),
    [rawSelected?.id, rawSelected?.content, rawSelected?.lessons, rawSelected?.tasks]);
  const totalSteps = selectedLessons.length;
  const lessonRevision = JSON.stringify(selectedLessons);

  // Anonymous legacy positions are deliberately not reused across accounts.
  useEffect(() => {
    viewVersion.current++;
    statusRequest.current = null;
    setSyncError(null);
    setLocalSaveProblem(false);
    if (!selected) {
      setActiveStep(0);
      setMaxReachedStep(0);
      setResumeStep(0);
    } else {
      const saved = readLearningProgress(userId, selected.id, selectedLessons);
      const completed = selected.status === "completed" || selected.status === "COMPLETED";
      setMaxReachedStep(completed ? totalSteps : saved.furthest);
      setResumeStep(saved.step);
      setActiveStep(completed ? 0 : saved.step);
    }
    return () => { viewVersion.current++; };
  }, [selectedId, userId, lessonRevision]);

  useEffect(() => { setStartedIds(new Set()); }, [userId]);

  useEffect(() => {
    if (selected?.status === "completed") {
      setMaxReachedStep(totalSteps);
      setSyncError(null);
    }
  }, [selected?.status, totalSteps]);

  useEffect(() => {
    if (!initialSelectedId) return;
    const match = modules.find(m => m.id === initialSelectedId);
    if (match) {
      setSelectedId(match.id);
      onFocusHandled?.();
    }
  }, [initialSelectedId, modules]);

  const syncStartedStatus = () => {
    if (!selected || selected.status === "completed" || selected.status === "in-progress" || startedIds.has(selected.id) || !token) return Promise.resolve();
    if (statusRequest.current) return statusRequest.current;
    const version = viewVersion.current;
    const moduleId = selected.id;
    setSyncError(null);
    const request = api.onboarding.updateProgress(token, moduleId, { status: "IN_PROGRESS" })
      .then(() => {
        if (version === viewVersion.current) setStartedIds(previous => new Set([...previous, moduleId]));
      }).catch(error => {
        if (version === viewVersion.current) setSyncError(error.message || "Unable to update your module status.");
      }).finally(() => {
        if (statusRequest.current === request) statusRequest.current = null;
      });
    statusRequest.current = request;
    return request;
  };

  const handleStepChange = newStep => {
    if (!selected || selected.status === "locked" || completing || newStep < 0 || newStep > totalSteps) return;
    if (selected.status !== "completed" && newStep > maxReachedStep + 1) return;
    setActiveStep(newStep);
    if (newStep > 0) {
      const furthest = Math.max(maxReachedStep, newStep);
      setMaxReachedStep(furthest);
      setResumeStep(newStep);
      setLocalSaveProblem(!writeLearningProgress(userId, selected.id, selectedLessons, { step: newStep, furthest }));
      // Viewing a lesson records activity; only Finish or a passing quiz completes it.
      if (selected.status !== "completed") syncStartedStatus();
    }
  };

  const hasModules = modules.length > 0;

  const renderLessonNavigationButtons = () => {
    if (selected.status === "locked") return null;
    if (activeStep < totalSteps) {
      return (
        <button
          disabled={completing}
          onClick={() => handleStepChange(activeStep + 1)}
          style={{
            padding: "12px 26px", borderRadius: 20, border: "none",
            background: C.signal, color: C.canvas, fontFamily: "Figtree, sans-serif",
            fontSize: 13.5, fontWeight: 700, cursor: "pointer",
            display: "inline-flex", alignItems: "center", gap: 6
          }}
        >
          Next Lesson ({activeStep + 1}/{totalSteps}) →
        </button>
      );
    }
    if (selected.type === "QUIZ" && selected.status !== "completed") {
      return <button type="button" className="ui-button-primary" onClick={() => onStartQuiz?.(selected.id)}>Take quiz</button>;
    }
    return (
      <button
        onClick={selected.status === "completed" ? undefined : handleCompleteModule}
        disabled={completing || selected.status === "completed" || videoGateBlocking}
        title={videoGateBlocking ? "Watch the full video to unlock completion" : undefined}
        style={{
          padding: "12px 28px", borderRadius: 20, border: "none",
          background: videoGateBlocking ? C.seaFog : C.teal, color: videoGateBlocking ? C.slate : C.canvas, fontFamily: "Figtree, sans-serif",
          fontSize: 13.5, fontWeight: 700, cursor: (selected.status === "completed" || completing || videoGateBlocking) ? "default" : "pointer",
          display: "inline-flex", alignItems: "center", gap: 6,
          opacity: completing || videoGateBlocking ? 0.7 : 1
        }}
      >
        {(() => {
          if (completing) return <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} />;
          if (videoGateBlocking) return "▶ Watch Video to Unlock";
          if (selected.status === "completed") return "✓ Module Completed (100%)";
          return "Finish & Complete Module 🎉";
        })()}
      </button>
    );
  };

  // Render the correct action button for the Overview step (activeStep === 0)
  const renderOverviewActionButton = () => {
    if (selected.status === "locked") {
      return (
        <div style={{
          marginTop: 12,
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 24px",
          borderRadius: 20,
          background: isDark ? "rgba(255,255,255,0.06)" : "#f1f5f9",
          border: `1px solid ${C.seaFog}`,
          color: C.slate,
          fontSize: 13.5,
          fontWeight: 600
        }}>
          <Lock size={16} color={C.slate} />
          {selected.openAt
            ? `This module is scheduled to unlock on ${new Date(selected.openAt).toLocaleDateString()}.`
            : "This module is currently locked."}
        </div>
      );
    }
    if (selected.type === "QUIZ") {
      return (
        <div style={{
          marginTop: 12,
          padding: "24px 28px",
          borderRadius: 20,
          background: isDark
            ? "linear-gradient(135deg, rgba(11,54,88,0.4) 0%, rgba(78,154,217,0.15) 100%)"
            : "linear-gradient(135deg, #f0f7fc 0%, #e8f4fc 100%)",
          border: `2px solid ${C.signal}`,
          boxShadow: "0 8px 24px rgba(78, 154, 217, 0.15)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 16
        }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: C.signalText, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
              Knowledge Assessment Required
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: "0 0 4px" }}>
              Ready to take the {selected.title} Quiz?
            </h3>
            <p style={{ fontSize: 13, color: C.slate, margin: 0, maxWidth: 440 }}>
              Test your understanding of the onboarding materials covered in this module. Achieve a passing score to complete this requirement.
            </p>
          </div>
          <button
            onClick={() => onStartQuiz?.(selected.id)}
            style={{
              padding: "16px 36px",
              borderRadius: 16,
              border: "none",
              background: "linear-gradient(135deg, #0b3658 0%, #4e9ad9 100%)",
              color: "#ffffff",
              fontFamily: "Figtree, sans-serif",
              fontSize: 15,
              fontWeight: 800,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              boxShadow: "0 6px 20px rgba(11, 54, 88, 0.25)",
              transition: "all 0.2s ease"
            }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = "translateY(-1px)";
              e.currentTarget.style.boxShadow = "0 8px 25px rgba(78, 154, 217, 0.35)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 6px 20px rgba(11, 54, 88, 0.25)";
            }}
          >
            Start Quiz Assessment <ChevronRight size={18} strokeWidth={2.5} />
          </button>
        </div>
      );
    }
    if (totalSteps > 0) {
      return (
        <button
          onClick={() => handleStepChange(resumeStep || 1)}
          style={{
            padding: "14px 32px", borderRadius: 24, border: "none",
            background: C.signal, color: C.canvas, fontFamily: "Figtree, sans-serif",
            fontSize: 14, fontWeight: 700, cursor: "pointer",
            display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, width: "fit-content"
          }}
        >
          {selected.status === "completed" ? "Review module" : resumeStep > 0 ? "Continue learning" : "Start learning"} <ChevronRight size={16} />
        </button>
      );
    }
    if (selected.status !== "completed") {
      return (
        <button
          onClick={handleCompleteModule}
          disabled={completing || videoGateBlocking}
          title={videoGateBlocking ? "Watch the full video to unlock completion" : undefined}
          style={{
            padding: "14px 32px", borderRadius: 24, border: "none",
            background: videoGateBlocking ? C.seaFog : C.signal,
            color: videoGateBlocking ? C.slate : C.canvas, fontFamily: "Figtree, sans-serif",
            fontSize: 14, fontWeight: 700, cursor: (completing || videoGateBlocking) ? "default" : "pointer",
            display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, width: "fit-content",
            opacity: videoGateBlocking ? 0.8 : 1
          }}
        >
          {completing ? <Loader2 size={16} style={{ animation: "spin 0.8s linear infinite" }} /> : videoGateBlocking ? "▶ Watch Video to Unlock" : "Complete Module & Finish"}
          <ChevronRight size={16} />
        </button>
      );
    }
    return null;
  };

  const handleCompleteModule = async () => {
    if (!selected || completing || selected.status === "locked") return;
    if (videoGateBlocking) {
      notify("Please watch the full video before completing this module.", "error");
      return;
    }
    setCompleting(true);
    try {
      await statusRequest.current;
      if (!token) throw new Error("Please sign in before completing this module.");
      await api.onboarding.updateProgress(token, selected.id, { status: "COMPLETED" });
      setMaxReachedStep(totalSteps);
      writeLearningProgress(userId, selected.id, selectedLessons, { step: totalSteps, furthest: totalSteps });
      await onRefreshModules?.();
      setSelectedId(null);
      notify(`🎉 "${selected.title}" marked as completed!`, "success");
    } catch (err) {
      console.warn("Failed to update module progress:", err);
      notify(err?.message || "Unable to mark module as complete. Please try again.", "error");
    } finally {
      setCompleting(false);
    }
  };

  if (selected) {
    const contentObj = typeof selected.content === "string" 
      ? (() => { try { return JSON.parse(selected.content); } catch { return {}; } })()
      : (selected.content || {});

    const Icon = moduleIconMap[selected.iconKey] || moduleIconMap[selected.type?.toLowerCase()] || FileText;
    const accent = moduleAccent(selected.status) || { color: C.signal, bg: C.ice };

    const rawLessons = selected.lessons || contentObj.lessons || selected.tasks || contentObj.tasks || [];
    const lessonsList = Array.isArray(rawLessons) ? rawLessons : [];

    const attachedFile = contentObj.attachedFile || (contentObj.fileName ? { fileName: contentObj.fileName, fileUrl: contentObj.fileUrl, fileSize: contentObj.fileSize } : null);

    const totalSteps = lessonsList.length;
    const currentLessonIndex = activeStep - 1;
    const currentLesson = currentLessonIndex >= 0 && currentLessonIndex < totalSteps ? lessonsList[currentLessonIndex] : null;

    return <div style={{ fontFamily: "Figtree, sans-serif" }}>
        <button disabled={completing} onClick={() => { setSelectedId(null); setActiveStep(0); }} style={{
          background: "none", border: "none", cursor: "pointer", color: C.signal,
          fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 600,
          display: "flex", alignItems: "center", gap: 6, marginBottom: 20
        }}>
          <ArrowLeft size={14} /> Back to all modules
        </button>

        {/* Module Header */}
        <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 24 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 16, background: accent.bg, color: accent.color,
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
          }}>
            <Icon size={22} color={accent.color || C.signal} />
          </div>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
              {selected.title}
            </h1>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <StatusBadge status={selected.status} />
              {selected.description && (
                <span style={{ fontSize: 13, color: C.slate }}>{selected.description}</span>
              )}
            </div>
          </div>
        </div>

        {syncError && <FeedbackBanner onRetry={syncStartedStatus} retryLabel="Retry status update">
          {syncError} You can continue reading; your saved place is kept separately on this computer.
        </FeedbackBanner>}
        {totalSteps > 0 && <p role="status" style={{ fontSize: 12, color: C.slate, margin: "0 0 16px" }}>
          {localSaveProblem ? "Your place could not be saved on this computer. You can continue while this page is open." :
            resumeStep > 0 ? `Last viewed: Lesson ${resumeStep} of ${totalSteps}. Your place is saved on this computer.` :
              "Your place will be saved on this computer as you view lessons."}
        </p>}
        {videoGateBlocking && activeStep > 0 && <p style={{ fontSize: 12, color: C.slate }}>Watch the module video in Overview before finishing.</p>}

        {/* Step Navigation Pills Stepper */}
        {totalSteps > 0 && (
          <div style={{
            display: "flex", alignItems: "center", gap: 8, overflowX: "auto", paddingBottom: 8, marginBottom: 24, maxWidth: 720
          }}>
            <button
              disabled={completing}
              onClick={() => handleStepChange(0)}
              style={{
                padding: "7px 14px", borderRadius: 20,
                border: `1px solid ${selected.status === "completed" ? C.teal : activeStep === 0 ? C.signal : C.seaFog}`,
                background: selected.status === "completed"
                  ? (activeStep === 0 ? C.teal : C.tealTint)
                  : (activeStep === 0 ? C.signal : C.canvas),
                color: selected.status === "completed"
                  ? (activeStep === 0 ? C.canvas : C.teal)
                  : (activeStep === 0 ? C.canvas : C.midnight),
                fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                display: "inline-flex", alignItems: "center", gap: 6
              }}
            >
              📌 Overview
            </button>
            {lessonsList.map((lItem, idx) => {
              const lNum = idx + 1;
              const isActive = activeStep === lNum;
              const isCompletedModule = selected.status === "completed" || selected.status === "COMPLETED";
              const isStepDone = isCompletedModule || maxReachedStep >= lNum;
              const isUnlocked = isCompletedModule || lNum <= maxReachedStep + 1;

              const rawTitle = typeof lItem === "string" ? lItem : (lItem?.title || "");
              const displayTitle = (!rawTitle || rawTitle.trim() === String(lNum)) ? `Lesson ${lNum}` : rawTitle;

              // Green styling for completed items
              const borderColor = isCompletedModule
                ? C.teal
                : isActive
                ? C.signal
                : isStepDone
                ? C.teal
                : C.seaFog;

              const bgStyle = isCompletedModule
                ? (isActive ? C.teal : C.tealTint)
                : isActive
                ? C.signal
                : isStepDone
                ? C.tealTint
                : isUnlocked
                ? C.canvas
                : C.bg;

              const textStyle = isCompletedModule
                ? (isActive ? C.canvas : C.teal)
                : isActive
                ? C.canvas
                : isStepDone
                ? C.teal
                : isUnlocked
                ? C.midnight
                : C.slate;

              return (
                <button
                  key={idx}
                  disabled={!isUnlocked}
                  onClick={() => isUnlocked && handleStepChange(lNum)}
                  style={{
                    padding: "7px 14px", borderRadius: 20,
                    border: `1px solid ${borderColor}`,
                    background: bgStyle,
                    color: textStyle,
                    fontSize: 12, fontWeight: 700, cursor: isUnlocked ? "pointer" : "not-allowed",
                    opacity: isUnlocked ? 1 : 0.45,
                    whiteSpace: "nowrap",
                    display: "inline-flex", alignItems: "center", gap: 6
                  }}
                  title={isUnlocked ? `Go to ${displayTitle}` : `Complete previous lessons to unlock ${displayTitle}`}
                >
                  <span style={{
                    width: 18, height: 18, borderRadius: "50%",
                    background: isCompletedModule
                      ? (isActive ? "rgba(255,255,255,0.25)" : C.teal)
                      : isActive
                      ? "rgba(255,255,255,0.25)"
                      : isStepDone
                      ? C.teal
                      : isUnlocked
                      ? C.ice
                      : C.seaFog,
                    color: isCompletedModule
                      ? C.canvas
                      : isActive
                      ? C.canvas
                      : isStepDone
                      ? C.canvas
                      : isUnlocked
                      ? C.signal
                      : C.slate,
                    fontSize: 10, display: "inline-flex", alignItems: "center", justifyContent: "center"
                  }}>
                    {isStepDone ? "✓" : isUnlocked ? lNum : "🔒"}
                  </span>
                  <span style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {displayTitle}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* STEP 0: OVERVIEW & ORIENTATION GUIDE */}
        {activeStep === 0 && (
          <div style={{ maxWidth: 720, display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Overview Card */}
            <div style={{
              background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
              boxShadow: shadow.card, padding: "24px 28px"
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 8 }}>
                Module Overview & What to Expect
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: "0 0 12px" }}>
                Welcome to {selected.title}
              </h2>
              <p style={{ fontSize: 14, color: C.slate, lineHeight: 1.65, margin: "0 0 20px" }}>
                {selected.description || "This onboarding module guides you step-by-step through key topics, materials, and guidelines to prepare you for success."}
              </p>
            </div>

            {/* Attached Overview Material */}
            {attachedFile && (
              <div style={{
                padding: "18px 22px", borderRadius: 18,
                border: `1px solid ${C.seaFog}`, background: C.canvas,
                boxShadow: shadow.card, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 14, background: C.ice, color: C.signal,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                  }}>
                    <FileText size={22} />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>
                      {typeof attachedFile === "string" ? "Orientation Document" : (attachedFile.fileName || "Orientation Document")}
                    </div>
                    <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>
                      Primary Orientation Reference File {typeof attachedFile === "object" && attachedFile?.fileSize ? `(${Math.round(attachedFile.fileSize / 1024)} KB)` : ""}
                    </div>
                  </div>
                </div>
                {(typeof attachedFile === "string" ? attachedFile : attachedFile?.fileUrl) && (
                  <a
                    href={typeof attachedFile === "string" ? attachedFile : attachedFile.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "9px 18px", borderRadius: 12, background: C.signal,
                      color: C.canvas, fontSize: 13, fontWeight: 600, textDecoration: "none",
                      boxShadow: shadow.card, flexShrink: 0
                    }}
                  >
                    <Download size={14} /> View / Download File
                  </a>
                )}
              </div>
            )}

            {/* Embedded video player (VIDEO type only; gated until watched) */}
            <VideoWatchGate key={selected.id} module={selected} onWatched={setWatchedVideoId} />

            {/* Lesson Roadmap Preview */}
            <div style={{
              background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
              boxShadow: shadow.card, padding: "20px 24px"
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 12 }}>
                Lesson Roadmap ({totalSteps} Steps)
              </div>
              {totalSteps > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {lessonsList.map((task, i) => {
                    const lNum = i + 1;
                    const isCompleted = selected.status === "completed";
                    const isUnlocked = isCompleted || lNum <= maxReachedStep;

                    const rawTitle = typeof task === "string" ? task : (task?.title || task?.name || "");
                    const displayTitle = (!rawTitle || rawTitle.trim() === String(lNum)) ? `Lesson ${lNum}` : rawTitle;
                    const lessonFile = typeof task === "object" ? (task.file || task.attachedFile) : null;

                    return (
                      <div
                        key={i}
                        onClick={() => isUnlocked && handleStepChange(lNum)}
                        style={{
                          padding: "14px 18px", borderRadius: 14,
                          border: `1px solid ${C.seaFog}`, background: C.bg,
                          opacity: isUnlocked ? 1 : 0.6,
                          cursor: isUnlocked ? "pointer" : "not-allowed",
                          fontSize: 13.5, color: isUnlocked ? C.midnight : C.slate, fontWeight: 600,
                          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                          transition: "all 0.15s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                          <div style={{
                            width: 26, height: 26, borderRadius: 8,
                            background: isUnlocked ? C.ice : C.seaFog,
                            color: isUnlocked ? C.signal : C.slate,
                            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0
                          }}>
                            {isUnlocked ? lNum : "🔒"}
                          </div>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayTitle}</span>
                        </div>
                        {isUnlocked ? (
                          lessonFile && (
                            <span style={{ fontSize: 11.5, color: C.signalText, background: C.ice, padding: "4px 8px", borderRadius: 6, fontWeight: 700 }}>
                              📎 Attached File
                            </span>
                          )
                        ) : (
                          <span style={{ fontSize: 11, color: C.slate, fontStyle: "italic" }}>
                            🔒 Locked
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: "18px 16px", borderRadius: 14, border: `1px dashed ${C.seaFog}`, textAlign: "center", fontSize: 12, color: C.slate }}>
                  No individual lessons listed for this module yet.
                </div>
              )}
            </div>

{/* Start Button */}
            {renderOverviewActionButton()}
          </div>
        )}

        {/* STEP 1..N: PROGRESSIVE LESSON VIEW */}
        {activeStep > 0 && currentLesson && (
          <div style={{ maxWidth: 720, display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{
              background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
              boxShadow: shadow.card, padding: "26px 30px"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span style={{
                  padding: "4px 12px", borderRadius: 12, background: C.ice, color: C.signal,
                  fontSize: 11.5, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase"
                }}>
                  LESSON {activeStep} OF {totalSteps}
                </span>
                <span style={{ fontSize: 12, color: C.slate, fontWeight: 600 }}>
                  Step {activeStep} / {totalSteps}
                </span>
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 800, color: C.midnight, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
                {typeof currentLesson === "string" ? currentLesson : (currentLesson?.title || `Lesson ${activeStep}`)}
              </h2>

              {typeof currentLesson === "object" && currentLesson.notes && (
                <div style={{
                  padding: "16px 20px", borderRadius: 14, background: C.bg,
                  border: `1px solid ${C.seaFog}`, fontSize: 14, color: C.midnight,
                  lineHeight: 1.7, marginBottom: 20, whiteSpace: "pre-line"
                }}>
                  {currentLesson.notes}
                </div>
              )}

              {/* Per-Lesson Attached File */}
              {typeof currentLesson === "object" && (currentLesson.file || currentLesson.attachedFile) && (
                <div style={{
                  padding: "16px 20px", borderRadius: 16, border: `1px solid ${C.seaFog}`,
                  background: C.ice, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: 12, background: C.canvas, color: C.signal,
                      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0
                    }}>
                      <FileText size={20} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: C.midnight, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {typeof (currentLesson.file || currentLesson.attachedFile) === "string"
                          ? "Lesson Resource Document"
                          : ((currentLesson.file || currentLesson.attachedFile).fileName || "Lesson Reference Document")}
                      </div>
                      <div style={{ fontSize: 11.5, color: C.slate, marginTop: 2 }}>
                        Resource file for Lesson {activeStep}
                      </div>
                    </div>
                  </div>
                  <a
                    href={typeof (currentLesson.file || currentLesson.attachedFile) === "string"
                      ? (currentLesson.file || currentLesson.attachedFile)
                      : (currentLesson.file || currentLesson.attachedFile).fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "8px 16px", borderRadius: 12, background: C.signal,
                      color: C.canvas, fontSize: 12.5, fontWeight: 600, textDecoration: "none",
                      boxShadow: shadow.card, flexShrink: 0
                    }}
                  >
                    <Download size={14} /> Download File
                  </a>
                </div>
              )}
            </div>

{/* Bottom Stepper Controls */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <button
                disabled={completing}
                onClick={() => handleStepChange(Math.max(0, activeStep - 1))}
                style={{
                  padding: "12px 22px", borderRadius: 20, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.midnight, fontFamily: "Figtree, sans-serif",
                  fontSize: 13, fontWeight: 600, cursor: "pointer",
                  display: "inline-flex", alignItems: "center", gap: 6
                }}
              >
                ← Previous Step
              </button>

              {renderLessonNavigationButtons()}
            </div>
          </div>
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
          {modules.map(mod => <ModuleCard key={mod.id} mod={mod} onOpen={(mod) => setSelectedId(mod.id)} />)}
        </div>}
    </div>;
}
