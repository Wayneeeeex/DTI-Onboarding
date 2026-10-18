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

const adminItems = [
  { id: "supervisees", icon: ClipboardList, label: "Employee Tracking" },
  { id: "supervisor-tracker", icon: Users, label: "Supervisor Tracker" },
  { id: "meetings", icon: Calendar, label: "Meetings & Coaching" },
  { id: "users", icon: UserPlus, label: "Users & Assignments" },
  { id: "admin-modules", icon: LayoutGrid, label: "Module Creation" },
  { id: "phases", icon: Layers, label: "Phases & Criteria" }
];

const supervisorItems = [
  { id: "supervisees", icon: ClipboardList, label: "Supervisee Progress" },
  { id: "meetings", icon: Calendar, label: "Meetings & Coaching" }
];

export function navItemsForRole(role) {
  let roleItems = employeeItems;
  if (role === "ADMIN") {
    roleItems = adminItems;
  } else if (role === "SUPERVISOR") {
    roleItems = supervisorItems;
  } else if (role === "DEVELOPER") {
    roleItems = [...adminItems, { id: "checklist", icon: ClipboardList, label: "My Checklist" }];
  }

  return [
    { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
    ...roleItems,
    { id: "profile", icon: User, label: "My Profile" },
    { id: "settings", icon: Settings, label: "Settings" }
  ];
}