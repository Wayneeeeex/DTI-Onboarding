import { useFeedback } from "../../lib/feedback";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { C, shadow } from "../../lib/theme";
import { api } from "../../lib/api";

import Sidebar from "../../components/layout/Sidebar";
import TopNav from "../../components/layout/TopNav";
import ChangePasswordGate from "../auth/ChangePasswordGate";
import CalendarPage from "./CalendarPage";
import ChatWidget from "../../components/ChatWidget";
import ModuleDetailSheet from "../../components/ModuleDetailSheet";
import DashboardPage from "./DashboardPage";
import ModulesPage from "./ModulesPage";
import ProfilePage from "./ProfilePage";
import SettingsPage from "./SettingsPage";
import ChecklistPage from "./ChecklistPage";
import EmployeeMeetingsPage from "./EmployeeMeetingsPage";

// Admin-only pages
import AdminDashboardPage from "../admin/AdminDashboardPage";
import AdminModulesPage from "../admin/AdminModulesPage";
import UsersPage from "../admin/UsersPage";
import PhasesPage from "../admin/PhasesPage";
import HomepageConfigPage from "../admin/HomepageConfigPage";
import SupervisorTrackerPage from "../admin/SupervisorTrackerPage";

// Supervisor pages
import SupervisorDashboardPage from "../supervisor/SupervisorDashboardPage";
import SuperviseesPage from "../supervisor/SuperviseesPage";
import Dialog from "../../components/ui/Dialog";
import MeetingsPage from "../supervisor/MeetingsPage";

// NOTE: role values match the Prisma enum used across the backend
// (see adminController.js / requireRole calls): "ADMIN", "SUPERVISOR", "EMPLOYEE".
// Peer Partner is NOT a separate role; it's an employee-role variant
// (an EMPLOYEE who has progressed further in onboarding), so it uses
// the same employee dashboard/sidebar as everyone else.

