import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import { Plus, Archive, Loader2, Link2, LayoutGrid, RotateCcw, X, Pencil, Trash2, Check, FileText, Upload, Paperclip, ExternalLink } from "lucide-react";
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
// references both. Use the "Link to phase" control on each module card below.
// Unlinking deletes that Requirement row. Linked phases also appear here and
// in Phases & Criteria (as MODULE_COMPLETED criteria when configured).
const MODULE_TYPES = ["VIDEO", "DOCUMENT", "QUIZ", "FILE_UPLOAD", "TEXT_CONTENT", "EXTERNAL_LINK"];

export default function AdminModulesPage({ token }) {
  const { notify, confirmAction } = useFeedback();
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

  // File attachment state for module creation / edit
  const [attachedFile, setAttachedFile] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Lessons state for module lessons / topics with optional per-lesson files and notes
  const [lessons, setLessons] = useState([]);

  const handleAddLessonInput = () => {
    setLessons(prev => [...prev, { title: "", notes: "", file: null }]);
  };

  const handleLessonTitleChange = (idx, val) => {
    setLessons(prev => prev.map((l, i) => i === idx ? (typeof l === "string" ? { title: val, notes: "", file: null } : { ...l, title: val }) : l));
  };

  const handleLessonNotesChange = (idx, val) => {
    setLessons(prev => prev.map((l, i) => i === idx ? (typeof l === "string" ? { title: l, notes: val, file: null } : { ...l, notes: val }) : l));
  };

  const handleRemoveLesson = (idx) => {
    setLessons(prev => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveLessonFile = (idx) => {
    setLessons(prev => prev.map((l, i) => i === idx ? { ...l, file: null } : l));
  };

  const handleLessonFileSelected = async (idx, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      notify("File size exceeds 25MB limit. Please choose a smaller document.", "error");
      e.target.value = "";
      return;
    }

    try {
      let res = null;
      try {
        res = await api.admin.getModuleUploadUrl(token, file.name);
      } catch (err) {
        console.warn("[admin] getModuleUploadUrl request failed for lesson file:", err);
      }

      if (res && res.uploadUrl) {
        const uploadRes = await fetch(res.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file
        });
        if (uploadRes.ok) {
          const fileObj = {
            fileName: file.name,
            fileUrl: res.fileUrl || res.path,
            fileSize: file.size
          };
          setLessons(prev => prev.map((l, i) => i === idx ? (typeof l === "string" ? { title: l, file: fileObj } : { ...l, file: fileObj }) : l));
          return;
        }
      }

      // Fallback: Read as Data URL
      const reader = new FileReader();
      reader.onload = (evt) => {
        const fileObj = {
          fileName: file.name,
          fileUrl: evt.target.result,
          fileSize: file.size
        };
        setLessons(prev => prev.map((l, i) => i === idx ? (typeof l === "string" ? { title: l, file: fileObj } : { ...l, file: fileObj }) : l));
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.warn("Lesson file upload error:", err);
    } finally {
      e.target.value = "";
    }
  };

  // Editing state
  const [editingModuleId, setEditingModuleId] = useState(null);

  // Archived Modules state
  const [archivedModalOpen, setArchivedModalOpen] = useState(false);
  const [archivedModules, setArchivedModules] = useState([]);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Phase linking state: Requirement bridge (moduleId + phaseId)
  const [phases, setPhases] = useState([]);
  const [linkPhaseByModule, setLinkPhaseByModule] = useState({});
  const [linkingId, setLinkingId] = useState(null);
  const [unlinkingReqId, setUnlinkingReqId] = useState(null);

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      notify("File size exceeds 25MB limit. Please choose a smaller document or media file.", "error");
      e.target.value = "";
      return;
    }

    setUploadingFile(true);
    try {
      let res = null;
      try {
        res = await api.admin.getModuleUploadUrl(token, file.name);
      } catch (err) {
        console.warn("[admin] getModuleUploadUrl request failed, using local file reader fallback:", err);
      }

      if (res && res.uploadUrl) {
        const uploadRes = await fetch(res.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file
        });
        if (uploadRes.ok) {
          setAttachedFile({
            fileName: file.name,
            fileUrl: res.fileUrl || res.path,
            fileSize: file.size
          });
          setUploadingFile(false);
          e.target.value = "";
          return;
        }
      }

      // Fallback: Read as Data URL so the file is stored attached to the module even without active Supabase storage
      const reader = new FileReader();
      reader.onload = (event) => {
        setAttachedFile({
          fileName: file.name,
          fileUrl: event.target.result,
          fileSize: file.size
        });
        setUploadingFile(false);
      };
      reader.onerror = () => {
        notify("Failed to read selected file.", "error");
        setUploadingFile(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.warn("[admin] file upload failed, applying fallback:", err);
      const reader = new FileReader();
      reader.onload = (event) => {
        setAttachedFile({
          fileName: file.name,
          fileUrl: event.target.result,
          fileSize: file.size
        });
        setUploadingFile(false);
      };
      reader.readAsDataURL(file);
    } finally {
      e.target.value = "";
    }
  };

  const handleStartEdit = (mod) => {
    setEditingModuleId(mod.id);
    setTitle(mod.title || "");
    setDescription(mod.description || "");
    setType(mod.type || "TEXT_CONTENT");
    setOrder(mod.order ?? "");
    const existingFile = mod.content?.attachedFile || (mod.content?.fileName ? { fileName: mod.content.fileName, fileUrl: mod.content.fileUrl, fileSize: mod.content.fileSize } : null);
    setAttachedFile(existingFile);
    const rawLessons = Array.isArray(mod.content?.lessons) ? mod.content.lessons : Array.isArray(mod.content?.tasks) ? mod.content.tasks : Array.isArray(mod.tasks) ? mod.tasks : [];
    const existingLessons = rawLessons.map(l => typeof l === "string" ? { title: l, file: null } : { title: l.title || l.name || "", file: l.file || l.attachedFile || null });
    setLessons(existingLessons);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingModuleId(null);
    setTitle("");
    setDescription("");
    setType("TEXT_CONTENT");
    setOrder("");
    setAttachedFile(null);
    setLessons([]);
    setFormError(null);
  };

  const loadArchivedModules = async () => {
    setLoadingArchived(true);
    try {
      const { modules: fetched } = await api.admin.getModules(token, true);
      setArchivedModules((fetched || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    } catch (err) {
      console.warn("[admin] load archived modules failed:", err);
    } finally {
      setLoadingArchived(false);
    }
  };

  const handleOpenArchivedModal = () => {
    setArchivedModalOpen(true);
    loadArchivedModules();
  };

  const handleUnarchive = async (moduleId) => {
    setRestoringId(moduleId);
    try {
      await api.admin.updateModule(token, moduleId, { isArchived: false });
      await Promise.all([loadModules(), loadArchivedModules()]);
    } catch (err) {
      console.warn("[admin] restore module failed:", err);
      notify(err instanceof ApiError ? err.message : "Unable to restore module.", "error");
    } finally {
      setRestoringId(null);
    }
  };

  const handleDeletePermanent = async (moduleId) => {
    const mod = archivedModules.find(m => m.id === moduleId);
    if (!(await confirmAction({ title: "Delete module permanently?", message: `Delete "${mod?.title || "this module"}" permanently? Employee progress, linked requirements, and submissions for those requirements will be removed. This cannot be undone.`, confirmLabel: "Delete module", danger: true }))) return;
    setDeletingId(moduleId);
    try {
      await api.admin.deleteModulePermanent(token, moduleId);
      await loadArchivedModules();
    } catch (err) {
      console.warn("[admin] delete permanent module failed:", err);
      notify(err instanceof ApiError ? err.message : "Unable to permanently delete module.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  // Quiz Builder state
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizModuleId, setQuizModuleId] = useState("");
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [quizLoadError, setQuizLoadError] = useState(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);

  const handleOpenQuizBuilder = async (mod) => {
    if (loadingQuiz || savingQuiz) return;
    setLoadingQuiz(true);
    setQuizModuleId(mod.id);
    setSavingQuiz(false);
    setQuizLoadError(null);
    // Open immediately so the modal is never blocked by a slow/failed fetch.
    setQuizQuestions([]);
    setQuizModalOpen(true);
    try {
      // The admin endpoint includes grading keys and starts new quizzes blank.
      const res = await api.admin.getQuiz(token, mod.id);
      const questions = res?.quiz?.questions || [];
      setQuizQuestions(questions.map(normalizeQuestion));
    } catch (err) {
      console.error("[admin] failed to load quiz questions:", err);
      setQuizLoadError(err instanceof ApiError ? err.message : "Could not load existing questions. Retry before editing to protect the saved quiz.");
    } finally {
      setLoadingQuiz(false);
    }
  };

  // DEFAULT_QUIZ rows (and anything hand-edited in the DB) can be missing `type`
// or `options`, which the options editor dereferences. Normalise on load so the
// builder and handleSaveQuiz always see a complete shape.
function normalizeQuestion(q) {
  const type = q?.type === "short-text" ? "short-text" : "multiple-choice";
  const options = Array.isArray(q?.options) && q.options.length ? q.options : ["Option 1", "Option 2"];
  const answerIndex = Number.isInteger(q?.answerIndex) && q.answerIndex < options.length
    ? q.answerIndex
    : 0;
  return {
    question: q?.question || "",
    type,
    options: type === "short-text" ? options : options,
    answerIndex,
    correctAnswerText: q?.correctAnswerText || ""
  };
}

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
    if (savingQuiz || loadingQuiz || quizLoadError) return;
    if (quizQuestions.length === 0) {
      notify("Please add at least one question.", "error");
      return;
    }
    for (let i = 0; i < quizQuestions.length; i++) {
      const q = quizQuestions[i];
      if (!q.question.trim()) {
        notify(`Question ${i + 1} cannot be blank.`, "error");
        return;
      }
      if (q.type === 'multiple-choice' || !q.type) {
        const options = Array.isArray(q.options) ? q.options : [];
        if (options.length < 2) {
          notify(`Question ${i + 1} must have at least 2 choices.`, "error");
          return;
        }
        for (let j = 0; j < options.length; j++) {
          if (!String(options[j] ?? "").trim()) {
            notify(`Choice ${j + 1} of Question ${i + 1} cannot be blank.`, "error");
            return;
          }
        }
      } else {
        if (!String(q.correctAnswerText || "").trim()) {
          notify(`Question ${i + 1} must have a correct answer key.`, "error");
          return;
        }
      }
    }

    setSavingQuiz(true);
    try {
      const mod = modules.find(m => m.id === quizModuleId);
      await api.admin.saveQuiz(token, quizModuleId, mod?.title || "Module Quiz", quizQuestions);
      setQuizModalOpen(false);
      notify("Quiz saved successfully!", "success");
    } catch (err) {
      console.error("Failed to save quiz:", err);
      notify(err?.message || "Failed to save quiz questions.", "error");
    } finally {
      setSavingQuiz(false);
    }
  };

  async function loadModules() {
    setLoading(true);
    setError(null);
    try {
      const [{ modules: fetched }, phasesRes] = await Promise.all([
        api.admin.getModules(token),
        api.admin.getPhases(token, false).catch(() => ({ phases: [] }))
      ]);
      setModules((fetched || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      setPhases((phasesRes?.phases || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    } catch (err) {
      console.warn("[admin] modules endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load onboarding modules.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLinkModule(moduleId) {
    const phaseId = linkPhaseByModule[moduleId];
    if (!phaseId) {
      notify("Please select a phase to link this module to.", "error");
      return;
    }
    const mod = modules.find(m => m.id === moduleId);
    setLinkingId(moduleId);
    try {
      await api.admin.createRequirement(token, {
        title: mod?.title || "Module completion",
        type: "MODULE_COMPLETION",
        phaseId,
        moduleId,
        order: 0
      });
      setLinkPhaseByModule(prev => ({ ...prev, [moduleId]: "" }));
      await loadModules();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Unable to link module to phase.", "error");
    } finally {
      setLinkingId(null);
    }
  }

  async function handleUnlinkRequirement(moduleId, requirementId) {
    if (!(await confirmAction({ title: "Unlink this module?", message: "Unlink this module from the phase? Employees will no longer see it under that phase.", confirmLabel: "Unlink", danger: false }))) return;
    setUnlinkingReqId(requirementId);
    try {
      await api.admin.deleteRequirement(token, requirementId);
      await loadModules();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Unable to unlink module.", "error");
    } finally {
      setUnlinkingReqId(null);
    }
  }

  useEffect(() => { loadModules(); }, [token]);

  async function handleSubmitForm(e) {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError("Module title is required.");
      return;
    }
    setSubmitting(true);
    try {
      const cleanLessons = lessons
        .map(l => typeof l === "string" ? { title: l.trim(), notes: "", file: null } : { title: (l.title || "").trim(), notes: (l.notes || "").trim(), file: l.file || null })
        .filter(l => l.title.length > 0 || l.file || l.notes.length > 0);

      const contentPayload = {
        ...(attachedFile ? { attachedFile } : {}),
        ...(cleanLessons.length > 0 ? { lessons: cleanLessons, tasks: cleanLessons } : {})
      };
      if (editingModuleId) {
        await api.admin.updateModule(token, editingModuleId, {
          title: title.trim(),
          description: description.trim() || null,
          type,
          order: order === "" ? 0 : Number(order),
          content: contentPayload
        });
        handleCancelEdit();
      } else {
        await api.admin.createModule(token, {
          title: title.trim(),
          description: description.trim() || null,
          type,
          order: order === "" ? modules.length : Number(order),
          content: contentPayload
        });
        handleCancelEdit();
      }
      loadModules();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : `Unable to ${editingModuleId ? "update" : "create"} module. Please try again.`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(moduleId) {
    const mod = modules.find(m => m.id === moduleId);
    if (!(await confirmAction({ title: "Archive module?", message: `Archive "${mod?.title || "this module"}"? It will be hidden from employees. You can restore it from Archived Modules.`, confirmLabel: "Archive module", danger: false }))) return;
    try {
      await api.admin.archiveModule(token, moduleId);
      loadModules();
      if (archivedModalOpen) {
        loadArchivedModules();
      }
    } catch (err) {
      console.warn("[admin] archive module failed:", err);
      setError(err instanceof ApiError ? err.message : "Unable to archive module.");
    }
  }

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, gap: 16, flexWrap: "wrap" }}>
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
          Onboarding Modules
        </h1>
        <p style={{ fontSize: 13, color: C.slate, margin: 0 }}>
          Create and manage onboarding modules. Link a module to a phase below — linked modules appear in the employee checklist under that phase.
        </p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>

        <button
          onClick={handleOpenArchivedModal}
          style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "10px 16px", borderRadius: 14,
            border: `1px solid ${C.seaFog}`, background: C.canvas,
            color: C.midnight, fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 700,
            cursor: "pointer", boxShadow: shadow.card, flexShrink: 0,
            transition: "all 0.15s ease"
          }}
        >
          <Archive size={16} style={{ color: C.signal }} />
          Archived Modules
        </button>
      </div>
    </div>

    {/* create / edit module form */}
    <form onSubmit={handleSubmitForm} style={{
      background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.card, padding: "20px 22px", marginBottom: 24
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>
          {editingModuleId ? "Edit Module" : "Create New Module"}
        </div>
        {editingModuleId && (
          <button
            type="button"
            onClick={handleCancelEdit}
            style={{
              background: "none", border: `1px solid ${C.seaFog}`, borderRadius: 8,
              padding: "4px 10px", color: C.slate, fontSize: 12, fontWeight: 600, cursor: "pointer"
            }}
          >
            Cancel Edit
          </button>
        )}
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
          background: submitting ? C.ice : C.signal, color: submitting ? C.slate : C.canvas,
          fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 600,
          cursor: submitting ? "default" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 6, whiteSpace: "nowrap"
        }}>
          {submitting ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : editingModuleId ? <Check size={14} /> : <Plus size={14} />}
          {editingModuleId ? "Save Changes" : "Add Module"}
        </button>
      </div>

      {/* Module Lessons / Content Topics Builder */}
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px dashed ${C.seaFog}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.midnight, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Module Lessons / Outline Topics ({lessons.length})
          </div>
          <button
            type="button"
            onClick={handleAddLessonInput}
            style={{
              background: "none", border: `1px dashed ${C.signal}`, color: C.signal,
              padding: "4px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer"
            }}
          >
            + Add Lesson Item
          </button>
        </div>

        {lessons.length === 0 ? (
          <div style={{ fontSize: 12, color: C.slate, fontStyle: "italic" }}>
            No individual lessons added yet. Click "+ Add Lesson Item" to list specific lessons for employees.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {lessons.map((lesson, lIdx) => {
              const lTitle = typeof lesson === "string" ? lesson : (lesson.title || "");
              const lNotes = typeof lesson === "object" ? (lesson.notes || "") : "";
              const lFile = typeof lesson === "object" ? lesson.file : null;
              return (
                <div key={lIdx} style={{
                  padding: "12px 14px", borderRadius: 14, border: `1px solid ${C.seaFog}`, background: C.bg,
                  display: "flex", flexDirection: "column", gap: 8
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.slate, minWidth: 24 }}>
                      #{lIdx + 1}
                    </span>
                    <input
                      type="text"
                      value={lTitle}
                      onChange={(e) => handleLessonTitleChange(lIdx, e.target.value)}
                      placeholder={`e.g. Lesson ${lIdx + 1}: Key Policies & Guidelines`}
                      style={{
                        flex: 1, padding: "8px 12px", borderRadius: 10,
                        border: `1px solid ${C.seaFog}`, fontSize: 13, color: C.midnight,
                        background: C.canvas, outline: "none"
                      }}
                    />
                    <label style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      padding: "6px 10px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                      background: C.canvas, color: C.midnight, fontSize: 11.5, fontWeight: 600,
                      cursor: "pointer", whiteSpace: "nowrap"
                    }}>
                      <Paperclip size={13} style={{ color: C.signal }} />
                      Attach File
                      <input
                        type="file"
                        onChange={(e) => handleLessonFileSelected(lIdx, e)}
                        style={{ display: "none" }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveLesson(lIdx)}
                      style={{ border: "none", background: "none", color: C.red, cursor: "pointer", fontSize: 14, padding: 4 }}
                      title="Remove lesson"
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ marginLeft: 32 }}>
                    <textarea
                      value={lNotes}
                      onChange={(e) => handleLessonNotesChange(lIdx, e.target.value)}
                      placeholder="Lesson description / instructions for the employee (optional)..."
                      rows={2}
                      style={{
                        width: "100%", padding: "6px 10px", borderRadius: 8,
                        border: `1px solid ${C.seaFog}`, fontSize: 12, color: C.midnight,
                        background: C.canvas, outline: "none", fontFamily: "Figtree, sans-serif", resize: "vertical"
                      }}
                    />
                  </div>

                  {lFile && (
                    <div style={{
                      marginLeft: 32, display: "inline-flex", alignItems: "center", gap: 8,
                      padding: "4px 10px", borderRadius: 8, background: C.ice,
                      border: `1px solid ${C.seaFog}`, fontSize: 11.5, color: C.midnight, maxWidth: "fit-content"
                    }}>
                      <FileText size={13} style={{ color: C.signal }} />
                      <span style={{ fontWeight: 600, maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {lFile.fileName}
                      </span>
                      {lFile.fileSize && (
                        <span style={{ fontSize: 10.5, color: C.slate }}>
                          ({Math.round(lFile.fileSize / 1024)} KB)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveLessonFile(lIdx)}
                        style={{ background: "none", border: "none", color: C.red, cursor: "pointer", fontSize: 12 }}
                        title="Remove lesson file"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* File attachment area */}
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px dashed ${C.seaFog}`, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <label style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            padding: "8px 14px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
            background: C.canvas, color: C.midnight, fontSize: 12, fontWeight: 600,
            cursor: uploadingFile ? "default" : "pointer"
          }}>
            {uploadingFile ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Paperclip size={14} style={{ color: C.signal }} />}
            {uploadingFile ? "Uploading File..." : "Attach Orientation Material / Document"}
            <input
              type="file"
              onChange={handleFileSelected}
              disabled={uploadingFile}
              style={{ display: "none" }}
            />
          </label>
          <span style={{ fontSize: 12, color: C.slate }}>
            Attach orientation guide (PDF, slides, handbook, video) for new hires.
          </span>
        </div>

        {attachedFile && (
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "6px 12px", borderRadius: 10, background: C.ice,
            border: `1px solid ${C.seaFog}`, fontSize: 12, color: C.midnight
          }}>
            <FileText size={14} style={{ color: C.signal }} />
            <span style={{ fontWeight: 600, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {attachedFile.fileName}
            </span>
            {attachedFile.fileSize && (
              <span style={{ fontSize: 11, color: C.slate }}>
                ({Math.round(attachedFile.fileSize / 1024)} KB)
              </span>
            )}
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              style={{ background: "none", border: "none", color: C.red, cursor: "pointer", fontSize: 12, padding: "0 2px" }}
              title="Remove file attachment"
            >
              ✕
            </button>
          </div>
        )}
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
              {mod.description && <div style={{ fontSize: 12, color: C.slate, marginTop: 2, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{mod.description}</div>}
              {(mod.content?.attachedFile || mod.content?.fileName) && (
                <div style={{
                  fontSize: 11, color: C.signal, marginTop: 4, display: "flex", alignItems: "center", gap: 4, fontWeight: 600
                }}>
                  <Paperclip size={11} />
                  Attached Material: {mod.content?.attachedFile?.fileName || mod.content?.fileName}
                  {(mod.content?.attachedFile?.fileUrl || mod.content?.fileUrl) && (
                    <a
                      href={mod.content?.attachedFile?.fileUrl || mod.content?.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: C.teal, marginLeft: 4, display: "inline-flex", alignItems: "center" }}
                    >
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              )}
              {mod.requirements?.length > 0 ? <div style={{
                fontSize: 11, color: C.slate, marginTop: 6, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap"
              }}>
                <Link2 size={11} />
                <span>Linked to:</span>
                {mod.requirements.map(r => r.phase?.name && (
                  <span key={r.id} style={{
                    display: "inline-flex", alignItems: "center", gap: 4,
                    padding: "2px 8px", borderRadius: 12, background: C.ice,
                    color: C.midnight, fontWeight: 700, fontSize: 10.5
                  }}>
                    {r.phase.name}
                    <button
                      onClick={() => handleUnlinkRequirement(mod.id, r.id)}
                      disabled={unlinkingReqId === r.id}
                      title={`Unlink from ${r.phase.name}`}
                      style={{ border: "none", background: "none", cursor: "pointer", color: C.red, padding: 0, display: "flex", fontSize: 11 }}
                    >
                      {unlinkingReqId === r.id ? <Loader2 size={10} style={{ animation: "spin 0.8s linear infinite" }} /> : "✕"}
                    </button>
                  </span>
                ))}
              </div> : <div style={{ fontSize: 11, color: C.slate, marginTop: 4 }}>Not linked to any phase yet</div>}
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
                <select
                  value={linkPhaseByModule[mod.id] || ""}
                  onChange={e => setLinkPhaseByModule(prev => ({ ...prev, [mod.id]: e.target.value }))}
                  style={{
                    padding: "6px 10px", borderRadius: 8, border: `1px solid ${C.seaFog}`,
                    fontSize: 11.5, fontFamily: "Figtree, sans-serif", color: C.midnight, background: C.canvas, cursor: "pointer"
                  }}
                >
                  <option value="">Link to phase…</option>
                  {phases.filter(p => !(mod.requirements || []).some(r => r.phaseId === p.id)).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <button
                  onClick={() => handleLinkModule(mod.id)}
                  disabled={linkingId === mod.id}
                  style={{
                    padding: "6px 12px", borderRadius: 8, border: "none", background: C.signal, color: C.canvas,
                    fontFamily: "Figtree, sans-serif", fontSize: 11, fontWeight: 700,
                    cursor: linkingId === mod.id ? "default" : "pointer",
                    display: "inline-flex", alignItems: "center", gap: 4
                  }}
                >
                  {linkingId === mod.id ? <Loader2 size={11} style={{ animation: "spin 0.8s linear infinite" }} /> : <Link2 size={11} />}
                  Link
                </button>
              </div>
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
            <button onClick={() => handleStartEdit(mod)} style={{
              border: "none", background: "none", cursor: "pointer", color: C.slate, display: "flex", padding: 4
            }} title="Edit module">
              <Pencil size={15} />
            </button>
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
        <Dialog label="Quiz builder" onClose={() => setQuizModalOpen(false)} busy={savingQuiz || loadingQuiz} backdropStyle={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          // Above ChatWidget (1000) so the builder is never covered by the chat bubble/panel.
display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1400,
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 20, boxShadow: shadow.xl,
            // Wide enough for a full question + answer-options row side by side.
            width: "100%", maxWidth: 1040, maxHeight: "88vh", display: "flex", flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight }}>
                Setup Quiz Questions
                {modules.find(m => m.id === quizModuleId) && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: C.slate, marginLeft: 8 }}>
                    {modules.find(m => m.id === quizModuleId).title}
                  </span>
                )}
              </div>
              <button aria-label="Close quiz builder" disabled={savingQuiz || loadingQuiz} onClick={() => setQuizModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate }}>
                ✕
              </button>
            </div>

            {/* Questions List */}
            <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              {loadingQuiz && <p role="status">Loading saved quiz questions…</p>}
              {quizLoadError && (
                <div role="alert" style={{
                  padding: "10px 14px", borderRadius: 10, background: C.redTint,
                  border: `1px solid C.red`, color: C.red, fontSize: 12, fontWeight: 600
                }}>
                  {quizLoadError}
                  <p>Editing is disabled until the saved questions can be loaded.</p>
                  <button type="button" onClick={() => handleOpenQuizBuilder({ id: quizModuleId })}>Retry loading questions</button>
                </div>
              )}
              {!loadingQuiz && !quizLoadError && quizQuestions.length === 0 ? (
                <div style={{ textAlign: "center", padding: 24, color: C.slate, fontSize: 13 }}>
                  No questions built yet. Click "+ Add Question Card" below to start.
                </div>
              ) : (
                quizQuestions.map((q, qIdx) => (
                  <div key={qIdx} style={{
                    padding: 16, border: `1px solid ${C.seaFog}`, borderRadius: 14,
                    background: C.canvas, position: "relative", display: "flex", flexDirection: "column", gap: 12
                  }}>
                    
                    <button disabled={savingQuiz} onClick={() => handleRemoveQuestion(qIdx)} style={{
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
                      <input disabled={savingQuiz}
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
                        <select disabled={savingQuiz}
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
                              <input disabled={savingQuiz}
                                type="radio"
                                name={`correct-${qIdx}`}
                                checked={q.answerIndex === oIdx}
                                onChange={() => handleQuestionChange(qIdx, "answerIndex", oIdx)}
                                title="Mark as correct answer"
                              />
                              <input disabled={savingQuiz}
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
                                <button disabled={savingQuiz} onClick={() => handleRemoveOption(qIdx, oIdx)} style={{
                                  border: "none", background: "none", color: C.red, cursor: "pointer", fontSize: 14
                                }}>
                                  ✕
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        <button disabled={savingQuiz} type="button" onClick={() => handleAddOption(qIdx)} style={{
                          alignSelf: "flex-start", background: "none", border: `1px dashed ${C.signal}`,
                          color: C.signal, padding: "5px 10px", borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer"
                        }}>
                          + Add Choice Option
                        </button>
                      </div>
                    ) : (
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>Correct Answer Key Text</label>
                        <input disabled={savingQuiz}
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

              <button disabled={savingQuiz || loadingQuiz || Boolean(quizLoadError)} onClick={handleAddQuestion} style={{
                background: "none", border: `1px dashed ${C.signal}`, color: C.signal,
                padding: "12px", borderRadius: 12, fontSize: 13, fontWeight: 700, cursor: "pointer",
                textAlign: "center"
              }}>
                + Add Question Card
              </button>
            </div>

            {/* Footer */}
            <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.seaFog}`, display: "flex", gap: 12 }}>
              <button aria-label="Close quiz builder" disabled={savingQuiz || loadingQuiz} onClick={() => setQuizModalOpen(false)} style={{
                flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.seaFog}`,
                background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                Cancel
              </button>
              <button onClick={handleSaveQuiz} disabled={savingQuiz || loadingQuiz || Boolean(quizLoadError)} style={{
                flex: 1, padding: 10, borderRadius: 10, border: "none",
                background: C.signal, color: C.canvas, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                {savingQuiz ? "Saving..." : "Save Quiz Details"}
              </button>
            </div>
          </Dialog>
      )}

      {/* Archived Modules Modal */}
      {archivedModalOpen && (
        <Dialog label="Archived modules" onClose={() => setArchivedModalOpen(false)} busy={Boolean(restoringId || deletingId)} backdropStyle={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
          fontFamily: "Figtree, sans-serif"
        }} style={{
            background: C.canvas, borderRadius: 20, boxShadow: shadow.xl,
            width: "100%", maxWidth: 650, maxHeight: "85vh", display: "flex", flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 10, background: C.ice, color: C.signal,
                  display: "flex", alignItems: "center", justifyContent: "center"
                }}>
                  <Archive size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight }}>
                    Archived Modules
                  </div>
                  <div style={{ fontSize: 12, color: C.slate }}>
                    Modules that have been soft-deleted and hidden from employees.
                  </div>
                </div>
              </div>
              <button aria-label="Close archived modules" disabled={Boolean(restoringId || deletingId)} onClick={() => setArchivedModalOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}>
                <X size={18} />
              </button>
            </div>

            {/* List */}
            <div style={{ flex: 1, overflowY: "auto", padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
              {loadingArchived ? (
                <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.slate, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <Loader2 size={16} style={{ animation: "spin 0.8s linear infinite" }} /> Loading archives…
                </div>
              ) : archivedModules.length === 0 ? (
                <div style={{
                  border: `1px dashed ${C.seaFog}`, borderRadius: 16,
                  padding: "40px 24px", textAlign: "center", color: C.slate
                }}>
                  <Archive size={28} style={{ margin: "0 auto 8px", color: C.slate, opacity: 0.5 }} />
                  <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No archived modules</div>
                  <div style={{ fontSize: 12 }}>When modules are archived, they will appear here.</div>
                </div>
              ) : (
                archivedModules.map(mod => (
                  <div key={mod.id} style={{
                    background: C.canvas, borderRadius: 14, border: `1px solid ${C.seaFog}`,
                    boxShadow: shadow.card, padding: "14px 18px",
                    display: "flex", alignItems: "center", gap: 14
                  }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: 8, background: C.ice, color: C.slate,
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0
                    }}>
                      {mod.order ?? "—"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{mod.title}</div>
                      {mod.description && <div style={{ fontSize: 12, color: C.slate, marginTop: 2, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{mod.description}</div>}
                    </div>
                    <span style={{
                      fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                      padding: "4px 10px", borderRadius: 20, background: C.ice, color: C.slate, flexShrink: 0
                    }}>
                      {mod.type?.replace("_", " ")}
                    </span>
                    <button
                      onClick={() => handleUnarchive(mod.id)}
                      disabled={(Boolean(restoringId || deletingId)) || (restoringId === mod.id || deletingId === mod.id)}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.teal}`,
                        background: C.tealTint, color: C.teal, fontFamily: "Figtree, sans-serif",
                        fontSize: 11, fontWeight: 700, cursor: (restoringId === mod.id || deletingId === mod.id) ? "default" : "pointer",
                        flexShrink: 0
                      }}
                      title="Restore module"
                    >
                      {restoringId === mod.id ? (
                        <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                      ) : (
                        <RotateCcw size={13} />
                      )}
                      Restore
                    </button>
                    <button
                      onClick={() => handleDeletePermanent(mod.id)}
                      disabled={(Boolean(restoringId || deletingId)) || (deletingId === mod.id || restoringId === mod.id)}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        padding: "6px 12px", borderRadius: 8, border: `1px solid ${C.red}`,
                        background: C.redTint, color: C.red, fontFamily: "Figtree, sans-serif",
                        fontSize: 11, fontWeight: 700, cursor: (deletingId === mod.id || restoringId === mod.id) ? "default" : "pointer",
                        flexShrink: 0
                      }}
                      title="Delete permanently"
                    >
                      {deletingId === mod.id ? (
                        <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: "14px 24px", borderTop: `1px solid ${C.seaFog}`, display: "flex", justifyContent: "flex-end" }}>
              <button aria-label="Close archived modules" disabled={Boolean(restoringId || deletingId)} onClick={() => setArchivedModalOpen(false)} style={{
                padding: "8px 20px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                background: "none", color: C.midnight, fontWeight: 700, fontSize: 13, cursor: "pointer"
              }}>
                Close
              </button>
            </div>
          </Dialog>
      )}
    </div>;
}
