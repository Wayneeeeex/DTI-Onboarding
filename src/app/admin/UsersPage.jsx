import { useState, useEffect, useMemo } from "react";
import {
  UserPlus,
  Loader2,
  Link2,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  Check,
  Search,
  Users,
  UserCheck,
  ShieldCheck,
  Sparkles,
  Building,
  UserMinus,
  CheckCircle2,
  ArrowRight
} from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api, ApiError } from "../../lib/api";
import Input from "../../components/ui/Input";
import { initialsOf } from "../../lib/utils";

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
  const [createSupervisorId, setCreateSupervisorId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [formSuccess, setFormSuccess] = useState(null);

  // Assignment Modal State (for existing employees)
  const [assignmentModalUser, setAssignmentModalUser] = useState(null);
  const [assignType, setAssignType] = useState("supervisor"); // "supervisor" | "peer-partner"
  const [selectedAssignTarget, setSelectedAssignTarget] = useState("");
  const [assignSearch, setAssignSearch] = useState("");
  const [sameDivisionOnly, setSameDivisionOnly] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState(null);

  // Edit User modal state
  const [editingUser, setEditingUser] = useState(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editEmployeeId, setEditEmployeeId] = useState("");
  const [editDivision, setEditDivision] = useState("");
  const [editRole, setEditRole] = useState("EMPLOYEE");
  const [editPassword, setEditPassword] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState(null);

  // Delete User confirmation state
  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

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

  useEffect(() => {
    loadUsers();
  }, [token]);

  // Compute rich supervisor workload & supervisees mapping
  const supervisorWorkloadMap = useMemo(() => {
    const map = {};
    users.forEach(u => {
      if (u.role === "SUPERVISOR" || u.role === "ADMIN") {
        map[u.id] = {
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          employeeId: u.employeeId,
          division: u.division || "",
          role: u.role,
          supervisees: [],
          count: 0
        };
      }
    });

    users.forEach(u => {
      if (u.role === "EMPLOYEE" && u.supervisor?.id && map[u.supervisor.id]) {
        map[u.supervisor.id].supervisees.push({
          id: u.id,
          fullName: u.fullName,
          employeeId: u.employeeId,
          division: u.division || ""
        });
        map[u.supervisor.id].count += 1;
      }
    });

    return map;
  }, [users]);

  // Sorted supervisor options with workload metrics (lowest mentee count first)
  const supervisorOptions = useMemo(() => {
    return Object.values(supervisorWorkloadMap).sort((a, b) => {
      if (a.count !== b.count) return a.count - b.count;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [supervisorWorkloadMap]);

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
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        employeeId: employeeId.trim(),
        password,
        role,
        division: division.trim() || null,
        supervisorId: role === "EMPLOYEE" && createSupervisorId ? createSupervisorId : null
      };

      const { user } = await api.admin.createUser(token, payload);
      setFormSuccess(`${user.fullName} was created successfully.`);
      setFullName("");
      setEmail("");
      setEmployeeId("");
      setDivision("");
      setPassword("");
      setRole("EMPLOYEE");
      setCreateSupervisorId("");
      loadUsers();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to create user. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // Open assignment modal for an existing employee
  function openAssignModal(u, type = "supervisor") {
    setAssignmentModalUser(u);
    setAssignType(type);
    setAssignSearch("");
    setSameDivisionOnly(false);
    setAssignError(null);
    if (type === "supervisor") {
      setSelectedAssignTarget(u.supervisor?.id || "");
    } else {
      setSelectedAssignTarget(u.peerPartner?.id || "");
    }
  }

  async function submitAssignment() {
    if (!assignmentModalUser) return;
    setAssigning(true);
    setAssignError(null);
    try {
      if (assignType === "supervisor") {
        await api.admin.assignSupervisor(token, assignmentModalUser.id, selectedAssignTarget || null);
      } else {
        await api.admin.assignPeerPartner(token, assignmentModalUser.id, selectedAssignTarget || null);
      }
      setAssignmentModalUser(null);
      loadUsers();
    } catch (err) {
      console.warn("[admin] assignment failed:", err);
      setAssignError(err instanceof ApiError ? err.message : "Assignment failed. Please try again.");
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
    setEditSubmitting(true);
    try {
      await api.admin.updateUser(token, editingUser.id, {
        fullName: editFullName.trim(),
        email: editEmail.trim(),
        employeeId: editEmployeeId.trim(),
        division: editDivision.trim() || null,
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

  function openDeleteUser(u) {
    setDeletingUser(u);
    setDeleteError(null);
  }

  async function handleDeleteUser() {
    if (!deletingUser) return;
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

  // Helper for workload badge
  function getWorkloadBadge(count) {
    if (count === 0) {
      return {
        label: "Available (0 mentees)",
        badgeBg: "#E6F4EA",
        badgeColor: "#137333",
        dotColor: "#34A853"
      };
    }
    if (count <= 2) {
      return {
        label: `${count} active mentee${count > 1 ? "s" : ""}`,
        badgeBg: "#E8F0FE",
        badgeColor: "#1A73E8",
        dotColor: "#4285F4"
      };
    }
    return {
      label: `${count} mentees (High load)`,
      badgeBg: "#FEF7E0",
      badgeColor: "#B06000",
      dotColor: "#FBBC04"
    };
  }

  // Selected supervisor in creation form
  const selectedCreateSupervisor = createSupervisorId ? supervisorWorkloadMap[createSupervisorId] : null;

  // Filtered supervisor candidates in modal
  const filteredSupervisorCandidates = useMemo(() => {
    if (!assignmentModalUser) return [];
    const empDivision = (assignmentModalUser.division || "").trim().toLowerCase();
    const query = assignSearch.trim().toLowerCase();

    return supervisorOptions.filter(sup => {
      if (sameDivisionOnly && empDivision) {
        if (!sup.division || sup.division.trim().toLowerCase() !== empDivision) {
          return false;
        }
      }
      if (!query) return true;
      return (
        sup.fullName.toLowerCase().includes(query) ||
        (sup.division && sup.division.toLowerCase().includes(query)) ||
        (sup.employeeId && sup.employeeId.toLowerCase().includes(query))
      );
    });
  }, [assignmentModalUser, supervisorOptions, assignSearch, sameDivisionOnly]);

  // Filtered peer candidates in modal
  const filteredPeerCandidates = useMemo(() => {
    if (!assignmentModalUser) return [];
    const empDivision = (assignmentModalUser.division || "").trim().toLowerCase();
    const query = assignSearch.trim().toLowerCase();

    return users
      .filter(u => u.id !== assignmentModalUser.id && u.role === "EMPLOYEE")
      .filter(u => {
        if (sameDivisionOnly && empDivision) {
          if (!u.division || u.division.trim().toLowerCase() !== empDivision) {
            return false;
          }
        }
        if (!query) return true;
        return (
          u.fullName.toLowerCase().includes(query) ||
          (u.division && u.division.toLowerCase().includes(query)) ||
          (u.employeeId && u.employeeId.toLowerCase().includes(query))
        );
      });
  }, [assignmentModalUser, users, assignSearch, sameDivisionOnly]);

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: C.midnight, letterSpacing: "-0.03em", margin: "0 0 6px" }}>
            Users & Assignments
          </h1>
          <p style={{ fontSize: 13, color: C.slate, margin: 0 }}>
            Create user accounts, manage mentorship pairings with live supervisor workload visibility, or update roles.
          </p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", gap: 20, alignItems: "start" }}>
        {/* CREATE USER FORM */}
        <form onSubmit={handleCreate} style={{
          background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card, padding: "22px 22px 20px"
        }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
            <UserPlus size={16} color={C.signal} />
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
                    fontSize: 11, fontWeight: 600, fontFamily: "Figtree, sans-serif",
                    transition: "all 0.15s ease"
                  }}>
                    {r.charAt(0) + r.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            {/* SUPERVISOR ASSIGNMENT FOR NEW EMPLOYEE */}
            {role === "EMPLOYEE" && (
              <div style={{
                marginTop: 2, padding: "14px", borderRadius: 14,
                background: "#F8FAFC", border: `1px solid ${C.seaFog}`
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: C.midnight, letterSpacing: "0.04em", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 5 }}>
                    <ShieldCheck size={13} color={C.signal} />
                    Assign Supervisor <span style={{ color: C.slate, fontWeight: 500 }}>(Recommended)</span>
                  </label>
                  {createSupervisorId && (
                    <button
                      type="button"
                      onClick={() => setCreateSupervisorId("")}
                      style={{
                        border: "none", background: "none", color: C.red,
                        fontSize: 10, fontWeight: 600, cursor: "pointer", padding: 0
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <select
                  value={createSupervisorId}
                  onChange={e => setCreateSupervisorId(e.target.value)}
                  style={{
                    width: "100%", padding: "8px 10px", borderRadius: 10,
                    border: `1px solid ${createSupervisorId ? C.signal : C.seaFog}`,
                    fontSize: 12, fontFamily: "Figtree, sans-serif", color: C.midnight,
                    background: C.canvas, cursor: "pointer"
                  }}
                >
                  <option value="">Choose a Supervisor…</option>
                  {supervisorOptions.map(sup => {
                    const isSameDiv = division.trim() && sup.division && sup.division.trim().toLowerCase() === division.trim().toLowerCase();
                    return (
                      <option key={sup.id} value={sup.id}>
                        {sup.fullName} {sup.division ? `(${sup.division})` : ""} — {sup.count} {sup.count === 1 ? "mentee" : "mentees"} {isSameDiv ? "✨ Same Division" : ""}
                      </option>
                    );
                  })}
                </select>

                {/* Live Supervisee Preview Card for Selected Supervisor */}
                {selectedCreateSupervisor && (
                  <div style={{
                    marginTop: 10, padding: "10px 12px", borderRadius: 10,
                    background: C.canvas, border: `1px solid ${C.ice}`,
                    fontSize: 11, display: "flex", flexDirection: "column", gap: 6
                  }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div style={{ fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 6 }}>
                        <div style={{
                          width: 22, height: 22, borderRadius: "50%", background: C.midnight,
                          color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 9, fontWeight: 800
                        }}>
                          {initialsOf(selectedCreateSupervisor.fullName)}
                        </div>
                        {selectedCreateSupervisor.fullName}
                      </div>

                      {(() => {
                        const badge = getWorkloadBadge(selectedCreateSupervisor.count);
                        return (
                          <span style={{
                            padding: "2px 8px", borderRadius: 12,
                            background: badge.badgeBg, color: badge.badgeColor,
                            fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", gap: 4
                          }}>
                            <span style={{ width: 5, height: 5, borderRadius: "50%", background: badge.dotColor }} />
                            {badge.label}
                          </span>
                        );
                      })()}
                    </div>

                    <div style={{ color: C.slate, fontSize: 10, display: "flex", alignItems: "center", gap: 6 }}>
                      <Building size={11} />
                      {selectedCreateSupervisor.division || "No division specified"}
                      {division.trim() && selectedCreateSupervisor.division && division.trim().toLowerCase() === selectedCreateSupervisor.division.trim().toLowerCase() && (
                        <span style={{
                          color: C.teal, fontWeight: 700, background: "#E6F4EA",
                          padding: "1px 6px", borderRadius: 6, fontSize: 9
                        }}>
                          ✨ Matches employee division
                        </span>
                      )}
                    </div>

                    <div style={{ borderTop: `1px dashed ${C.seaFog}`, paddingTop: 6, marginTop: 2 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: C.slate, marginBottom: 3 }}>
                        Current Supervisees ({selectedCreateSupervisor.count}):
                      </div>
                      {selectedCreateSupervisor.supervisees.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {selectedCreateSupervisor.supervisees.map(s => (
                            <span key={s.id} style={{
                              background: "#F1F5F9", color: C.midnight,
                              padding: "2px 6px", borderRadius: 6, fontSize: 10, fontWeight: 500
                            }}>
                              {s.fullName}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 10, color: C.teal, fontStyle: "italic" }}>
                          No active supervisees — great availability for new onboarding!
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {formError && <div style={{ marginTop: 14, fontSize: 12, color: C.red, fontWeight: 500 }}>{formError}</div>}
          {formSuccess && <div style={{ marginTop: 14, fontSize: 12, color: C.teal, fontWeight: 500 }}>{formSuccess}</div>}

          <button type="submit" disabled={submitting} style={{
            width: "100%", marginTop: 18, padding: "12px 20px", borderRadius: 16, border: "none",
            background: submitting ? "#7fb3de" : C.signal, color: C.canvas,
            fontFamily: "Figtree, sans-serif", fontSize: 13, fontWeight: 700,
            cursor: submitting ? "default" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            boxShadow: "0 2px 8px rgba(11, 88, 163, 0.2)"
          }}>
            {submitting ? <><Loader2 size={15} style={{ animation: "spin 0.8s linear infinite" }} /> Creating…</> : <><UserPlus size={15} /> Create User Account</>}
          </button>
        </form>

        {/* USERS LIST TABLE */}
        <div style={{
          background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card, overflow: "hidden"
        }}>
          <div style={{
            padding: "16px 20px", borderBottom: `1px solid ${C.seaFog}`,
            display: "flex", alignItems: "center", justifyContent: "space-between"
          }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
              <Users size={16} color={C.signal} />
              All Users ({users.length})
            </div>
            <div style={{ fontSize: 11, color: C.slate }}>
              {users.filter(u => u.role === "EMPLOYEE").length} Employees · {supervisorOptions.length} Supervisors & Admins
            </div>
          </div>

          {loading ? (
            <div style={{ padding: 48, textAlign: "center", fontSize: 13, color: C.slate, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <Loader2 size={24} color={C.signal} style={{ animation: "spin 0.8s linear infinite" }} />
              Loading users and assignments…
            </div>
          ) : error ? (
            <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: C.red }}>{error}</div>
          ) : users.length === 0 ? (
            <div style={{ padding: 32, textAlign: "center", fontSize: 12, color: C.slate }}>
              No users yet. Create the first one using the form on the left.
            </div>
          ) : (
            <div>
              {users.map((u, i) => {
                const assignedSup = u.supervisor?.id ? supervisorWorkloadMap[u.supervisor.id] : null;

                return (
                  <div key={u.id} style={{
                    padding: "14px 20px",
                    borderBottom: i < users.length - 1 ? `1px solid ${C.seaFog}` : "none",
                    transition: "background 0.15s ease"
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: "50%", background: C.midnight,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 12, fontWeight: 800, color: C.canvas, flexShrink: 0
                      }}>
                        {initialsOf(u.fullName)}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
                          {u.fullName}
                          <span style={{ fontSize: 11, fontWeight: 500, color: C.slate }}>({u.employeeId})</span>
                        </div>
                        <div style={{ fontSize: 11, color: C.slate, marginTop: 1 }}>
                          {u.email}{u.division ? ` · ${u.division}` : ""}
                        </div>

                        {/* Mentorship pairing row for employees */}
                        {u.role === "EMPLOYEE" && (
                          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 6, flexWrap: "wrap" }}>
                            {/* Supervisor info */}
                            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                              <span style={{ color: C.slate, fontWeight: 600 }}>Supervisor:</span>
                              {assignedSup ? (
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(u, "supervisor")}
                                  style={{
                                    border: `1px solid ${C.ice}`, background: "#F0FDF4",
                                    borderRadius: 12, padding: "2px 8px", cursor: "pointer",
                                    display: "flex", alignItems: "center", gap: 5, color: "#166534",
                                    fontSize: 11, fontWeight: 600, fontFamily: "Figtree, sans-serif"
                                  }}
                                  title="Click to view supervisees or change supervisor"
                                >
                                  <UserCheck size={12} color="#16a34a" />
                                  {assignedSup.fullName}
                                  <span style={{ fontSize: 10, color: "#15803d", opacity: 0.8 }}>
                                    ({assignedSup.count} {assignedSup.count === 1 ? "mentee" : "mentees"})
                                  </span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(u, "supervisor")}
                                  style={{
                                    border: `1px dashed #CBD5E1`, background: "#F8FAFC",
                                    borderRadius: 12, padding: "2px 8px", cursor: "pointer",
                                    color: C.signal, fontSize: 11, fontWeight: 600,
                                    fontFamily: "Figtree, sans-serif", display: "flex", alignItems: "center", gap: 4
                                  }}
                                >
                                  + Assign Supervisor
                                </button>
                              )}
                            </div>

                            {/* Peer Partner info */}
                            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                              <span style={{ color: C.slate, fontWeight: 600 }}>Peer Partner:</span>
                              {u.peerPartner?.fullName ? (
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(u, "peer-partner")}
                                  style={{
                                    border: `1px solid ${C.seaFog}`, background: "#F8FAFC",
                                    borderRadius: 12, padding: "2px 8px", cursor: "pointer",
                                    color: C.midnight, fontSize: 11, fontWeight: 600,
                                    fontFamily: "Figtree, sans-serif"
                                  }}
                                >
                                  {u.peerPartner.fullName}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openAssignModal(u, "peer-partner")}
                                  style={{
                                    border: `1px dashed #CBD5E1`, background: "#F8FAFC",
                                    borderRadius: 12, padding: "2px 8px", cursor: "pointer",
                                    color: C.slate, fontSize: 11, fontWeight: 500,
                                    fontFamily: "Figtree, sans-serif"
                                  }}
                                >
                                  + Assign Peer
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Supervisee metrics row for Supervisors / Admins */}
                        {(u.role === "SUPERVISOR" || u.role === "ADMIN") && supervisorWorkloadMap[u.id] && (
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 11 }}>
                            <span style={{ color: C.slate, fontWeight: 600 }}>Supervisees:</span>
                            <span style={{
                              padding: "1px 7px", borderRadius: 10,
                              background: supervisorWorkloadMap[u.id].count > 0 ? "#E0F2FE" : "#F1F5F9",
                              color: supervisorWorkloadMap[u.id].count > 0 ? "#0369A1" : C.slate,
                              fontWeight: 700, fontSize: 10
                            }}>
                              {supervisorWorkloadMap[u.id].count} active {supervisorWorkloadMap[u.id].count === 1 ? "mentee" : "mentees"}
                            </span>
                            {supervisorWorkloadMap[u.id].supervisees.length > 0 && (
                              <span style={{ color: C.slate, fontSize: 10 }}>
                                ({supervisorWorkloadMap[u.id].supervisees.map(s => s.fullName).join(", ")})
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <span style={{
                        fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                        padding: "4px 10px", borderRadius: 20,
                        background: u.role === "ADMIN" ? "#FEF3C7" : u.role === "SUPERVISOR" ? "#E0E7FF" : C.ice,
                        color: u.role === "ADMIN" ? "#92400E" : u.role === "SUPERVISOR" ? "#3730A3" : C.signal,
                        flexShrink: 0
                      }}>
                        {u.role}
                      </span>

                      <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                        {u.role === "EMPLOYEE" && (
                          <button
                            onClick={() => openAssignModal(u, "supervisor")}
                            style={{
                              border: "none", background: "none", cursor: "pointer", color: C.slate,
                              display: "flex", alignItems: "center", padding: 6, borderRadius: 8,
                              transition: "all 0.2s"
                            }}
                            title="Assign or reassign supervisor/peer partner"
                          >
                            <Link2 size={15} />
                          </button>
                        )}
                        <button
                          onClick={() => openEditUser(u)}
                          style={{
                            border: "none", background: "none", cursor: "pointer", color: C.slate,
                            display: "flex", alignItems: "center", padding: 6, borderRadius: 8
                          }}
                          title="Edit User Details"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => openDeleteUser(u)}
                          style={{
                            border: "none", background: "none", cursor: "pointer", color: C.red,
                            display: "flex", alignItems: "center", padding: 6, borderRadius: 8
                          }}
                          title="Delete User Account"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RICH SUPERVISOR & PEER ASSIGNMENT MODAL */}
      {assignmentModalUser && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(11, 54, 88, 0.45)", backdropFilter: "blur(6px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 1000, padding: 20
        }}>
          <div style={{
            background: C.canvas, borderRadius: 24, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.xxl, width: "100%", maxWidth: 620, maxHeight: "90vh",
            display: "flex", flexDirection: "column", overflow: "hidden"
          }}>
            {/* Modal Header */}
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`,
              display: "flex", alignItems: "center", justifyContent: "space-between",
              background: "#F8FAFC"
            }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: C.midnight, display: "flex", alignItems: "center", gap: 8 }}>
                  <ShieldCheck size={18} color={C.signal} />
                  Assign Mentorship & Guidance
                </div>
                <div style={{ fontSize: 12, color: C.slate, marginTop: 2 }}>
                  Pair <strong>{assignmentModalUser.fullName}</strong> ({assignmentModalUser.employeeId}) with a supervisor or buddy.
                </div>
              </div>
              <button
                onClick={() => setAssignmentModalUser(null)}
                style={{
                  border: "none", background: "none", cursor: "pointer", color: C.slate, padding: 4
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Employee Target Summary Bar */}
            <div style={{
              padding: "12px 24px", background: C.ice, borderBottom: `1px solid ${C.seaFog}`,
              display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: "50%", background: C.midnight,
                  color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11, fontWeight: 800
                }}>
                  {initialsOf(assignmentModalUser.fullName)}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                    {assignmentModalUser.fullName}
                  </div>
                  <div style={{ fontSize: 11, color: C.slate }}>
                    Division: <strong style={{ color: C.midnight }}>{assignmentModalUser.division || "Unassigned Division"}</strong>
                  </div>
                </div>
              </div>

              {/* Assignment Type Selector Tabs */}
              <div style={{
                display: "flex", background: C.canvas, padding: 3, borderRadius: 12,
                border: `1px solid ${C.seaFog}`
              }}>
                <button
                  type="button"
                  onClick={() => {
                    setAssignType("supervisor");
                    setSelectedAssignTarget(assignmentModalUser.supervisor?.id || "");
                  }}
                  style={{
                    padding: "6px 12px", borderRadius: 9, border: "none", cursor: "pointer",
                    fontSize: 11, fontWeight: 700, fontFamily: "Figtree, sans-serif",
                    background: assignType === "supervisor" ? C.signal : "transparent",
                    color: assignType === "supervisor" ? C.canvas : C.slate,
                    transition: "all 0.15s ease"
                  }}
                >
                  Supervisor
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssignType("peer-partner");
                    setSelectedAssignTarget(assignmentModalUser.peerPartner?.id || "");
                  }}
                  style={{
                    padding: "6px 12px", borderRadius: 9, border: "none", cursor: "pointer",
                    fontSize: 11, fontWeight: 700, fontFamily: "Figtree, sans-serif",
                    background: assignType === "peer-partner" ? C.signal : "transparent",
                    color: assignType === "peer-partner" ? C.canvas : C.slate,
                    transition: "all 0.15s ease"
                  }}
                >
                  Peer Partner
                </button>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div style={{ padding: "14px 24px 10px", display: "flex", gap: 10, alignItems: "center" }}>
              <div style={{
                flex: 1, position: "relative", display: "flex", alignItems: "center"
              }}>
                <Search size={14} color={C.slate} style={{ position: "absolute", left: 10 }} />
                <input
                  type="text"
                  placeholder={`Search by name, division, or ID…`}
                  value={assignSearch}
                  onChange={e => setAssignSearch(e.target.value)}
                  style={{
                    width: "100%", padding: "7px 10px 7px 30px", borderRadius: 10,
                    border: `1px solid ${C.seaFog}`, fontSize: 12, fontFamily: "Figtree, sans-serif",
                    color: C.midnight, outline: "none"
                  }}
                />
              </div>

              {assignmentModalUser.division && (
                <button
                  type="button"
                  onClick={() => setSameDivisionOnly(!sameDivisionOnly)}
                  style={{
                    display: "flex", alignItems: "center", gap: 5, padding: "7px 12px",
                    borderRadius: 10, border: `1px solid ${sameDivisionOnly ? C.signal : C.seaFog}`,
                    background: sameDivisionOnly ? "#EFF6FF" : C.canvas,
                    color: sameDivisionOnly ? C.signal : C.slate,
                    fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "Figtree, sans-serif"
                  }}
                >
                  <Sparkles size={12} color={sameDivisionOnly ? C.signal : C.slate} />
                  Same Division Only
                </button>
              )}
            </div>

            {/* Candidate List (Scrollable) */}
            <div style={{
              flex: 1, overflowY: "auto", padding: "10px 24px 20px",
              display: "flex", flexDirection: "column", gap: 10
            }}>
              {/* Option to clear assignment */}
              <div
                onClick={() => setSelectedAssignTarget("")}
                style={{
                  padding: "10px 14px", borderRadius: 14, cursor: "pointer",
                  border: `1px dashed ${selectedAssignTarget === "" ? C.red : C.seaFog}`,
                  background: selectedAssignTarget === "" ? "#FEF2F2" : "#FAFAFA",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  transition: "all 0.15s ease"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%", background: "#FEE2E2",
                    color: C.red, display: "flex", alignItems: "center", justifyContent: "center"
                  }}>
                    <UserMinus size={14} />
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: selectedAssignTarget === "" ? C.red : C.midnight }}>
                      Unassign / Leave Empty
                    </div>
                    <div style={{ fontSize: 10, color: C.slate }}>
                      Remove {assignType === "supervisor" ? "supervisor" : "peer partner"} assignment from this employee
                    </div>
                  </div>
                </div>
                {selectedAssignTarget === "" && (
                  <CheckCircle2 size={16} color={C.red} />
                )}
              </div>

              {assignType === "supervisor" ? (
                filteredSupervisorCandidates.length === 0 ? (
                  <div style={{ padding: 28, textAlign: "center", fontSize: 12, color: C.slate }}>
                    No supervisors found matching your filter.
                  </div>
                ) : (
                  filteredSupervisorCandidates.map(sup => {
                    const isSelected = selectedAssignTarget === sup.id;
                    const isCurrent = assignmentModalUser.supervisor?.id === sup.id;
                    const isSameDiv =
                      assignmentModalUser.division &&
                      sup.division &&
                      assignmentModalUser.division.trim().toLowerCase() === sup.division.trim().toLowerCase();
                    const badge = getWorkloadBadge(sup.count);

                    return (
                      <div
                        key={sup.id}
                        onClick={() => setSelectedAssignTarget(sup.id)}
                        style={{
                          padding: "12px 14px", borderRadius: 14, cursor: "pointer",
                          border: `1.5px solid ${isSelected ? C.signal : C.seaFog}`,
                          background: isSelected ? "#F0F7FF" : C.canvas,
                          boxShadow: isSelected ? "0 2px 8px rgba(11, 88, 163, 0.12)" : "none",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, flex: 1, minWidth: 0 }}>
                            <div style={{
                              width: 34, height: 34, borderRadius: "50%", background: C.midnight,
                              color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center",
                              fontSize: 11, fontWeight: 800, flexShrink: 0, marginTop: 2
                            }}>
                              {initialsOf(sup.fullName)}
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                  {sup.fullName}
                                </span>
                                <span style={{ fontSize: 11, color: C.slate }}>
                                  ({sup.employeeId})
                                </span>
                                {isCurrent && (
                                  <span style={{
                                    fontSize: 9, fontWeight: 700, color: C.teal, background: "#E6F4EA",
                                    padding: "2px 6px", borderRadius: 6
                                  }}>
                                    Currently Assigned
                                  </span>
                                )}
                              </div>

                              <div style={{ fontSize: 11, color: C.slate, marginTop: 2, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span>{sup.email}</span>
                                {sup.division && <span>· {sup.division}</span>}
                                {isSameDiv && (
                                  <span style={{
                                    fontSize: 10, fontWeight: 700, color: "#1D4ED8", background: "#DBEAFE",
                                    padding: "1px 6px", borderRadius: 6, display: "inline-flex", alignItems: "center", gap: 3
                                  }}>
                                    ✨ Same Division
                                  </span>
                                )}
                              </div>

                              {/* Supervisees Preview & Mentee Count */}
                              <div style={{
                                marginTop: 8, padding: "8px 10px", borderRadius: 8,
                                background: isSelected ? C.canvas : "#F8FAFC",
                                border: `1px solid ${isSelected ? "#BFDBFE" : C.seaFog}`,
                                fontSize: 11
                              }}>
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                                  <span style={{ fontSize: 10, fontWeight: 700, color: C.slate, textTransform: "uppercase" }}>
                                    Active Supervisees ({sup.count})
                                  </span>
                                  <span style={{
                                    padding: "1px 6px", borderRadius: 8,
                                    background: badge.badgeBg, color: badge.badgeColor,
                                    fontSize: 9, fontWeight: 700
                                  }}>
                                    {badge.label}
                                  </span>
                                </div>

                                {sup.supervisees.length > 0 ? (
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                    {sup.supervisees.map(s => (
                                      <span key={s.id} style={{
                                        background: "#E2E8F0", color: C.midnight,
                                        padding: "2px 6px", borderRadius: 6, fontSize: 10, fontWeight: 500
                                      }}>
                                        {s.fullName} {s.division ? `(${s.division})` : ""}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <div style={{ fontSize: 10, color: "#15803d", fontStyle: "italic" }}>
                                    0 active mentees — high availability to take on this new hire!
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ flexShrink: 0, marginTop: 4 }}>
                            {isSelected ? (
                              <div style={{
                                width: 22, height: 22, borderRadius: "50%", background: C.signal,
                                color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center"
                              }}>
                                <Check size={14} />
                              </div>
                            ) : (
                              <div style={{
                                width: 22, height: 22, borderRadius: "50%", border: `2px solid ${C.seaFog}`
                              }} />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )
              ) : (
                /* Peer Partner Candidates */
                filteredPeerCandidates.length === 0 ? (
                  <div style={{ padding: 28, textAlign: "center", fontSize: 12, color: C.slate }}>
                    No peer partner candidates found matching your filter.
                  </div>
                ) : (
                  filteredPeerCandidates.map(peer => {
                    const isSelected = selectedAssignTarget === peer.id;
                    const isCurrent = assignmentModalUser.peerPartner?.id === peer.id;
                    const isSameDiv =
                      assignmentModalUser.division &&
                      peer.division &&
                      assignmentModalUser.division.trim().toLowerCase() === peer.division.trim().toLowerCase();

                    return (
                      <div
                        key={peer.id}
                        onClick={() => setSelectedAssignTarget(peer.id)}
                        style={{
                          padding: "12px 14px", borderRadius: 14, cursor: "pointer",
                          border: `1.5px solid ${isSelected ? C.signal : C.seaFog}`,
                          background: isSelected ? "#F0F7FF" : C.canvas,
                          boxShadow: isSelected ? "0 2px 8px rgba(11, 88, 163, 0.12)" : "none",
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{
                            width: 32, height: 32, borderRadius: "50%", background: C.midnight,
                            color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center",
                            fontSize: 11, fontWeight: 800
                          }}>
                            {initialsOf(peer.fullName)}
                          </div>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: C.midnight }}>
                                {peer.fullName}
                              </span>
                              <span style={{ fontSize: 11, color: C.slate }}>({peer.employeeId})</span>
                              {isCurrent && (
                                <span style={{
                                  fontSize: 9, fontWeight: 700, color: C.teal, background: "#E6F4EA",
                                  padding: "2px 6px", borderRadius: 6
                                }}>
                                  Current Peer
                                </span>
                              )}
                              {isSameDiv && (
                                <span style={{
                                  fontSize: 9, fontWeight: 700, color: "#1D4ED8", background: "#DBEAFE",
                                  padding: "1px 6px", borderRadius: 6
                                }}>
                                  ✨ Same Division
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: C.slate, marginTop: 1 }}>
                              {peer.email}{peer.division ? ` · ${peer.division}` : ""}
                            </div>
                          </div>
                        </div>

                        <div>
                          {isSelected ? (
                            <div style={{
                              width: 22, height: 22, borderRadius: "50%", background: C.signal,
                              color: C.canvas, display: "flex", alignItems: "center", justifyContent: "center"
                            }}>
                              <Check size={14} />
                            </div>
                          ) : (
                            <div style={{
                              width: 22, height: 22, borderRadius: "50%", border: `2px solid ${C.seaFog}`
                            }} />
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              )}
            </div>

            {/* Error banner in modal */}
            {assignError && (
              <div style={{ padding: "8px 24px", background: "#FEF2F2", color: C.red, fontSize: 12, fontWeight: 600 }}>
                {assignError}
              </div>
            )}

            {/* Modal Footer */}
            <div style={{
              padding: "14px 24px", borderTop: `1px solid ${C.seaFog}`, background: "#F8FAFC",
              display: "flex", alignItems: "center", justifyContent: "space-between"
            }}>
              <div style={{ fontSize: 12, color: C.midnight }}>
                {selectedAssignTarget ? (
                  <span>
                    Selected: <strong>
                      {assignType === "supervisor"
                        ? supervisorWorkloadMap[selectedAssignTarget]?.fullName
                        : users.find(u => u.id === selectedAssignTarget)?.fullName}
                    </strong>
                    {assignType === "supervisor" && supervisorWorkloadMap[selectedAssignTarget] && (
                      <span style={{ color: C.slate, marginLeft: 6 }}>
                        ({supervisorWorkloadMap[selectedAssignTarget].count} active mentees)
                      </span>
                    )}
                  </span>
                ) : (
                  <span style={{ color: C.slate, fontStyle: "italic" }}>
                    No {assignType === "supervisor" ? "supervisor" : "peer partner"} selected (will unassign)
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setAssignmentModalUser(null)}
                  disabled={assigning}
                  style={{
                    padding: "9px 16px", borderRadius: 12, border: `1px solid ${C.seaFog}`,
                    background: C.canvas, color: C.slate, fontSize: 12, fontWeight: 600,
                    cursor: "pointer", fontFamily: "Figtree, sans-serif"
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitAssignment}
                  disabled={assigning}
                  style={{
                    padding: "9px 20px", borderRadius: 12, border: "none",
                    background: assigning ? "#7fb3de" : C.signal, color: C.canvas,
                    fontSize: 12, fontWeight: 700, cursor: assigning ? "default" : "pointer",
                    fontFamily: "Figtree, sans-serif", display: "flex", alignItems: "center", gap: 6,
                    boxShadow: "0 2px 6px rgba(11, 88, 163, 0.2)"
                  }}
                >
                  {assigning ? (
                    <><Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> Saving…</>
                  ) : (
                    "Confirm Assignment"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(11, 54, 88, 0.4)", backdropFilter: "blur(6px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 1000, padding: 20
        }}>
          <div style={{
            background: C.canvas, borderRadius: 24, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.xxl, width: "100%", maxWidth: 480, overflow: "hidden"
          }}>
            <div style={{
              padding: "18px 24px", borderBottom: `1px solid ${C.seaFog}`,
              display: "flex", alignItems: "center", justifyContent: "space-between"
            }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.midnight }}>
                Edit User Details
              </div>
              <button onClick={() => setEditingUser(null)} style={{
                border: "none", background: "none", cursor: "pointer", color: C.slate, padding: 4
              }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} style={{ padding: 24 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <Input id="editFullName" label="Full Name" placeholder="Juan Dela Cruz" value={editFullName} onChange={setEditFullName} focused={focused} setFocused={setFocused} loading={editSubmitting} />
                <Input id="editEmail" label="Email" type="email" placeholder="user@dti.gov.ph" value={editEmail} onChange={setEditEmail} focused={focused} setFocused={setFocused} loading={editSubmitting} />
                <Input id="editEmployeeId" label="Employee ID" placeholder="DTI-2024-0471" value={editEmployeeId} onChange={setEditEmployeeId} focused={focused} setFocused={setFocused} loading={editSubmitting} />
                <Input id="editDivision" label="Division (optional)" placeholder="e.g. Trade Promotions" value={editDivision} onChange={setEditDivision} focused={focused} setFocused={setFocused} loading={editSubmitting} />
                <Input id="editPassword" label="New Password (leave blank to keep current)" type="password" placeholder="••••••••••••" value={editPassword} onChange={setEditPassword} focused={focused} setFocused={setFocused} loading={editSubmitting} />

                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                    Role
                  </label>
                  <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    {["EMPLOYEE", "SUPERVISOR", "ADMIN"].map(r => (
                      <button key={r} type="button" onClick={() => setEditRole(r)} style={{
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

              {editError && <div style={{ marginTop: 14, fontSize: 12, color: C.red, fontWeight: 500 }}>{editError}</div>}

              <div style={{ display: "flex", gap: 12, marginTop: 20, justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setEditingUser(null)} style={{
                  padding: "10px 18px", borderRadius: 14, border: `1px solid ${C.seaFog}`,
                  background: C.canvas, color: C.slate, fontSize: 13, fontWeight: 600,
                  cursor: "pointer", fontFamily: "Figtree, sans-serif"
                }}>
                  Cancel
                </button>
                <button type="submit" disabled={editSubmitting} style={{
                  padding: "10px 20px", borderRadius: 14, border: "none",
                  background: editSubmitting ? "#7fb3de" : C.signal, color: C.canvas,
                  fontSize: 13, fontWeight: 600, cursor: editSubmitting ? "default" : "pointer",
                  fontFamily: "Figtree, sans-serif", display: "flex", alignItems: "center", gap: 6
                }}>
                  {editSubmitting ? <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> Saving…</> : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {deletingUser && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(11, 54, 88, 0.4)", backdropFilter: "blur(6px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 1000, padding: 20
        }}>
          <div style={{
            background: C.canvas, borderRadius: 24, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.xxl, width: "100%", maxWidth: 420, padding: 24, textAlign: "center"
          }}>
            <div style={{
              width: 48, height: 48, borderRadius: "50%", background: C.redTint || "#fee2e2",
              color: C.red, display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 16px"
            }}>
              <AlertTriangle size={24} />
            </div>

            <div style={{ fontSize: 17, fontWeight: 800, color: C.midnight, marginBottom: 8 }}>
              Delete User Account?
            </div>
            <p style={{ fontSize: 13, color: C.slate, margin: "0 0 20px", lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{deletingUser.fullName}</strong> ({deletingUser.employeeId})? This will permanently remove their user data and records. This action cannot be undone.
            </p>

            {deleteError && <div style={{ marginBottom: 16, fontSize: 12, color: C.red, fontWeight: 500 }}>{deleteError}</div>}

            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button onClick={() => setDeletingUser(null)} disabled={deleteSubmitting} style={{
                flex: 1, padding: "10px 16px", borderRadius: 14, border: `1px solid ${C.seaFog}`,
                background: C.canvas, color: C.slate, fontSize: 13, fontWeight: 600,
                cursor: "pointer", fontFamily: "Figtree, sans-serif"
              }}>
                Cancel
              </button>
              <button onClick={handleDeleteUser} disabled={deleteSubmitting} style={{
                flex: 1, padding: "10px 16px", borderRadius: 14, border: "none",
                background: C.red, color: C.canvas, fontSize: 13, fontWeight: 600,
                cursor: deleteSubmitting ? "default" : "pointer", fontFamily: "Figtree, sans-serif",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 6
              }}>
                {deleteSubmitting ? <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> Deleting…</> : "Delete User"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}