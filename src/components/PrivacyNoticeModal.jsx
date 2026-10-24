import { ExternalLink } from "lucide-react";
import { C, shadow } from "../lib/theme";
import logo from "../assets/logo.png";

export const STORAGE_KEY = "dti_dpa_notice_ack";

export default function PrivacyNoticeModal({ onAcknowledge }) {
  const linkStyle = {
    color: C.signalText,
    fontWeight: 600,
    textDecoration: "underline"
  };

  const sectionTitleStyle = {
    fontSize: 13,
    fontWeight: 800,
    color: C.midnight,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    margin: "18px 0 6px"
  };

  const bodyTextStyle = {
    fontSize: 13,
    lineHeight: 1.65,
    color: C.slate,
    margin: "0 0 6px"
  };

  const rights = [
    "Be informed whether their personal data is being processed",
    "Access their personal data and request a copy",
    "Rectify inaccurate or incomplete personal data",
    "Object to the processing of their personal data",
    "Suspend or withdraw consent to processing",
    "Request erasure or blocking of their personal data",
    "Be indemnified for damages sustained due to inaccurate, incomplete, outdated, false, unlawfully obtained or unauthorized use of personal data"
  ];

  return (
    <>
      {/* barrier — not clickable: consent must be explicit */}
      <div style={{
        position: "fixed",
        inset: 0,
        background: "rgba(11,54,88,0.42)",
        zIndex: 1400
      }} />

      {/* centered consent panel */}
      <div style={{
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        background: C.canvas,
        borderRadius: 20,
        boxShadow: shadow.xxl,
        zIndex: 1401,
        maxWidth: 560,
        width: "calc(100% - 32px)",
        maxHeight: "84vh",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Figtree, sans-serif",
        overflow: "hidden"
      }}>
        {/* header */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "20px 24px 16px",
          borderBottom: `1px solid ${C.seaFog}`,
          flexShrink: 0
        }}>
          <div style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            background: C.tealTint,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <img src={logo} alt="DTI logo" style={{ width: 30, height: 30, objectFit: "contain" }} />
          </div>
          <div>
            <h2 style={{
              fontSize: 17,
              fontWeight: 800,
              color: C.midnight,
              margin: 0,
              letterSpacing: "-0.02em"
            }}>
              Privacy Notice
            </h2>
            <p style={{
              fontSize: 12,
              color: C.slate,
              margin: "2px 0 0"
            }}>
              Republic Act No. 10173 — Data Privacy Act of 2012
            </p>
          </div>
        </div>

        {/* scrollable body */}
        <div style={{ padding: "4px 24px 20px", overflowY: "auto" }}>
          <p style={{ ...bodyTextStyle, marginTop: 14 }}>
            In accordance with Republic Act No. 10173, otherwise known as the
            Data Privacy Act of 2012, we are committed to protecting the
            personal data you provide through this onboarding system.
          </p>

          <p style={sectionTitleStyle}>What we collect</p>
          <p style={bodyTextStyle}>
            This system processes personal information such as your name, email
            address, employee ID, division, official start date, onboarding
            progress, and related documents you or your supervisors submit.
          </p>

          <p style={sectionTitleStyle}>Why we process it</p>
          <p style={bodyTextStyle}>
            Your data is used solely for legitimate onboarding and HR
            administration purposes — tracking your onboarding journey,
            scheduling meetings and coaching sessions, and maintaining records
            required for your employment at DTI.
          </p>

          <p style={sectionTitleStyle}>Your rights</p>
          <p style={{ ...bodyTextStyle, marginBottom: 8 }}>
            Under RA 10173, you have the right to:
          </p>
          <ul style={{
            margin: "0 0 6px",
            paddingLeft: 20,
            fontSize: 13,
            lineHeight: 1.65,
            color: C.slate
          }}>
            {rights.map((right, i) => (
              <li key={i} style={{ marginBottom: 4 }}>{right}</li>
            ))}
          </ul>
          <p style={bodyTextStyle}>
            Exercising any of these rights may be done through your HR /
            administrator, who will respond to your request within the time
            frames prescribed by the Act.
          </p>

          <p style={sectionTitleStyle}>Data security</p>
          <p style={bodyTextStyle}>
            Your personal data is kept with reasonable administrative,
            technical, and physical safeguards, and is retained only for as
            long as necessary to fulfill the purposes stated above or as
            required by law.
          </p>

          <p style={sectionTitleStyle}>Full text</p>
          <p style={bodyTextStyle}>
            The complete text of RA 10173 is available from the{" "}
            <a
              href="https://www.officialgazette.gov.ph/2012/08/15/republic-act-no-10173/"
              target="_blank"
              rel="noreferrer noopener"
              style={linkStyle}
            >
              Official Gazette <ExternalLink size={11} style={{ display: "inline", verticalAlign: "middle", marginLeft: 2 }} />
            </a>.
          </p>
        </div>

        {/* consent action */}
        <div style={{
          padding: "14px 24px 20px",
          borderTop: `1px solid ${C.seaFog}`,
          flexShrink: 0
        }}>
          <button
            onClick={onAcknowledge}
            style={{
              width: "100%",
              padding: "13px 16px",
              border: "none",
              borderRadius: 12,
              background: C.signal,
              color: C.white,
              fontSize: 14,
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer"
            }}
          >
            I have read and acknowledge this privacy notice
          </button>
          <p style={{
            fontSize: 11,
            color: C.slate,
            textAlign: "center",
            margin: "8px 0 0"
          }}>
            By proceeding, you consent to the collection and processing of your
            personal data as described above.
          </p>
        </div>
      </div>
    </>
  );
}
