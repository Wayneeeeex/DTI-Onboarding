import Dialog from "../../components/ui/Dialog";
import { useFeedback } from "../../lib/feedback";
import { useState, useEffect } from "react";
import { UserPlus, Loader2, Link2, Edit3, Trash2, X, AlertTriangle, Search, KeyRound } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";
import { initialsOf } from "../../lib/utils";
import UserPdfImportDialog from './UserPdfImportDialog';
import { USER_DIVISIONS } from '../../../shared/userImportPolicy';
import { expectedDtiEmail, isValidDtiEmail, isValidEmployeeId, emailFormatMessage } from '../../../shared/userIdentityPolicy';
export { isValidDtiEmail, isValidEmployeeId } from '../../../shared/userIdentityPolicy';

// `<input type="date">` only accepts 'YYYY-MM-DD'. The API hands back
// 'YYYY-MM-DD HH:MM:SS' strings, so trim to the date part.
function toDateInputValue(value) {
  if (!value) return "";
  const raw = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : "";
}

export default function UsersPage({ token }) {
  const { notify } = useFeedback();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [focused, setFocused] = useState(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [division, setDivision] = useState("");
  const [startDate, setStartDate] = useState("");
  const [role, setRole] = useState("EMPLOYEE");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [formSuccess, setFormSuccess] = useState(null);
  const [showPdfImport, setShowPdfImport] = useState(false);

  // Inline assignment state
  const [assigningId, setAssigningId] = useState(null);
  const [assignTarget, setAssignTarget] = useState("");
  const [assignType, setAssignType] = useState("supervisor");
  const [assigning, setAssigning] = useState(false);

  // List search / role filter — pushed to the server with ?page queries
  // (server-side filter + COUNT + LIMIT/OFFSET). 25 per page, opt-in style.
  const PAGE_SIZE = 25;
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  // Off == default view; on == only accounts still on their admin-issued
  // temp password (the destination of the admin dashboard KPI click).
  const [tempPasswordOnly, setTempPasswordOnly] = useState(false);
  const [usersMeta, setUsersMeta] = useState({ page: 1, hasMore: false, total: 0 });
  const [loadingMore, setLoadingMore] = useState(false);

  // Complete lightweight roster (name/role/division only) for the assign
  // dropdowns — needs every eligible person regardless of list pagination.
  const [roster, setRoster] = useState([]);

  // Edit User modal state
  const [editingUser, setEditingUser] = useState(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editEmployeeId, setEditEmployeeId] = useState("");
  const [editDivision, setEditDivision] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editRole, setEditRole] = useState("EMPLOYEE");
  const [editPassword, setEditPassword] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState(null);

  // Delete User confirmation state
  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // Deletion audit (recoverable deleted accounts) — paginated, server enforces
  // the retention purge; meta carries hasMore/total/retentionDays for the card.
  const [deletedAudits, setDeletedAudits] = useState([]);
  const [deletedMeta, setDeletedMeta] = useState({ page: 1, hasMore: false, total: 0, retentionDays: 90 });
  const [loadingAudits, setLoadingAudits] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  async function loadDeletedAudits(nextPage = 1, append = false) {
    setLoadingAudits(true);
    try {
      const res = await api.admin.getDeletedUsers(token, nextPage);
      setDeletedAudits(prev => (append ? [...prev, ...(res.audits || [])] : (res.audits || [])));
      setDeletedMeta({
        page: res.page || nextPage,
        hasMore: !!res.hasMore,
        total: res.total ?? 0,
        retentionDays: res.retentionDays || 90
      });
    } catch {
      if (!append) setDeletedAudits([]);
    } finally {
      setLoadingAudits(false);
    }
  }

  function buildUsersQuery(page) {
    const params = { page, pageSize: PAGE_SIZE };
    if (roleFilter !== "ALL") params.role = roleFilter;
    if (tempPasswordOnly) params.tempPassword = "true";
    const q = search.trim();
    if (q) params.q = q;
    return params;
  }

  async function loadUsersPage(nextPage = 1, append = false) {
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);
    try {
      const res = await api.admin.getUsers(token, buildUsersQuery(nextPage));
      setUsers(prev => (append ? [...prev, ...(res.users || [])] : (res.users || [])));
      setUsersMeta({
        page: res.page || nextPage,
        hasMore: !!res.hasMore,
        total: res.total ?? 0
      });
    } catch (err) {
      console.warn("[admin] users endpoint failed:", err);
      setError(err instanceof ApiError ? err.message : "We couldn't load the user list. Please try again shortly.");
      if (!append) setUsers([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  async function loadRoster() {
    try {
      const res = await api.admin.getUserRoster(token);
      setRoster(res.users || []);
    } catch {
      setRoster([]);
    }
  }

  async function loadUsers() {
    await loadUsersPage(1, false);
    loadRoster();
    loadDeletedAudits(1, false);
  }

  // Search debounces so typing doesn't fire a request per keystroke; role and
  // temp-password chips refetch immediately.
  useEffect(() => {
    const t = setTimeout(() => { loadUsersPage(1, false); }, 350);
    return () => clearTimeout(t);
  }, [search, roleFilter, tempPasswordOnly]);

  useEffect(() => { loadUsers(); }, [token]);

  const supervisorOptions = roster.filter(u => u.role === "SUPERVISOR" || u.role === "ADMIN");

  // The server does the filtering now; `users` holds exactly the current
  // page. Counts/banner text read usersMeta.

  function openDeleteUser(u) {
    setDeletingUser(u);
    setDeleteConfirmText("");
    setDeleteError(null);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!fullName.trim() || !email.trim() || !employeeId.trim()) {
      setFormError("Full name, email, and employee ID are required.");
      return;
    }
    const emailInvalid = !isValidDtiEmail(email, fullName);
    const idInvalid = !isValidEmployeeId(employeeId);
    if (emailInvalid || idInvalid) {
      setFormError([emailInvalid ? emailFormatMessage(fullName) : '', idInvalid ? 'Employee ID must use XI- followed by digits (e.g. XI-0001).' : ''].filter(Boolean).join(' '));
      return;
    }
    setSubmitting(true);
    try {
      const { user } = await api.admin.createUser(token, {
        fullName: fullName.trim(),
        email: email.trim(),
        employeeId: employeeId.trim(),
        password: employeeId.trim(),
        role,
        division: division.trim() || null,
        startDate: startDate || null
      });
      setFormSuccess(`${user.fullName} was created successfully.`);
      setFullName(""); setEmail(""); setEmployeeId(""); setDivision(""); setStartDate(""); setPassword(""); setRole("EMPLOYEE");
      loadUsers();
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
    if (!assignTarget || assigning) return;
    setAssigning(true);
    try {
      if (assignType === "supervisor") {
        await api.admin.assignSupervisor(token, userId, assignTarget);
      } else {
        await api.admin.assignPeerPartner(token, userId, assignTarget);
      }
      setAssigningId(null);
      notify("Assignment saved.", "success");
      loadUsers();
    } catch (err) {
      console.warn("[admin] assignment failed:", err);
      setError(err instanceof ApiError ? err.message : "Assignment failed. Please try again.");
    } finally {
      setAssigning(false);
    }
  }

  function openEditUser(u) {
    setEditingUser(u);
    setEditFullName(u.fullName || "");
    setEditEmail(u.email || "");
    setEditEmployeeId(u.employeeId || "");
    setEditDivision(u.division || "");
    setEditStartDate(toDateInputValue(u.startDate));
    setEditRole(u.role || "EMPLOYEE");
    setEditPassword("");
    setEditError(null);
  }

  async function handleUpdateUser(e) {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    if (!editFullName.trim() || !editEmail.trim() || !editEmployeeId.trim()) {
      setEditError("Full name, email, and employee ID are required.");
      return;
    }
    const identityChanged = editFullName.trim() !== editingUser.fullName || editEmail.trim() !== editingUser.email || editEmployeeId.trim() !== editingUser.employeeId;
    if (identityChanged && (!isValidDtiEmail(editEmail, editFullName) || !isValidEmployeeId(editEmployeeId))) {
      setEditError([!isValidDtiEmail(editEmail, editFullName) ? emailFormatMessage(editFullName) : '',
        !isValidEmployeeId(editEmployeeId) ? 'Employee ID must use XI- followed by digits (e.g. XI-0001).' : ''].filter(Boolean).join(' '));
      return;
    }
    setEditSubmitting(true);
    try {
      await api.admin.updateUser(token, editingUser.id, {
        fullName: editFullName.trim(),
        email: editEmail.trim(),
        employeeId: editEmployeeId.trim(),
        division: editDivision.trim() || null,
        startDate: editStartDate || null,
        role: editRole,
        password: editPassword.trim() || undefined
      });
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Failed to update user.");
    } finally {
      setEditSubmitting(false);
    }
  }

  async function handleDeleteUser() {
    if (!deletingUser || deleteSubmitting || deleteConfirmText.trim() !== deletingUser.employeeId) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      await api.admin.deleteUser(token, deletingUser.id);
      setDeletingUser(null);
      loadUsers();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Failed to delete user.");
    } finally {
      setDeleteSubmitting(false);
    }
  }

  async function handleRestoreUser(audit) {
    setRestoringId(audit.id);
    setError(null);
    try {
      await api.admin.restoreDeletedUser(token, audit.id);
      loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to restore account.");
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
        Users & Assignments
      </h1>
      <p style={{ fontSize: 13, color: C.slate, margin: "0 0 24px" }}>
        Create and manage user accounts, update details, assign supervisors/peer partners, or delete accounts.
      </p>

      {showPdfImport && <UserPdfImportDialog token={token} onClose={() => setShowPdfImport(false)} onCreated={user => {
        setFormSuccess(`${user.fullName} was created successfully from the reviewed PDF.`);
        loadUsers();
      }} />}

      <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 20, alignItems: "start" }}>
        {/* create user form */}
        <form onSubmit={handleCreate} style={{
          background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card, padding: "22px 22px 20px"
        }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 16 }}>
            Create New User
          </div>
          <button type="button" className="ui-button-secondary" disabled={submitting} onClick={() => setShowPdfImport(true)}
            style={{ width: '100%', marginBottom: 16 }}>Import one employee from PDF</button>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Role Selection Moved to Top */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                Role
              </label>
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                {["ADMIN", "SUPERVISOR", "EMPLOYEE"].map(r => (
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

            <Input id="fullName" label="Full Name" placeholder="Juan Dela Cruz" value={fullName} onChange={setFullName} focused={focused} setFocused={setFocused} loading={submitting} />
            <Input id="email" label="Email" type="email" placeholder={expectedDtiEmail(fullName) || 'JermaineEarlLumata@dti.gov.ph'} value={email} onChange={setEmail} focused={focused} setFocused={setFocused} loading={submitting} error={email.trim() && !isValidDtiEmail(email, fullName) ? emailFormatMessage(fullName) : null} />
            <Input id="employeeId" label="Employee ID" placeholder="XI-0001" value={employeeId} onChange={setEmployeeId} focused={focused} setFocused={setFocused} loading={submitting} error={employeeId.trim() && !isValidEmployeeId(employeeId) ? 'Use XI- followed by digits (e.g. XI-0001).' : null} />

            {/* Division Dropdown */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                Division {role === "EMPLOYEE" ? "(required)" : "(optional)"}
              </label>
              <select
                id="division"
                value={division}
                onChange={(e) => setDivision(e.target.value)}
                disabled={submitting}
                onFocus={() => setFocused("division")}
                onBlur={() => setFocused("")}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 12,
                  border: `1px solid ${focused === "division" ? C.signal : C.seaFog}`,
                  background: C.canvas,
                  color: C.midnight,
                  fontSize: 13,
                  fontFamily: "Figtree, sans-serif",
                  outline: "none",
                  cursor: "pointer"
                }}
              >
                <option value="" disabled>Select Division</option>
                {USER_DIVISIONS.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>

            <Input id="startDate" label="Official Start Date" type="date" value={startDate} onChange={setStartDate} focused={focused} setFocused={setFocused} loading={submitting} />

            {/* Temp password auto-set to Employee ID */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                Temporary Password
              </label>
              <div style={{
                padding: "10px 12px", borderRadius: 12,
                border: `1px solid ${C.seaFog}`,
                background: C.ice, color: employeeId.trim() ? C.midnight : C.slate,
                fontSize: 13, fontFamily: "Figtree, sans-serif",
                minHeight: 18
              }}>
                {employeeId.trim() || "— enter Employee ID above —"}
              </div>
              <span style={{ fontSize: 10, color: C.slate, marginTop: 4, display: "block" }}>
                Automatically set to the Employee ID. The user should change it on first login.
              </span>
            </div>
          </div>

          {formError && <div style={{ marginTop: 14, fontSize: 12, color: C.red, fontWeight: 500 }}>{formError}</div>}
          {formSuccess && <div style={{ marginTop: 14, fontSize: 12, color: C.teal, fontWeight: 500 }}>{formSuccess}</div>}

          <button type="submit" disabled={submitting} style={{
            width: "100%", marginTop: 16, padding: "12px 20px", borderRadius: 20, border: "none",
            background: submitting ? C.ice : C.signal, color: submitting ? C.slate : C.canvas,
            fontFamily: "Figtree, sans-serif", fontSize: 14, fontWeight: 600,
            cursor: submitting ? "default" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8
          }}>
            {submitting ? <><Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> Creating…</> : <><UserPlus size={15} /> Create User</>}
          </button>
        </form>

        {/* user list */ }
  <div style={{
    background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
    boxShadow: shadow.card, overflow: "hidden"
  }}>
    <div style={{
      padding: "16px 20px", borderBottom: `1px solid ${C.seaFog}`,
      display: "flex", flexDirection: "column", gap: 12
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight }}>
          All Users ({loading ? "…" : usersMeta.total})
        </div>
        <div style={{ position: "relative", width: 220 }}>
          <Search size={14} color={C.slate} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email, ID…"
            aria-label="Search users"
            style={{
              width: "100%",
              padding: "8px 12px 8px 32px",
              borderRadius: 10,
              border: `1px solid ${C.seaFog}`,
              background: C.bg,
              color: C.midnight,
              fontSize: 12,
              fontFamily: "Figtree, sans-serif",
              outline: "none",
              boxSizing: "border-box"
            }}
          />
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {["ALL", "EMPLOYEE", "SUPERVISOR", "ADMIN", "DEVELOPER"].map(r => (
          <button key={r} onClick={() => setRoleFilter(r)} style={{
            padding: "5px 12px", borderRadius: 20, cursor: "pointer",
            border: `1px solid ${roleFilter === r ? C.signal : C.seaFog}`,
            background: roleFilter === r ? C.ice : C.canvas,
            color: roleFilter === r ? C.midnight : C.slate,
            fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
            fontFamily: "Figtree, sans-serif"
          }}>
            {r === "ALL" ? "All roles" : r}
          </button>
        ))}
        {/* Surge highlight: shows only the accounts the dashboard KPI counts */}
        {(tempPasswordOnly || users.some(u => u.mustChangePassword)) && (
          <button
            onClick={() => setTempPasswordOnly(v => !v)}
            title="Show only accounts still using their temporary password"
            style={{
              padding: "5px 12px", borderRadius: 20, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 5,
              border: `1px solid ${tempPasswordOnly ? C.red : C.seaFog}`,
              background: tempPasswordOnly ? C.redTint : C.canvas,
              color: tempPasswordOnly ? C.red : C.slate,
              fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
              fontFamily: "Figtree, sans-serif"
            }}
          >
            <KeyRound size={11} /> Temp password
          </button>
        )}
      </div>
    </div>
    {loading ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>Loading users…</div>
      : error ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.red }}>{error}</div>
        : users.length === 0 ? <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>
          {usersMeta.total === 0 && !search.trim() ? "No users yet. Create the first one using the form." : "No users match your search or filter."}
        </div>
          : <div>
            {users.map((u, i) => <div key={u.id} style={{
              padding: "14px 20px",
              borderBottom: i < users.length - 1 ? `1px solid ${C.seaFog}` : "none"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{
                  width: 34, height: 34, borderRadius: "50%", background: C.signal,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11, fontWeight: 800, color: C.canvas, flexShrink: 0
                }}>
                  {initialsOf(u.fullName)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
                    {u.fullName}
                    <span style={{ fontSize: 11, fontWeight: 500, color: C.slate }}>({u.employeeId})</span>
                  </div>
                  <div style={{ fontSize: 11, color: C.slate }}>
                    {u.email}{u.division ? ` · ${u.division}` : ""}
                  </div>
                  {u.role === "EMPLOYEE" && <div style={{ fontSize: 10, color: C.slate, marginTop: 2 }}>
                    Supervisor: {u.supervisor?.fullName || "unassigned"} · Peer Partner: {u.peerPartner?.fullName || "unassigned"}
                  </div>}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  {/* Flags accounts the password-reset flow re-arms — matches the
                      dashboard KPI count so admins can spot them at a glance. */}
                  {u.mustChangePassword && (
                    <span
                      title="Still using the admin-issued temporary password; forced to change it on next login."
                      style={{
                        fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                        padding: "4px 10px", borderRadius: 20, background: C.redTint, color: C.red,
                        display: "flex", alignItems: "center", gap: 4
                      }}
                    >
                      <KeyRound size={10} /> Temp password
                    </span>
                  )}
                  <span style={{
                    fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                    padding: "4px 10px", borderRadius: 20, background: C.ice, color: C.signal, flexShrink: 0
                  }}>
                    {u.role}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  {u.role === "EMPLOYEE" && assigningId !== u.id && (
                    <button onClick={() => startAssign(u.id, "supervisor")} style={{
                      border: "none", background: "none", cursor: "pointer", color: C.slate,
                      display: "flex", alignItems: "center", padding: 6, borderRadius: 8,
                      transition: "background 0.2s"
                    }} title="Assign supervisor or peer partner">
                      <Link2 size={14} />
                    </button>
                  )}
                  <button onClick={() => openEditUser(u)} style={{
                    border: "none", background: "none", cursor: "pointer", color: C.slate,
                    display: "flex", alignItems: "center", padding: 6, borderRadius: 8
                  }} title="Edit User">
                    <Edit3 size={14} />
                  </button>
                  <button onClick={() => openDeleteUser(u)} style={{
                    border: "none", background: "none", cursor: "pointer", color: C.red,
                    display: "flex", alignItems: "center", padding: 6, borderRadius: 8
                  }} title="Delete User">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {assigningId === u.id && <div style={{
                marginTop: 10, marginLeft: 46, display: "flex", gap: 8, alignItems: "center"
              }}>
                <div style={{ display: "flex", gap: 6 }}>
                  {["supervisor", "peer-partner"].map(t => (
                    <button key={t} disabled={assigning} onClick={() => { setAssignType(t); setAssignTarget(""); }} style={{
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
                <select aria-label={`Assign ${assignType === "supervisor" ? "supervisor" : "peer partner"} for ${u.fullName}`} disabled={assigning} value={assignTarget} onChange={e => setAssignTarget(e.target.value)} style={{
                  flex: 1, padding: "6px 10px", borderRadius: 10, border: `1px solid ${C.seaFog}`,
                  fontSize: 11, fontFamily: "Figtree, sans-serif", color: C.midnight, background: C.canvas
                }}>
                  <option value="">Select user…</option>
                  {(assignType === "supervisor" ? supervisorOptions : roster.filter(x => x.id !== u.id)).map(opt => (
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
                <button disabled={assigning} onClick={() => setAssigningId(null)} style={{
                  padding: "6px 10px", borderRadius: 10, border: "none", background: "none",
                  color: C.slate, fontSize: 11, cursor: "pointer", fontFamily: "Figtree, sans-serif"
                }}>
                  Cancel
                </button>
              </div>}
            </div>)}
          </div>}
      {usersMeta.hasMore && (
        <button
          onClick={() => loadUsersPage(usersMeta.page + 1, true)}
          disabled={loadingMore}
          style={{
            width: "100%", padding: "11px 20px", border: "none", borderTop: `1px solid ${C.seaFog}`,
            background: C.bg, color: C.signalText, fontSize: 12, fontWeight: 700,
            cursor: loadingMore ? "default" : "pointer", fontFamily: "Figtree, sans-serif",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8
          }}
        >
          {loadingMore
            ? <><Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> Loading…</>
            : <>Show more ({usersMeta.total - users.length} remaining)</>}
        </button>
      )}
  </div>

  {/* DELETED ACCOUNTS (audit trail + restore) */ }
  {deletedAudits.length > 0 && (
    <div style={{
      background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
      boxShadow: shadow.card, overflow: "hidden", marginTop: 20
    }}>
      <div style={{
        padding: "14px 20px", borderBottom: `1px solid ${C.seaFog}`,
        display: "flex", flexDirection: "column", gap: 3
      }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
          <AlertTriangle size={14} color={C.slate} />
          Deleted accounts ({deletedAudits.filter(a => !a.restoredAt).length} restorable
          {deletedMeta.hasMore ? ` · ${deletedMeta.total} total` : ""})
        </div>
        <div style={{ fontSize: 11, color: C.slate, paddingLeft: 22 }}>
          Snapshots are recoverable for {deletedMeta.retentionDays} days, after which they are permanently purged.
        </div>
      </div>
      {deletedAudits.map((a, i) => (
        <div key={a.id} style={{
          padding: "12px 20px",
          borderBottom: i < deletedAudits.length - 1 ? `1px solid ${C.seaFog}` : "none",
          display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap"
        }}>
          <div style={{
            width: 30, height: 30, borderRadius: "50%", background: C.redTint,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 10, fontWeight: 800, color: C.red, flexShrink: 0
          }}>
            {initialsOf(a.deletedUserName || "?")}
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.midnight }}>
              {a.deletedUserName} <span style={{ fontWeight: 500, color: C.slate }}>({a.deletedUserEmployeeId || "—"})</span>
            </div>
            <div style={{ fontSize: 11, color: C.slate }}>
              Deleted {a.deletedAt ? new Date(a.deletedAt).toLocaleString() : "—"}
              {a.deletedByName ? ` by ${a.deletedByName}` : ""}
            </div>
          </div>
          {a.restoredAt ? (
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase",
              padding: "4px 10px", borderRadius: 20, background: C.tealTint, color: C.teal, flexShrink: 0
            }}>
              Restored {a.restoredByName ? `by ${a.restoredByName}` : ""}
            </span>
          ) : (
            <button
              onClick={() => handleRestoreUser(a)}
              disabled={restoringId === a.id}
              style={{
                padding: "6px 14px", borderRadius: 10, border: "none",
                background: C.signal, color: C.canvas, fontSize: 11, fontWeight: 600,
                cursor: restoringId === a.id ? "default" : "pointer", fontFamily: "Figtree, sans-serif",
                display: "flex", alignItems: "center", gap: 6, flexShrink: 0
              }}
            >
              {restoringId === a.id ? <><Loader2 size={12} style={{ animation: "spin 0.8s linear infinite" }} /> Restoring…</> : "Restore"}
            </button>
          )}
        </div>
      ))}
      {deletedMeta.hasMore && (
        <button
          onClick={() => loadDeletedAudits(deletedMeta.page + 1, true)}
          disabled={loadingAudits}
          style={{
            width: "100%", padding: "11px 20px", border: "none",
            borderTop: `1px solid ${C.seaFog}`, background: C.bg,
            color: C.signalText, fontSize: 12, fontWeight: 700,
            cursor: loadingAudits ? "default" : "pointer", fontFamily: "Figtree, sans-serif",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8
          }}
        >
          {loadingAudits
            ? <><Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> Loading…</>
            : <>Show more ({deletedMeta.total - deletedAudits.length} older remaining)</>}
        </button>
      )}
    </div>
  )}
      </div >

    {/* EDIT USER MODAL */ }
  {
    editingUser && (
      <Dialog label="Edit user details" onClose={() => setEditingUser(null)} busy={editSubmitting} backdropStyle={{
        position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
        background: "rgba(11, 54, 88, 0.4)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: 20
      }} style={{
          background: C.canvas, borderRadius: 24, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.xxl, width: "100%", maxWidth: 480, overflowY: "auto"
        }}>
          <div style={{
            padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`,
            display: "flex", alignItems: "center", justifyContent: "space-between"
          }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.midnight }}>
              Edit User Details
            </div>
            <button aria-label="Close edit user details" disabled={editSubmitting} onClick={() => setEditingUser(null)} style={{
              border: "none", background: "none", cursor: "pointer", color: C.slate, padding: 4
            }}>
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleUpdateUser} style={{ padding: 24 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Input id="editFullName" label="Full Name" placeholder="Juan Dela Cruz" value={editFullName} onChange={setEditFullName} focused={focused} setFocused={setFocused} loading={editSubmitting} />
              <Input id="editEmail" label="Email" type="email" placeholder={expectedDtiEmail(editFullName) || 'FullName@dti.gov.ph'} value={editEmail} onChange={setEditEmail} focused={focused} setFocused={setFocused} loading={editSubmitting} />
              <Input id="editEmployeeId" label="Employee ID" placeholder="XI-0001" value={editEmployeeId} onChange={setEditEmployeeId} focused={focused} setFocused={setFocused} loading={editSubmitting} />
              <div>
                <label htmlFor="editDivision" style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                  Division (required for employees)
                </label>
                <select
                  id="editDivision"
                  value={editDivision}
                  onChange={(e) => setEditDivision(e.target.value)}
                  disabled={editSubmitting}
                  onFocus={() => setFocused("editDivision")}
                  onBlur={() => setFocused("")}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: 12,
                    border: `1px solid ${focused === "editDivision" ? C.signal : C.seaFog}`,
                    background: C.canvas,
                    color: C.midnight,
                    fontSize: 13,
                    fontFamily: "Figtree, sans-serif",
                    outline: "none",
                    cursor: "pointer"
                  }}
                >
                  <option value="" disabled>Select Division</option>
                  {USER_DIVISIONS.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </div>
              <Input id="editStartDate" label="Official Start Date" type="date" value={editStartDate} onChange={setEditStartDate} focused={focused} setFocused={setFocused} loading={editSubmitting} />
              <Input id="editPassword" label="New Password (leave blank to keep current)" type="password" placeholder="••••••••••••" value={editPassword} onChange={setEditPassword} focused={focused} setFocused={setFocused} loading={editSubmitting} />

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                  Role
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  {["ADMIN", "SUPERVISOR", "EMPLOYEE"].map(r => (
                    <button disabled={editSubmitting} key={r} type="button" onClick={() => setEditRole(r)} style={{
                      flex: 1, padding: "8px 0", borderRadius: 12, cursor: "pointer",
                      border: `1px solid ${editRole === r ? C.signal : C.seaFog}`,
                      background: editRole === r ? C.ice : C.canvas,
                      color: editRole === r ? C.midnight : C.slate,
                      fontSize: 11, fontWeight: 600, fontFamily: "Figtree, sans-serif"
                    }}>
                      {r.charAt(0) + r.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {editError && <div role="alert" style={{ marginTop: 14, fontSize: 12, color: C.red, fontWeight: 500 }}>{editError}</div>}

            <div style={{ display: "flex", gap: 12, marginTop: 20, justifyContent: "flex-end" }}>
              <button aria-label="Close edit user details" disabled={editSubmitting} type="button" onClick={() => setEditingUser(null)} style={{
                padding: "10px 18px", borderRadius: 14, border: `1px solid ${C.seaFog}`,
                background: C.canvas, color: C.slate, fontSize: 13, fontWeight: 600,
                cursor: "pointer", fontFamily: "Figtree, sans-serif"
              }}>
                Cancel
              </button>
              <button type="submit" disabled={editSubmitting} style={{
                padding: "10px 20px", borderRadius: 14, border: "none",
                background: editSubmitting ? C.ice : C.signal, color: editSubmitting ? C.slate : C.canvas,
                fontSize: 13, fontWeight: 600, cursor: editSubmitting ? "default" : "pointer",
                fontFamily: "Figtree, sans-serif", display: "flex", alignItems: "center", gap: 6
              }}>
                {editSubmitting ? <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> Saving…</> : "Save Changes"}
              </button>
            </div>
          </form>
        </Dialog>
    )
  }

  {/* DELETE USER CONFIRMATION MODAL */ }
  {
    deletingUser && (
      <Dialog label="Delete user account" onClose={() => setDeletingUser(null)} busy={deleteSubmitting} backdropStyle={{
        position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
        background: "rgba(11, 54, 88, 0.4)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: 20
      }} style={{
          background: C.canvas, borderRadius: 24, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.xxl, width: "100%", maxWidth: 420, padding: 24, textAlign: "center"
        }}>
          <div style={{
            width: 48, height: 48, borderRadius: "50%", background: C.redTint || C.redTint,
            color: C.red, display: "flex", alignItems: "center", justifyContent: "center",
            margin: "0 auto 16px"
          }}>
            <AlertTriangle size={24} />
          </div>

          <div style={{ fontSize: 17, fontWeight: 800, color: C.midnight, marginBottom: 8 }}>
            Delete User Account?
          </div>
          <p style={{ fontSize: 13, color: C.slate, margin: "0 0 14px", lineHeight: 1.5 }}>
            You are about to delete <strong>{deletingUser.fullName}</strong> ({deletingUser.employeeId}). This will remove:
          </p>

          {/* explicit scope of everything the delete wipes */}
          <ul style={{
            textAlign: "left", margin: "0 0 16px", paddingLeft: 20,
            fontSize: 12, lineHeight: 1.7, color: C.slate
          }}>
            <li>Their onboarding journey record and phase progress</li>
            <li>All submitted requirements and their file attachments</li>
            <li>Milestones, journal entries, and quiz submissions</li>
            <li>Meetings and coaching sessions they organize or attend</li>
            <li>Training requests and onboarding kit documents</li>
            <li>Calendar events, profile data, and account settings</li>
          </ul>

          <div style={{
            background: C.tealTint, borderRadius: 12,
            padding: "10px 14px", margin: "0 0 16px",
            fontSize: 12, color: C.midnight, lineHeight: 1.5, textAlign: "left"
          }}>
            <strong>Recoverable:</strong> a recovery snapshot is saved to the deletion audit, so the account can be restored from this page afterward. Supervisor and peer-partner links will need to be re-assigned.
          </div>

          {/* type-to-confirm guard */}
          <div style={{ textAlign: "left", marginBottom: 16 }}>
            <label htmlFor="delete-confirm" style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
              Type the Employee ID ({deletingUser.employeeId}) to confirm
            </label>
            <input disabled={deleteSubmitting}
              id="delete-confirm"
              value={deleteConfirmText}
              onChange={e => setDeleteConfirmText(e.target.value)}
              placeholder={deletingUser.employeeId}
              autoComplete="off"
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 12, boxSizing: "border-box",
                border: `1.5px solid ${deleteConfirmText.trim() === deletingUser.employeeId ? C.teal : C.seaFog}`,
                fontSize: 13, fontFamily: "Figtree, sans-serif", fontWeight: 600,
                color: C.midnight, background: C.bg, outline: "none"
              }}
            />
          </div>

          {deleteError && <div role="alert" style={{ marginBottom: 16, fontSize: 12, color: C.red, fontWeight: 500 }}>{deleteError}</div>}

          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
            <button aria-label="Close delete user account" onClick={() => setDeletingUser(null)} disabled={deleteSubmitting} style={{
              flex: 1, padding: "10px 16px", borderRadius: 14, border: `1px solid ${C.seaFog}`,
              background: C.canvas, color: C.slate, fontSize: 13, fontWeight: 600,
              cursor: "pointer", fontFamily: "Figtree, sans-serif"
            }}>
              Cancel
            </button>
            <button onClick={handleDeleteUser} disabled={deleteSubmitting || deleteConfirmText.trim() !== deletingUser.employeeId} style={{
              flex: 1, padding: "10px 16px", borderRadius: 14, border: "none",
              background: deleteConfirmText.trim() === deletingUser.employeeId ? C.red : C.seaFog,
              color: deleteConfirmText.trim() === deletingUser.employeeId ? C.canvas : C.slate,
              fontSize: 13, fontWeight: 600,
              cursor: deleteConfirmText.trim() === deletingUser.employeeId && !deleteSubmitting ? "pointer" : "default",
              fontFamily: "Figtree, sans-serif",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 6
            }}>
              {deleteSubmitting ? <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> Deleting…</> : "Delete User"}
            </button>
          </div>
        </Dialog>
    )
  }
    </div >
  );
}
