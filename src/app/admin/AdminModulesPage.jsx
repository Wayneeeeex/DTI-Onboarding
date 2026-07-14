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
            <button onClick={() => handleArchive(mod.id)} style={{
              border: "none", background: "none", cursor: "pointer", color: C.slate, display: "flex", padding: 4
            }} title="Archive module">
              <Archive size={15} />
            </button>
          </div>
        ))}
      </div>}
  </div>;
}