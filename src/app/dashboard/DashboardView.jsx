import { useState, useEffect } from "react";
import { C } from "../../lib/theme";
import { api } from "../../lib/api";
import Sidebar from "../../components/layout/Sidebar";
import TopNav from "../../components/layout/TopNav";
import CalendarPage from "./CalendarPage";
import ChatWidget from "../../components/ChatWidget";
import ModuleDetailSheet from "../../components/ModuleDetailSheet";
import DashboardPage from "./DashboardPage";
import ModulesPage from "./ModulesPage";
import ProfilePage from "./ProfilePage";
import SettingsPage from "./SettingsPage";
import SuperviseeProgressPage from "./SuperviseeProgressPage";

const pageNames = {
  dashboard: "Onboarding Dashboard",
  modules: "Onboarding Modules",
  superviseeProgress: "Supervisee Progress",
  calendar: "Calendar",
  profile: "My Profile",
  settings: "Account Settings"
};

export default function DashboardView({
  user,
  token,
  onLogout
}) {
  const [activePage, setActivePage] = useState("dashboard");

  // Shared modules data — fetched once here so the Dashboard and the
  // Modules page never get out of sync or fetch twice.
  const [modules, setModules] = useState([]);
  const [loadingModules, setLoadingModules] = useState(true);
  const [modulesError, setModulesError] = useState(null);
  const canViewSuperviseeProgress =
    ["ADMIN", "SUPERVISOR"].includes(user?.role);
  useEffect(() => {
    if (
      activePage === "superviseeProgress" &&
      !canViewSuperviseeProgress
    ) {
      setActivePage("dashboard");
    }
  }, [activePage, canViewSuperviseeProgress]);


  const DUMMY_MODULES = [
    {
      id: "dummy-1",
      title: "Employee ID Submission",
      desc: "Upload a valid government ID to complete your identity verification step.",
      status: "action-required",
      progress: 20,
      iconKey: "shield",
      dueLabel: "Due in 2 days",
      dueDate: "2026-07-08",
      tasks: ["Upload front of ID", "Upload back of ID", "Confirm details match records"]
    },
    {
      id: "dummy-2",
      title: "Company Orientation",
      desc: "Watch the orientation video series covering DTI Region XI's mission, structure, and policies.",
      status: "in-progress",
      progress: 60,
      iconKey: "building",
      dueLabel: "Due in 5 days",
      tasks: ["Watch welcome video", "Watch org structure video", "Take short quiz"]
    },
    {
      id: "dummy-3",
      title: "Benefits Enrollment",
      desc: "Review and select your government-mandated and company-provided benefits.",
      status: "completed",
      progress: 100,
      iconKey: "star",
      dueLabel: "Completed",
      tasks: ["Review HMO options", "Submit beneficiary form", "Confirm enrollment"]
    }
  ];

  useEffect(() => {
    let cancelled = false;
    async function loadModules() {
      setLoadingModules(true);
      setModulesError(null);
      try {
        // Ready to hit: GET /api/onboarding/modules
        const {
          modules: fetched
        } = await api.onboarding.getModules(token);
        if (!cancelled) setModules(fetched || []);
      } catch (err) {
        console.warn("[onboarding] modules endpoint unavailable:", err);
        if (!cancelled) setModules(DUMMY_MODULES) //setModulesError("We couldn't load your onboarding modules. Please try again shortly.");
      } finally {
        if (!cancelled) setLoadingModules(false);
      }
    }
    loadModules();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // The bottom sheet — opened from a module card on the Dashboard only.
  const [selectedModule, setSelectedModule] = useState(null);
  // When "View Full Details" is used from the sheet, jump to the Modules
  // page and land directly on that module's full detail view.
  const [focusModuleId, setFocusModuleId] = useState(null);

  function handleViewFullDetails(mod) {
    setSelectedModule(null);
    setFocusModuleId(mod.id);
    setActivePage("modules");
  }

  const content = {
    dashboard: <DashboardPage user={user} modules={modules} loadingModules={loadingModules} modulesError={modulesError} onOpenModule={setSelectedModule} onViewAllModules={() => setActivePage("modules")} />,
    modules: <ModulesPage modules={modules} loadingModules={loadingModules} modulesError={modulesError} initialSelectedId={focusModuleId} onFocusHandled={() => setFocusModuleId(null)} />,
    superviseeProgress: canViewSuperviseeProgress ? (

      <SuperviseeProgressPage

        user={user}

        token={token}

      />

    ) : null,

    calendar: <CalendarPage modules={modules} />,
    profile: <ProfilePage user={user} />,
    settings: <SettingsPage token={token} />
  };
  return <div style={{
    display: "flex",
    height: "100vh",
    background: C.bg,
    fontFamily: "Figtree, sans-serif",
    overflow: "hidden"
  }}>
      <Sidebar active={activePage} onNav={setActivePage} user={user} />

      <div style={{
      flex: 1,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden"
    }}>
        <TopNav pageName={pageNames[activePage]} user={user} onLogout={onLogout} />
        <main style={{
        flex: 1,
        overflowY: "auto",
        padding: "28px 32px 48px"
      }}>
          <div style={{
          maxWidth: 1200,
          margin: "0 auto"
        }}>
            {content[activePage]}
          </div>
        </main>
      </div>

      <ChatWidget user={user} token={token} />

      <ModuleDetailSheet module={selectedModule} onClose={() => setSelectedModule(null)} onViewFullDetails={handleViewFullDetails} />
    </div>;
}