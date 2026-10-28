import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../../src/lib/ThemeContext';
import { useFeedback } from '../../src/lib/feedback';
import { setSessionToken } from '../../src/lib/api';
import FeedbackProvider from '../../src/components/ui/FeedbackProvider';
import Dialog from '../../src/components/ui/Dialog';
import Input from '../../src/components/ui/Input';
import SettingsPage from '../../src/app/dashboard/SettingsPage';
import LoginView from '../../src/app/auth/LoginView';
import ChangePasswordGate from '../../src/app/auth/ChangePasswordGate';
import PrivacyNoticeModal from '../../src/components/PrivacyNoticeModal';
import PhasesPage from '../../src/app/admin/PhasesPage';
import EmployeeFixture from './employee-fixture';
import SuperviseesPage from '../../src/app/supervisor/SuperviseesPage';
import MeetingsPage from '../../src/app/supervisor/MeetingsPage';
import UsersPage from '../../src/app/admin/UsersPage';
import AdminModulesPage from '../../src/app/admin/AdminModulesPage';
import UserPdfImportDialog from '../../src/app/admin/UserPdfImportDialog';
import '../../src/index.css';

setSessionToken('desktop-ui-test-token');

function Harness() {
  const scenario = new URLSearchParams(window.location.search).get('case');
  const [open, setOpen] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(true);
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState('example');
  const [submits, setSubmits] = useState(0);
  const [confirmed, setConfirmed] = useState(0);
  const [showSettings, setShowSettings] = useState(true);
  const { notify, confirmAction, resetFeedback } = useFeedback();

  if (scenario?.startsWith('journey-')) return <EmployeeFixture scenario={scenario} />;
  if (scenario === 'reviews-admin' || scenario === 'reviews-supervisor') return <SuperviseesPage token="desktop-ui-test-token" role={scenario === 'reviews-admin' ? 'ADMIN' : 'SUPERVISOR'} />;
  if (scenario === 'meetings') return <MeetingsPage token="desktop-ui-test-token" user={{ role: 'SUPERVISOR' }} />;
  if (scenario === 'users') return <UsersPage token="desktop-ui-test-token" />;
  if (scenario === 'admin-modules') return <AdminModulesPage token="desktop-ui-test-token" />;
  if (scenario === 'pdf-upload') return <UserPdfImportDialog token="desktop-ui-test-token" onClose={() => {}} onCreated={() => {}} />;

  if (scenario === 'settings') return <>
    <button type="button" onClick={() => setShowSettings(false)}>Leave settings</button>
    {showSettings ? <SettingsPage token="desktop-ui-test-token" /> : <p>Preferences closed</p>}
  </>;
  if (scenario === 'login') return <LoginView onAuthSuccess={() => {}} />;
  if (scenario === 'phases') return <PhasesPage token="desktop-ui-test-token" />;
  if (scenario === 'password') return <>
    <button type="button">Background action</button>
    <ChangePasswordGate user={{ email: 'test@example.com' }} token="desktop-ui-test-token" onSuccess={() => {}} />
  </>;
  if (scenario === 'privacy') return <>
    <button type="button">Background action</button>
    {showPrivacy && <PrivacyNoticeModal onAcknowledge={() => setShowPrivacy(false)} />}
  </>;
  if (scenario === 'input') return <form onSubmit={event => { event.preventDefault(); setSubmits(count => count + 1); }}>
    <Input id="password" label="Password" value={value} onChange={setValue} type={visible ? 'text' : 'password'}
      suffix={<span aria-hidden="true">Eye</span>} suffixLabel={visible ? 'Hide password' : 'Show password'}
      onSuffixClick={() => setVisible(current => !current)} error="Use at least eight characters." />
    <p>Submissions: {submits}</p>
  </form>;

  return <>
    <button type="button" onClick={() => setOpen(true)}>Open dialog</button>
    <button type="button" onClick={() => notify('The change could not be saved.', 'error')}>Show error</button>
    <button type="button" onClick={() => notify('Your changes were saved.', 'success')}>Show success</button>
    <button type="button" onClick={resetFeedback}>Reset feedback</button>
    <p>Confirmed actions: {confirmed}</p>
    {open && <Dialog labelledBy="fixture-title" onClose={() => setOpen(false)} style={{ padding: 24 }}>
      <h2 id="fixture-title" tabIndex={-1} data-dialog-title>Desktop dialog</h2>
      <button type="button" onClick={async () => {
        if (await confirmAction({ title: 'Delete item?', message: 'Delete this test item?', confirmLabel: 'Delete', danger: true })) {
          setConfirmed(count => count + 1);
        }
      }}>Request deletion</button>
      <button type="button" onClick={() => notify('An action failed inside the dialog.', 'error')}>Show dialog error</button>
      <button type="button" onClick={() => setOpen(false)}>Close dialog</button>
    </Dialog>}
  </>;
}

createRoot(document.getElementById('root')).render(
  <StrictMode><ThemeProvider><FeedbackProvider><div style={{ padding: 32 }}><Harness /></div></FeedbackProvider></ThemeProvider></StrictMode>
);
