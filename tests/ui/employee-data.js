export const employee = {
  id: 'employee-a', fullName: 'Test Employee', email: 'test@example.com', role: 'EMPLOYEE',
  mustChangePassword: false, progressPercent: 25, stepsComplete: 1, stepsTotal: 4, startDate: '2026-10-01'
};

export const learningModule = {
  id: 'reading-guide', title: 'Welcome guide', description: 'Learn about your new workplace.',
  type: 'TEXT_CONTENT', status: 'in-progress', order: 1,
  content: { lessons: [
    { title: 'Start here', notes: 'Introduction to onboarding.' },
    { title: 'Our services', notes: 'The work we do.' },
    { title: 'Next steps', notes: 'Prepare to finish the module.' }
  ] }
};

export const quizModule = {
  id: 'quiz-guide', title: 'Orientation quiz', type: 'QUIZ', status: 'in-progress', order: 2,
  content: { lessons: [{ title: 'Quiz preparation' }, { title: 'Assessment guidance' }] }
};

export function employeeChecklist(status = 'NOT_STARTED') {
  return [{
    id: 'current-phase', name: 'Preparation', description: 'Prepare for onboarding.', order: 1, isCurrent: true,
    requirements: [{ id: 'req-identity', title: 'Identity document', type: 'DOCUMENT_UPLOAD', status,
      feedback: status === 'REJECTED_NEEDS_REVISION' ? 'Please upload a clearer copy.' : null }],
    criteria: [{ id: 'review-identity', type: 'REQUIREMENT_APPROVED', targetRef: 'req-identity',
      requirementTitle: 'Identity document', isMet: status === 'APPROVED', details: 'Document review' }],
    completedCrits: status === 'APPROVED' ? 1 : 0, totalCrits: 1
  }];
}
