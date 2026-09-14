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

export default function PhasesPage({ token }) {
  const [phases, setPhases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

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
    if (!window.confirm("Archive this phase? It will be hidden from the active checklist but can be restored or permanently deleted later.")) return;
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
      alert(err instanceof ApiError ? err.message : "Failed to restore phase.");
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDeletePhasePermanent(phaseId) {
    if (!window.confirm("Are you sure you want to permanently delete this phase? This will remove all associated criteria, unlink any records, and CANNOT be undone.")) return;
    setDeletingId(phaseId);
    try {
      await api.admin.deletePhasePermanent(token, phaseId);
      await loadArchivedItems();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Failed to permanently delete phase.");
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
      alert(err instanceof ApiError ? err.message : "Failed to restore module.");
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDeleteModulePermanent(moduleId) {
    if (!window.confirm("Are you sure you want to permanently delete this module? All employee progress and attached requirement links will be permanently deleted. This CANNOT be undone.")) return;
    setDeletingId(moduleId);
    try {
      await api.admin.deleteModulePermanent(token, moduleId);
      await loadArchivedItems();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "Failed to permanently delete module.");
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
              background: submitting ? "#7fb3de" : C.signal,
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
            />
          ))}
        </div>
      )}

      {/* Edit Phase Modal */}
      {editingPhase && (
        <div style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: 16
        }}>
          <div style={{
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
              <button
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
                <button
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
          </div>
        </div>
      )}

      {/* Archived Items Modal (Phases & Modules) */}
      {archivedModalOpen && (
        <div style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: 16
        }}>
          <div style={{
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
              <button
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
              <button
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
              <button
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
                          disabled={restoringId === phase.id || deletingId === phase.id}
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
                          disabled={deletingId === phase.id || restoringId === phase.id}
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
                          disabled={restoringId === mod.id || deletingId === mod.id}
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
                          disabled={deletingId === mod.id || restoringId === mod.id}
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
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseCard({ phase, token, expanded, onToggle, onEdit, onArchive, onCriteriaChanged }) {
  const [criteria, setCriteria] = useState(phase.criteria || []);
  const [loadingCriteria, setLoadingCriteria] = useState(false);

  const [type, setType] = useState("REQUIREMENT_APPROVED");
  const [targetRef, setTargetRef] = useState("");
  const [minCount, setMinCount] = useState("1");
  const [addingCriterion, setAddingCriterion] = useState(false);
  const [criterionError, setCriterionError] = useState(null);
  const [deletingCriterionId, setDeletingCriterionId] = useState(null);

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
    loadCriteria();
    return () => {
      cancelled = true;
    };
  }, [expanded, phase.id, token]);

  async function handleAddCriterion(e) {
    e.preventDefault();
    setCriterionError(null);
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
    if (!window.confirm("Delete this criterion? This cannot be undone.")) return;
    setDeletingCriterionId(criterionId);
    try {
      await api.admin.deletePhaseCriterion(token, criterionId);
      setCriteria(prev => prev.filter(c => c.id !== criterionId));
      onCriteriaChanged?.();
    } catch (err) {
      console.warn("[admin] delete criterion failed:", err);
      alert(err instanceof ApiError ? err.message : "Failed to delete criterion.");
    } finally {
      setDeletingCriterionId(null);
    }
  }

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
        <div style={{ borderTop: `1px solid ${C.seaFog}`, padding: "18px 20px", background: "rgba(245,248,252,0.4)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.slate, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>
            Completion Criteria
          </div>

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
                      {c.targetRef}
                    </span>
                    <span style={{ fontSize: 12, color: C.slate, fontWeight: 600 }}>
                      min: {c.minCount}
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
            <select
              value={type}
              onChange={e => setType(e.target.value)}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              <option value="REQUIREMENT_APPROVED">Requirement Approved</option>
              <option value="MEETING_COMPLETED">Meeting Completed</option>
              <option value="MILESTONE_COMPLETED">Milestone Completed</option>
              <option value="JOURNAL_MIN_COUNT">Min Journal Entries</option>
            </select>
            <input
              value={targetRef}
              onChange={e => setTargetRef(e.target.value)}
              placeholder={
                type === "REQUIREMENT_APPROVED" ? "Requirement ID (e.g. PRE_EMPLOYMENT_DOCS)"
                : type === "MEETING_COMPLETED" ? "Meeting Type (e.g. ORIENTATION, TARGET_SETTING)"
                : type === "MILESTONE_COMPLETED" ? "Milestone Type (e.g. 1ST_WEEK_CHECKIN)"
                : "Reference (optional, e.g. JOURNAL)"
              }
              style={inputStyle}
            />
            <input
              value={minCount}
              onChange={e => setMinCount(e.target.value)}
              placeholder="Min"
              type="number"
              min="1"
              style={inputStyle}
            />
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