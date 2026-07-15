import { useState, useEffect } from "react";
import { Users, FileText, CheckCircle2, AlertCircle, X, ChevronRight, Check, PlayCircle, Loader2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";
import { useTheme } from "../../lib/ThemeContext";

export default function SuperviseesPage({ token }) {
  const [supervisees, setSupervisees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { isDark } = useTheme();

  // Selected supervisee details for the drill-down panel
  const [selectedId, setSelectedId] = useState(null);
  const [checklistData, setChecklistData] = useState(null);
  const [loadingChecklist, setLoadingChecklist] = useState(false);

  // Quiz Review Modal state
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  const handleOpenQuizReview = (sub) => {
    setSelectedSubmission(sub);
  };

  useEffect(() => {
    let cancelled = false;
    async function loadSupervisees() {
      setLoading(true);
      setError(null);
      try {
        const res = await api.supervisor.getSupervisees(token);
        if (!cancelled) {
          setSupervisees(res.supervisees || []);
        }
      } catch (err) {
        console.warn("[supervisor] failed to load supervisees:", err);
        if (!cancelled) {
          setError("Could not load your supervisees. Please make sure they are assigned correctly.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadSupervisees();
    return () => { cancelled = true; };
  }, [token]);

  // Load checklist detail when a card is clicked
  useEffect(() => {
    if (!selectedId) {
      setChecklistData(null);
      return;
    }
    let cancelled = false;
    async function loadChecklist() {
      setLoadingChecklist(true);
      try {
        const res = await api.supervisor.getSuperviseeChecklist(token, selectedId);
        if (!cancelled) {
          setChecklistData(res);
        }
      } catch (err) {
        console.warn("[supervisor] failed to load checklist:", err);
        alert("Failed to load supervisee checklist details.");
        setSelectedId(null);
      } finally {
        if (!cancelled) setLoadingChecklist(false);
      }
    }
    loadChecklist();
    return () => { cancelled = true; };
  }, [selectedId, token]);

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 300, gap: 10, color: C.slate }}>
        <Loader2 className="animate-spin" size={24} />
        <span>Loading supervisees...</span>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif", position: "relative" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: 0 }}>
          Supervisee Progress Tracker
        </h1>
        <p style={{ fontSize: 13, color: C.slate, marginTop: 4 }}>
          Monitor completion status and criteria across phases for your assigned employees.
        </p>
      </div>

      {error && (
        <div style={{
          background: C.redTint, border: "1px solid rgba(212,24,61,0.18)", color: C.red,
          padding: "12px 16px", borderRadius: 12, fontSize: 12, marginBottom: 20
        }}>
          {error}
        </div>
      )}

      {supervisees.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "48px 24px", background: C.canvas, borderRadius: 16,
          border: `1px solid ${C.seaFog}`, color: C.slate
        }}>
          <Users size={40} style={{ margin: "0 auto 12px", color: C.slate, opacity: 0.5 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 4px" }}>No Supervisees Assigned</h3>
          <p style={{ fontSize: 13, margin: 0 }}>Ask an administrator to assign employees to your supervision record.</p>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: 16 }}>
          {supervisees.map(s => {
            const hasRecord = s.progressPercent != null;
            return (
              <div key={s.id} onClick={() => setSelectedId(s.id)} style={{
                background: C.canvas, borderRadius: 18, border: `1px solid ${C.seaFog}`,
                boxShadow: shadow.card, padding: "20px", cursor: "pointer", transition: "all 0.16s ease",
                display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%"
              }} onMouseEnter={e => {
                e.currentTarget.style.boxShadow = shadow.md;
                e.currentTarget.style.borderColor = C.signal;
              }} onMouseLeave={e => {
                e.currentTarget.style.boxShadow = shadow.card;
                e.currentTarget.style.borderColor = C.seaFog;
              }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <div>
                      <h3 style={{ fontSize: 16, fontWeight: 700, color: C.midnight, margin: "0 0 2px" }}>{s.fullName}</h3>
                      <p style={{ fontSize: 11, color: C.slate, margin: 0 }}>{s.email} • {s.division || "No Division"}</p>
                    </div>
                    <span style={{
                      background: s.completedAt ? `${C.teal}14` : `${C.signal}12`,
                      color: s.completedAt ? C.teal : C.signal,
                      padding: "4px 8px", borderRadius: 12, fontSize: 10, fontWeight: 700, textTransform: "uppercase"
                    }}>
                      {s.completedAt ? "Done" : s.currentPhase}
                    </span>
                  </div>

                  <div style={{ margin: "14px 0 16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 600, color: C.slate, marginBottom: 6 }}>
                      <span>Overall Progress</span>
                      <span>{s.stepsComplete} of {s.stepsTotal} steps ({s.progressPercent}%)</span>
                    </div>
                    <div style={{ height: 6, background: isDark ? "#263b4d" : "#eceff1", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{
                        width: `${s.progressPercent}%`, height: "100%", background: s.progressPercent === 100 ? C.teal : C.signal,
                        borderRadius: 99, transition: "width 0.4s ease"
                      }} />
                    </div>
                  </div>
                </div>

                <div style={{
                  borderTop: `1px solid ${C.seaFog}`, paddingTop: "12px", display: "flex",
                  justifyContent: "space-between", alignItems: "center", fontSize: 11, color: C.slate
                }}>
                  <span>Start Date: {s.startDate || "—"}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 3, fontWeight: 700, color: C.signal }}>
                    Checklist Details <ChevronRight size={12} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Drill-down slide panel / modal */}
      {selectedId && (
        <div style={{
          position: "fixed", top: 0, right: 0, width: "100%", maxWidth: 640, height: "100vh",
          background: C.canvas, boxShadow: "-6px 0 24px rgba(0,0,0,0.08)", zIndex: 100,
          borderLeft: `1px solid ${C.seaFog}`, display: "flex", flexDirection: "column",
          fontFamily: "Figtree, sans-serif"
        }}>
          {/* Header */}
          <div style={{
            padding: "20px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex",
            justifyContent: "space-between", alignItems: "center", background: isDark ? "#162638" : "#f8f9fa"
          }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: 0 }}>
                {loadingChecklist ? "Loading details..." : checklistData?.supervisee?.fullName}
              </h2>
              <p style={{ fontSize: 12, color: C.slate, margin: "2px 0 0" }}>
                {!loadingChecklist && `${checklistData?.supervisee?.employeeId || "—"} • ${checklistData?.supervisee?.division || "No Division"}`}
              </p>
            </div>
            <button onClick={() => setSelectedId(null)} style={{
              background: "none", border: "none", cursor: "pointer", color: C.slate,
              padding: 4, borderRadius: "50%"
            }} onMouseEnter={e => e.currentTarget.style.background = isDark ? "#20344a" : "#e9ecef"}
               onMouseLeave={e => e.currentTarget.style.background = "none"}>
              <X size={20} />
            </button>
          </div>

          {/* Checklist content */}
          <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
            {loadingChecklist ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12, color: C.slate }}>
                <Loader2 className="animate-spin" size={24} />
                <span>Loading checklist details...</span>
              </div>
            ) : checklistData ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {/* Current phase info */}
                <div style={{
                  background: C.ice, border: `1px solid ${C.seaFog}`, borderRadius: 14,
                  padding: "14px 18px", display: "flex", alignItems: "center", gap: 10
                }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: C.signal }} />
                  <span style={{ fontSize: 13, color: C.midnight, fontWeight: 500 }}>
                    Current Active Phase: <strong>{checklistData.supervisee.currentPhase}</strong>
                  </span>
                </div>

                {/* Phases details */}
                {checklistData.checklist?.map(phase => (
                  <div key={phase.id} style={{
                    border: `1px solid ${phase.isCurrent ? C.signal : C.seaFog}`,
                    borderRadius: 16, overflow: "hidden", background: phase.isCurrent ? (isDark ? "#122a40" : "#fbfdff") : C.canvas
                  }}>
                    {/* Phase Header */}
                    <div style={{
                      padding: "16px 20px", borderBottom: `1px solid ${phase.isCurrent ? (isDark ? "#1e3b59" : "#e0eeff") : C.seaFog}`,
                      background: phase.isCurrent ? (isDark ? "#17314d" : "#f0f7ff") : (isDark ? "#142436" : "#fafbfc"), display: "flex",
                      justifyContent: "space-between", alignItems: "center"
                    }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 800, color: C.midnight }}>{phase.name}</span>
                          {phase.isCurrent && (
                            <span style={{
                              background: C.signal, color: C.white, fontSize: 9, fontWeight: 700,
                              padding: "2px 6px", borderRadius: 10, textTransform: "uppercase"
                            }}>
                              Current
                            </span>
                          )}
                        </div>
                        {phase.description && <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>{phase.description}</p>}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, textAlign: "right" }}>
                        <div>Reqs: {phase.completedReqs}/{phase.totalReqs}</div>
                        <div>Criteria: {phase.completedCrits}/{phase.totalCrits}</div>
                      </div>
                    </div>

                    {/* Phase Items (Requirements and Criteria) */}
                    <div style={{ padding: "16px 20px" }}>
                      {/* Requirements */}
                      {phase.requirements.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                          <h4 style={{ fontSize: 12, fontWeight: 700, color: C.midnight, margin: "0 0 10px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                            Document Requirements
                          </h4>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {phase.requirements.map(req => {
                              const isApproved = req.status === "APPROVED";
                              const isPending = req.status === "PENDING";
                              const isRejected = req.status === "REJECTED_NEEDS_REVISION";

                              return (
                                <div key={req.id} style={{
                                  display: "flex", alignItems: "center", justifyItems: "center", justifyContent: "space-between",
                                  padding: "8px 12px", background: isDark ? "#142436" : "#f8f9fa", borderRadius: 8, fontSize: 12
                                }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <FileText size={14} color={C.slate} />
                                    <span style={{ fontWeight: 500, color: C.midnight }}>{req.title}</span>
                                  </div>
                                  <span style={{
                                    fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10,
                                    background: isApproved ? `${C.teal}14` : isPending ? `${C.signal}12` : isRejected ? `${C.red}12` : (isDark ? "#21364a" : "#e2e8f0"),
                                    color: isApproved ? C.teal : isPending ? C.signal : isRejected ? C.red : C.slate
                                  }}>
                                    {req.status === "NOT_STARTED" ? "Not Uploaded" : req.status.replace(/_/g, " ")}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Criteria */}
                      {phase.criteria.length > 0 && (
                        <div>
                          <h4 style={{ fontSize: 12, fontWeight: 700, color: C.midnight, margin: "0 0 10px", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                            Phase Advancement Criteria
                          </h4>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {phase.criteria.map(crit => (
                              <div key={crit.id} style={{
                                display: "flex", alignItems: "center", justifyContent: "space-between",
                                padding: "8px 12px", background: isDark ? "#142436" : "#f8f9fa", borderRadius: 8, fontSize: 12
                              }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  {crit.isMet ? (
                                    <CheckCircle2 size={14} color={C.teal} />
                                  ) : (
                                    <PlayCircle size={14} color={C.slate} />
                                  )}
                                  <span style={{ color: C.midnight }}>
                                    {crit.type.replace(/_/g, " ")} — <strong>{crit.targetRef || `min count: ${crit.minCount}`}</strong>
                                  </span>
                                </div>
                                <span style={{
                                  fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 10,
                                  background: crit.isMet ? `${C.teal}14` : (isDark ? "#21364a" : "#e2e8f0"),
                                  color: crit.isMet ? C.teal : C.slate
                                }}>
                                  {crit.isMet ? "Met" : "Unmet"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {phase.requirements.length === 0 && phase.criteria.length === 0 && (
                        <div style={{ fontSize: 12, color: C.slate, fontStyle: "italic", textAlign: "center", padding: "8px 0" }}>
                          No advancement criteria defined for this phase.
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Quiz Submissions Review */}
                {checklistData.quizSubmissions && checklistData.quizSubmissions.length > 0 && (
                  <div style={{
                    border: `1px solid ${C.seaFog}`, borderRadius: 16, overflow: "hidden", background: C.canvas
                  }}>
                    <div style={{
                      padding: "16px 20px", borderBottom: `1px solid ${C.seaFog}`, background: isDark ? "#142436" : "#fafbfc"
                    }}>
                      <h3 style={{ fontSize: 14, fontWeight: 800, color: C.midnight, margin: 0 }}>
                        Quiz Submissions & Grades
                      </h3>
                      <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>
                        Review details and double-check answers submitted by the employee.
                      </p>
                    </div>
                    <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
                      {checklistData.quizSubmissions.map(sub => (
                        <div key={sub.id} style={{
                          border: `1px solid ${C.seaFog}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10
                        }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                {sub.quiz?.title || "Orientation Quiz"}
                              </div>
                              <div style={{ fontSize: 11, color: C.slate, marginTop: 2 }}>
                                Completed on: {new Date(sub.submittedAt).toLocaleDateString()}
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <span style={{
                                fontSize: 12, fontWeight: 800, color: sub.passed ? C.teal : C.red
                              }}>
                                Score: {sub.score}% ({sub.passed ? "PASSED" : "FAILED"})
                              </span>
                              <button
                                onClick={() => handleOpenQuizReview(sub)}
                                style={{
                                  padding: "5px 10px", borderRadius: 6, border: `1px solid ${C.signal}`,
                                  background: "none", color: C.signal, fontSize: 11, fontWeight: 700, cursor: "pointer"
                                }}
                              >
                                Review Answers
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Quiz Answers Review Modal */}
      {selectedSubmission && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1100,
          fontFamily: "Figtree, sans-serif"
        }}>
          <div style={{
            background: C.canvas, borderRadius: 20, boxShadow: shadow.xl,
            width: "100%", maxWidth: 600, maxHeight: "80vh", display: "flex", flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.midnight, margin: 0 }}>
                  Review Quiz Submission
                </h3>
                <p style={{ fontSize: 11, color: C.slate, margin: "2px 0 0" }}>
                  {selectedSubmission.quiz?.title || "Orientation Quiz"} — Score: {selectedSubmission.score}%
                </p>
              </div>
              <button onClick={() => setSelectedSubmission(null)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate }}>
                ✕
              </button>
            </div>

            {/* Questions Review list */}
            <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              {(selectedSubmission.quiz?.questions || []).map((q, qIdx) => {
                const employeeAns = selectedSubmission.answers?.[qIdx];
                let isCorrect = false;
                
                if (q.type === 'multiple-choice' || !q.type) {
                  isCorrect = Number(employeeAns) === Number(q.answerIndex);
                } else {
                  isCorrect = employeeAns && q.correctAnswerText && String(employeeAns).trim().toLowerCase() === String(q.correctAnswerText).trim().toLowerCase();
                }

                return (
                  <div key={qIdx} style={{
                    padding: 14, border: `1px solid ${isCorrect ? C.teal : C.red}44`,
                    borderRadius: 12, background: isCorrect ? "#f4fbfb" : "#fef8f8"
                  }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ color: isCorrect ? C.teal : C.red, fontWeight: 800 }}>
                        {isCorrect ? "✓" : "✗"}
                      </span>
                      {qIdx + 1}. {q.question}
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingLeft: 18 }}>
                        {q.options.map((opt, oIdx) => {
                          const isEmployeeSelected = Number(employeeAns) === oIdx;
                          const isAnswerKey = Number(q.answerIndex) === oIdx;
                          return (
                            <div key={oIdx} style={{
                              fontSize: 12, padding: "4px 8px", borderRadius: 6,
                              color: isAnswerKey ? C.teal : isEmployeeSelected ? C.red : C.slate,
                              background: isAnswerKey ? "#eaf7f6" : isEmployeeSelected ? "#fdf2f2" : "none",
                              fontWeight: (isAnswerKey || isEmployeeSelected) ? 700 : 400
                            }}>
                              {opt} {isAnswerKey && " (Correct Key)"} {isEmployeeSelected && !isAnswerKey && " (Employee Selected)"}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ paddingLeft: 18, fontSize: 12 }}>
                        <div style={{ color: C.midnight }}>
                          <strong>Employee Answer:</strong> <span style={{ color: isCorrect ? C.teal : C.red }}>{employeeAns || "(No Answer)"}</span>
                        </div>
                        <div style={{ color: C.slate, marginTop: 4 }}>
                          <strong>Answer Key:</strong> <span style={{ color: C.teal }}>{q.correctAnswerText}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}` }}>
              <button onClick={() => setSelectedSubmission(null)} style={{
                width: "100%", padding: 10, borderRadius: 10, border: "none",
                background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                Close Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
