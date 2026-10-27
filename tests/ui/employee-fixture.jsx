import React, { useState } from 'react';
import ModulesPage from '../../src/app/dashboard/ModulesPage';
import DashboardPage from '../../src/app/dashboard/DashboardPage';
import ChecklistPage from '../../src/app/dashboard/ChecklistPage';
import { employee, learningModule, quizModule, employeeChecklist } from './employee-data';

export default function EmployeeFixture({ scenario }) {
  const variant = new URLSearchParams(window.location.search).get('variant');
  const [viewer, setViewer] = useState(employee.id);
  const [modules, setModules] = useState(() => [variant === 'quiz' ? quizModule : {
    ...learningModule, status: variant === 'completed' ? 'completed' : variant === 'fresh' ? 'not-started' : learningModule.status
  }]);
  const [action, setAction] = useState(null);
  const [quizStarted, setQuizStarted] = useState(false);

  if (scenario === 'journey-checklist') return <ChecklistPage token="desktop-ui-test-token" user={employee} />;
  if (scenario === 'journey-dashboard') return <>
    <DashboardPage token="desktop-ui-test-token" user={employee} modules={modules} meetings={[]}
      checklist={employeeChecklist(variant === 'pending' ? 'PENDING' : 'REJECTED_NEEDS_REVISION')}
      onNextStep={setAction} />
    {action && <output aria-label="Chosen next step">{JSON.stringify(action)}</output>}
  </>;
  return <>
    <button type="button" onClick={() => setViewer(current => current === 'employee-a' ? 'employee-b' : 'employee-a')}>Switch employee</button>
    <p>Signed in: {viewer}</p>
    <ModulesPage token="desktop-ui-test-token" userId={viewer} modules={modules} loadingModules={false}
      onStartQuiz={() => setQuizStarted(true)}
      onRefreshModules={async () => setModules(previous => previous.map(module => ({ ...module, status: 'completed' })))} />
    {quizStarted && <p role="status">Quiz assessment opened</p>}
  </>;
}
