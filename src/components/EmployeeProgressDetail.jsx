import {
  ArrowLeft,
  User,
  CheckCircle2,
  Clock3,
  AlertTriangle,
} from "lucide-react";

import { C, shadow } from "../lib/theme";

export default function EmployeeProgressDetail({
                                                 employee,
                                                 onBack,
                                               }) {
  const statusColor = {
    Completed: "#16a34a",
    "On Track": "#2563eb",
    "In Progress": "#f59e0b",
    "Needs Attention": "#dc2626",
  }[employee.status] || C.signal;

  const pendingModules =
    employee.modules?.filter(
      (m) => m.status !== "Completed"
    ) || [];

  const completedModules =
    employee.modules?.filter(
      (m) => m.status === "Completed"
    ) || [];

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      {/* Back Button */}

      <button
        onClick={onBack}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          background: "none",
          border: "none",
          color: C.signal,
          cursor: "pointer",
          fontWeight: 600,
          marginBottom: 24,
          padding: 0,
        }}
      >
        <ArrowLeft size={16} />
        Back to Supervisees
      </button>

      {/* Header */}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          marginBottom: 28,
        }}
      >
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: "50%",
            background: `${statusColor}15`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            color: statusColor,
            fontWeight: 700,
            fontSize: 22,
          }}
        >
          {employee.avatar || <User />}
        </div>

        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 800,
              color: C.midnight,
            }}
          >
            {employee.name}
          </h1>

          <div
            style={{
              color: C.slate,
              marginTop: 6,
            }}
          >
            {employee.department}
          </div>

          <div
            style={{
              marginTop: 10,
              display: "inline-block",
              padding: "6px 12px",
              borderRadius: 999,
              background: `${statusColor}15`,
              color: statusColor,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {employee.status}
          </div>
        </div>
      </div>

      {/* Progress */}

      <div
        style={{
          background: C.canvas,
          borderRadius: 18,
          padding: 24,
          border: `1px solid ${C.seaFog}`,
          boxShadow: shadow.card,
          marginBottom: 28,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: C.slate,
              textTransform: "uppercase",
            }}
          >
            Overall Progress
          </div>

          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: statusColor,
            }}
          >
            {employee.progress}%
          </div>
        </div>

        <div
          style={{
            height: 8,
            background: C.seaFog,
            borderRadius: 999,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${employee.progress}%`,
              height: "100%",
              background: statusColor,
            }}
          />
        </div>

        <div
          style={{
            marginTop: 18,
            display: "flex",
            gap: 30,
          }}
        >
          <Info
            label="Completed Modules"
            value={employee.completed}
          />

          <Info
            label="Remaining"
            value={employee.total - employee.completed}
          />

          <Info
            label="Supervisor"
            value={employee.supervisor}
          />
        </div>
      </div>

      {/* Two Columns */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 22,
        }}
      >
        {/* Completed */}

        <Section title="Completed Modules">
          {completedModules.length ? (
            completedModules.map((module, index) => (
              <ModuleRow
                key={index}
                icon={
                  <CheckCircle2
                    size={18}
                    color="#16a34a"
                  />
                }
                title={module.title}
                color="#16a34a"
              />
            ))
          ) : (
            <Empty text="No completed modules." />
          )}
        </Section>

        {/* Pending */}

        <Section title="Pending Modules">
          {pendingModules.length ? (
            pendingModules.map((module, index) => (
              <ModuleRow
                key={index}
                icon={
                  employee.status === "Needs Attention" ? (
                    <AlertTriangle
                      size={18}
                      color="#dc2626"
                    />
                  ) : (
                    <Clock3
                      size={18}
                      color="#f59e0b"
                    />
                  )
                }
                title={module.title}
                color={
                  employee.status === "Needs Attention"
                    ? "#dc2626"
                    : "#f59e0b"
                }
              />
            ))
          ) : (
            <Empty text="No pending modules." />
          )}
        </Section>
      </div>

      {/* Activity */}

      <div
        style={{
          marginTop: 30,
          background: C.canvas,
          borderRadius: 18,
          border: `1px solid ${C.seaFog}`,
          padding: 24,
          boxShadow: shadow.card,
        }}
      >
        <h3
          style={{
            marginTop: 0,
            color: C.midnight,
          }}
        >
          Recent Activity
        </h3>

        {employee.activity?.length ? (
          employee.activity.map((item, index) => (
            <div
              key={index}
              style={{
                padding: "14px 0",
                borderBottom:
                  index !== employee.activity.length - 1
                    ? `1px solid ${C.seaFog}`
                    : "none",
              }}
            >
              {item}
            </div>
          ))
        ) : (
          <Empty text="No recent activity." />
        )}
      </div>
    </div>
  );
}

/* ---------- Small Components ---------- */

function Section({ title, children }) {
  return (
    <div
      style={{
        background: C.canvas,
        borderRadius: 18,
        border: `1px solid ${C.seaFog}`,
        padding: 22,
        boxShadow: shadow.card,
      }}
    >
      <h3
        style={{
          marginTop: 0,
          marginBottom: 18,
          color: C.midnight,
        }}
      >
        {title}
      </h3>

      {children}
    </div>
  );
}

function ModuleRow({ icon, title, color }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        borderBottom: `1px solid ${C.seaFog}`,
      }}
    >
      {icon}

      <div
        style={{
          flex: 1,
          color: C.midnight,
        }}
      >
        {title}
      </div>

      <div
        style={{
          color,
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {color === "#16a34a"
          ? "Completed"
          : "Pending"}
      </div>
    </div>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          textTransform: "uppercase",
          color: C.slate,
          fontWeight: 700,
          marginBottom: 6,
        }}
      >
        {label}
      </div>

      <div
        style={{
          fontSize: 15,
          fontWeight: 700,
          color: C.midnight,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div
      style={{
        color: C.slate,
        textAlign: "center",
        padding: 20,
        fontSize: 13,
      }}
    >
      {text}
    </div>
  );
}