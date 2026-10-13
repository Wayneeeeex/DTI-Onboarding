import { useState } from "react";
import { C, shadow } from "../../lib/theme";
import { initialsOf, formatShortDate } from "../../lib/utils";
import StatusBadge from "../../components/ui/StatusBadge";

export default function ProfilePage({ user, onSaveProfile }) {
  // 1. Initialize component state structures
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    fullName: user.fullName || "",
    division: user.division || "",
    officeLocation: user.officeLocation || "",
  });

  // 2. Capture field input updates smoothly
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // 3. Dispatch changes upward on submit execution
  const handleSave = () => {
    if (onSaveProfile) {
      onSaveProfile(formData);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    // Revert form state back to original user data values
    setFormData({
      fullName: user.fullName || "",
      division: user.division || "",
      officeLocation: user.officeLocation || "",
    });
    setIsEditing(false);
  };

  // Immutable system values that regular users shouldn't manually rewrite
  const systemFields = [
    ["Employee ID", user.employeeId],
    ["Government Email", user.email],
    ["Classification Level", user.classificationLevel],
    ["Security Clearance", user.securityClearance],
    ["Start Date", user.startDate ? formatShortDate(user.startDate) : "Not yet set"],
    ["Line Manager", user.lineManager],
  ];

  // Input configuration mapping for editable fields
  const editableFields = [
    { label: "Division", name: "division", value: formData.division },
    { label: "Office Location", name: "officeLocation", value: formData.officeLocation },
  ];

  // Reusable input style object to keep inline layout clean
  const inputStyle = {
    width: "100%",
    padding: "8px 12px",
    borderRadius: "6px",
    border: `1px solid ${C.seaFog}`,
    fontFamily: "Figtree, sans-serif",
    fontSize: "14px",
    fontWeight: "500",
    color: C.midnight,
    background: C.canvas,
    boxSizing: "border-box",
    marginTop: "4px"
  };

  return (
    <div style={{ fontFamily: "Figtree, sans-serif" }}>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: C.midnight, letterSpacing: "-0.035em", margin: "0 0 24px" }}>
        My Profile
      </h1>
      <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 20 }}>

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
            width: 80, height: 80, borderRadius: "50%", background: C.midnight,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 26, fontWeight: 800, color: C.canvas, marginBottom: 16, border: `3px solid ${C.ice}`
          }}>
            {initialsOf(isEditing ? formData.fullName : user.fullName)}
          </div>

          {isEditing ? (
            <div style={{ width: "100%", marginBottom: 12 }}>
              <input
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleInputChange}
                style={{ ...inputStyle, textAlign: "center", fontWeight: 700 }}
                placeholder="Full Name"
              />
              {/* Role is a fixed system value (Prisma enum), not free text —
                  shown read-only here instead of an editable input so it can't
                  be mistaken for something the user can change. */}
              <div style={{
                textAlign: "center",
                fontSize: 12,
                color: C.slate,
                marginTop: 10,
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase"
              }}>
                {user.role}
              </div>
            </div>
          ) : (
            <>
              <div style={{ fontSize: 17, fontWeight: 700, color: C.midnight, marginBottom: 4 }}>
                {user.fullName}
              </div>
              <div style={{ fontSize: 12, color: C.slate, marginBottom: 12 }}>
                {user.role}
              </div>
            </>
          )}

          {user.onboardingStatus && <StatusBadge type={user.onboardingStatus} />}
          <div style={{ width: "100%", height: 1, background: C.seaFog, margin: "20px 0" }} />

          {isEditing ? (
            <div style={{ display: "flex", gap: 8, width: "100%" }}>
              <button
                onClick={handleSave}
                style={{
                  flex: 1, padding: "11px 0", borderRadius: 24, border: "none",
                  background: C.midnight, color: C.canvas, fontFamily: "Figtree, sans-serif",
                  fontSize: 13, fontWeight: 600, cursor: "pointer"
                }}
              >
                Save
              </button>
              <button
                onClick={handleCancel}
                style={{
                  flex: 1, padding: "11px 0", borderRadius: 24, border: `1.5px solid ${C.seaFog}`,
                  background: "transparent", color: C.slate, fontFamily: "Figtree, sans-serif",
                  fontSize: 13, fontWeight: 600, cursor: "pointer"
                }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              style={{
                width: "100%", padding: "11px 0", borderRadius: 24, border: `1.5px solid ${C.seaFog}`,
                background: "transparent", color: C.midnight, fontFamily: "Figtree, sans-serif",
                fontSize: 13, fontWeight: 600, cursor: "pointer"
              }}
            >
              Edit Profile
            </button>
          )}
        </div>

        {/* details grid */}
        <div style={{
          background: C.canvas,
          borderRadius: 20,
          boxShadow: shadow.card,
          border: `1px solid ${C.seaFog}`,
          padding: "28px 28px"
        }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.midnight, marginBottom: 20 }}>
            Employment Details
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "18px 32px" }}>

            {/* Render read-only administrative fields */}
            {systemFields.map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.10em", color: C.slate, textTransform: "uppercase", marginBottom: 3 }}>
                  {label}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: C.midnight, padding: "4px 0" }}>
                  {value || "—"}
                </div>
              </div>
            ))}

            {/* Render editable fields contextually based on mode */}
            {editableFields.map(({ label, name, value }) => (
              <div key={name}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.10em", color: C.slate, textTransform: "uppercase", marginBottom: 3 }}>
                  {label}
                </div>
                {isEditing ? (
                  <input
                    type="text"
                    name={name}
                    value={value}
                    onChange={handleInputChange}
                    style={inputStyle}
                  />
                ) : (
                  <div style={{ fontSize: 14, fontWeight: 600, color: C.midnight, padding: "4px 0" }}>
                    {(name === "division" ? user.division : user.officeLocation) || "—"}
                  </div>
                )}
              </div>
            ))}

          </div>
        </div>

      </div>
    </div>
  );
}