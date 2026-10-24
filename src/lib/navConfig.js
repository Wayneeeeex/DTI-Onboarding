// Central definition of sidebar nav items per role.
// Dashboard / My Profile / Settings are constant across every role;
// role-specific tabs are inserted between Dashboard and Profile.
//
// ADMIN, SUPERVISOR, and EMPLOYEE (Peer Partner is an employee-role
// variant, not a separate role — see employeeRoutes.js).
import {
  LayoutDashboard,
  LayoutGrid,
  Calendar,
  User,
  Users,
  Settings,
  UserPlus,
  ClipboardList,
  Video,
  Layers
} from "lucide-react";

const employeeItems = [
  { id: "modules", icon: LayoutGrid, label: "Modules" },
  { id: "checklist", icon: ClipboardList, label: "My Checklist" },
  { id: "meetings", icon: Video, label: "Meetings" },
  { id: "calendar", icon: Calendar, label: "Calendar" }
];

// Admin/developer lists are long enough to need section headers; items carry
// an optional `group` label that the Sidebar renders once per section.
// Supervisor/employee lists stay flat (no group => no headers).
const adminItems = [
  { id: "supervisees", icon: ClipboardList, label: "Employee Tracking", group: "Management" },
  { id: "supervisor-tracker", icon: Users, label: "Supervisor Tracker", group: "Management" },
  { id: "meetings", icon: Calendar, label: "Meetings & Coaching", group: "Management" },
  { id: "users", icon: UserPlus, label: "Users & Assignments", group: "Management" },
  { id: "admin-modules", icon: LayoutGrid, label: "Module Creation", group: "Onboarding" },
  { id: "phases", icon: Layers, label: "Phases & Criteria", group: "Onboarding" }
];

const supervisorItems = [
  { id: "supervisees", icon: ClipboardList, label: "Supervisee Progress" },
  { id: "meetings", icon: Calendar, label: "Meetings & Coaching" }
];

export function navItemsForRole(role) {
  const grouped = role === "ADMIN" || role === "DEVELOPER";
  let roleItems = employeeItems;
  if (role === "ADMIN") {
    roleItems = adminItems;
  } else if (role === "SUPERVISOR") {
    roleItems = supervisorItems;
  } else if (role === "DEVELOPER") {
    roleItems = [...adminItems, { id: "checklist", icon: ClipboardList, label: "My Checklist", group: "Management" }];
  }

  return [
    { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
    ...roleItems,
    { id: "profile", icon: User, label: "My Profile", ...(grouped ? { group: "Account" } : {}) },
    { id: "settings", icon: Settings, label: "Settings", ...(grouped ? { group: "Account" } : {}) }
  ];
}