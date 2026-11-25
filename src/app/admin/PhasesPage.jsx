import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Archive,
  ChevronDown,
  ChevronUp,
  Loader2,
  ListChecks,
  RotateCcw,
  X,
  Edit3,
  Layers,
  BookOpen,
  AlertTriangle
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";
import Textarea from "../../components/ui/Textarea";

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

// Meeting types are dynamic since migrations/005 (CustomMeetingType table), so
// they are fetched from the API rather than hardcoded here. This list is only a
// placeholder used before the fetch resolves or if it fails.
const FALLBACK_MEETING_TYPES = ["ORIENTATION", "TARGET_SETTING", "COACHING_1MO", "COACHING_3MO", "COACHING_6MO", "COACHING_1YR", "OATH_TAKING"];

export default function PhasesPage({ token }) {
  const { confirmAction, notify } = useFeedback();
  const [phases, setPhases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  // Dynamic meeting types from GET /admin/meeting-types (see CustomMeetingType)
  const [meetingTypes, setMeetingTypes] = useState([]);

  // Add Phase state
  const [focused, setFocused] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [order, setOrder] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Edit Phase state
  const [editingPhase, setEditingPhase] = useState(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editOrder, setEditOrder] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Archived Items Modal state
  const [archivedModalOpen, setArchivedModalOpen] = useState(false);
  const [archivedTab, setArchivedTab] = useState("phases"); // "phases" | "modules"
  const [archivedPhases, setArchivedPhases] = useState([]);
  const [archivedModules, setArchivedModules] = useState([]);
  const [loadingArchived, setLoadingArchived] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  async function loadPhases() {
    setLoading(true);
    setError(null);
    try {
      const { phases: fetched } = await api.admin.getPhases(token, false);
      setPhases((fetched || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    } catch (err) {
      console.warn("[admin] phases endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load onboarding phases.");
    } finally {
      setLoading(false);
    }
  }

  async function loadArchivedItems() {
    setLoadingArchived(true);
    try {
      const [phasesRes, modulesRes] = await Promise.allSettled([
        api.admin.getPhases(token, true),
        api.admin.getModules(token, true)
      ]);
      if (phasesRes.status === "fulfilled" && phasesRes.value?.phases) {
        setArchivedPhases(phasesRes.value.phases);
      } else {
        setArchivedPhases([]);
      }
      if (modulesRes.status === "fulfilled" && modulesRes.value?.modules) {
        setArchivedModules(modulesRes.value.modules);
      } else {
        setArchivedModules([]);
      }
    } catch (err) {
      console.warn("[admin] load archived items failed:", err);
    } finally {
      setLoadingArchived(false);
    }
  }

  useEffect(() => {
    loadPhases();
    loadArchivedItems();
    // Meeting types are admin-managed (CustomMeetingType), so keep in sync
    // rather than hardcoding the list in this component.
    let cancelled = false;
    api.admin.getMeetingTypes(token)
      .then(res => { if (!cancelled) setMeetingTypes(res?.meetingTypes || []); })
      .catch(err => console.warn("[admin] meeting types fetch failed, using built-in list:", err));
    return () => { cancelled = true; };
  }, [token]);

  async function handleCreatePhase(e) {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Phase name is required.");
      return;
    }
    setSubmitting(true);
    try {
      await api.admin.createPhase(token, {
        name: name.trim(),
        description: description.trim() || null,
        order: order === "" ? phases.length : Number(order)
      });
      setName("");
      setDescription("");
      setOrder("");
      loadPhases();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to create phase. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleStartEdit(phase) {
    setEditingPhase(phase);
    setEditName(phase.name || "");
    setEditDescription(phase.description || "");
    setEditOrder(phase.order !== undefined && phase.order !== null ? String(phase.order) : "");
    setEditError(null);
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingPhase) return;
    if (!editName.trim()) {
      setEditError("Phase name is required.");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.admin.updatePhase(token, editingPhase.id, {
        name: editName.trim(),
        description: editDescription.trim() || null,
        order: editOrder === "" ? editingPhase.order : Number(editOrder)
      });
      setEditingPhase(null);
      loadPhases();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Failed to update phase.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleArchivePhase(phaseId) {
    const phase = phases.find(p => p.id === phaseId);
    if (!(await confirmAction({ title: "Archive phase?", message: `Archive "${phase?.name || "this phase"}"? It will be hidden from the active checklist. You can restore it from Archived Items.`, confirmLabel: "Archive phase", danger: false }))) return;
    try {
      await api.admin.archivePhase(token, phaseId);
      loadPhases();
      loadArchivedItems();
    } catch (err) {
      console.warn("[admin] archive phase failed:", err);
      setError(err instanceof ApiError ? err.message : "Unable to archive phase.");
    }
  }

  async function handleRestorePhase(phaseId) {
    setRestoringId(phaseId);
    try {
      await api.admin.restorePhase(token, phaseId);
      await Promise.all([loadPhases(), loadArchivedItems()]);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to restore phase.", "error");
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDeletePhasePermanent(phaseId) {
    const phase = archivedPhases.find(p => p.id === phaseId);
    if (!(await confirmAction({ title: "Delete this phase permanently?", message: `Delete "${phase?.name || "this phase"}" permanently? This removes its requirements, employee submissions, completion criteria, and journal entries, and unlinks onboarding records from this phase. This cannot be undone.`, confirmLabel: "Delete phase", danger: true }))) return;
    setDeletingId(phaseId);
    try {
      await api.admin.deletePhasePermanent(token, phaseId);
      await loadArchivedItems();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to permanently delete phase.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRestoreModule(moduleId) {
    setRestoringId(moduleId);
    try {
      await api.admin.updateModule(token, moduleId, { isArchived: false });
      await loadArchivedItems();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to restore module.", "error");
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDeleteModulePermanent(moduleId) {
    const mod = archivedModules.find(m => m.id === moduleId);
    if (!(await confirmAction({ title: "Delete module permanently?", message: `Delete "${mod?.title || "this module"}" permanently? Employee progress, linked requirements, and submissions for those requirements will be removed. This cannot be undone.`, confirmLabel: "Delete module", danger: true }))) return;
    setDeletingId(moduleId);
    try {
      await api.admin.deleteModulePermanent(token, moduleId);
      await loadArchivedItems();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to permanently delete module.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  const totalArchivedCount = archivedPhases.length + archivedModules.length;

  return (
    <div style={{ fontFamily: "Figtree, sans-serif", maxWidth: 1100, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 24, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
            Phases & Criteria
          </h1>
          <p style={{ fontSize: 13, color: C.slate, margin: 0, maxWidth: 650, lineHeight: 1.5 }}>
            Define the onboarding phases every employee progresses through, and configure the completion criteria that mark each phase complete.
          </p>
        </div>

        {/* Archived Items Button */}
        <button
          onClick={() => {
            setArchivedModalOpen(true);
            loadArchivedItems();
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: 14,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            color: C.midnight,
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: shadow.card,
            transition: "all 0.2s ease"
          }}
        >
          <Archive size={16} color={C.signal} />
          Archived Items
          {totalArchivedCount > 0 && (
            <span style={{
              background: C.signal,
              color: C.canvas,
              fontSize: 11,
              fontWeight: 800,
              padding: "2px 7px",
              borderRadius: 10
            }}>
              {totalArchivedCount}
            </span>
          )}
        </button>
      </div>

      {/* Create Phase Form with Rich Description Support */}
      <form
        onSubmit={handleCreatePhase}
        style={{
          background: C.canvas,
          borderRadius: 20,
          border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card,
          padding: "22px 24px",
          marginBottom: 28,
          display: "flex",
          flexDirection: "column",
          gap: 16
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 800, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
          <Plus size={16} color={C.signal} /> Add New Phase
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 14 }}>
          <Input
            id="phaseName"
            label="Phase Name"
            placeholder="e.g. Week 1 Orientation & Setup"
            value={name}
            onChange={setName}
            focused={focused}
            setFocused={setFocused}
            loading={submitting}
          />
          <Input
            id="phaseOrder"
            label="Order"
            type="number"
            placeholder={String(phases.length)}
            value={order}
            onChange={setOrder}
            focused={focused}
            setFocused={setFocused}
            loading={submitting}
          />
        </div>

        {/* Multi-line long description */}
        <Textarea
          id="phaseDesc"
          label="Detailed Description"
          placeholder="Describe what happens during this phase, expectations, learning goals, and key employee instructions (supports long descriptions)..."
          value={description}
          onChange={setDescription}
          rows={3}
          focused={focused}
          setFocused={setFocused}
          loading={submitting}
        />

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 4 }}>
          {formError ? (
            <div style={{ fontSize: 12, color: C.red, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
              <AlertTriangle size={14} /> {formError}
            </div>
          ) : <div />}

          <button
            type="submit"
            disabled={submitting}
            style={{
              padding: "12px 24px",
              borderRadius: 14,
              border: "none",
              background: submitting ? C.ice : C.signal,
              color: C.canvas,
              fontFamily: "Figtree, sans-serif",
              fontSize: 13,
              fontWeight: 700,
              cursor: submitting ? "default" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
              boxShadow: "0 2px 8px rgba(78,154,217,0.3)"
            }}
          >
            {submitting ? <Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={15} />}
            Add Phase
          </button>
        </div>
      </form>

      {/* Phase List */}
      {loading ? (
        <div style={{ padding: 48, textAlign: "center", fontSize: 13, color: C.slate, display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <Loader2 size={18} style={{ animation: "spin 0.8s linear infinite" }} /> Loading phases…
        </div>
      ) : error ? (
        <div style={{
          background: C.redTint,
          border: "1px solid rgba(212,24,61,0.22)",
          borderRadius: 18,
          padding: "20px 24px",
          color: C.red,
          fontSize: 13,
          fontWeight: 600
        }}>
          {error}
        </div>
      ) : phases.length === 0 ? (
        <div style={{
          background: C.canvas,
          border: `1px dashed ${C.seaFog}`,
          borderRadius: 20,
          padding: "48px 24px",
          textAlign: "center"
        }}>
          <Layers size={32} style={{ margin: "0 auto 10px", color: C.slate, opacity: 0.6 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No active phases yet</div>
          <div style={{ fontSize: 13, color: C.slate }}>Create the first onboarding phase using the form above.</div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {phases.map(phase => (
            <PhaseCard
              key={phase.id}
              phase={phase}
              token={token}
              expanded={expandedId === phase.id}
              onToggle={() => setExpandedId(expandedId === phase.id ? null : phase.id)}
              onEdit={() => handleStartEdit(phase)}
              onArchive={() => handleArchivePhase(phase.id)}
              onCriteriaChanged={loadPhases}
              meetingTypes={meetingTypes}
            />
          ))}
        </div>
      )}

      {/* Edit Phase Modal */}
      {editingPhase && (
        <Dialog label="Edit phase" onClose={() => setEditingPhase(null)} busy={savingEdit} backdropStyle={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: 16
        }} style={{
            background: C.canvas,
            borderRadius: 20,
            boxShadow: shadow.xl,
            width: "100%",
            maxWidth: 600,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column"
          }}>
            <div style={{
              padding: "18px 24px",
              borderBottom: `1px solid ${C.seaFog}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  background: C.ice,
                  color: C.signal,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}>
                  <Edit3 size={16} />
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight }}>
                  Edit Phase
                </div>
              </div>
              <button aria-label="Close edit phase" disabled={savingEdit}
                onClick={() => setEditingPhase(null)}
                style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 12 }}>
                <Input
                  id="editPhaseName"
                  label="Phase Name"
                  value={editName}
                  onChange={setEditName}
                  focused={focused}
                  setFocused={setFocused}
                  loading={savingEdit}
                />
                <Input
                  id="editPhaseOrder"
                  label="Order"
                  type="number"
                  value={editOrder}
                  onChange={setEditOrder}
                  focused={focused}
                  setFocused={setFocused}
                  loading={savingEdit}
                />
              </div>

              <Textarea
                id="editPhaseDesc"
                label="Detailed Description"
                placeholder="Detailed description of what happens during this phase..."
                value={editDescription}
                onChange={setEditDescription}
                rows={5}
                focused={focused}
                setFocused={setFocused}
                loading={savingEdit}
              />

              {editError && (
                <div style={{ fontSize: 12, color: C.red, fontWeight: 600 }}>{editError}</div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
                <button aria-label="Close edit phase" disabled={savingEdit}
                  type="button"
                  onClick={() => setEditingPhase(null)}
                  style={{
                    padding: "10px 18px",
                    borderRadius: 12,
                    border: `1px solid ${C.seaFog}`,
                    background: "none",
                    color: C.slate,
                    fontFamily: "Figtree, sans-serif",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  style={{
                    padding: "10px 20px",
                    borderRadius: 12,
                    border: "none",
                    background: C.signal,
                    color: C.canvas,
                    fontFamily: "Figtree, sans-serif",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: savingEdit ? "default" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6
                  }}
                >
                  {savingEdit ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : null}
                  Save Changes
                </button>
              </div>
            </form>
          </Dialog>
      )}

      {/* Archived Items Modal (Phases & Modules) */}
      {archivedModalOpen && (
        <Dialog label="Archived phases and modules" onClose={() => setArchivedModalOpen(false)} busy={Boolean(restoringId || deletingId)} backdropStyle={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: 16
        }} style={{
            background: C.canvas,
            borderRadius: 20,
            boxShadow: shadow.xl,
            width: "100%",
            maxWidth: 700,
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden"
          }}>
            {/* Header */}
            <div style={{
              padding: "18px 24px",
              borderBottom: `1px solid ${C.seaFog}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: C.ice,
                  color: C.signal,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center"
                }}>
                  <Archive size={18} />
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight }}>
                    Archived Items
                  </div>
                  <div style={{ fontSize: 12, color: C.slate }}>
                    View, restore, or permanently delete archived phases and modules.
                  </div>
                </div>
              </div>
              <button aria-label="Close archived phases and modules" disabled={Boolean(restoringId || deletingId)}
                onClick={() => setArchivedModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: C.slate, padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Tab Bar */}
            <div style={{
              display: "flex",
              borderBottom: `1px solid ${C.seaFog}`,
              background: C.bg,
              padding: "6px 20px 0"
            }}>
              <button disabled={Boolean(restoringId || deletingId)}
                onClick={() => setArchivedTab("phases")}
                style={{
                  padding: "10px 16px",
                  border: "none",
                  borderBottom: `2px solid ${archivedTab === "phases" ? C.signal : "transparent"}`,
                  background: "none",
                  color: archivedTab === "phases" ? C.midnight : C.slate,
                  fontFamily: "Figtree, sans-serif",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8
                }}
              >
                <Layers size={14} /> Archived Phases ({archivedPhases.length})
              </button>
              <button disabled={Boolean(restoringId || deletingId)}
                onClick={() => setArchivedTab("modules")}
                style={{
                  padding: "10px 16px",
                  border: "none",
                  borderBottom: `2px solid ${archivedTab === "modules" ? C.signal : "transparent"}`,
                  background: "none",
                  color: archivedTab === "modules" ? C.midnight : C.slate,
                  fontFamily: "Figtree, sans-serif",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8
                }}
              >
                <BookOpen size={14} /> Archived Modules ({archivedModules.length})
              </button>
            </div>

            {/* List */}
            <div style={{ flex: 1, overflowY: "auto", padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              {loadingArchived ? (
                <div style={{ padding: 36, textAlign: "center", fontSize: 13, color: C.slate, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <Loader2 size={16} style={{ animation: "spin 0.8s linear infinite" }} /> Loading archived items…
                </div>
              ) : archivedTab === "phases" ? (
                archivedPhases.length === 0 ? (
                  <div style={{
                    border: `1px dashed ${C.seaFog}`,
                    borderRadius: 16,
                    padding: "40px 24px",
                    textAlign: "center",
                    color: C.slate
                  }}>
                    <Archive size={28} style={{ margin: "0 auto 8px", color: C.slate, opacity: 0.5 }} />
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No archived phases</div>
                    <div style={{ fontSize: 12 }}>When phases are archived, they will appear here.</div>
                  </div>
                ) : (
                  archivedPhases.map(phase => (
                    <div
                      key={phase.id}
                      style={{
                        background: C.canvas,
                        borderRadius: 14,
                        border: `1px solid ${C.seaFog}`,
                        boxShadow: shadow.card,
                        padding: "14px 18px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 14
                      }}
                    >
                      <div style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: C.ice,
                        color: C.slate,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 800,
                        flexShrink: 0,
                        marginTop: 2
                      }}>
                        {phase.order ?? "—"}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{phase.name}</div>
                        {phase.description && (
                          <div style={{
                            fontSize: 12,
                            color: C.slate,
                            marginTop: 4,
                            lineHeight: 1.5,
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word"
                          }}>
                            {phase.description}
                          </div>
                        )}
                        <div style={{ fontSize: 11, color: C.slate, marginTop: 6, display: "flex", alignItems: "center", gap: 4 }}>
                          <ListChecks size={11} /> {(phase.criteria || []).length} criteria
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, marginTop: 2 }}>
                        <button
                          onClick={() => handleRestorePhase(phase.id)}
                          disabled={(Boolean(restoringId || deletingId)) || (restoringId === phase.id || deletingId === phase.id)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: `1px solid ${C.teal}`,
                            background: C.tealTint,
                            color: C.teal,
                            fontFamily: "Figtree, sans-serif",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: (restoringId === phase.id || deletingId === phase.id) ? "default" : "pointer"
                          }}
                          title="Restore phase to active list"
                        >
                          {restoringId === phase.id ? (
                            <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                          ) : (
                            <RotateCcw size={13} />
                          )}
                          Restore
                        </button>
                        <button
                          onClick={() => handleDeletePhasePermanent(phase.id)}
                          disabled={(Boolean(restoringId || deletingId)) || (deletingId === phase.id || restoringId === phase.id)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: `1px solid ${C.red}`,
                            background: C.redTint,
                            color: C.red,
                            fontFamily: "Figtree, sans-serif",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: (deletingId === phase.id || restoringId === phase.id) ? "default" : "pointer"
                          }}
                          title="Permanently delete phase"
                        >
                          {deletingId === phase.id ? (
                            <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                          ) : (
                            <Trash2 size={13} />
                          )}
                          Delete Permanently
                        </button>
                      </div>
                    </div>
                  ))
                )
              ) : (
                archivedModules.length === 0 ? (
                  <div style={{
                    border: `1px dashed ${C.seaFog}`,
                    borderRadius: 16,
                    padding: "40px 24px",
                    textAlign: "center",
                    color: C.slate
                  }}>
                    <Archive size={28} style={{ margin: "0 auto 8px", color: C.slate, opacity: 0.5 }} />
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No archived modules</div>
                    <div style={{ fontSize: 12 }}>When modules are archived, they will appear here.</div>
                  </div>
                ) : (
                  archivedModules.map(mod => (
                    <div
                      key={mod.id}
                      style={{
                        background: C.canvas,
                        borderRadius: 14,
                        border: `1px solid ${C.seaFog}`,
                        boxShadow: shadow.card,
                        padding: "14px 18px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 14
                      }}
                    >
                      <div style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: C.ice,
                        color: C.slate,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 800,
                        flexShrink: 0,
                        marginTop: 2
                      }}>
                        {mod.order ?? "—"}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{mod.title}</span>
                          <span style={{
                            fontSize: 10,
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            padding: "2px 8px",
                            borderRadius: 12,
                            background: C.ice,
                            color: C.slate
                          }}>
                            {mod.type?.replace("_", " ")}
                          </span>
                        </div>
                        {mod.description && (
                          <div style={{
                            fontSize: 12,
                            color: C.slate,
                            marginTop: 4,
                            lineHeight: 1.5,
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word"
                          }}>
                            {mod.description}
                          </div>
                        )}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, marginTop: 2 }}>
                        <button
                          onClick={() => handleRestoreModule(mod.id)}
                          disabled={(Boolean(restoringId || deletingId)) || (restoringId === mod.id || deletingId === mod.id)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: `1px solid ${C.teal}`,
                            background: C.tealTint,
                            color: C.teal,
                            fontFamily: "Figtree, sans-serif",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: (restoringId === mod.id || deletingId === mod.id) ? "default" : "pointer"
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
                          onClick={() => handleDeleteModulePermanent(mod.id)}
                          disabled={(Boolean(restoringId || deletingId)) || (deletingId === mod.id || restoringId === mod.id)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: `1px solid ${C.red}`,
                            background: C.redTint,
                            color: C.red,
                            fontFamily: "Figtree, sans-serif",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: (deletingId === mod.id || restoringId === mod.id) ? "default" : "pointer"
                          }}
                          title="Delete permanently"
                        >
                          {deletingId === mod.id ? (
                            <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                          ) : (
                            <Trash2 size={13} />
                          )}
                          Delete Permanently
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          </Dialog>
      )}
    </div>
  );
}

function PhaseCard({ phase, token, expanded, onToggle, onEdit, onArchive, onCriteriaChanged, meetingTypes }) {
  const { confirmAction, notify } = useFeedback();
  const [criteria, setCriteria] = useState(phase.criteria || []);
  const [loadingCriteria, setLoadingCriteria] = useState(false);

  const [type, setType] = useState("REQUIREMENT_APPROVED");
  const [targetRef, setTargetRef] = useState("");
  const [minCount, setMinCount] = useState("1");
  const [addingCriterion, setAddingCriterion] = useState(false);
  const [criterionError, setCriterionError] = useState(null);
  const [deletingCriterionId, setDeletingCriterionId] = useState(null);

  // Module picker state (for MODULE_COMPLETED criteria)
  const [allModules, setAllModules] = useState([]);
  const [loadingModules, setLoadingModules] = useState(false);
  const [moduleTypeFilter, setModuleTypeFilter] = useState("ALL");
  const [selectedModuleId, setSelectedModuleId] = useState("");

  // Requirement picker state (for REQUIREMENT_APPROVED criteria + MODULE_COMPLETION links)
  const [allRequirements, setAllRequirements] = useState([]);
  const [loadingRequirements, setLoadingRequirements] = useState(false);

  // New requirement (checklist upload row) state for this phase
  const [reqTitle, setReqTitle] = useState("");
  const [reqType, setReqType] = useState("DOCUMENT_UPLOAD");
  const [reqModuleId, setReqModuleId] = useState("");
  const [addingRequirement, setAddingRequirement] = useState(false);
  const [requirementError, setRequirementError] = useState(null);
  const [deletingRequirementId, setDeletingRequirementId] = useState(null);

  const moduleMap = {};
  allModules.forEach(m => { moduleMap[m.id] = m; });
  const requirementMap = {};
  allRequirements.forEach(r => { requirementMap[r.id] = r; });
  const filteredModules = moduleTypeFilter === "ALL"
    ? allModules
    : allModules.filter(m => m.type === moduleTypeFilter);

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    async function loadCriteria() {
      setLoadingCriteria(true);
      try {
        const { criteria: fetched } = await api.admin.getPhaseCriteria(token, phase.id);
        if (!cancelled) setCriteria(fetched || []);
      } catch (err) {
        console.warn("[admin] criteria fetch failed:", err);
      } finally {
        if (!cancelled) setLoadingCriteria(false);
      }
    }
    async function loadModulesForPicker() {
      setLoadingModules(true);
      try {
        const { modules: fetched } = await api.admin.getModules(token, false);
        if (!cancelled) setAllModules(fetched || []);
      } catch (err) {
        console.warn("[admin] modules fetch for criterion picker failed:", err);
      } finally {
        if (!cancelled) setLoadingModules(false);
      }
    }
    async function loadRequirementsForPicker() {
      setLoadingRequirements(true);
      try {
        const res = await api.admin.getRequirements(token);
        if (!cancelled) setAllRequirements(res?.requirements || []);
      } catch (err) {
        console.warn("[admin] requirements fetch for criterion picker failed:", err);
      } finally {
        if (!cancelled) setLoadingRequirements(false);
      }
    }
    loadCriteria();
    loadModulesForPicker();
    loadRequirementsForPicker();
    return () => {
      cancelled = true;
    };
  }, [expanded, phase.id, token]);

  async function handleAddCriterion(e) {
    e.preventDefault();
    setCriterionError(null);
    if (type === "MODULE_COMPLETED") {
      if (!selectedModuleId) {
        setCriterionError("Please select a module for this criterion.");
        return;
      }
      setAddingCriterion(true);
      try {
        const { criterion } = await api.admin.createPhaseCriterion(token, phase.id, {
          type: "MODULE_COMPLETED",
          targetRef: selectedModuleId,
          minCount: null
        });
        setCriteria(prev => [...prev, criterion]);
        setSelectedModuleId("");
        onCriteriaChanged?.();
      } catch (err) {
        setCriterionError(err instanceof ApiError ? err.message : "Unable to add criterion.");
      } finally {
        setAddingCriterion(false);
      }
      return;
    }
    const resolvedTargetRef = type === "JOURNAL_MIN_COUNT" ? (targetRef.trim() || "JOURNAL") : targetRef.trim();
    if (!type || !resolvedTargetRef) {
      setCriterionError("Please provide a target reference (e.g. requirement ID or meeting type).");
      return;
    }
    setAddingCriterion(true);
    try {
      const { criterion } = await api.admin.createPhaseCriterion(token, phase.id, {
        type: type.trim(),
        targetRef: resolvedTargetRef,
        minCount: Number(minCount) || 1
      });
      setCriteria(prev => [...prev, criterion]);
      setTargetRef("");
      setMinCount("1");
      onCriteriaChanged?.();
    } catch (err) {
      setCriterionError(err instanceof ApiError ? err.message : "Unable to add criterion.");
    } finally {
      setAddingCriterion(false);
    }
  }

  async function handleDeleteCriterion(criterionId) {
    const criterion = criteria.find(c => c.id === criterionId);
    const target = moduleMap[criterion?.targetRef]?.title || requirementMap[criterion?.targetRef]?.title || MEETING_LABELS[criterion?.targetRef] || criterion?.targetRef || "this criterion";
    if (!(await confirmAction({ title: "Delete completion criterion?", message: `Remove "${target}" from "${phase.name}"? Employees will no longer need to meet this criterion to advance. This cannot be undone.`, confirmLabel: "Delete criterion", danger: true }))) return;
    setDeletingCriterionId(criterionId);
    try {
      await api.admin.deletePhaseCriterion(token, criterionId);
      setCriteria(prev => prev.filter(c => c.id !== criterionId));
      onCriteriaChanged?.();
    } catch (err) {
      console.warn("[admin] delete criterion failed:", err);
      notify(err instanceof ApiError ? err.message : "Failed to delete criterion.", "error");
    } finally {
      setDeletingCriterionId(null);
    }
  }

  async function refreshRequirements() {
    try {
      const res = await api.admin.getRequirements(token);
      setAllRequirements(res?.requirements || []);
    } catch (err) {
      console.warn("[admin] requirements refresh failed:", err);
    }
  }

  async function handleAddRequirement(e) {
    e.preventDefault();
    setRequirementError(null);
    if (!reqTitle.trim()) {
      setRequirementError("Requirement title is required (e.g. Pre-employment medical certificate).");
      return;
    }
    if (reqType === "MODULE_COMPLETION" && !reqModuleId) {
      setRequirementError("Select a module to link for MODULE_COMPLETION.");
      return;
    }
    setAddingRequirement(true);
    try {
      const { requirement } = await api.admin.createRequirement(token, {
        title: reqTitle.trim(),
        type: reqType,
        phaseId: phase.id,
        moduleId: reqType === "MODULE_COMPLETION" ? reqModuleId : null,
        order: 0
      });
      setReqTitle("");
      setReqModuleId("");
      if (requirement?.id) {
        setAllRequirements(prev => {
          if (prev.some(r => r.id === requirement.id)) return prev;
          return [...prev, { ...requirement, phase: { id: phase.id, name: phase.name } }];
        });
      } else {
        await refreshRequirements();
      }
      onCriteriaChanged?.();
    } catch (err) {
      setRequirementError(err instanceof ApiError ? err.message : "Unable to create requirement.");
    } finally {
      setAddingRequirement(false);
    }
  }

  async function handleDeleteRequirement(requirementId) {
    const requirement = allRequirements.find(r => r.id === requirementId);
    if (!(await confirmAction({ title: "Delete requirement permanently?", message: `Delete "${requirement?.title || "this requirement"}"? Employee submissions for it will also be removed. This cannot be undone.`, confirmLabel: "Delete requirement", danger: true }))) return;
    setDeletingRequirementId(requirementId);
    try {
      await api.admin.deleteRequirement(token, requirementId);
      setAllRequirements(prev => prev.filter(r => r.id !== requirementId));
      if (targetRef === requirementId) setTargetRef("");
      onCriteriaChanged?.();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to delete requirement.", "error");
    } finally {
      setDeletingRequirementId(null);
    }
  }

  const phaseRequirements = allRequirements.filter(r => r.phaseId === phase.id);

  return (
    <div style={{
      background: C.canvas,
      borderRadius: 18,
      border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.card,
      overflow: "hidden",
      transition: "border-color 0.2s ease"
    }}>
      {/* Header bar */}
      <div
        onClick={onToggle}
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 14,
          padding: "16px 20px",
          cursor: "pointer"
        }}
      >
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          background: C.ice,
          color: C.signal,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          fontWeight: 800,
          flexShrink: 0,
          marginTop: 2
        }}>
          {phase.order ?? "—"}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, letterSpacing: "-0.01em" }}>
            {phase.name}
          </div>
          {phase.description && (
            <div style={{
              fontSize: 13,
              color: C.slate,
              marginTop: 4,
              lineHeight: 1.55,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word"
            }}>
              {phase.description}
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0, marginTop: 4 }}>
          <span style={{ fontSize: 12, color: C.slate, display: "flex", alignItems: "center", gap: 4, fontWeight: 600 }}>
            <ListChecks size={13} /> {(phase.criteria || criteria).length} criteria
          </span>

          <button
            onClick={e => {
              e.stopPropagation();
              onEdit();
            }}
            style={{
              border: "none",
              background: "none",
              cursor: "pointer",
              color: C.slate,
              display: "flex",
              padding: 4,
              borderRadius: 6,
              transition: "color 0.15s ease"
            }}
            title="Edit phase"
          >
            <Edit3 size={15} />
          </button>

          <button
            onClick={e => {
              e.stopPropagation();
              onArchive();
            }}
            style={{
              border: "none",
              background: "none",
              cursor: "pointer",
              color: C.slate,
              display: "flex",
              padding: 4,
              borderRadius: 6,
              transition: "color 0.15s ease"
            }}
            title="Archive phase"
          >
            <Archive size={15} />
          </button>

          <div style={{ display: "flex", alignItems: "center", color: C.slate, padding: 2 }}>
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </div>
      </div>

      {/* Expanded Criteria section */}
      {expanded && (
        <div style={{ borderTop: `1px solid ${C.seaFog}`, padding: "18px 20px", background: C.bg }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.midnight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
            Phase Requirements (employee upload rows)
          </div>
          <div style={{ fontSize: 11.5, color: C.slate, marginBottom: 12, lineHeight: 1.5 }}>
            These are the files employees upload in their checklist. Create one first, then add a <b>Requirement Approved</b> criterion below pointing at it.
          </div>

          {loadingRequirements ? (
            <div style={{ fontSize: 12, color: C.slate, padding: "4px 0 12px" }}>Loading requirements…</div>
          ) : phaseRequirements.length === 0 ? (
            <div style={{ fontSize: 12, color: C.slate, fontStyle: "italic", marginBottom: 12 }}>
              No requirements in this phase yet. Create the first upload row below.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {phaseRequirements.map(r => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: C.canvas, border: `1px solid ${C.seaFog}`, borderRadius: 12 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", padding: "3px 8px", borderRadius: 20, background: C.ice, color: C.signal }}>
                    {r.type.replace(/_/g, " ")}
                  </span>
                  <span style={{ flex: 1, fontSize: 13, color: C.midnight, fontWeight: 500 }}>
                    {r.title}{r.module?.title ? ` — ${r.module.title}` : ""}
                  </span>
                  <button
                    onClick={() => handleDeleteRequirement(r.id)}
                    disabled={deletingRequirementId === r.id}
                    style={{ border: "none", background: "none", cursor: "pointer", color: C.red, display: "flex", padding: 3 }}
                    title="Delete requirement"
                  >
                    {deletingRequirementId === r.id ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Trash2 size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddRequirement} style={{ display: "grid", gridTemplateColumns: "2fr 1.4fr auto", gap: 8, alignItems: "center", marginBottom: 20 }}>
            <input value={reqTitle} onChange={e => setReqTitle(e.target.value)} placeholder="New requirement title (e.g. Medical certificate PDF)" style={inputStyle} />
            <select value={reqType} onChange={e => setReqType(e.target.value)} style={{ ...inputStyle, cursor: "pointer" }}>
              <option value="DOCUMENT_UPLOAD">Document Upload</option>
              <option value="FORM_SUBMISSION">Form Submission</option>
              <option value="MODULE_COMPLETION">Module Completion</option>
              <option value="MEETING_ATTENDANCE">Meeting Attendance</option>
              <option value="EXTERNAL_FORM">External Form</option>
            </select>
            <button type="submit" disabled={addingRequirement} style={{ padding: "8px 16px", borderRadius: 10, border: "none", background: C.teal, color: C.canvas, fontSize: 12, fontWeight: 700, cursor: addingRequirement ? "default" : "pointer", fontFamily: "Figtree, sans-serif", whiteSpace: "nowrap" }}>
              {addingRequirement ? "Adding…" : "Add Requirement"}
            </button>
            {reqType === "MODULE_COMPLETION" && (
              <select value={reqModuleId} onChange={e => setReqModuleId(e.target.value)} style={{ ...inputStyle, cursor: "pointer", gridColumn: "1 / -1" }}>
                <option value="">Select module to link…</option>
                {allModules.map(m => <option key={m.id} value={m.id}>{m.title} ({(m.type || "").replace(/_/g, " ")})</option>)}
              </select>
            )}
            {requirementError && <div style={{ gridColumn: "1 / -1", fontSize: 11, color: C.red, fontWeight: 600 }}>{requirementError}</div>}
          </form>

          <div style={{ fontSize: 12, fontWeight: 700, color: C.midnight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12, paddingTop: 20, borderTop: `1px solid ${C.seaFog}` }}>
            Completion Criteria
          </div>
          <p style={{ fontSize: 12, color: C.slate, lineHeight: 1.5 }}>Employees must meet every criterion below to advance. Each upload requirement holds one file; create separate requirements when several files are needed.</p>

          {loadingCriteria ? (
            <div style={{ fontSize: 12, color: C.slate, padding: "8px 0" }}>Loading criteria…</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
              {criteria.length === 0 ? (
                <div style={{ fontSize: 12, color: C.slate, fontStyle: "italic" }}>
                  No criteria set for this phase yet. Add the first criterion below.
                </div>
              ) : (
                criteria.map(c => (
                  <div
                    key={c.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "9px 14px",
                      background: C.canvas,
                      border: `1px solid ${C.seaFog}`,
                      borderRadius: 12
                    }}
                  >
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      padding: "3px 8px",
                      borderRadius: 20,
                      background: C.ice,
                      color: C.signal
                    }}>
                      {c.type.replace(/_/g, " ")}
                    </span>
                    <span style={{ flex: 1, fontSize: 13, color: C.midnight, fontWeight: 500 }}>
                      {c.type === "MODULE_COMPLETED" ? (moduleMap[c.targetRef]?.title || c.targetRef)
                        : c.type === "REQUIREMENT_APPROVED" ? (requirementMap[c.targetRef]?.title || c.targetRef)
                          : c.type === "MEETING_COMPLETED" ? (MEETING_LABELS[c.targetRef] || (c.targetRef || "").replace(/_/g, " "))
                            : c.type === "JOURNAL_MIN_COUNT" ? `at least ${c.minCount || 0} journal entries`
                              : c.targetRef}
                    </span>
                    {c.type === "MODULE_COMPLETED" && moduleMap[c.targetRef]?.type && (
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        padding: "3px 8px",
                        borderRadius: 20,
                        background: C.bg,
                        color: C.slate,
                        border: `1px solid ${C.seaFog}`
                      }}>
                        {moduleMap[c.targetRef].type.replace(/_/g, " ")}
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: C.slate, fontWeight: 600 }}>
                      {c.type === "MODULE_COMPLETED"
                        ? (moduleMap[c.targetRef]?.type === "QUIZ" ? "take & pass"
                          : moduleMap[c.targetRef]?.type === "VIDEO" ? "watch & complete"
                            : moduleMap[c.targetRef]?.type === "DOCUMENT" ? "read & complete" : "complete")
                        : c.type === "JOURNAL_MIN_COUNT" ? `min: ${c.minCount}`
                          : "min: n/a"}
                    </span>
                    <button
                      onClick={() => handleDeleteCriterion(c.id)}
                      disabled={deletingCriterionId === c.id}
                      style={{
                        border: "none",
                        background: "none",
                        cursor: deletingCriterionId === c.id ? "default" : "pointer",
                        color: C.red,
                        display: "flex",
                        padding: 3,
                        borderRadius: 4,
                        opacity: deletingCriterionId === c.id ? 0.6 : 1
                      }}
                      title="Delete criterion"
                    >
                      {deletingCriterionId === c.id ? (
                        <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} />
                      ) : (
                        <Trash2 size={14} />
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <form
            onSubmit={handleAddCriterion}
            style={{
              display: "grid",
              gridTemplateColumns: "1.5fr 2fr 80px auto",
              gap: 8,
              alignItems: "center"
            }}
          >
            {type === "MODULE_COMPLETED" && (
              <div style={{
                gridColumn: "1 / -1",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 11,
                color: C.slate,
                fontWeight: 600
              }}>
                <span>Filter modules by type:</span>
                <select
                  value={moduleTypeFilter}
                  onChange={e => { setModuleTypeFilter(e.target.value); setSelectedModuleId(""); }}
                  style={{ ...inputStyle, cursor: "pointer", padding: "6px 10px", fontSize: 11 }}
                >
                  <option value="ALL">All types</option>
                  <option value="VIDEO">Video</option>
                  <option value="DOCUMENT">Document</option>
                  <option value="QUIZ">Quiz</option>
                  <option value="FILE_UPLOAD">File upload</option>
                  <option value="TEXT_CONTENT">Text content</option>
                  <option value="EXTERNAL_LINK">External link</option>
                </select>
              </div>
            )}
            <select
              value={type}
              onChange={e => setType(e.target.value)}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              <option value="MODULE_COMPLETED">Module Completed</option>
              <option value="REQUIREMENT_APPROVED">Requirement Approved</option>
              <option value="MEETING_COMPLETED">Meeting Completed</option>
              <option value="MILESTONE_COMPLETED">Milestone Completed</option>
              <option value="JOURNAL_MIN_COUNT">Min Journal Entries</option>
            </select>
            {type === "MODULE_COMPLETED" ? (
              <select
                value={selectedModuleId}
                onChange={e => setSelectedModuleId(e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value="">
                  {loadingModules ? "Loading modules…" : filteredModules.length === 0 ? "No modules of this type" : "Select a module…"}
                </option>
                {filteredModules.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({(m.type || "").replace(/_/g, " ")})
                  </option>
                ))}
              </select>
            ) : type === "REQUIREMENT_APPROVED" ? (
              <>
                <select
                  value={targetRef}
                  onChange={e => setTargetRef(e.target.value)}
                  style={{ ...inputStyle, cursor: "pointer" }}
                >
                  <option value="">
                    {loadingRequirements ? "Loading requirements…" : allRequirements.length === 0 ? "No requirements loaded — see Refresh below" : "Select a requirement…"}
                  </option>
                  {(phaseRequirements.length > 0 ? phaseRequirements : allRequirements).map(r => (
                    <option key={r.id} value={r.id}>
                      {r.title} — {r.phase?.name || "this phase"} ({(r.type || "").replace(/_/g, " ")})
                    </option>
                  ))}
                </select>
                {allRequirements.length === 0 && !loadingRequirements && (
                  <button
                    type="button"
                    onClick={refreshRequirements}
                    style={{ fontSize: 11, color: C.signal, background: "none", border: "none", cursor: "pointer", fontWeight: 700, gridColumn: "1 / -1", textAlign: "left", padding: 0 }}
                  >
                    ↻ Refresh requirements list
                  </button>
                )}
              </>
            ) : type === "MEETING_COMPLETED" ? (
              // Meeting.meetingType is a MySQL ENUM — a free-text value that
              // isn't one of these can never match a completed meeting.
              <select
                value={targetRef}
                onChange={e => setTargetRef(e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value="">Select a meeting type…</option>
                {(meetingTypes?.length ? meetingTypes.map(mt => mt.code) : FALLBACK_MEETING_TYPES).map(mt => (
                  <option key={mt} value={mt}>
                    {MEETING_LABELS[mt] || meetingTypes?.find(x => x.code === mt)?.label || mt.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            ) : type === "MILESTONE_COMPLETED" ? (
              <input
                value={targetRef}
                onChange={e => setTargetRef(e.target.value.toUpperCase().replace(/\s+/g, "_"))}
                placeholder="Milestone Type (e.g. 1ST_WEEK_CHECKIN)"
                style={inputStyle}
              />
            ) : (
              <input
                value={targetRef}
                onChange={e => setTargetRef(e.target.value)}
                placeholder="Reference (optional, e.g. JOURNAL)"
                style={inputStyle}
              />
            )}
            {type === "MODULE_COMPLETED" ? (
              <span style={{ fontSize: 11, color: C.slate, fontWeight: 600, textAlign: "center" }}>
                no minimum
              </span>
            ) : type === "MILESTONE_COMPLETED" || type === "MEETING_COMPLETED" ? (
              // minCount is only evaluated for JOURNAL_MIN_COUNT; showing an
              // editable box implies these honour it.
              <span style={{ fontSize: 11, color: C.slate, fontWeight: 600, textAlign: "center" }}>
                not used
              </span>
            ) : (
              <input
                value={minCount}
                onChange={e => setMinCount(e.target.value)}
                placeholder="Min"
                type="number"
                min="1"
                style={inputStyle}
              />
            )}
            <button
              type="submit"
              disabled={addingCriterion}
              style={{
                padding: "8px 16px",
                borderRadius: 10,
                border: "none",
                background: C.signal,
                color: C.canvas,
                fontSize: 12,
                fontWeight: 700,
                cursor: addingCriterion ? "default" : "pointer",
                fontFamily: "Figtree, sans-serif",
                whiteSpace: "nowrap"
              }}
            >
              {addingCriterion ? "Adding…" : "Add"}
            </button>
            {criterionError && (
              <div style={{ gridColumn: "1 / -1", fontSize: 11, color: C.red, fontWeight: 600 }}>
                {criterionError}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

const inputStyle = {
  padding: "9px 12px",
  borderRadius: 10,
  border: `1px solid ${C.seaFog}`,
  fontSize: 12,
  fontFamily: "Figtree, sans-serif",
  color: C.midnight,
  background: C.canvas,
  outline: "none"
};
