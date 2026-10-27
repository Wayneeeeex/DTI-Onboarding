import { useFeedback } from "../../lib/feedback";
import { useState, useEffect, useRef } from "react";
import { 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  FileText, 
  Upload, 
  BookOpen, 
  FilePlus, 
  ExternalLink, 
  Loader2, 
  Calendar,
  Send,
  HelpCircle,
  Award,
  ChevronDown,
  ChevronRight
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";
import { formatShortDate } from "../../lib/utils";
import { requirementStatusLabel } from "../../lib/employeeJourney";
import FeedbackBanner from "../../components/ui/FeedbackBanner";

const MEETING_LABELS = {
  ORIENTATION: "Orientation for New Employees",
  ORIENTATION_1ON1: "1 on 1 Orientation with Onboarding Partner",
  TARGET_SETTING: "Target Setting Meeting",
  COACHING_1MO: "1st Month Coaching",
  COACHING_3MO: "3rd Month Coaching",
  COACHING_6MO: "6th Month Coaching",
  COACHING_1YR: "1st Year Coaching",
  OATH_TAKING: "Oath Taking ceremony"
};

export default function ChecklistPage({ token, user, onUpdateUser, onStartQuiz, onOpenModule, refreshSignal,
  initialFocusRequirementId, onRequirementFocusHandled }) {
  const { notify } = useFeedback();
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [checklist, setChecklist] = useState([]);
  const [journals, setJournals] = useState([]);
  const [trainings, setTrainings] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [peerPartner, setPeerPartner] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [uploadStates, setUploadStates] = useState({});
  const uploadBusy = useRef(false);
  const loadVersion = useRef(0);

  // Accordion state
  const [expandedPhases, setExpandedPhases] = useState({});

  // Pagination & Collapsible states (5 per page)
  const [journalPage, setJournalPage] = useState(1);
  const [isJournalCollapsed, setIsJournalCollapsed] = useState(false);
  const [trainingPage, setTrainingPage] = useState(1);
  const [isTrainingCollapsed, setIsTrainingCollapsed] = useState(false);
  const [meetingPage, setMeetingPage] = useState(1);
  const [isMeetingCollapsed, setIsMeetingCollapsed] = useState(false);
  const PAGE_SIZE = 5;

  // Journal form state
  const [journalContent, setJournalContent] = useState("");
  const [submittingJournal, setSubmittingJournal] = useState(false);

  // Training form state
  const [trainingTitle, setTrainingTitle] = useState("");
  const [submittingTraining, setSubmittingTraining] = useState(false);

  // Uploading state
  const [uploadingReqId, setUploadingReqId] = useState(null);
  const [milestoneBusy, setMilestoneBusy] = useState(null);
  const canManageMilestones = user?.role === "ADMIN" || user?.role === "DEVELOPER";

  const toggleMilestone = async (targetRef, currentMet) => {
    if (!targetRef || !user?.id) return;
    setMilestoneBusy(targetRef);
    try {
      await api.admin.setMilestone(token, user.id, {
        type: targetRef,
        completed: !currentMet,
      });
      await loadAllData();
    } catch (err) {
      console.error("[checklist] toggleMilestone error:", err);
      notify(err.message || "Failed to update milestone.", "error");
    } finally {
      setMilestoneBusy(null);
    }
  };

  async function loadAllData() {
    const version = ++loadVersion.current;
    setLoadError(null);
    try {
      const [resChecklist, resJournals, resTrainings, resMeetings, resPeer] = await Promise.all([
        api.employee.getChecklist(token),
        api.employee.getJournals(token),
        api.employee.getTrainings(token),
        api.employee.getMeetings(token),
        api.employee.getPeerPartner(token)
      ]);

      if (version !== loadVersion.current) return false;
      setChecklist(resChecklist.checklist || []);
      setJournals(resJournals.journals || []);
      setTrainings(resTrainings.trainings || []);
      setMeetings(resMeetings.meetings || []);
      setPeerPartner(resPeer.peerPartner || null);

      // Auto expand current and all prior phases by default
      const current = resChecklist.checklist?.find(p => p.isCurrent);
      const expanded = {};
      resChecklist.checklist?.forEach(p => {
        if (p.isCurrent || p.order <= (current?.order || 0)) {
          expanded[p.id] = true;
        }
      });
      setExpandedPhases(expanded);

      // Sync global user state for dashboard progress bar
      if (onUpdateUser) {
        try {
          const { user: updatedUser } = await api.auth.me(token);
          if (version === loadVersion.current) onUpdateUser(updatedUser);
        } catch (e) {
          console.warn("Failed to sync global user profile:", e);
        }
      }
      return true;
    } catch (err) {
      console.warn("Failed to load onboarding checklist data:", err);
      if (version === loadVersion.current) setLoadError("We couldn't refresh your checklist. Please try again to see the latest status.");
      return false;
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadAllData();
    return () => { loadVersion.current++; };
  }, [token]);

  useEffect(() => {
    if (loading || !initialFocusRequirementId) return;
    const phase = checklist.find(item => (item.requirements || []).some(requirement => requirement.id === initialFocusRequirementId));
    if (!phase) return;
    if (!expandedPhases[phase.id]) {
      setExpandedPhases(previous => ({ ...previous, [phase.id]: true }));
      return;
    }
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(`requirement-${initialFocusRequirementId}`);
      if (row) {
        row.scrollIntoView({ block: "center" });
        row.focus({ preventScroll: true });
        onRequirementFocusHandled?.();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, initialFocusRequirementId, checklist, expandedPhases, onRequirementFocusHandled]);

  // Reload when the parent signals fresh data (e.g. quiz submitted via the
  // global modal in DashboardView, which refreshes its own copy only).
  useEffect(() => {
    if (refreshSignal > 0) loadAllData();
  }, [refreshSignal]);

  const togglePhase = (phaseId) => {
    setExpandedPhases(prev => ({
      ...prev,
      [phaseId]: !prev[phaseId]
    }));
  };

  const handleFileUpload = async (reqId, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploadBusy.current) return;

    if (file.size > 30 * 1024 * 1024) {
      setUploadStates(previous => ({ ...previous, [reqId]: { fileName: file.name, status: "error", message: "This file exceeds the 30 MB limit. Please choose a smaller file." } }));
      return;
    }

    uploadBusy.current = true;
    setUploadingReqId(reqId);
    setUploadStates(previous => ({ ...previous, [reqId]: { fileName: file.name, status: "uploading" } }));
    try {
      let uploadSuccess = false;
      let filePathResult = null;
      let submission;

      // Strategy 1: Attempt Supabase Storage Signed Upload
      try {
        const resUrl = await api.employee.getUploadUrl(token, reqId, file.name);
        if (resUrl.uploadUrl && !resUrl.fallback) {
          const uploadRes = await fetch(resUrl.uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": file.type || "application/octet-stream"
            },
            body: file
          });
          if (uploadRes.ok) {
            uploadSuccess = true;
            filePathResult = resUrl.path;
          }
        }
      } catch (sErr) {
        console.warn("[upload] Supabase direct signed upload bypassed:", sErr);
      }

      // Strategy 2: Direct Server Upload Fallback (Base64)
      if (!uploadSuccess) {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("The selected file could not be read. Please select it again."));
          reader.readAsDataURL(file);
        });

        const uploadRes = await api.employee.uploadDirectFile(token, reqId, {
          fileName: file.name,
          fileType: file.type,
          fileData: base64
        });

        filePathResult = uploadRes.path;
        submission = uploadRes.submission;
        uploadSuccess = true;
      } else {
        // Confirm submission on server if signed upload succeeded
        const submitted = await api.employee.submitRequirement(token, reqId, filePathResult);
        submission = submitted.submission;
      }

      if (!filePathResult || !submission?.id) throw new Error("The server did not confirm this submission. Please select the file again to retry.");
      setChecklist(previous => previous.map(phase => ({ ...phase, requirements: phase.requirements.map(requirement =>
        requirement.id === reqId ? { ...requirement, status: submission.status, filePath: filePathResult,
          feedback: submission.feedback, submittedAt: submission.submittedAt, reviewedAt: submission.reviewedAt } : requirement) })));
      setUploadStates(previous => ({ ...previous, [reqId]: { fileName: file.name, status: "submitted" } }));

      // Reload details to update criteria and status
      await loadAllData();
      notify("File submitted successfully.", "success");
    } catch (err) {
      console.error("[upload error]:", err);
      setUploadStates(previous => ({ ...previous, [reqId]: { fileName: file.name, status: "error", message: err.message || "The file could not be submitted. Please select it again to retry." } }));
    } finally {
      uploadBusy.current = false;
      setUploadingReqId(null);
    }
  };

  const handleJournalSubmit = async (e) => {
    e.preventDefault();
    if (!journalContent.trim()) return;

    setSubmittingJournal(true);
    try {
      await api.employee.submitJournal(token, { content: journalContent });
      setJournalContent("");
      await loadAllData();
      notify("Journal entry submitted successfully!", "success");
    } catch (err) {
      notify("Failed to submit journal entry.", "error");
    } finally {
      setSubmittingJournal(false);
    }
  };

  const handleTrainingSubmit = async (e) => {
    e.preventDefault();
    if (!trainingTitle.trim()) return;

    setSubmittingTraining(true);
    try {
      await api.employee.requestTraining(token, trainingTitle);
      setTrainingTitle("");
      await loadAllData();
      notify("🎉 Professional training course requested successfully!", "success");
    } catch (err) {
      notify(err instanceof ApiError ? err.message : (err?.message || "Failed to request training."), "error");
    } finally {
      setSubmittingTraining(false);
    }
  };

  const startQuiz = async (quizId) => {
    onStartQuiz?.(quizId);
  };

  const handleViewFile = async (filePath) => {
    try {
      const { signedUrl } = await api.files.getSignedUrl(token, filePath);
      if (signedUrl) {
        window.open(signedUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      notify("Failed to retrieve file. Please try again.", "error");
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300, gap: 10, color: C.slate }}>
        <Loader2 className="animate-spin" size={24} />
        <span>Loading your onboarding progress checklist...</span>
      </div>
    );
  }

  const currentPhase = checklist.find(p => p.isCurrent);

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {loadError && <FeedbackBanner onRetry={() => { setLoading(true); loadAllData(); }} retryLabel="Refresh checklist">{loadError}</FeedbackBanner>}
      {/* Upper Status Banner */}
      {currentPhase && (
        <div style={{
          background: isDark ? "#112233" : C.canvas,
          border: `1px solid ${C.seaFog}`,
          borderRadius: 20,
          padding: "24px 32px",
          marginBottom: 32,
          boxShadow: shadow.md,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 24
        }}>
          <div style={{ flex: "1 1 300px" }}>
            <span style={{
              background: C.ice,
              color: C.signal,
              fontSize: 11,
              fontWeight: 800,
              padding: "4px 10px",
              borderRadius: 12,
              textTransform: "uppercase"
            }}>
              Active Phase: {currentPhase.name}
            </span>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: C.midnight, margin: "12px 0 6px" }}>
              Welcome back to your Onboarding Journey
            </h2>
            <p style={{ fontSize: 13, color: C.slate, margin: 0 }}>
              Complete the requirements and evaluation criteria below to unlock your next onboarding phase.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center" }}>
            {peerPartner && (
              <div style={{ borderRight: `1px solid ${C.seaFog}`, paddingRight: 24 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Buddy / Peer Partner</span>
                <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginTop: 2 }}>{peerPartner.fullName}</div>
                <div style={{ fontSize: 11, color: C.slate }}>{peerPartner.division || "No Division"}</div>
              </div>
            )}

            <div>
              <span style={{ fontSize: 10, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Overall Onboarding Progress</span>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
                <div style={{ width: 140, height: 8, background: isDark ? "#1e293b" : "#e2e8f0", borderRadius: 4, overflow: "hidden" }}>
                  <div style={{
                    width: `${user.progressPercent || 0}%`,
                    height: "100%",
                    background: C.teal,
                    borderRadius: 4
                  }} />
                </div>
                <span style={{ fontSize: 13, fontWeight: 800, color: C.midnight }}>
                  {user.progressPercent || 0}%
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Checklist Accordion */}
      <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, marginBottom: 16 }}>Onboarding Phases</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 32 }}>
        {checklist.map((phase) => {
          const isExpanded = !!expandedPhases[phase.id];
          const isLocked = !phase.isCurrent && phase.order > (currentPhase?.order || 0);

          return (
            <div 
              key={phase.id} 
              style={{
                background: phase.isCurrent ? (isDark ? "#162638" : C.ice) : (isLocked ? "transparent" : (isDark ? "#0f172a" : C.canvas)),
                border: `1px solid ${phase.isCurrent ? C.signal : C.seaFog}`,
                opacity: isLocked ? 0.6 : 1,
                borderRadius: 16,
                overflow: "hidden",
                transition: "all 0.2s ease",
                boxShadow: phase.isCurrent ? shadow.card : "none"
              }}
            >
              {/* Header */}
              <div 
                onClick={() => !isLocked && togglePhase(phase.id)}
                style={{
                  padding: "18px 24px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  cursor: isLocked ? "not-allowed" : "pointer"
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                      {phase.name}
                    </h4>
                    {phase.isCurrent && (
                      <span style={{ background: C.signal, color: C.white, fontSize: 9, fontWeight: 700, padding: "2px 6px", borderRadius: 8 }}>
                        Current
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 12, color: C.slate, margin: "4px 0 0" }}>{phase.description}</p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.slate }}>
                    {phase.completedCrits}/{phase.totalCrits} steps complete
                  </span>
                  {!isLocked && (
                    isExpanded ? <ChevronDown size={18} color={C.slate} /> : <ChevronRight size={18} color={C.slate} />
                  )}
                </div>
              </div>

              {/* Accordion Content */}
              {isExpanded && !isLocked && (
                <div style={{ 
                  padding: "0 24px 24px", 
                  borderTop: `1px solid ${isDark ? "#1e293b" : "#e2e8f0"}`,
                  background: isDark ? "#0f172a" : C.canvas
                }}>
                  {/* Phase Document Submissions */}
                  {phase.requirements.length > 0 && (
                    <div style={{ marginTop: 20 }}>
                      <h5 style={{ fontSize: 13, fontWeight: 800, color: C.midnight, marginBottom: 12 }}>Your required tasks</h5>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {phase.requirements.map(req => {
                          const hasUploaded = req.status !== "NOT_STARTED";
                          const isApproved = req.status === "APPROVED";
                          const isRejected = req.status === "REJECTED_NEEDS_REVISION";
                          const upload = uploadStates[req.id];
                          const isFileTask = req.type !== "MODULE_COMPLETION";

                          return (
                            <div key={req.id} id={`requirement-${req.id}`} tabIndex={-1} style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              padding: "12px 16px",
                              border: `1px solid ${C.seaFog}`,
                              borderRadius: 10,
                              background: isDark ? "#1e293b" : "#f8f9fa",
                              flexWrap: "wrap",
                              gap: 12
                            }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <FileText size={18} style={{ color: isApproved ? C.teal : C.slate }} />
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{req.title}</div>
                                  {isFileTask && !isApproved && <div id={`upload-help-${req.id}`} style={{ fontSize: 12, color: C.slate, marginTop: 4 }}>Maximum file size: 30 MB.</div>}
                                  {req.status === "PENDING" && <div style={{ fontSize: 12, color: C.slate, marginTop: 4 }}>Your onboarding team will review this submission.</div>}
                                  {upload && <div role={upload.status === "error" ? "alert" : "status"} style={{ fontSize: 12, marginTop: 6, color: upload.status === "error" ? C.red : C.slate, overflowWrap: "anywhere" }}>
                                    {upload.status === "uploading" ? `Uploading: ${upload.fileName}…` :
                                      upload.status === "submitted" ? `Submitted: ${upload.fileName}. ${requirementStatusLabel(req.status, req.type)}.` : `${upload.fileName}: ${upload.message}`}
                                  </div>}
                                  {req.feedback && (
                                    <div style={{ fontSize: 11, color: C.red, marginTop: 2 }}>
                                      Reviewer feedback: {req.feedback}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                                {/* File viewer if submitted */}
                                {req.filePath && (
                                  <button onClick={() => handleViewFile(req.filePath)} style={{
                                    display: "flex", alignItems: "center", gap: 4, color: C.signal,
                                    fontSize: 12, fontWeight: 700, textDecoration: "none",
                                    background: "none", border: "none", cursor: "pointer", padding: 0
                                  }}>
                                    View Submission <ExternalLink size={12} />
                                  </button>
                                )}

                                {/* Status Badge */}
                                <span style={{
                                  background: isApproved ? C.tealTint : (isRejected ? C.redTint : (hasUploaded ? C.ice : C.bg)),
                                  color: isApproved ? C.teal : (isRejected ? C.red : (hasUploaded ? C.signal : C.slate)),
                                  padding: "3px 8px", borderRadius: 8, fontSize: 10, fontWeight: 800, textTransform: "uppercase"
                                }}>
                                  {requirementStatusLabel(req.status, req.type)}
                                </span>

                                {/* File Input / Take Quiz / Open Module Button if incomplete */}
                                {!isApproved && !isLocked && (
                                  req.type === "MODULE_COMPLETION" && req.moduleId ? (
                                    req.moduleType === "QUIZ" ? (
                                      <button
                                        onClick={() => startQuiz(req.moduleId)}
                                        style={{
                                          background: C.signal, color: C.white, border: "none",
                                          borderRadius: 8, padding: "8px 16px", fontSize: 12, fontWeight: 700,
                                          cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6
                                        }}
                                      >
                                        Take Quiz
                                      </button>
                                    ) : (
                                      <button
                                        onClick={() => onOpenModule?.(req.moduleId)}
                                        style={{
                                          background: C.signal, color: C.white, border: "none",
                                          borderRadius: 8, padding: "8px 16px", fontSize: 12, fontWeight: 700,
                                          cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6
                                        }}
                                      >
                                        <BookOpen size={12} />
                                        Open Module
                                      </button>
                                    )
                                  ) : (
                                    <div>
                                    <button type="button" aria-describedby={`upload-help-${req.id}`} disabled={!!uploadingReqId}
                                      onClick={() => document.getElementById(`upload-file-${req.id}`)?.click()} style={{
                                      background: isRejected ? C.red : (hasUploaded ? (isDark ? "#334155" : "#e2e8f0") : C.signal),
                                      border: `1px solid ${isRejected ? C.red : (hasUploaded ? C.seaFog : C.signal)}`,
                                      color: isRejected ? C.white : (hasUploaded ? C.midnight : C.white),
                                      padding: "6px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                                      cursor: uploadingReqId === req.id ? "not-allowed" : "pointer",
                                      display: "flex", alignItems: "center", gap: 6, transition: "all 0.15s ease",
                                      boxShadow: isRejected ? shadow.card : "none"
                                    }}>
                                      {uploadingReqId === req.id ? (
                                        <>
                                          <Loader2 className="animate-spin" size={12} />
                                          Uploading...
                                        </>
                                      ) : (
                                        <>
                                          <Upload size={12} />
                                          {isRejected ? "Upload revised file" : (hasUploaded ? "Replace submission" : "Upload document")}
                                        </>
                                      )}
                                    </button>
                                      <input id={`upload-file-${req.id}`} aria-label={`Upload document for ${req.title}`}
                                        type="file" 
                                        disabled={!!uploadingReqId}
                                        onChange={(e) => handleFileUpload(req.id, e)} 
                                        style={{ display: "none" }} 
                                      />
                                    </div>
                                  )
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Phase Milestones & Quizzes */}
                  {phase.criteria.length > 0 && (
                    <div style={{ marginTop: 24 }}>
                      <h5 style={{ fontSize: 13, fontWeight: 800, color: C.midnight, marginBottom: 6 }}>Other onboarding steps</h5>
                      <p style={{ fontSize: 12, color: C.slate, margin: "0 0 12px" }}>Complete your tasks above. Your onboarding team confirms document reviews, meetings, and milestones.</p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {phase.criteria.map(crit => {
                          return (
                            <div key={crit.id} style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              padding: "12px 16px",
                              border: `1px solid ${C.seaFog}`,
                              borderRadius: 10,
                              background: isDark ? "#1e293b" : "#f8f9fa",
                              flexWrap: "wrap",
                              gap: 12
                            }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                {crit.isMet ? (
                                  <CheckCircle2 size={16} style={{ color: C.teal }} />
                                ) : (
                                  <Clock size={16} style={{ color: C.slate }} />
                                )}
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                    {crit.type === "REQUIREMENT_APPROVED" && (crit.requirementTitle ? `Review of ${crit.requirementTitle}` : "Document review")}
                                    {crit.type === "MILESTONE_COMPLETED" && `Milestone: ${(crit.targetRef || "").replace(/_/g, " ")}`}
                                    {crit.type === "MEETING_COMPLETED" && `Attend: ${MEETING_LABELS[crit.targetRef] || (crit.targetRef || "").replace(/_/g, " ")}`}
                                    {crit.type === "JOURNAL_MIN_COUNT" && `Submit at least ${crit.minCount} journal entries`}
                                    {crit.type === "MODULE_COMPLETED" && `${crit.moduleType === "QUIZ" ? "Take & pass" : crit.moduleType === "VIDEO" ? "Watch & complete" : crit.moduleType === "DOCUMENT" ? "Read & complete" : "Complete"}: ${crit.moduleTitle || crit.targetRef}`}
                                  </div>
                                  <div style={{ fontSize: 10, color: crit.orphan ? C.red : C.slate, marginTop: 2, fontWeight: crit.orphan ? 700 : 400 }}>
                                    {crit.orphan ? "This task is unavailable. Please contact your onboarding team." :
                                      crit.type === "REQUIREMENT_APPROVED" ? "Your onboarding team reviews the document after you submit it." :
                                      crit.type === "MEETING_COMPLETED" ? "Your supervisor records attendance after the meeting." :
                                      crit.type === "MILESTONE_COMPLETED" ? "Your onboarding team confirms this milestone." : crit.details}
                                  </div>
                                </div>
                              </div>

                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                                {canManageMilestones && crit.type === "MILESTONE_COMPLETED" && !crit.targetRef?.startsWith("QUIZ") && (
                                  <button
                                    onClick={() => toggleMilestone(crit.targetRef, crit.isMet)}
                                    disabled={milestoneBusy === crit.targetRef}
                                    style={{
                                      background: crit.isMet ? (isDark ? "#21364a" : "#e2e8f0") : C.signal,
                                      color: crit.isMet ? (isDark ? "#cbd5e1" : C.midnight) : C.white,
                                      border: "none",
                                      borderRadius: 6,
                                      padding: "4px 10px",
                                      fontSize: 11,
                                      fontWeight: 700,
                                      cursor: milestoneBusy === crit.targetRef ? "default" : "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4
                                    }}
                                  >
                                    {milestoneBusy === crit.targetRef ? (
                                      <Loader2 size={11} className="animate-spin" />
                                    ) : crit.isMet ? (
                                      "Undo"
                                    ) : (
                                      "Mark done"
                                    )}
                                  </button>
                                )}

                                {crit.isMet ? (
                                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                                    <span style={{ color: C.teal, fontSize: 12, fontWeight: 800, textTransform: "uppercase" }}>Completed</span>
                                    {crit.completedDate && (
                                      <span style={{ fontSize: 10, color: C.slate, fontWeight: 700 }}>
                                        {formatShortDate(crit.completedDate)}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <>
                                    {/* Actions to complete criteria */}
                                    {crit.type === "MILESTONE_COMPLETED" && crit.targetRef.startsWith("QUIZ") && phase.isCurrent && (
                                      <button 
                                        onClick={() => startQuiz(crit.targetRef)}
                                        style={{
                                          background: C.signal, color: C.white, border: "none",
                                          borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer"
                                        }}
                                      >
                                        Take Quiz
                                      </button>
                                    )}
                                    {crit.type === "MODULE_COMPLETED" && phase.isCurrent ? (
                                      crit.moduleType === "QUIZ" ? (
                                        <button
                                          onClick={() => startQuiz(crit.targetRef)}
                                          style={{
                                            background: C.signal, color: C.white, border: "none",
                                            borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer"
                                          }}
                                        >
                                          Take quiz
                                        </button>
                                      ) : onOpenModule ? (
                                        <button
                                          onClick={() => onOpenModule(crit.targetRef)}
                                          style={{
                                            background: C.signal, color: C.white, border: "none",
                                            borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer"
                                          }}
                                        >
                                          {crit.moduleType === "VIDEO" ? "Watch now" : "Open now"}
                                        </button>
                                      ) : !crit.isMet && (
                                        <span style={{ fontSize: 11, color: C.slate, fontWeight: 700, fontStyle: "italic" }}>Not completed</span>
                                      )
                                    ) : !crit.isMet && (
                                      <span style={{ fontSize: 11, color: C.slate, fontWeight: 700, fontStyle: "italic" }}>{
                                        crit.type === "REQUIREMENT_APPROVED" ? requirementStatusLabel(phase.requirements.find(requirement => requirement.id === crit.targetRef)?.status || "NOT_STARTED") :
                                          crit.type === "MEETING_COMPLETED" ? "Attendance pending" : crit.type === "MILESTONE_COMPLETED" ? "Team confirmation pending" : "Not completed"
                                      }</span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Two Column Layout for Quick Tools */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 24, marginBottom: 48 }}>
        
        {/* Journals card */}
        <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, padding: 24, boxShadow: shadow.md }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BookOpen size={20} style={{ color: C.signal }} />
              <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Journals & Reflective Log</h4>
              <span style={{ fontSize: 11, color: C.slate }}>({journals.length})</span>
            </div>
            <button
              onClick={() => setIsJournalCollapsed(!isJournalCollapsed)}
              style={{
                background: "none", border: "none", color: C.slate, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600
              }}
            >
              {isJournalCollapsed ? "Expand" : "Minimize"}
              {isJournalCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>

          {!isJournalCollapsed && (
            <>
              {currentPhase && (
                <form onSubmit={handleJournalSubmit} style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
                  <textarea
                    value={journalContent}
                    onChange={(e) => setJournalContent(e.target.value)}
                    placeholder={`Write your reflection for ${currentPhase.name}...`}
                    style={{
                      width: "100%", height: 80, padding: 12, borderRadius: 10, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, color: C.midnight, fontSize: 13, fontFamily: "inherit", resize: "none"
                    }}
                  />
                  <button
                    type="submit"
                    disabled={submittingJournal || !journalContent.trim()}
                    style={{
                      alignSelf: "flex-end", background: C.signal, color: C.white, border: "none",
                      borderRadius: 10, padding: "8px 16px", fontSize: 13, fontWeight: 700, cursor: "pointer",
                      display: "flex", alignItems: "center", gap: 6
                    }}
                  >
                    {submittingJournal ? <Loader2 className="animate-spin" size={14} /> : <Send size={14} />}
                    Submit Reflection
                  </button>
                </form>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {journals.length === 0 ? (
                  <p style={{ fontSize: 12, color: C.slate, textAlign: "center", padding: 20, margin: 0 }}>
                    No reflections submitted yet.
                  </p>
                ) : (
                  journals.slice((journalPage - 1) * PAGE_SIZE, journalPage * PAGE_SIZE).map(j => (
                    <div key={j.id} style={{
                      padding: 12, border: `1px solid ${C.seaFog}`, borderRadius: 10, background: isDark ? "#1e293b" : "#f8f9fa"
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: C.signal }}>{j.phase?.name}</span>
                        <span style={{ fontSize: 10, color: C.slate }}>{new Date(j.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p style={{ fontSize: 12, color: C.midnight, margin: 0, whiteSpace: "pre-wrap" }}>{j.content}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Journal Pagination */}
              {journals.length > PAGE_SIZE && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.seaFog}` }}>
                  <span style={{ fontSize: 11, color: C.slate }}>
                    Page {journalPage} of {Math.ceil(journals.length / PAGE_SIZE)}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      disabled={journalPage <= 1}
                      onClick={() => setJournalPage(p => p - 1)}
                      style={{
                        padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                        background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                        cursor: journalPage <= 1 ? "default" : "pointer", opacity: journalPage <= 1 ? 0.5 : 1
                      }}
                    >
                      Prev
                    </button>
                    <button
                      disabled={journalPage >= Math.ceil(journals.length / PAGE_SIZE)}
                      onClick={() => setJournalPage(p => p + 1)}
                      style={{
                        padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                        background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                        cursor: journalPage >= Math.ceil(journals.length / PAGE_SIZE) ? "default" : "pointer",
                        opacity: journalPage >= Math.ceil(journals.length / PAGE_SIZE) ? 0.5 : 1
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Trainings Request Card */}
        <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, padding: 24, boxShadow: shadow.md }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Award size={20} style={{ color: C.signal }} />
              <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Request Professional Training</h4>
              <span style={{ fontSize: 11, color: C.slate }}>({trainings.length})</span>
            </div>
            <button
              onClick={() => setIsTrainingCollapsed(!isTrainingCollapsed)}
              style={{
                background: "none", border: "none", color: C.slate, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600
              }}
            >
              {isTrainingCollapsed ? "Expand" : "Minimize"}
              {isTrainingCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>

          {!isTrainingCollapsed && (
            <>
              <form onSubmit={handleTrainingSubmit} style={{ display: "flex", gap: 10, marginBottom: 20 }}>
                <input
                  type="text"
                  required
                  value={trainingTitle}
                  onChange={(e) => setTrainingTitle(e.target.value)}
                  placeholder="e.g. Basic Customer Service Orientation"
                  style={{
                    flex: 1, padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, color: C.midnight, fontSize: 13
                  }}
                />
                <button
                  type="submit"
                  disabled={submittingTraining || !trainingTitle.trim()}
                  style={{
                    background: C.signal, color: C.white, border: "none", borderRadius: 8,
                    padding: "10px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer",
                    display: "flex", alignItems: "center", gap: 4
                  }}
                >
                  {submittingTraining ? <Loader2 className="animate-spin" size={14} /> : <FilePlus size={14} />}
                  Request
                </button>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {trainings.length === 0 ? (
                  <p style={{ fontSize: 12, color: C.slate, textAlign: "center", padding: 20, margin: 0 }}>
                    No training requests submitted yet.
                  </p>
                ) : (
                  trainings.slice((trainingPage - 1) * PAGE_SIZE, trainingPage * PAGE_SIZE).map(t => (
                    <div key={t.id} style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: 12, border: `1px solid ${C.seaFog}`, borderRadius: 10, background: isDark ? "#1e293b" : "#f8f9fa"
                    }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{t.title}</div>
                        <div style={{ fontSize: 10, color: C.slate, marginTop: 2 }}>
                          Requested: {new Date(t.requestedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span style={{
                        background: t.status === "ATTENDED" ? C.tealTint : C.ice,
                        color: t.status === "ATTENDED" ? C.teal : C.signal,
                        padding: "3px 8px", borderRadius: 8, fontSize: 10, fontWeight: 800
                      }}>
                        {t.status}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {/* Training Pagination */}
              {trainings.length > PAGE_SIZE && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.seaFog}` }}>
                  <span style={{ fontSize: 11, color: C.slate }}>
                    Page {trainingPage} of {Math.ceil(trainings.length / PAGE_SIZE)}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      disabled={trainingPage <= 1}
                      onClick={() => setTrainingPage(p => p - 1)}
                      style={{
                        padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                        background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                        cursor: trainingPage <= 1 ? "default" : "pointer", opacity: trainingPage <= 1 ? 0.5 : 1
                      }}
                    >
                      Prev
                    </button>
                    <button
                      disabled={trainingPage >= Math.ceil(trainings.length / PAGE_SIZE)}
                      onClick={() => setTrainingPage(p => p + 1)}
                      style={{
                        padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                        background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                        cursor: trainingPage >= Math.ceil(trainings.length / PAGE_SIZE) ? "default" : "pointer",
                        opacity: trainingPage >= Math.ceil(trainings.length / PAGE_SIZE) ? 0.5 : 1
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Meetings Section */}
      <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, padding: 24, boxShadow: shadow.md, marginBottom: 48 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Calendar size={20} style={{ color: C.signal }} />
            <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Coaching & Onboarding Meetings</h4>
            <span style={{ fontSize: 11, color: C.slate }}>({meetings.length})</span>
          </div>
          <button
            onClick={() => setIsMeetingCollapsed(!isMeetingCollapsed)}
            style={{
              background: "none", border: "none", color: C.slate, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600
            }}
          >
            {isMeetingCollapsed ? "Expand" : "Minimize"}
            {isMeetingCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

        {!isMeetingCollapsed && (
          <>
            {meetings.length === 0 ? (
              <p style={{ fontSize: 12, color: C.slate, margin: 0 }}>No onboarding syncs or coaching meetings scheduled yet.</p>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.seaFog}` }}>
                    <th style={{ padding: "10px 12px", color: C.slate }}>Organizer</th>
                    <th style={{ padding: "10px 12px", color: C.slate }}>Meeting Type</th>
                    <th style={{ padding: "10px 12px", color: C.slate }}>Scheduled Date</th>
                    <th style={{ padding: "10px 12px", color: C.slate, textAlign: "right" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.slice((meetingPage - 1) * PAGE_SIZE, meetingPage * PAGE_SIZE).map((m) => (
                    <tr key={m.id} style={{ borderBottom: `1px solid ${C.seaFog}` }}>
                      <td style={{ padding: "12px", fontWeight: 700, color: C.midnight }}>
                        {m.organizer.fullName}
                      </td>
                      <td style={{ padding: "12px", color: C.midnight, fontWeight: 500 }}>
                        {m.meetingType.replace(/_/g, " ")}
                      </td>
                      <td style={{ padding: "12px", color: C.slate }}>
                        {new Date(m.scheduledAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                      </td>
                      <td style={{ padding: "12px", textAlign: "right" }}>
                        <span style={{
                          background: m.completedAt ? C.tealTint : C.ice,
                          color: m.completedAt ? C.teal : C.signal,
                          padding: "3px 8px", borderRadius: 8, fontSize: 10, fontWeight: 800
                        }}>
                          {m.completedAt ? "Completed" : "Scheduled"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* Meeting Pagination */}
            {meetings.length > PAGE_SIZE && (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.seaFog}` }}>
                <span style={{ fontSize: 11, color: C.slate }}>
                  Page {meetingPage} of {Math.ceil(meetings.length / PAGE_SIZE)}
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    disabled={meetingPage <= 1}
                    onClick={() => setMeetingPage(p => p - 1)}
                    style={{
                      padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                      cursor: meetingPage <= 1 ? "default" : "pointer", opacity: meetingPage <= 1 ? 0.5 : 1
                    }}
                  >
                    Prev
                  </button>
                  <button
                    disabled={meetingPage >= Math.ceil(meetings.length / PAGE_SIZE)}
                    onClick={() => setMeetingPage(p => p + 1)}
                    style={{
                      padding: "4px 10px", borderRadius: 6, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, color: C.midnight, fontSize: 11, fontWeight: 600,
                      cursor: meetingPage >= Math.ceil(meetings.length / PAGE_SIZE) ? "default" : "pointer",
                      opacity: meetingPage >= Math.ceil(meetings.length / PAGE_SIZE) ? 0.5 : 1
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

    </div>
  );
}
