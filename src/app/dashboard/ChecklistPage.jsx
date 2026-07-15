import { useState, useEffect } from "react";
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
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

export default function ChecklistPage({ token, user, onUpdateUser }) {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [checklist, setChecklist] = useState([]);
  const [journals, setJournals] = useState([]);
  const [trainings, setTrainings] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [peerPartner, setPeerPartner] = useState(null);

  // Accordion state
  const [expandedPhases, setExpandedPhases] = useState({});

  // Journal form state
  const [journalContent, setJournalContent] = useState("");
  const [submittingJournal, setSubmittingJournal] = useState(false);

  // Training form state
  const [trainingTitle, setTrainingTitle] = useState("");
  const [submittingTraining, setSubmittingTraining] = useState(false);

  // Uploading state
  const [uploadingReqId, setUploadingReqId] = useState(null);

  // Quiz Modal state
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState(null);

  async function loadAllData() {
    try {
      const [resChecklist, resJournals, resTrainings, resMeetings, resPeer] = await Promise.all([
        api.employee.getChecklist(token),
        api.employee.getJournals(token),
        api.employee.getTrainings(token),
        api.employee.getMeetings(token),
        api.employee.getPeerPartner(token)
      ]);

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
          onUpdateUser(updatedUser);
        } catch (e) {
          console.warn("Failed to sync global user profile:", e);
        }
      }
    } catch (err) {
      console.warn("Failed to load onboarding checklist data:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadAllData();
  }, [token]);

  const togglePhase = (phaseId) => {
    setExpandedPhases(prev => ({
      ...prev,
      [phaseId]: !prev[phaseId]
    }));
  };

  const handleFileUpload = async (reqId, e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingReqId(reqId);
    try {
      // 1. Get signed upload URL from server
      const { uploadUrl, path } = await api.employee.getUploadUrl(token, reqId, file.name);

      // 2. Upload file directly to Supabase storage
      const res = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type
        },
        body: file
      });

      if (!res.ok) {
        throw new Error("Failed to upload file to storage bucket.");
      }

      // 3. Confirm submission on server
      await api.employee.submitRequirement(token, reqId, path);
      
      // Reload details to update criteria and status
      await loadAllData();
      alert("File uploaded and submitted successfully!");
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to submit document. Please try again.");
    } finally {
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
      alert("Journal entry submitted successfully!");
    } catch (err) {
      alert("Failed to submit journal entry.");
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
      alert("Training course requested successfully!");
    } catch (err) {
      alert("Failed to request training.");
    } finally {
      setSubmittingTraining(false);
    }
  };

  const startQuiz = async (quizId) => {
    try {
      const data = await api.employee.getQuiz(token, quizId);
      setActiveQuiz(data.quiz);
      setQuizQuestions(data.quiz.questions || []);
      setSelectedAnswers({});
      setQuizResult(null);
    } catch (err) {
      alert("Failed to fetch quiz details.");
    }
  };

  const handleSelectAnswer = (qIndex, oIndex) => {
    setSelectedAnswers(prev => ({ ...prev, [qIndex]: oIndex }));
  };

  const submitQuizAnswers = async () => {
    if (Object.keys(selectedAnswers).length < quizQuestions.length) {
      alert("Please answer all questions before submitting.");
      return;
    }

    setSubmittingQuiz(true);
    try {
      const res = await api.employee.submitQuiz(token, activeQuiz.id, { answers: selectedAnswers });
      const sub = res.submission;

      let correct = 0;
      quizQuestions.forEach((q, idx) => {
        const ans = selectedAnswers[idx];
        if (q.options && q.options.length > 0) {
          if (Number(ans) === q.answerIndex) correct++;
        } else {
          if (ans && q.correctAnswerText && String(ans).trim().toLowerCase() === String(q.correctAnswerText).trim().toLowerCase()) {
            correct++;
          }
        }
      });

      setQuizResult({
        score: sub.score,
        passed: sub.passed,
        correct,
        total: quizQuestions.length
      });
      await loadAllData();
    } catch (err) {
      alert("Failed to submit quiz scores.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleViewFile = async (filePath) => {
    try {
      const { signedUrl } = await api.files.getSignedUrl(token, filePath);
      if (signedUrl) {
        window.open(signedUrl, "_blank");
      }
    } catch (err) {
      alert("Failed to retrieve file. Please try again.");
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
              background: `${C.signal}18`,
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
                background: phase.isCurrent ? (isDark ? "#162638" : "#f0f7ff") : (isLocked ? "transparent" : (isDark ? "#0f172a" : C.canvas)),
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
                    {phase.completedCrits}/{phase.totalCrits} Criteria Met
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
                      <h5 style={{ fontSize: 13, fontWeight: 800, color: C.midnight, marginBottom: 12 }}>Required Documents & Signatures</h5>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {phase.requirements.map(req => {
                          const hasUploaded = req.status !== "NOT_STARTED";
                          const isApproved = req.status === "APPROVED";
                          const isRejected = req.status === "REJECTED_NEEDS_REVISION";

                          return (
                            <div key={req.id} style={{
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
                                  {req.feedback && (
                                    <div style={{ fontSize: 11, color: C.red, marginTop: 2 }}>
                                      Feedback: {req.feedback}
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
                                  background: isApproved ? `${C.teal}14` : (isRejected ? `${C.red}14` : (hasUploaded ? `${C.signal}12` : `${C.slate}14`)),
                                  color: isApproved ? C.teal : (isRejected ? C.red : (hasUploaded ? C.signal : C.slate)),
                                  padding: "3px 8px", borderRadius: 8, fontSize: 10, fontWeight: 800, textTransform: "uppercase"
                                }}>
                                  {req.status === "NOT_STARTED" ? "Not Submitted" : req.status.replace("_", " ")}
                                </span>

                                {/* File Input / Take Quiz Button if incomplete */}
                                {!isApproved && phase.isCurrent && (
                                  req.type === "MODULE_COMPLETION" && req.moduleType === "QUIZ" ? (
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
                                    <label style={{
                                      background: C.white, border: `1px solid ${C.seaFog}`, color: C.midnight,
                                      padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 700,
                                      cursor: uploadingReqId === req.id ? "not-allowed" : "pointer",
                                      display: "flex", alignItems: "center", gap: 6, transition: "all 0.1s ease"
                                    }}>
                                      {uploadingReqId === req.id ? (
                                        <>
                                          <Loader2 className="animate-spin" size={12} />
                                          Uploading...
                                        </>
                                      ) : (
                                        <>
                                          <Upload size={12} />
                                          Upload File
                                        </>
                                      )}
                                      <input 
                                        type="file" 
                                        disabled={uploadingReqId === req.id}
                                        onChange={(e) => handleFileUpload(req.id, e)} 
                                        style={{ display: "none" }} 
                                      />
                                    </label>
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
                      <h5 style={{ fontSize: 13, fontWeight: 800, color: C.midnight, marginBottom: 12 }}>Required Milestones & Evaluation Criteria</h5>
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
                                    {crit.type === "REQUIREMENT_APPROVED" && "Complete document requirement approval"}
                                    {crit.type === "MILESTONE_COMPLETED" && `Complete Milestone: ${crit.targetRef}`}
                                    {crit.type === "MEETING_COMPLETED" && `Conduct supervisor coaching sync: ${crit.targetRef.replace("_", " ")}`}
                                    {crit.type === "JOURNAL_MIN_COUNT" && `Submit at least ${crit.minCount} journal entries`}
                                  </div>
                                  <div style={{ fontSize: 10, color: C.slate, marginTop: 2 }}>{crit.details}</div>
                                </div>
                              </div>

                              <div>
                                {crit.isMet ? (
                                  <span style={{ color: C.teal, fontSize: 12, fontWeight: 800, textTransform: "uppercase" }}>Completed</span>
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

                                    {!crit.isMet && <span style={{ color: C.slate, fontSize: 11, fontWeight: 700, fontStyle: "italic" }}>Awaiting completion</span>}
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
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <BookOpen size={20} style={{ color: C.signal }} />
            <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Journals & Reflective Log</h4>
          </div>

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

          <div style={{ maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            {journals.length === 0 ? (
              <p style={{ fontSize: 12, color: C.slate, textAlign: "center", padding: 20, margin: 0 }}>
                No reflections submitted yet.
              </p>
            ) : (
              journals.map(j => (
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
        </div>

        {/* Trainings Request Card */}
        <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, padding: 24, boxShadow: shadow.md }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
            <Award size={20} style={{ color: C.signal }} />
            <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Request Professional Training</h4>
          </div>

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

          <div style={{ maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            {trainings.length === 0 ? (
              <p style={{ fontSize: 12, color: C.slate, textAlign: "center", padding: 20, margin: 0 }}>
                No training requests submitted yet.
              </p>
            ) : (
              trainings.map(t => (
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
                    background: t.status === "ATTENDED" ? `${C.teal}14` : `${C.signal}12`,
                    color: t.status === "ATTENDED" ? C.teal : C.signal,
                    padding: "3px 8px", borderRadius: 8, fontSize: 10, fontWeight: 800
                  }}>
                    {t.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Meetings Section */}
      <div style={{ background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 18, padding: 24, boxShadow: shadow.md, marginBottom: 48 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Calendar size={20} style={{ color: C.signal }} />
          <h4 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>Coaching & Onboarding Meetings</h4>
        </div>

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
              {meetings.map((m) => (
                <tr key={m.id} style={{ borderBottom: `1px solid ${C.seaFog}` }}>
                  <td style={{ padding: "12px", fontWeight: 700, color: C.midnight }}>
                    {m.organizer.fullName}
                  </td>
                  <td style={{ padding: "12px", color: C.midnight, fontWeight: 500 }}>
                    {m.meetingType.replace("_", " ")}
                  </td>
                  <td style={{ padding: "12px", color: C.slate }}>
                    {new Date(m.scheduledAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td style={{ padding: "12px", textAlign: "right" }}>
                    <span style={{
                      background: m.completedAt ? `${C.teal}14` : `${C.signal}12`,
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
      </div>

      {/* Developer QA Testing Controls */}
      {user.role === "DEVELOPER" && (
        <div style={{
          marginTop: 48,
          padding: 24,
          background: isDark ? "#1e293b" : "#f1f5f9",
          border: `1px dashed ${isDark ? "#334155" : "#cbd5e1"}`,
          borderRadius: 18,
        }}>
          <h4 style={{ fontSize: 14, fontWeight: 800, color: C.midnight, margin: "0 0 4px", display: "flex", alignItems: "center", gap: 6 }}>
            <AlertCircle size={16} color={C.signal} /> Developer QA Controls (Testing Panel)
          </h4>
          <p style={{ fontSize: 12, color: C.slate, margin: "0 0 16px" }}>
            Use these buttons to instantly advance phases one-by-one or reset all progress to test the onboarding workflows.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button
              onClick={async () => {
                if (confirm("Reset all onboarding data (submissions, journals, meetings) and go back to PREPARATION phase?")) {
                  try {
                    await api.employee.qaReset(token);
                    alert("Onboarding reset successfully!");
                    loadAllData();
                  } catch {
                    alert("Reset failed.");
                  }
                }
              }}
              style={{
                background: C.red, color: C.white, border: "none", borderRadius: 8,
                padding: "8px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer"
              }}
            >
              Reset Progress
            </button>

            {checklist.map(p => {
              if (p.id.toLowerCase().includes("complete")) return null;

              return (
                <button
                  key={p.id}
                  onClick={async () => {
                    try {
                      await api.employee.qaCompletePhase(token, p.name);
                      alert(`Completed criteria for phase: ${p.name}`);
                      loadAllData();
                    } catch {
                      alert(`Failed to complete phase ${p.name}`);
                    }
                  }}
                  style={{
                    background: isDark ? "#334155" : C.white,
                    border: `1px solid ${C.seaFog}`,
                    color: C.midnight,
                    borderRadius: 8,
                    padding: "8px 14px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Complete {p.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quiz Modal */}
      {activeQuiz && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100%", height: "100%",
          background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)", zIndex: 120,
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <div style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 500, padding: 24
          }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, marginTop: 0, marginBottom: 12 }}>
              {activeQuiz.title}
            </h3>

            {!quizResult ? (
              <div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 24, maxHeight: 320, overflowY: "auto" }}>
                  {quizQuestions.map((q, qIdx) => (
                    <div key={qIdx} style={{ padding: 12, border: `1px solid ${C.seaFog}`, borderRadius: 10, background: isDark ? "#1e293b" : "#f8f9fa" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 8 }}>
                        {qIdx + 1}. {q.question}
                      </div>
                      {q.options && q.options.length > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {q.options.map((opt, oIdx) => {
                            const isSelected = selectedAnswers[qIdx] === oIdx;
                            return (
                              <button
                                key={oIdx}
                                onClick={() => handleSelectAnswer(qIdx, oIdx)}
                                style={{
                                  textAlign: "left", padding: "8px 12px", fontSize: 12, borderRadius: 8,
                                  border: `1px solid ${isSelected ? C.signal : C.seaFog}`,
                                  background: isSelected ? `${C.signal}12` : C.canvas,
                                  color: C.midnight, cursor: "pointer", transition: "all 0.1s ease"
                                }}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={selectedAnswers[qIdx] || ""}
                          onChange={(e) => setSelectedAnswers(prev => ({ ...prev, [qIdx]: e.target.value }))}
                          placeholder="Type your answer here..."
                          style={{
                            width: "100%", padding: "10px 12px", fontSize: 12, borderRadius: 8,
                            border: `1px solid ${C.seaFog}`, background: C.canvas, color: C.midnight,
                            outline: "none", boxSizing: "border-box"
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 12 }}>
                  <button 
                    onClick={() => setActiveQuiz(null)}
                    style={{
                      flex: 1, padding: 10, borderRadius: 8, border: `1px solid ${C.seaFog}`,
                      background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={submitQuizAnswers}
                    disabled={submittingQuiz}
                    style={{
                      flex: 1, padding: 10, borderRadius: 8, border: "none",
                      background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center"
                    }}
                  >
                    {submittingQuiz ? <Loader2 className="animate-spin" size={14} /> : "Submit Quiz"}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "12px 0" }}>
                <div style={{
                  width: 60, height: 60, borderRadius: "50%", background: quizResult.passed ? `${C.teal}14` : `${C.red}14`,
                  color: quizResult.passed ? C.teal : C.red, display: "flex", alignItems: "center", justifyContent: "center",
                  margin: "0 auto 16px"
                }}>
                  {quizResult.passed ? <CheckCircle2 size={32} /> : <AlertCircle size={32} />}
                </div>

                <h4 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: "0 0 4px" }}>
                  {quizResult.passed ? "Congratulations! You Passed" : "Keep Learning & Try Again"}
                </h4>
                <p style={{ fontSize: 13, color: C.slate, margin: "0 0 20px" }}>
                  You scored {quizResult.score}% ({quizResult.correct} out of {quizResult.total} questions correct).
                  The passing grade is 70%.
                </p>

                <button
                  onClick={() => setActiveQuiz(null)}
                  style={{
                    width: "100%", padding: 10, borderRadius: 8, border: "none",
                    background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer"
                  }}
                >
                  Close Quiz
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
