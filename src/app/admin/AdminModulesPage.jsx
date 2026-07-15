import { useState, useEffect } from "react";
import { Plus, Archive, Loader2, Link2, LayoutGrid } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";

// Admin page: Onboarding Modules CRUD.
// Backend contract (see adminController.js):
//   GET    /api/admin/modules -> { modules: [{ id, title, description, type, order, openAt, requirements }] }
//   POST   /api/admin/modules { title, description, type, content, order, openAt } -> { module }
//   PATCH  /api/admin/modules/:id { ...fields } -> { module }
//   DELETE /api/admin/modules/:id -> { message, module } (soft-delete/archive)
//
// NOTE on phase linking: OnboardingModule has no direct phaseId. A module is
// linked to a phase by creating a Requirement (type MODULE_COMPLETION) that
// references both. That flow lives in Requirements & Submissions (still a
// backend stub as of this writing) — this page shows existing links
// read-only via each module's `requirements` relation, but does not create
// new links yet.
const MODULE_TYPES = ["VIDEO", "DOCUMENT", "QUIZ", "FILE_UPLOAD", "TEXT_CONTENT", "EXTERNAL_LINK"];

export default function AdminModulesPage({ token }) {
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [focused, setFocused] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("TEXT_CONTENT");
  const [order, setOrder] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Quiz Builder state
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizModuleId, setQuizModuleId] = useState("");
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [savingQuiz, setSavingQuiz] = useState(false);

  const handleOpenQuizBuilder = async (mod) => {
    setQuizModuleId(mod.id);
    setSavingQuiz(false);
    try {
      const res = await api.employee.getQuiz(token, mod.id);
      setQuizQuestions(res.quiz.questions || []);
    } catch (err) {
      setQuizQuestions([]);
    }
    setQuizModalOpen(true);
  };

  const handleAddQuestion = () => {
    setQuizQuestions(prev => [...prev, {
      question: "",
      type: "multiple-choice",
      options: ["Option 1", "Option 2"],
      answerIndex: 0,
      correctAnswerText: ""
    }]);
  };

  const handleRemoveQuestion = (idx) => {
    setQuizQuestions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleQuestionChange = (idx, field, value) => {
    setQuizQuestions(prev => prev.map((q, i) => {
      if (i === idx) {
        const updated = { ...q, [field]: value };
        // When switching type, reset the type-specific fields
        if (field === 'type') {
          if (value === 'short-text') {
            // Clear options so they don't bleed into the short-text question
            updated.options = [];
            updated.answerIndex = 0;
          } else if (value === 'multiple-choice') {
            // Restore default options and clear text answer key
            updated.options = updated.options.length > 0 ? updated.options : ['Option 1', 'Option 2'];
            updated.correctAnswerText = '';
          }
        }
        return updated;
      }
      return q;
    }));
  };

  const handleAddOption = (qIdx) => {
    setQuizQuestions(prev => prev.map((q, i) => {
      if (i === qIdx) {
        return { ...q, options: [...q.options, `Option ${q.options.length + 1}`] };
      }
      return q;
    }));
  };

  const handleRemoveOption = (qIdx, optIdx) => {
    setQuizQuestions(prev => prev.map((q, i) => {
      if (i === qIdx) {
        const newOptions = q.options.filter((_, oi) => oi !== optIdx);
        let newAns = q.answerIndex;
        if (q.answerIndex >= newOptions.length) {
          newAns = Math.max(0, newOptions.length - 1);
        }
        return { ...q, options: newOptions, answerIndex: newAns };
      }
      return q;
    }));
  };

  const handleOptionChange = (qIdx, optIdx, val) => {
    setQuizQuestions(prev => prev.map((q, i) => {
      if (i === qIdx) {
        const newOptions = [...q.options];
        newOptions[optIdx] = val;
        return { ...q, options: newOptions };
      }
      return q;
    }));
  };

  const handleSaveQuiz = async () => {
    if (quizQuestions.length === 0) {
      alert("Please add at least one question.");
      return;
    }
    for (let i = 0; i < quizQuestions.length; i++) {
      const q = quizQuestions[i];
      if (!q.question.trim()) {
        alert(`Question ${i + 1} cannot be blank.`);
        return;
      }
      if (q.type === 'multiple-choice' || !q.type) {
        if (q.options.length < 2) {
          alert(`Question ${i + 1} must have at least 2 choices.`);
          return;
        }
        for (let j = 0; j < q.options.length; j++) {
          if (!q.options[j].trim()) {
            alert(`Choice ${j + 1} of Question ${i + 1} cannot be blank.`);
            return;
          }
        }
      } else {
        if (!q.correctAnswerText.trim()) {
          alert(`Question ${i + 1} must have a correct answer key.`);
          return;
        }
      }
    }

    setSavingQuiz(true);
    try {
      const mod = modules.find(m => m.id === quizModuleId);
      await api.admin.saveQuiz(token, quizModuleId, mod.title, quizQuestions);
      setQuizModalOpen(false);
      alert("Quiz saved successfully!");
    } catch (err) {
      alert("Failed to save quiz questions.");
    } finally {
      setSavingQuiz(false);
    }
  };

  async function loadModules() {
    setLoading(true);
    setError(null);
    try {
      const { modules: fetched } = await api.admin.getModules(token);
      setModules((fetched || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    } catch (err) {
      console.warn("[admin] modules endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load onboarding modules.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadModules(); }, [token]);

  async function handleCreate(e) {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError("Module title is required.");
      return;
    }
    setSubmitting(true);
    try {
      await api.admin.createModule(token, {
        title: title.trim(),
        description: description.trim() || null,
        type,
        order: order === "" ? modules.length : Number(order)
      });
      setTitle(""); setDescription(""); setType("TEXT_CONTENT"); setOrder("");
      loadModules();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to create module. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(moduleId) {
    if (!window.confirm("Archive this module? It will be hidden from employees but not permanently deleted.")) return;
    try {
      await api.admin.archiveModule(token, moduleId);
      loadModules();
    } catch (err) {
      console.warn("[admin] archive module failed:", err);
      setError(err instanceof ApiError ? err.message : "Unable to archive module.");
    }
  }

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
      Onboarding Modules
    </h1>
    <p style={{ fontSize: 13, color: C.slate, margin: "0 0 24px" }}>
      Create and manage onboarding modules. Phase links shown below are read-only — assign a module to a phase from Requirements & Submissions once that's available.
    </p>

    {/* create module form */}
    <form onSubmit={handleCreate} style={{
      background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.card, padding: "20px 22px", marginBottom: 24
    }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 14 }}>
        Create New Module
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 2fr 140px 90px auto", gap: 12, alignItems: "end" }}>
        <Input id="moduleTitle" label="Title" placeholder="e.g. Company Orientation" value={title} onChange={setTitle} focused={focused} setFocused={setFocused} loading={submitting} />
        <Input id="moduleDesc" label="Description" placeholder="What this module covers" value={description} onChange={setDescription} focused={focused} setFocused={setFocused} loading={submitting} />

        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Type
          </label>
          <select value={type} onChange={e => setType(e.target.value)} style={{
            width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 12,
            border: `1px solid ${C.seaFog}`, fontSize: 13, fontFamily: "Figtree, sans-serif",
            color: C.midnight, background: C.canvas
          }}>
            {MODULE_TYPES.map(t => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
          </select>
        </div>

        <Input id="moduleOrder" label="Order" placeholder="0" value={order} onChange={setOrder} focused={focused} setFocused={setFocused} loading={submitting} />

        <button type="submit" disabled={submitting} style={{
          padding: "12px 20px", borderRadius: 14, border: "none",
          background: submitting ? "#7fb3de" : C.signal, color: C.canvas,
          fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 600,
          cursor: submitting ? "default" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6, whiteSpace: "nowrap"
        }}>
          {submitting ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={14} />}
          Add Module
        </button>
      </div>
      {formError && <div style={{ marginTop: 12, fontSize: 12, color: C.red, fontWeight: 500 }}>{formError}</div>}
    </form>

    {/* module list */}
    {loading ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>Loading modules…</div>
    : error ? <div style={{
        background: C.redTint, border: "1px solid rgba(212,24,61,0.22)", borderRadius: 18,
        padding: "20px 24px", color: C.red, fontSize: 13, fontWeight: 500
      }}>{error}</div>
    : modules.length === 0 ? <div style={{
        background: C.canvas, border: `1px dashed ${C.seaFog}`, borderRadius: 20,
        padding: "40px 24px", textAlign: "center"
      }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No modules yet</div>
        <div style={{ fontSize: 12, color: C.slate }}>Create the first onboarding module using the form above.</div>
      </div>
    : <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {modules.map(mod => (
          <div key={mod.id} style={{
            background: C.canvas, borderRadius: 16, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.card, padding: "14px 20px",
            display: "flex", alignItems: "center", gap: 14
          }}>
            <div style={{
              width: 30, height: 30, borderRadius: 9, background: C.ice, color: C.signal,
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0
            }}>
              {mod.order ?? "—"}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{mod.title}</div>
              {mod.description && <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>{mod.description}</div>}
              {mod.requirements?.length > 0 && <div style={{
                fontSize: 11, color: C.slate, marginTop: 4, display: "flex", alignItems: "center", gap: 4
              }}>
                <Link2 size={11} />
                Linked to: {mod.requirements.map(r => r.phase?.name).filter(Boolean).join(", ")}
              </div>}
            </div>
            <span style={{
              fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
              padding: "4px 10px", borderRadius: 20, background: C.ice, color: C.signal, flexShrink: 0
            }}>
              {mod.type?.replace("_", " ")}
            </span>
            {mod.type === "QUIZ" && (
              <button 
                onClick={() => handleOpenQuizBuilder(mod)}
                style={{
                  padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.signal}`,
                  background: "none", color: C.signal, fontFamily: "Figtree, sans-serif",
                  fontSize: 11, fontWeight: 700, cursor: "pointer", marginRight: 8
                }}
              >
                Setup Quiz
              </button>
            )}
            <button onClick={() => handleArchive(mod.id)} style={{
              border: "none", background: "none", cursor: "pointer", color: C.slate, display: "flex", padding: 4
            }} title="Archive module">
              <Archive size={15} />
            </button>
          </div>
        ))}
      </div>}

      {/* Quiz Builder Modal */}
      {quizModalOpen && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
          fontFamily: "Figtree, sans-serif"
        }}>
          <div style={{
            background: C.canvas, borderRadius: 20, boxShadow: shadow.xl,
            width: "100%", maxWidth: 650, maxHeight: "85vh", display: "flex", flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight }}>
                Setup Quiz Questions
              </div>
              <button onClick={() => setQuizModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate }}>
                ✕
              </button>
            </div>

            {/* Questions List */}
            <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              {quizQuestions.length === 0 ? (
                <div style={{ textAlign: "center", padding: 24, color: C.slate, fontSize: 13 }}>
                  No questions built yet. Click "Add Question" to start.
                </div>
              ) : (
                quizQuestions.map((q, qIdx) => (
                  <div key={qIdx} style={{
                    padding: 16, border: `1px solid ${C.seaFog}`, borderRadius: 14,
                    background: C.canvas, position: "relative", display: "flex", flexDirection: "column", gap: 12
                  }}>
                    <button onClick={() => handleRemoveQuestion(qIdx)} style={{
                      position: "absolute", top: 12, right: 12, border: "none", background: "none",
                      color: C.red, cursor: "pointer", fontSize: 11, fontWeight: 700
                    }}>
                      Remove
                    </button>

                    <div style={{ fontSize: 12, fontWeight: 700, color: C.signal }}>
                      Question #{qIdx + 1}
                    </div>

                    <div>
                      <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Question Text</label>
                      <input
                        type="text"
                        value={q.question}
                        onChange={(e) => handleQuestionChange(qIdx, "question", e.target.value)}
                        placeholder="e.g. What does DTI stand for?"
                        style={{
                          width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10,
                          border: `1px solid ${C.seaFog}`, fontSize: 13, color: C.midnight,
                          background: C.canvas, outline: "none", boxSizing: "border-box"
                        }}
                      />
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Question Type</label>
                        <select
                          value={q.type || "multiple-choice"}
                          onChange={(e) => handleQuestionChange(qIdx, "type", e.target.value)}
                          style={{
                            width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10,
                            border: `1px solid ${C.seaFog}`, fontSize: 13, color: C.midnight,
                            background: C.canvas, outline: "none"
                          }}
                        >
                          <option value="multiple-choice">Multiple Choice</option>
                          <option value="short-text">Short Text Answer</option>
                        </select>
                      </div>
                    </div>

                    {(q.type === "multiple-choice" || !q.type) ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Options & Correct Answer Key</label>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          {q.options.map((opt, oIdx) => (
                            <div key={oIdx} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <input
                                type="radio"
                                name={`correct-${qIdx}`}
                                checked={q.answerIndex === oIdx}
                                onChange={() => handleQuestionChange(qIdx, "answerIndex", oIdx)}
                                title="Mark as correct answer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => handleOptionChange(qIdx, oIdx, e.target.value)}
                                style={{
                                  flex: 1, padding: "8px 10px", borderRadius: 8,
                                  border: `1px solid ${C.seaFog}`, fontSize: 12, color: C.midnight,
                                  background: C.canvas, outline: "none"
                                }}
                              />
                              {q.options.length > 2 && (
                                <button onClick={() => handleRemoveOption(qIdx, oIdx)} style={{
                                  border: "none", background: "none", color: C.red, cursor: "pointer", fontSize: 14
                                }}>
                                  ✕
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <button type="button" onClick={() => handleAddOption(qIdx)} style={{
                          alignSelf: "flex-start", background: "none", border: `1px dashed ${C.signal}`,
                          color: C.signal, padding: "5px 10px", borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer"
                        }}>
                          + Add Choice Option
                        </button>
                      </div>
                    ) : (
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Correct Answer Key Text</label>
                        <input
                          type="text"
                          value={q.correctAnswerText || ""}
                          onChange={(e) => handleQuestionChange(qIdx, "correctAnswerText", e.target.value)}
                          placeholder="e.g. Department of Trade and Industry"
                          style={{
                            width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10,
                            border: `1px solid ${C.seaFog}`, fontSize: 13, color: C.midnight,
                            background: C.canvas, outline: "none", boxSizing: "border-box"
                          }}
                        />
                        <span style={{ fontSize: 11, color: C.slate, marginTop: 4, display: "block" }}>
                          Employee's input will be automatically compared case-insensitively.
                        </span>
                      </div>
                    )}
                  </div>
                ))
              )}

              <button onClick={handleAddQuestion} style={{
                background: "none", border: `1px dashed ${C.signal}`, color: C.signal,
                padding: "12px", borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: "pointer",
                textAlign: "center"
              }}>
                + Add Question Card
              </button>
            </div>

            {/* Footer */}
            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}`, display: "flex", gap: 12 }}>
              <button onClick={() => setQuizModalOpen(false)} style={{
                flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.seaFog}`,
                background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                Cancel
              </button>
              <button onClick={handleSaveQuiz} disabled={savingQuiz} style={{
                flex: 1, padding: 10, borderRadius: 10, border: "none",
                background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                {savingQuiz ? "Saving..." : "Save Quiz Details"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>;
}