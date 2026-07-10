import { User, ChevronRight } from "lucide-react";
import { C, shadow } from "../lib/theme";

export default function SuperviseeCard({ employee, onOpen }) {
  const statusColor = {
    Completed: "#16a34a",
    "On Track": "#2563eb",
    "In Progress": "#f59e0b",
    "Needs Attention": "#dc2626",
  }[employee.status] || C.signal;

  return (
    <div
      onClick={() => onOpen(employee)}
      style={{
        background: C.canvas,
        border: `1px solid ${C.seaFog}`,
        borderRadius: 20,
        padding: 22,
        cursor: "pointer",
        boxShadow: shadow.card,
        transition: "all .25s ease",
        display: "flex",
        flexDirection: "column",
        gap: 18,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-4px)";
        e.currentTarget.style.boxShadow = shadow.lg || "0 18px 40px rgba(0,0,0,.12)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = shadow.card;
      }}
    >
      {/* Header */}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: `${statusColor}15`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: statusColor,
            fontWeight: 700,
            fontSize: 16,
            overflow: "hidden",
          }}
        >
          {employee.avatar ? (
            employee.avatar
          ) : (
            <User size={22} />
          )}
        </div>

        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: C.midnight,
              marginBottom: 4,
            }}
          >
            {employee.name}
          </div>

          <div
            style={{
              fontSize: 13,
              color: C.slate,
            }}
          >
            {employee.department}
          </div>
        </div>
      </div>

      {/* Status Badge */}

      <div
        style={{
          display: "inline-flex",
          width: "fit-content",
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

      {/* Progress */}

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: 8,
          }}
        >
          <span
            style={{
              fontSize: 12,
              color: C.slate,
              fontWeight: 600,
            }}
          >
            Overall Progress
          </span>

          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: statusColor,
            }}
          >
            {employee.progress}%
          </span>
        </div>

        <div
          style={{
            height: 8,
            borderRadius: 999,
            background: C.seaFog,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${employee.progress}%`,
              height: "100%",
              background: statusColor,
              borderRadius: 999,
              transition: "width .4s ease",
            }}
          />
        </div>
      </div>

      {/* Statistics */}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 13,
        }}
      >
        <div>
          <div
            style={{
              color: C.slate,
              marginBottom: 4,
            }}
          >
            Completed
          </div>

          <div
            style={{
              fontWeight: 700,
              color: C.midnight,
            }}
          >
            {employee.completed}
          </div>
        </div>

        <div>
          <div
            style={{
              color: C.slate,
              marginBottom: 4,
            }}
          >
            Remaining
          </div>

          <div
            style={{
              fontWeight: 700,
              color: C.midnight,
            }}
          >
            {employee.total - employee.completed}
          </div>
        </div>
      </div>

      {/* Supervisor */}

      <div
        style={{
          borderTop: `1px solid ${C.seaFog}`,
          paddingTop: 14,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              color: C.slate,
              textTransform: "uppercase",
              fontWeight: 700,
              marginBottom: 4,
            }}
          >
            Supervisor
          </div>

          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: C.midnight,
            }}
          >
            {employee.supervisor}
          </div>
        </div>

        <ChevronRight
          size={18}
          color={C.slate}
        />
      </div>
    </div>
  );
}