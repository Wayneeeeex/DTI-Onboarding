import { useState, useMemo } from "react";
import {
  Search,
  Users,
  CheckCircle2,
  Clock3,
  AlertTriangle,
} from "lucide-react";

import { C, shadow } from "../../lib/theme";
import SuperviseeCard from "../../components/SuperviseeCard";
import EmployeeProgressDetail from "../../components/EmployeeProgressDetail";

export default function SuperviseeProgressPage() {
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Dummy data
  const employees = [
    {
      id: 1,
      name: "Juan Dela Cruz",
      department: "Information Technology",
      supervisor: "Maria Santos",
      progress: 84,
      status: "On Track",
      completed: 7,
      total: 9,
      avatar: "JD",
      modules: [
        { title: "Company Orientation", status: "Completed" },
        { title: "Workplace Policies", status: "Completed" },
        { title: "Benefits Enrollment", status: "Pending" },
        { title: "Employee ID Submission", status: "Pending" },
      ],
      activity: [
        "Completed Workplace Policies",
        "Submitted Employee ID",
        "Viewed Company Handbook",
      ],
    },
    {
      id: 2,
      name: "Maria Reyes",
      department: "Finance",
      supervisor: "Maria Santos",
      progress: 100,
      status: "Completed",
      completed: 9,
      total: 9,
      avatar: "MR",
      modules: [],
      activity: [
        "Finished all onboarding modules",
      ],
    },
    {
      id: 3,
      name: "John Cruz",
      department: "HR",
      supervisor: "Maria Santos",
      progress: 48,
      status: "In Progress",
      completed: 4,
      total: 9,
      avatar: "JC",
      modules: [],
      activity: [
        "Completed Company Orientation",
      ],
    },
    {
      id: 4,
      name: "Angela Garcia",
      department: "Administration",
      supervisor: "Maria Santos",
      progress: 20,
      status: "Needs Attention",
      completed: 2,
      total: 9,
      avatar: "AG",
      modules: [],
      activity: [],
    },
  ];

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const matchesSearch =
        employee.name.toLowerCase().includes(search.toLowerCase()) ||
        employee.department.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || employee.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [employees, search, statusFilter]);

  const summary = {
    total: employees.length,
    completed: employees.filter((e) => e.status === "Completed").length,
    progress: employees.filter((e) => e.status === "In Progress").length,
    overdue: employees.filter((e) => e.status === "Needs Attention").length,
  };

  if (selectedEmployee) {
    return (
      <EmployeeProgressDetail
        employee={selectedEmployee}
        onBack={() => setSelectedEmployee(null)}
      />
    );
  }

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1
          style={{
            fontSize: 24,
            fontWeight: 800,
            color: C.midnight,
            margin: "0 0 6px",
          }}
        >
          Supervisee Progress
        </h1>

        <p
          style={{
            color: C.slate,
            fontSize: 13,
            margin: 0,
          }}
        >
          Monitor the onboarding progress of employees assigned to you.
        </p>
      </div>

      {/* Summary Cards */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4,1fr)",
          gap: 18,
          marginBottom: 28,
        }}
      >
        <SummaryCard
          title="Employees"
          value={summary.total}
          icon={<Users size={18} />}
          color="#2563eb"
        />

        <SummaryCard
          title="Completed"
          value={summary.completed}
          icon={<CheckCircle2 size={18} />}
          color="#16a34a"
        />

        <SummaryCard
          title="In Progress"
          value={summary.progress}
          icon={<Clock3 size={18} />}
          color="#f59e0b"
        />

        <SummaryCard
          title="Needs Attention"
          value={summary.overdue}
          icon={<AlertTriangle size={18} />}
          color="#dc2626"
        />
      </div>

      {/* Search & Filter */}

      <div
        style={{
          display: "flex",
          gap: 16,
          marginBottom: 28,
          alignItems: "center",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: C.canvas,
            border: `1px solid ${C.seaFog}`,
            borderRadius: 14,
            padding: "10px 14px",
          }}
        >
          <Search size={18} color={C.slate} />

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee..."
            style={{
              border: "none",
              outline: "none",
              flex: 1,
              fontSize: 14,
              background: "transparent",
            }}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: "10px 16px",
            borderRadius: 12,
            border: `1px solid ${C.seaFog}`,
            background: C.canvas,
            fontFamily: "Figtree",
          }}
        >
          <option>All</option>
          <option>Completed</option>
          <option>In Progress</option>
          <option>On Track</option>
          <option>Needs Attention</option>
        </select>
      </div>

      {/* Employee Cards */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3,1fr)",
          gap: 18,
        }}
      >
        {filteredEmployees.map((employee) => (
          <SuperviseeCard
            key={employee.id}
            employee={employee}
            onOpen={setSelectedEmployee}
          />
        ))}
      </div>
    </div>
  );
}

function SummaryCard({ title, value, icon, color }) {
  return (
    <div
      style={{
        background: C.canvas,
        borderRadius: 18,
        padding: 22,
        border: `1px solid ${C.seaFog}`,
        boxShadow: shadow.card,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 18,
        }}
      >
        <div
          style={{
            color: C.slate,
            fontSize: 12,
            fontWeight: 700,
            textTransform: "uppercase",
          }}
        >
          {title}
        </div>

        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: `${color}15`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            color,
          }}
        >
          {icon}
        </div>
      </div>

      <div
        style={{
          fontSize: 34,
          fontWeight: 800,
          color: C.midnight,
        }}
      >
        {value}
      </div>
    </div>
  );
}