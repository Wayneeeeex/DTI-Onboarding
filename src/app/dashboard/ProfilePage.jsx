import { C, shadow } from "../../lib/theme";
import { initialsOf } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";

export default function ProfilePage({
  user
}) {
  const fields = [["Employee ID", user.employeeId], ["Government Email", user.email], ["Division", user.division], ["Classification Level", user.classificationLevel], ["Security Clearance", user.securityClearance], ["Start Date", user.startDate], ["Line Manager", user.lineManager], ["Office Location", user.officeLocation]];
  return <div style={{
    fontFamily: "Figtree, sans-serif"
  }}>
      <h1 style={{
      fontSize: 28,
      fontWeight: 800,
      color: C.midnight,
      letterSpacing: "-0.035em",
      margin: "0 0 24px"
    }}>
        My Profile
      </h1>
      <div style={{
      display: "grid",
      gridTemplateColumns: "300px 1fr",
      gap: 20
    }}>
        {/* avatar card */}
        <div style={{
        background: C.canvas,
        borderRadius: 20,
        boxShadow: shadow.card,
        border: `1px solid ${C.seaFog}`,
        padding: "28px 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center"
      }}>
          <div style={{
          width: 80,
          height: 80,
          borderRadius: "50%",
          background: C.midnight,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 26,
          fontWeight: 800,
          color: C.canvas,
          marginBottom: 16,
          border: `3px solid ${C.ice}`
        }}>
            {initialsOf(user.fullName)}
          </div>
          <div style={{
          fontSize: 17,
          fontWeight: 700,
          color: C.midnight,
          marginBottom: 4
        }}>
            {user.fullName}
          </div>
          <div style={{
          fontSize: 12,
          color: C.slate,
          marginBottom: 12
        }}>
            {user.role}
          </div>
          {user.onboardingStatus && <StatusBadge type={user.onboardingStatus} />}
          <div style={{
          width: "100%",
          height: 1,
          background: C.seaFog,
          margin: "20px 0"
        }} />
          <button style={{
          width: "100%",
          padding: "11px 0",
          borderRadius: 24,
          border: `1.5px solid ${C.seaFog}`,
          background: "transparent",
          color: C.midnight,
          fontFamily: "Figtree, sans-serif",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer"
        }}>
            Edit Profile
          </button>
        </div>

        {/* details grid */}
        <div style={{
        background: C.canvas,
        borderRadius: 20,
        boxShadow: shadow.card,
        border: `1px solid ${C.seaFog}`,
        padding: "28px 28px"
      }}>
          <div style={{
          fontSize: 14,
          fontWeight: 700,
          color: C.midnight,
          marginBottom: 20
        }}>
            Employment Details
          </div>
          <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "18px 32px"
        }}>
            {fields.map(([label, value]) => <div key={label}>
                <div style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.10em",
              color: C.slate,
              textTransform: "uppercase",
              marginBottom: 3
            }}>
                  {label}
                </div>
                <div style={{
              fontSize: 14,
              fontWeight: 600,
              color: C.midnight
            }}>
                  {value || "—"}
                </div>
              </div>)}
          </div>
        </div>
      </div>
    </div>;
}

