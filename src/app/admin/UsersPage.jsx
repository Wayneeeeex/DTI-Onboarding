import { useState, useEffect } from "react";
import { UserPlus, Loader2, Link2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";
import { initialsOf } from "../../lib/utils";

// Admin page: Users & Roles capability from adminRoutes.js.
// Backend contract (all confirmed live in adminController.js):
//   GET  /api/admin/users -> { users: [{ id, fullName, email, employeeId, role,
//                                          division, supervisor, peerPartner, onboardingRecord }] }
//   POST /api/admin/users { fullName, email, employeeId, password, role, supervisorId, division } -> { user }
//   PATCH /api/admin/users/:id/supervisor { supervisorId } -> { user }
//   POST  /api/admin/users/:id/peer-partner { peerPartnerId } -> { user }
export default function UsersPage({ token }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [focused, setFocused] = useState(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [division, setDivision] = useState("");
  const [role, setRole] = useState("EMPLOYEE");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [formSuccess, setFormSuccess] = useState(null);

  // Inline assignment state — which user row is currently being edited
  const [assigningId, setAssigningId] = useState(null);
  const [assignTarget, setAssignTarget] = useState("");
  const [assignType, setAssignType] = useState("supervisor"); // "supervisor" | "peer-partner"
  const [assigning, setAssigning] = useState(false);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const { users: fetched } = await api.admin.getUsers(token);
      setUsers(fetched || []);
    } catch (err) {
      console.warn("[admin] users endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load the user list. Please try again shortly.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadUsers(); }, [token]);

  const supervisorOptions = users.filter(u => u.role === "SUPERVISOR" || u.role === "ADMIN");

  async function handleCreate(e) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!fullName.trim() || !email.trim() || !employeeId.trim() || !password.trim()) {
      setFormError("Full name, email, employee ID, and password are required.");
      return;
    }
    setSubmitting(true);
    try {
      const { user } = await api.admin.createUser(token, {
        fullName: fullName.trim(),
        email: email.trim(),
        employeeId: employeeId.trim(),
        password,
        role,
        division: division.trim() || null
      });
      setFormSuccess(`${user.fullName} was created successfully.`);
      setFullName(""); setEmail(""); setEmployeeId(""); setDivision(""); setPassword(""); setRole("EMPLOYEE");
      loadUsers(); // refetch so the new row includes supervisor/peerPartner/onboardingRecord relations
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to create user. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function startAssign(userId, type) {
    setAssigningId(userId);
    setAssignType(type);
    setAssignTarget("");
  }

  async function submitAssign(userId) {
    if (!assignTarget) return;
    setAssigning(true);
    try {
      if (assignType === "supervisor") {
        await api.admin.assignSupervisor(token, userId, assignTarget);
      } else {
        await api.admin.assignPeerPartner(token, userId, assignTarget);
      }
      setAssigningId(null);
      loadUsers();
    } catch (err) {
      console.warn("[admin] assignment failed:", err);
      setError(err instanceof ApiError ? err.message : "Assignment failed. Please try again.");
    } finally {
      setAssigning(false);
    }
  }

  return <div style={{ fontFamily: "Figtree, sans-serif" }}>
    <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
      Users & Assignments
    </h1>
    <p style={{ fontSize: 13, color: C.slate, margin: "0 0 24px" }}>
      Create accounts and assign supervisors or peer partners to employees.
    </p>

    <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 20, alignItems: "start" }}>
      {/* create user form */}
      <form onSubmit={handleCreate} style={{
        background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
        boxShadow: shadow.card, padding: "22px 22px 20px"
      }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 16 }}>
          Create New User
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Input id="fullName" label="Full Name" placeholder="Juan Dela Cruz" value={fullName} onChange={setFullName} focused={focused} setFocused={setFocused} loading={submitting} />
          <Input id="email" label="Email" type="email" placeholder="user@dti.gov.ph" value={email} onChange={setEmail} focused={focused} setFocused={setFocused} loading={submitting} />
          <Input id="employeeId" label="Employee ID" placeholder="DTI-2024-0471" value={employeeId} onChange={setEmployeeId} focused={focused} setFocused={setFocused} loading={submitting} />
          <Input id="division" label="Division (optional)" placeholder="e.g. Trade Promotions" value={division} onChange={setDivision} focused={focused} setFocused={setFocused} loading={submitting} />
          <Input id="password" label="Temporary Password" type="password" placeholder="••••••••••••" value={password} onChange={setPassword} focused={focused} setFocused={setFocused} loading={submitting} />

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase" }}>
              Role
            </label>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              {["EMPLOYEE", "SUPERVISOR", "ADMIN"].map(r => (
                <button key={r} type="button" onClick={() => setRole(r)} style={{
                  flex: 1, padding: "8px 0", borderRadius: 12, cursor: "pointer",
                  border: `1px solid ${role === r ? C.signal : C.seaFog}`,
                  background: role === r ? C.ice : C.canvas,
                  color: role === r ? C.midnight : C.slate,
                  fontSize: 11, fontWeight: 600, fontFamily: "Figtree, sans-serif"
                }}>
                  {r.charAt(0) + r.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {formError && <div style={{ marginTop: 14, fontSize: 12, color: C.red, fontWeight: 500 }}>{formError}</div>}
        {formSuccess && <div style={{ marginTop: 14, fontSize: 12, color: C.teal, fontWeight: 500 }}>{formSuccess}</div>}

        <button type="submit" disabled={submitting} style={{
          width: "100%", marginTop: 16, padding: "12px 20px", borderRadius: 20, border: "none",
          background: submitting ? "#7fb3de" : C.signal, color: C.canvas,
          fontFamily: "Figtree, sans-serif", fontSize: 14, fontWeight: 600,
          cursor: submitting ? "default" : "pointer",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8
        }}>
          {submitting ? <><Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> Creating…</> : <><UserPlus size={15} /> Create User</>}
        </button>
      </form>

      {/* user list */}
      <div style={{
        background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
        boxShadow: shadow.card, overflow: "hidden"
      }}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.seaFog}`, fontSize: 14, fontWeight: 700, color: C.midnight }}>
          All Users
        </div>
        {loading ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>Loading users…</div>
        : error ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.red }}>{error}</div>
        : users.length === 0 ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>No users yet. Create the first one using the form.</div>
        : <div>
            {users.map((u, i) => <div key={u.id} style={{
              padding: "14px 20px",
              borderBottom: i < users.length - 1 ? `1px solid ${C.seaFog}` : "none"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{
                  width: 34, height: 34, borderRadius: "50%", background: C.midnight,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11, fontWeight: 800, color: C.canvas, flexShrink: 0
                }}>
                  {initialsOf(u.fullName)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>{u.fullName}</div>
                  <div style={{ fontSize: 11, color: C.slate }}>
                    {u.email}{u.division ? ` · ${u.division}` : ""}
                  </div>
                  {u.role === "EMPLOYEE" && <div style={{ fontSize: 10, color: C.slate, marginTop: 2 }}>
                    Supervisor: {u.supervisor?.fullName || "unassigned"} · Peer Partner: {u.peerPartner?.fullName || "unassigned"}
                  </div>}
                </div>
                <span style={{
                  fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                  padding: "4px 10px", borderRadius: 20, background: C.ice, color: C.signal, flexShrink: 0
                }}>
                  {u.role}
                </span>
                {u.role === "EMPLOYEE" && assigningId !== u.id && <button onClick={() => startAssign(u.id, "supervisor")} style={{
                  border: "none", background: "none", cursor: "pointer", color: C.slate,
                  display: "flex", alignItems: "center", padding: 4
                }} title="Assign supervisor or peer partner">
                  <Link2 size={14} />
                </button>}
              </div>

              {assigningId === u.id && <div style={{
                marginTop: 10, marginLeft: 46, display: "flex", gap: 8, alignItems: "center"
              }}>
                <div style={{ display: "flex", gap: 6 }}>
                  {["supervisor", "peer-partner"].map(t => (
                    <button key={t} onClick={() => setAssignType(t)} style={{
                      padding: "5px 10px", borderRadius: 10, cursor: "pointer",
                      border: `1px solid ${assignType === t ? C.signal : C.seaFog}`,
                      background: assignType === t ? C.ice : C.canvas,
                      color: assignType === t ? C.midnight : C.slate,
                      fontSize: 10, fontWeight: 600, fontFamily: "Figtree, sans-serif"
                    }}>
                      {t === "supervisor" ? "Supervisor" : "Peer Partner"}
                    </button>
                  ))}
                </div>
                <select value={assignTarget} onChange={e => setAssignTarget(e.target.value)} style={{
                  flex: 1, padding: "6px 10px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                  fontSize: 11, fontFamily: "Figtree, sans-serif", color: C.midnight, background: C.canvas
                }}>
                  <option value="">Select user…</option>
                  {(assignType === "supervisor" ? supervisorOptions : users.filter(x => x.id !== u.id)).map(opt => (
                    <option key={opt.id} value={opt.id}>{opt.fullName}</option>
                  ))}
                </select>
                <button onClick={() => submitAssign(u.id)} disabled={!assignTarget || assigning} style={{
                  padding: "6px 12px", borderRadius: 10, border: "none",
                  background: C.signal, color: C.canvas, fontSize: 11, fontWeight: 600,
                  cursor: assignTarget && !assigning ? "pointer" : "default", fontFamily: "Figtree, sans-serif"
                }}>
                  {assigning ? "Saving…" : "Save"}
                </button>
                <button onClick={() => setAssigningId(null)} style={{
                  padding: "6px 10px", borderRadius: 10, border: "none", background: "none",
                  color: C.slate, fontSize: 11, cursor: "pointer", fontFamily: "Figtree, sans-serif"
                }}>
                  Cancel
                </button>
              </div>}
            </div>)}
          </div>}
      </div>
    </div>
  </div>;
}