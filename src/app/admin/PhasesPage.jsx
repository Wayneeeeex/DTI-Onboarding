import { useState, useEffect } from "react";
import { Plus, Trash2, Archive, ChevronDown, ChevronUp, Loader2, ListChecks } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";

// Admin page: Phases (Dynamic CRUD) + Phase Criteria capability from adminRoutes.js.
// Backend contract (all confirmed live in adminController.js):
//   GET    /api/admin/phases -> { phases: [{ id, name, description, order, criteria: [] }] }
//   POST   /api/admin/phases { name, description, order } -> { phase }
//   PATCH  /api/admin/phases/:id { name, description, order } -> { phase }
//   DELETE /api/admin/phases/:id -> { message, phase }  (soft-delete / archive)
//   GET    /api/admin/phases/:id/criteria -> { criteria: [{ id, phaseId, type, targetRef, minCount }] }
//   POST   /api/admin/phases/:id/criteria { type, targetRef, minCount } -> { criterion }
//   PATCH  /api/admin/criteria/:id { type, targetRef, minCount } -> { criterion }
//   DELETE /api/admin/criteria/:id -> { message }
export default function PhasesPage({ token }) {
  const [phases, setPhases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const [focused, setFocused] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [order, setOrder] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  async function loadPhases() {
    setLoading(true);
    setError(null);
    try {
      const { phases: fetched } = await api.admin.getPhases(token);
      setPhases((fetched || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    } catch (err) {
      console.warn("[admin] phases endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load onboarding phases.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadPhases(); }, [token]);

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
      setName(""); setDescription(""); setOrder("");
      loadPhases();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to create phase. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchivePhase(phaseId) {
    if (!window.confirm("Archive this phase? It will be hidden but not permanently deleted.")) return;
    try {
      await api.admin.archivePhase(token, phaseId);
      loadPhases();
    } catch (err) {
      console.warn("[admin] archive phase failed:", err);
      setError(err instanceof ApiError ? err.message : "Unable to archive phase.");
    }
  }

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
      Phases & Criteria
    </h1>
    <p style={{ fontSize: 13, color: C.slate, margin: "0 0 24px" }}>
      Define the onboarding phases every employee progresses through, and the criteria that mark each phase complete.
    </p>

    {/* create phase form */}
    <form onSubmit={handleCreatePhase} style={{
      background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.card, padding: "20px 22px", marginBottom: 24,
      display: "grid", gridTemplateColumns: "1fr 2fr 100px auto", gap: 12, alignItems: "end"
    }}>
      <Input id="phaseName" label="Phase Name" placeholder="e.g. Week 1 Orientation" value={name} onChange={setName} focused={focused} setFocused={setFocused} loading={submitting} />
      <Input id="phaseDesc" label="Description" placeholder="What happens during this phase" value={description} onChange={setDescription} focused={focused} setFocused={setFocused} loading={submitting} />
      <Input id="phaseOrder" label="Order" placeholder="0" value={order} onChange={setOrder} focused={focused} setFocused={setFocused} loading={submitting} />
      <button type="submit" disabled={submitting} style={{
        padding: "12px 20px", borderRadius: 14, border: "none",
        background: submitting ? "#7fb3de" : C.signal, color: C.canvas,
        fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 600,
        cursor: submitting ? "default" : "pointer",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6, whiteSpace: "nowrap"
      }}>
        {submitting ? <Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> : <Plus size={14} />}
        Add Phase
      </button>
      {formError && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: C.red, fontWeight: 500 }}>{formError}</div>}
    </form>

    {/* phase list */}
    {loading ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>Loading phases…</div>
    : error ? <div style={{
        background: C.redTint, border: "1px solid rgba(212,24,61,0.22)", borderRadius: 18,
        padding: "20px 24px", color: C.red, fontSize: 13, fontWeight: 500
      }}>{error}</div>
    : phases.length === 0 ? <div style={{
        background: C.canvas, border: `1px dashed ${C.seaFog}`, borderRadius: 20,
        padding: "40px 24px", textAlign: "center"
      }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>No phases yet</div>
        <div style={{ fontSize: 12, color: C.slate }}>Create the first onboarding phase using the form above.</div>
      </div>
    : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {phases.map(phase => (
          <PhaseCard
            key={phase.id}
            phase={phase}
            token={token}
            expanded={expandedId === phase.id}
            onToggle={() => setExpandedId(expandedId === phase.id ? null : phase.id)}
            onArchive={() => handleArchivePhase(phase.id)}
            onCriteriaChanged={loadPhases}
          />
        ))}
      </div>}
  </div>;
}

function PhaseCard({ phase, token, expanded, onToggle, onArchive, onCriteriaChanged }) {
  const [criteria, setCriteria] = useState(phase.criteria || []);
  const [loadingCriteria, setLoadingCriteria] = useState(false);

  const [type, setType] = useState("REQUIREMENT_APPROVED");
  const [targetRef, setTargetRef] = useState("");
  const [minCount, setMinCount] = useState("1");
  const [addingCriterion, setAddingCriterion] = useState(false);
  const [criterionError, setCriterionError] = useState(null);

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
    return () => { cancelled = true; };
  }, [expanded, phase.id, token]);

  async function handleAddCriterion(e) {
    e.preventDefault();
    setCriterionError(null);
    const resolvedTargetRef = type === 'JOURNAL_MIN_COUNT' ? (targetRef.trim() || 'JOURNAL') : targetRef.trim();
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
      setTargetRef(""); setMinCount("1");
      onCriteriaChanged?.();
    } catch (err) {
      setCriterionError(err instanceof ApiError ? err.message : "Unable to add criterion.");
    } finally {
      setAddingCriterion(false);
    }
  }

  async function handleDeleteCriterion(criterionId) {
    try {
      await api.admin.deletePhaseCriterion(token, criterionId);
      setCriteria(prev => prev.filter(c => c.id !== criterionId));
      onCriteriaChanged?.();
    } catch (err) {
      console.warn("[admin] delete criterion failed:", err);
    }
  }

  return <div style={{
    background: C.canvas, borderRadius: 18, border: `1px solid ${C.seaFog}`, boxShadow: shadow.card, overflow: "hidden"
  }}>
    <div onClick={onToggle} style={{
      display: "flex", alignItems: "center", gap: 12, padding: "16px 20px", cursor: "pointer"
    }}>
      <div style={{
        width: 30, height: 30, borderRadius: 9, background: C.ice, color: C.signal,
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0
      }}>
        {phase.order ?? "—"}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>{phase.name}</div>
        {phase.description && <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>{phase.description}</div>}
      </div>
      <span style={{ fontSize: 11, color: C.slate, display: "flex", alignItems: "center", gap: 4 }}>
        <ListChecks size={12} /> {(phase.criteria || criteria).length} criteria
      </span>
      <button onClick={e => { e.stopPropagation(); onArchive(); }} style={{
        border: "none", background: "none", cursor: "pointer", color: C.slate, display: "flex", padding: 4
      }} title="Archive phase">
        <Archive size={15} />
      </button>
      {expanded ? <ChevronUp size={16} color={C.slate} /> : <ChevronDown size={16} color={C.slate} />}
    </div>

    {expanded && <div style={{ borderTop: `1px solid ${C.seaFog}`, padding: "16px 20px" }}>
      {loadingCriteria ? <div style={{ fontSize: 12, color: C.slate }}>Loading criteria…</div>
      : <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          {criteria.length === 0 ? <div style={{ fontSize: 12, color: C.slate }}>No criteria set for this phase yet.</div>
          : criteria.map(c => <div key={c.id} style={{
              display: "flex", alignItems: "center", gap: 10, padding: "8px 12px",
              background: C.bg, borderRadius: 12
            }}>
              <span style={{
                fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                padding: "3px 8px", borderRadius: 20, background: C.ice, color: C.signal
              }}>{c.type.replace(/_/g, ' ')}</span>
              <span style={{ flex: 1, fontSize: 12, color: C.midnight }}>{c.targetRef}</span>
              <span style={{ fontSize: 11, color: C.slate }}>min: {c.minCount}</span>
              <button onClick={() => handleDeleteCriterion(c.id)} style={{
                border: "none", background: "none", cursor: "pointer", color: C.red, display: "flex", padding: 2
              }}>
                <Trash2 size={13} />
              </button>
            </div>)}
        </div>}

      <form onSubmit={handleAddCriterion} style={{ display: "grid", gridTemplateColumns: "1.5fr 2fr 80px auto", gap: 8 }}>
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
        <input value={minCount} onChange={e => setMinCount(e.target.value)} placeholder="Min" type="number" min="1" style={inputStyle} />
        <button type="submit" disabled={addingCriterion} style={{
          padding: "8px 14px", borderRadius: 10, border: "none",
          background: C.signal, color: C.canvas, fontSize: 12, fontWeight: 600,
          cursor: addingCriterion ? "default" : "pointer", fontFamily: "Figtree, sans-serif"
        }}>
          {addingCriterion ? "Adding…" : "Add"}
        </button>
        {criterionError && <div style={{ gridColumn: "1 / -1", fontSize: 11, color: C.red }}>{criterionError}</div>}
      </form>
    </div>}
  </div>;
}

const inputStyle = {
  padding: "8px 12px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
  fontSize: 12, fontFamily: "Figtree, sans-serif", color: C.midnight, background: C.canvas, outline: "none"
};