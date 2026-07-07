import { useState } from "react";
import { C } from "../../lib/theme";
import Sidebar from "../../components/layout/Sidebar";
import TopNav from "../../components/layout/TopNav";
import DashboardPage from "./DashboardPage";
import ProfilePage from "./ProfilePage";
import SettingsPage from "./SettingsPage";

const pageNames = {
  dashboard: "Onboarding Dashboard",
  profile: "My Profile",
  settings: "Account Settings"
};

export default function DashboardView({
  user,
  token,
  onLogout
}) {
  const [activePage, setActivePage] = useState("dashboard");
  const content = {
    dashboard: <DashboardPage user={user} token={token} />,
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
      <Sidebar active={activePage} onNav={setActivePage} onLogout={onLogout} user={user} token={token} />

      <div style={{
      flex: 1,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden"
    }}>
        <TopNav pageName={pageNames[activePage]} user={user} />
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
    </div>;
}