export default function DashboardView({
  user,
  token,
  onLogout,
  onUpdateUser
}) {
  const { notify } = useFeedback();
  const [activePage, setActivePage] = useState(() => {
    return sessionStorage.getItem("dti_onboarding_active_page") || "dashboard";
  });

  const [simulatedRole, setSimulatedRole] = useState(() => {
    return sessionStorage.getItem("dti_onboarding_simulated_role") || "DEVELOPER";
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) {
        setIsSidebarOpen(false);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    sessionStorage.setItem("dti_onboarding_active_page", activePage);
  }, [activePage]);

  useEffect(() => {
    sessionStorage.setItem("dti_onboarding_simulated_role", simulatedRole);
  }, [simulatedRole]);

  const role = user.role || "EMPLOYEE";
  const activeRole = (role === "DEVELOPER" && simulatedRole !== "DEVELOPER") ? simulatedRole : role;
  const isAdmin = activeRole === "ADMIN";
  const isSupervisor = activeRole === "SUPERVISOR";
  const isEmployee = activeRole === "EMPLOYEE";

  // While mustChangePassword is set (admin-issued temporary password, or an
  // admin reset), the forced password-change card blocks the ENTIRE dashboard:
  // a fixed overlay (blurred, dimmed) sits above sidebar, tabs, and chat so
  // nothing else is reachable until the user sets their own password. It
  // applies to every role and survives refreshes because /auth/me re-returns
  // the flag.
  const needsPasswordChange = !!user.mustChangePassword;

  const handlePasswordChanged = () => {
    onUpdateUser?.({ ...user, mustChangePassword: false });
  };

  // â”€â”€ Employee-only shared state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Modules fetched once here so the employee Dashboard and Modules page
  // never get out of sync or fetch twice. Admin uses its own dedicated
  // data fetched inside each admin page instead.
  const [modules, setModules] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [checklist, setChecklist] = useState([]);
  const [currentPhase, setCurrentPhase] = useState("");
  const [loadingModules, setLoadingModules] = useState(isEmployee);
  const [loadingMeetings, setLoadingMeetings] = useState(isEmployee);
  const [modulesError, setModulesError] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [journals, setJournals] = useState([]);
  
  // Supervisor notification state — server-paged feed (10 per batch).
  const [supervisorNotifs, setSupervisorNotifs] = useState([]);
  const [notifsMeta, setNotifsMeta] = useState({ page: 1, hasMore: false });
  const [notifsLoadingMore, setNotifsLoadingMore] = useState(false);
  // "Load older" page mirror in a ref so the 60s refresh guard can honor it
  // without being part of the effect deps.
  const notifsViewerPage = useRef(1);

  // Unified Quiz answering modal states
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  // Bumped after every quiz submit so ChecklistPage (which fetches its own
  // list) reloads instead of showing stale NOT SUBMITTED rows.
  const [checklistRefresh, setChecklistRefresh] = useState(0);

  const startQuiz = async (quizId) => {
    try {
      const data = await api.employee.getQuiz(token, quizId);
      setActiveQuiz(data.quiz);
      setQuizQuestions(data.quiz.questions || []);
      setSelectedAnswers({});
      setQuizResult(null);
    } catch (err) {
      notify("Failed to fetch quiz details.", "error");
    }
  };

  const handleSelectAnswer = (qIndex, oIndex) => {
    setSelectedAnswers(prev => ({ ...prev, [qIndex]: oIndex }));
  };

  const handleSaveProfile = async (formData) => {
  try {
    const res = await api.employee.updateProfile(token, formData);
    onUpdateUser?.({ ...user, ...res.user });
  } catch (err) {
    notify("Failed to save profile changes.", "error");
  }
};

  const submitQuizAnswers = async () => {
    if (Object.keys(selectedAnswers).length < quizQuestions.length) {
      notify("Please answer all questions before submitting.", "error");
      return;
    }

    setSubmittingQuiz(true);
    try {
      const res = await api.employee.submitQuiz(token, activeQuiz.id, { answers: selectedAnswers });
      const sub = res.submission;

      setQuizResult({
        score: sub.score,
        passed: sub.passed,
        correct: res.correct,
        total: res.total
      });

      loadData();

      // Reload all metrics, checklists and modules
      if (isEmployee) {
        const [modulesRes, meetingsRes, checklistRes] = await Promise.all([
          api.onboarding.getModules(token),
          api.employee.getMeetings(token),
          api.employee.getChecklist(token)
        ]);
        setModules(modulesRes.modules || []);
        setMeetings(meetingsRes.meetings || []);
        setChecklist(checklistRes.checklist || []);
        setCurrentPhase(checklistRes.employee?.currentPhase || "");
        // Tell the ChecklistPage instance to refetch its own copy too.
        setChecklistRefresh(v => v + 1);
      }
    } catch (err) {
      notify("Failed to submit quiz answers.", "error");
    } finally {
      setSubmittingQuiz(false);
    }
  };

const loadData = useCallback(async () => {
  if (!isEmployee) return;
  setLoadingModules(true);
  setLoadingMeetings(true);
  setModulesError(null);
  try {
    const [modulesRes, meetingsRes, checklistRes, eventsRes, journalsRes, meRes] = await Promise.all([
      api.onboarding.getModules(token),
      api.employee.getMeetings(token),
      api.employee.getChecklist(token),
      api.employee.getCalendarEvents(token),
      api.employee.getJournals(token).catch(() => ({ journals: [] })),
      api.auth.me(token).catch(() => null)
    ]);
    if (meRes?.user && onUpdateUser) {
      onUpdateUser(meRes.user);
    }
    setModules(modulesRes.modules || []);
    setMeetings(meetingsRes.meetings || []);
    setChecklist(checklistRes.checklist || []);
    setCurrentPhase(checklistRes.employee?.currentPhase || "");
    setCalendarEvents(eventsRes.events || []);
    setJournals(journalsRes?.journals || []);
  } catch (err) {
    console.warn("[onboarding] data load failed:", err);
    setModulesError("We couldn't load some of your onboarding dashboard details.");
  } finally {
    setLoadingModules(false);
    setLoadingMeetings(false);
  }
}, [token, isEmployee, onUpdateUser]);

useEffect(() => {
  loadData();
}, [loadData]);

  useEffect(() => {
    if (!isSupervisor && !isAdmin) return;
    let cancelled = false;
    notifsViewerPage.current = 1;
    async function loadSupervisorNotifs() {
      try {
        // The 60s refresh only re-reads page 1; once the user has "Load
        // older" batches in view (viewer page > 1) we stop auto-refreshing
        // instead of wiping the accumulated list.
        const res = await api.supervisor.getNotifications(token, { page: 1, pageSize: 10 });
        if (!cancelled && notifsViewerPage.current === 1) {
          setSupervisorNotifs(res.notifications || []);
          setNotifsMeta({ page: res.page || 1, hasMore: !!res.hasMore });
        }
      } catch (err) {
        console.warn("[supervisor] notifications load failed:", err);
      }
    }
    loadSupervisorNotifs();
    const timer = setInterval(() => {
      if (notifsViewerPage.current > 1) return;
      loadSupervisorNotifs();
    }, 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, isSupervisor, isAdmin]);

  // "Load older" for the TopNav notifications dropdown.
  async function handleNotifsLoadMore() {
    if (!notifsMeta.hasMore || notifsLoadingMore) return;
    setNotifsLoadingMore(true);
    try {
      const nextPage = (notifsMeta.page || 1) + 1;
      const res = await api.supervisor.getNotifications(token, {
        page: nextPage,
        pageSize: 10
      });
      setSupervisorNotifs(prev => [...prev, ...(res.notifications || [])]);
      setNotifsMeta({ page: res.page || nextPage, hasMore: !!res.hasMore });
      notifsViewerPage.current = res.page || nextPage;
    } catch (err) {
      console.warn("[supervisor] notifications loadMore failed:", err);
    } finally {
      setNotifsLoadingMore(false);
    }
  }

  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60000); // every 60s
    return () => clearInterval(timer);
  }, []);

  // The bottom sheet â€” opened from a module card on the employee Dashboard only.
  const [selectedModule, setSelectedModule] = useState(null);
  const [focusModuleId, setFocusModuleId] = useState(null);
  const [focusRequirementId, setFocusRequirementId] = useState(null);

  function handleNextStep(step) {
    if (step.moduleId) setFocusModuleId(step.moduleId);
    if (step.requirementId) setFocusRequirementId(step.requirementId);
    setActivePage(step.target);
  }

  const handleRequirementFocusHandled = useCallback(() => setFocusRequirementId(null), []);

  function handleViewFullDetails(mod) {
    setSelectedModule(null);
    setFocusModuleId(mod.id);
    setActivePage("modules");
  }

  // â”€â”€ Content map, selected by role â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let content;

  if (isAdmin) {
    content = {
      dashboard: <AdminDashboardPage user={user} token={token} onNavigate={setActivePage} />,
      supervisees: <SuperviseesPage token={token} role={user?.role} />,
      "supervisor-tracker": <SupervisorTrackerPage token={token} onNavigate={setActivePage} />,
      meetings: <MeetingsPage token={token} user={user} />,
      users: <UsersPage token={token} />,
      "admin-modules": <AdminModulesPage token={token} />,
      phases: <PhasesPage token={token} />,
      homepageConfig: <HomepageConfigPage token={token} onNavigate={setActivePage} />,
      profile: <ProfilePage user={user} onSaveProfile={handleSaveProfile} />,
      settings: <SettingsPage token={token} onUpdateUser={onUpdateUser} />
    };
  } else if (isSupervisor) {
    content = {
      dashboard: <SupervisorDashboardPage user={user} token={token} onNavigate={setActivePage} />,
      supervisees: <SuperviseesPage token={token} role={user?.role} />,
      meetings: <MeetingsPage token={token} user={user} />,
      profile: <ProfilePage user={user} onSaveProfile={handleSaveProfile} />,
      settings: <SettingsPage token={token} onUpdateUser={onUpdateUser} />
    };
  } else if (isEmployee) {
    // EMPLOYEE (includes Peer Partners â€” same dashboard, elevated status
    // is expected to surface as data/flags within these pages, not a
    // separate route, once the backend exposes that field).
    content = {
      dashboard: <DashboardPage user={user} token={token} modules={modules} meetings={meetings} checklist={checklist} loadingModules={loadingModules || loadingMeetings} modulesError={modulesError} onOpenModule={setSelectedModule} onViewAllModules={() => setActivePage("modules")} onNavigate={setActivePage} onNextStep={handleNextStep} />,
      modules: <ModulesPage token={token} userId={user.id} modules={modules} loadingModules={loadingModules} modulesError={modulesError} initialSelectedId={focusModuleId} onFocusHandled={() => setFocusModuleId(null)} onStartQuiz={startQuiz} onRefreshModules={loadData} />,
      checklist: <ChecklistPage token={token} user={user} onUpdateUser={onUpdateUser} onStartQuiz={startQuiz} refreshSignal={checklistRefresh} initialFocusRequirementId={focusRequirementId} onRequirementFocusHandled={handleRequirementFocusHandled} onOpenModule={(moduleId) => { setFocusModuleId(moduleId); setActivePage("modules"); }} />,
      meetings: <EmployeeMeetingsPage token={token} user={user} />,
      calendar: <CalendarPage token={token} modules={modules} meetings={meetings} events={calendarEvents} journals={journals} onEventsChanged={loadData} />,
      profile: <ProfilePage user={user} onSaveProfile={handleSaveProfile} />,
      settings: <SettingsPage token={token} onUpdateUser={onUpdateUser} />
    };
  } else {
    // Pure DEVELOPER role default layout: shows admin dashboard, user management, phases, and developer's own checklist
    content = {
      dashboard: <AdminDashboardPage user={user} token={token} onNavigate={setActivePage} />,
      supervisees: <SuperviseesPage token={token} role={user?.role} />,
      "supervisor-tracker": <SupervisorTrackerPage token={token} onNavigate={setActivePage} />,
      users: <UsersPage token={token} />,
      "admin-modules": <AdminModulesPage token={token} />,
      phases: <PhasesPage token={token} />,
      homepageConfig: <HomepageConfigPage token={token} onNavigate={setActivePage} />,
      modules: <ModulesPage token={token} userId={user.id} modules={modules} loadingModules={loadingModules} modulesError={modulesError} initialSelectedId={focusModuleId} onFocusHandled={() => setFocusModuleId(null)} onStartQuiz={startQuiz} onRefreshModules={loadData} />,
      checklist: <ChecklistPage token={token} user={user} onUpdateUser={onUpdateUser} onStartQuiz={startQuiz} refreshSignal={checklistRefresh} onOpenModule={(moduleId) => { setFocusModuleId(moduleId); setActivePage("modules"); }} />,
      meetings: <EmployeeMeetingsPage token={token} user={user} />,
      profile: <ProfilePage user={user} onSaveProfile={handleSaveProfile} />,
      settings: <SettingsPage token={token} onUpdateUser={onUpdateUser} />
    };
  }

  // Guard against landing on a tab that doesn't exist for the current role.
  const resolvedPage = content[activePage] ? activePage : "dashboard";

  const handleNav = (page) => {
    setActivePage(page);
    setIsSidebarOpen(false);
  };

  const sidebarOverlayStyle = isMobile ? {
    position: "fixed",
    top: 0,
    left: isSidebarOpen ? 0 : -264,
    zIndex: 100,
    boxShadow: isSidebarOpen ? "4px 0 24px rgba(0,0,0,0.15)" : "none",
    transition: "left 0.22s ease-out"
  } : {};

  const notifications = useMemo(() => {
    if (isSupervisor || isAdmin) {
      return supervisorNotifs;
    }

    const list = [];

    // 1. Add upcoming meetings (completedAt === null)
    if (meetings && meetings.length > 0) {
      meetings
        .filter(m => m.completedAt === null)
        .forEach(m => {
          const timeStr = new Date(m.scheduledAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
          });
          list.push({
            text: `Upcoming ${m.meetingType.replace('_', ' ')} scheduled with ${m.organizer?.fullName || 'your Supervisor'}`,
            time: timeStr,
            urgent: false
          });
        });
    }

    // 2. Add modules requiring urgent action (status === 'action-required')
    if (modules && modules.length > 0) {
      modules
        .filter(m => m.status === 'action-required')
        .forEach(m => {
          list.push({
            text: `Urgent: Onboarding module "${m.title}" requires your attention (revision needed).`,
            time: "Action required",
            urgent: true
          });
        });
    }

    // 3. Add approved requirements from checklist
    if (checklist && checklist.length > 0) {
      checklist.forEach(phase => {
        phase.requirements
          .filter(r => r.status === 'APPROVED')
          .forEach(r => {
            const timeStr = r.reviewedAt 
              ? new Date(r.reviewedAt).toLocaleString(undefined, { month: "short", day: "numeric" })
              : "Approved";
            list.push({
              text: `Approved: Your submission for "${r.title}" has been approved!`,
              time: timeStr,
              urgent: false
            });
          });
      });
    }

    // 4. Add phase completion notification
    if (checklist && checklist.length > 0 && currentPhase) {
      const currentIdx = checklist.findIndex(p => p.name === currentPhase);
      const activeIdx = currentIdx !== -1 ? currentIdx : 0;
      checklist.forEach((phase, idx) => {
        if (idx < activeIdx) {
          list.push({
            text: `Phase Completed: You have successfully completed the ${phase.name.replace('_', ' ')} phase!`,
            time: "Completed",
            urgent: false
          });
        }
      });
    }

    // 5. Add personal calendar reminders â€” only once the reminder time has arrived
    if (calendarEvents && calendarEvents.length > 0) {
      const now = new Date();
      calendarEvents
        .filter(ev => ev.reminderAt && new Date(ev.reminderAt.replace(" ", "T")) <= now)
        .forEach(ev => {
          list.push({
            text: `Reminder: "${ev.title}"${ev.notes ? ` â€” ${ev.notes}` : ""}`,
            time: new Date(ev.eventDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }),
            urgent: ev.isImportant
          });
        });
    }

    // Sort notifications: put urgent ones at the top
    return list.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
  }, [meetings, modules, checklist, currentPhase, calendarEvents, nowTick]);

  return <div 
    className="dashboard-ambient-bg"
    style={{
      display: "flex",
      height: "100vh",
      fontFamily: "Figtree, sans-serif",
      overflow: "hidden",
      position: "relative"
    }}>
      {isMobile && isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.4)",
            zIndex: 90,
            backdropFilter: "blur(2px)"
          }}
        />
      )}

      <div style={sidebarOverlayStyle}>
        <Sidebar
          active={resolvedPage}
          onNav={handleNav}
          user={user}
          onLogout={onLogout}
          simulatedRole={simulatedRole}
          setSimulatedRole={setSimulatedRole}
        />
      </div>

      <div style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden"
      }}>
        <TopNav
          user={user}
          notifications={notifications}
          notificationsMeta={notifsMeta}
          notificationsLoadingMore={notifsLoadingMore}
          onNotificationsLoadMore={handleNotifsLoadMore}
          onLogout={onLogout}
          onToggleSidebar={() => setIsSidebarOpen(o => !o)}
          isMobile={isMobile}
        />
        <main style={{
          flex: 1,
          overflowY: "auto",
          padding: isMobile ? "16px 12px 32px" : "28px 32px 48px"
        }}>
          <div style={{
            maxWidth: 1200,
            margin: "0 auto"
          }}>
            {content[resolvedPage]}
          </div>
        </main>
      </div>

      {/* Chat assistant is available to every role */}
      <ChatWidget user={user} token={token} />

      {/* Forced password-change card — sits above all dashboard chrome with a
          dimmed, blurred backdrop so focus stays on the password change; the
          dashboard stays visible (but inert) behind it. zIndex 1400 keeps it
          above ChatWidget (1000) and ModuleDetailSheet (1200). */}
      {needsPasswordChange && (
        <ChangePasswordGate user={user} token={token} onSuccess={handlePasswordChanged} />
      )}

      {/* Module detail sheet is an employee-only interaction */}
      {isEmployee && (
        <ModuleDetailSheet 
          token={token}
          module={selectedModule} 
          onClose={() => setSelectedModule(null)} 
          onViewFullDetails={handleViewFullDetails}
          onStartQuiz={(quizId) => {
            setSelectedModule(null);
            startQuiz(quizId);
          }}
          onRefreshModules={loadData}
        />
      )}

      {/* Unified Quiz Modal */}
      {activeQuiz && (
          <Dialog label={activeQuiz.title} onClose={() => setActiveQuiz(null)} busy={submittingQuiz}
            backdropStyle={{ background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} style={{
            background: C.canvas, borderRadius: 20, border: `1px solid ${C.seaFog}`,
            boxShadow: shadow.md, width: "100%", maxWidth: 860, padding: 28,
            maxHeight: "90vh", display: "flex", flexDirection: "column",
            fontFamily: "Figtree, sans-serif"
          }}>
            <h3 tabIndex={-1} data-dialog-title style={{ fontSize: 18, fontWeight: 800, color: C.midnight, marginTop: 0, marginBottom: 12 }}>
              {activeQuiz.title}
            </h3>

            {!quizResult ? (
              <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 24, flex: 1, minHeight: 0, overflowY: "auto", paddingRight: 4 }}>
                  {quizQuestions.map((q, qIdx) => (
                    <div key={qIdx} style={{ padding: 12, border: `1px solid ${C.seaFog}`, borderRadius: 10, background: C.bg }}>
                      <div id={`quiz-question-${qIdx}`} style={{ fontSize: 13, fontWeight: 700, color: C.midnight, marginBottom: 8 }}>
                        {qIdx + 1}. {q.question}
                      </div>
                      {q.type === "short-text" ? (
                        <input
                          type="text"
                          aria-labelledby={`quiz-question-${qIdx}`}
                          value={selectedAnswers[qIdx] || ""}
                          onChange={(e) => handleSelectAnswer(qIdx, e.target.value)}
                          placeholder="Type your answer here..."
                          style={{
                            width: "100%", padding: "10px 12px", fontSize: 12, borderRadius: 8,
                            border: `1px solid ${C.seaFog}`, background: C.canvas, color: C.midnight,
                            outline: "none", boxSizing: "border-box"
                          }}
                        />
                      ) : (q.options && q.options.length > 0) ? (
                        <div role="group" aria-labelledby={`quiz-question-${qIdx}`} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {q.options.map((opt, oIdx) => {
                            const isSelected = selectedAnswers[qIdx] === oIdx;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => handleSelectAnswer(qIdx, oIdx)}
                                style={{
                                  textAlign: "left", padding: "8px 12px", fontSize: 12, borderRadius: 8,
                                  border: `1px solid ${isSelected ? C.signal : C.seaFog}`,
                                  background: isSelected ? C.ice : C.canvas,
                                  color: C.midnight, cursor: "pointer", transition: "all 0.1s ease"
                                }}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          type="text"
                          aria-labelledby={`quiz-question-${qIdx}`}
                          value={selectedAnswers[qIdx] || ""}
                          onChange={(e) => handleSelectAnswer(qIdx, e.target.value)}
                          placeholder="Type your answer here..."
                          style={{
                            width: "100%", padding: "10px 12px", fontSize: 12, borderRadius: 8,
                            border: `1px solid ${C.seaFog}`, background: C.canvas, color: C.midnight,
                            outline: "none", boxSizing: "border-box"
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 12 }}>
                  <button 
                    onClick={() => setActiveQuiz(null)}
                    disabled={submittingQuiz}
                    style={{
                      flex: 1, padding: 10, borderRadius: 8, border: `1px solid ${C.seaFog}`,
                      background: "none", color: C.slate, fontWeight: 700, fontSize: 13, cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={submitQuizAnswers}
                    disabled={submittingQuiz}
                    style={{
                      flex: 1, padding: 10, borderRadius: 8, border: "none",
                      background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center"
                    }}
                  >
                    {submittingQuiz ? <Loader2 className="animate-spin" size={14} /> : "Submit Quiz"}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "12px 0" }}>
                <div style={{
                  width: 60, height: 60, borderRadius: "50%", background: quizResult.passed ? C.tealTint : C.redTint,
                  color: quizResult.passed ? C.teal : C.red, display: "flex", alignItems: "center", justifyContent: "center",
                  margin: "0 auto 16px"
                }}>
                  {quizResult.passed ? <CheckCircle2 size={32} /> : <AlertCircle size={32} />}
                </div>

                <h4 style={{ fontSize: 18, fontWeight: 800, color: C.midnight, margin: "0 0 4px" }}>
                  {quizResult.passed ? "Congratulations! You Passed" : "Not Passed Yet â€” Try Again"}
                </h4>
                <p style={{ fontSize: 13, color: C.slate, margin: "0 0 8px" }}>
                  You scored {quizResult.score}% ({quizResult.correct} out of {quizResult.total} questions correct).
                  The passing grade is 70%.
                </p>
                <p style={{
                  fontSize: 12, fontWeight: 700, margin: "0 0 20px",
                  color: quizResult.passed ? C.teal : C.red
                }}>
                  {quizResult.passed
                    ? "Passed â€” your checklist has been marked complete automatically."
                    : "This attempt was not counted â€” your checklist is unchanged. Retake the quiz to complete this requirement."}
                </p>

                {!quizResult.passed && (
                  <button
                    onClick={() => setQuizResult(null)}
                    style={{
                      width: "100%", padding: 10, borderRadius: 8, border: `1px solid ${C.signal}`,
                      background: "none", color: C.signal, fontWeight: 700, fontSize: 13, cursor: "pointer",
                      marginBottom: 8
                    }}
                  >
                    Review & Retake Quiz
                  </button>
                )}
                <button
                  onClick={() => {
                    setActiveQuiz(null);
                    loadData();
                  }}
                  style={{
                    width: "100%", padding: 10, borderRadius: 8, border: "none",
                    background: C.signal, color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer"
                  }}
                >
                  Close Quiz
                </button>
              </div>
            )}
          </Dialog>
      )}
    </div>;
}
