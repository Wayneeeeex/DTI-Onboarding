const statusOf = value => String(value || '').toUpperCase().replace(/-/g, '_');
const localDate = value => new Date(typeof value === 'string' ? value.replace(' ', 'T') : value);

export function greetingForTime(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export function requirementStatusLabel(status, type) {
  return {
    NOT_STARTED: type === 'MODULE_COMPLETION' ? 'Not completed' : 'Not submitted',
    PENDING: 'Awaiting review',
    REJECTED_NEEDS_REVISION: 'Changes requested',
    APPROVED: 'Approved'
  }[statusOf(status)] || 'Status unavailable';
}

export function upcomingMeetings(meetings, now = new Date()) {
  return meetings.filter(meeting => !meeting.completedAt &&
    ['SCHEDULED', 'POSTPONED'].includes(statusOf(meeting.status || 'SCHEDULED')) &&
    localDate(meeting.scheduledAt) >= now)
    .sort((left, right) => localDate(left.scheduledAt) - localDate(right.scheduledAt));
}

export function selectNextStep({ modules = [], checklist = [], meetings = [], now = new Date() }) {
  const phases = [...checklist].sort((left, right) => left.order - right.order);
  const current = phases.find(phase => phase.isCurrent) || phases[0];
  const accessible = phases.filter(phase => phase.order <= (current?.order ?? 0));
  const requirements = accessible.flatMap(phase => phase.requirements || []);
  const linked = new Set();
  const availableLinks = new Set();
  for (const phase of phases) {
    const ids = [...(phase.requirements || []).map(requirement => requirement.moduleId),
      ...(phase.criteria || []).filter(criterion => criterion.type === 'MODULE_COMPLETED').map(criterion => criterion.targetRef)].filter(Boolean);
    ids.forEach(id => {
      linked.add(id);
      if (accessible.includes(phase)) availableLinks.add(id);
    });
  }
  const availableModules = [...modules].filter(module =>
    statusOf(module.status) !== 'LOCKED' && (!module.openAt || localDate(module.openAt) <= now) &&
    (!linked.has(module.id) || availableLinks.has(module.id)))
    .sort((left, right) => (left.order || 0) - (right.order || 0));

  const revision = requirements.find(requirement => statusOf(requirement.status) === 'REJECTED_NEEDS_REVISION');
  if (revision) return {
    kind: 'revision', title: revision.title,
    description: revision.feedback || 'Your reviewer requested changes. Check the feedback and update your submission.',
    label: 'Review requested changes', target: 'checklist', requirementId: revision.id
  };
  const urgentModule = availableModules.find(module => statusOf(module.status) === 'ACTION_REQUIRED');
  if (urgentModule) return {
    kind: 'revision', title: urgentModule.title, description: 'Review the requested changes in your checklist.',
    label: 'Review requested changes', target: 'checklist'
  };
  const inProgress = availableModules.find(module => statusOf(module.status) === 'IN_PROGRESS');
  if (inProgress) return {
    kind: 'module', title: inProgress.title, description: 'Continue your unfinished learning activity.',
    label: inProgress.type === 'QUIZ' ? 'Open quiz' : 'Continue learning', target: 'modules', moduleId: inProgress.id
  };
  const submission = requirements.find(requirement => statusOf(requirement.status) === 'NOT_STARTED' &&
    !['MODULE_COMPLETION', 'MEETING_ATTENDANCE'].includes(requirement.type));
  if (submission) return {
    kind: 'requirement', title: submission.title, description: 'Complete this task in your current onboarding phase.',
    label: 'Open required task', target: 'checklist', requirementId: submission.id
  };
  const nextModule = availableModules.find(module => statusOf(module.status) !== 'COMPLETED');
  if (nextModule) return {
    kind: 'module', title: nextModule.title, description: 'This learning activity is available to start.',
    label: nextModule.type === 'QUIZ' ? 'Take quiz' : 'Start learning', target: 'modules', moduleId: nextModule.id
  };
  const meeting = upcomingMeetings(meetings, now)[0];
  if (meeting) return {
    kind: 'meeting', title: 'Prepare for your next meeting',
    description: `Scheduled for ${localDate(meeting.scheduledAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`,
    label: 'View meeting details', target: 'meetings'
  };
  if (requirements.some(requirement => statusOf(requirement.status) === 'PENDING')) return {
    kind: 'waiting', title: 'Your submissions are awaiting review',
    description: 'Your onboarding team will review them. You only need to replace a submission if changes are requested.',
    label: 'View submissions', target: 'checklist'
  };
  const criteria = accessible.flatMap(phase => phase.criteria || []);
  if (criteria.some(criterion => !criterion.isMet)) return {
    kind: 'checklist', title: 'Review your remaining onboarding steps',
    description: 'Your checklist shows the tasks you can complete and the steps your onboarding team confirms.',
    label: 'Open checklist', target: 'checklist'
  };
  const allRequirements = phases.flatMap(phase => phase.requirements || []);
  const allCriteria = phases.flatMap(phase => phase.criteria || []);
  const hasWork = modules.length + allRequirements.length + allCriteria.length > 0;
  if (hasWork && modules.every(module => statusOf(module.status) === 'COMPLETED') &&
      allRequirements.every(requirement => statusOf(requirement.status) === 'APPROVED') &&
      allCriteria.every(criterion => criterion.isMet)) return {
    kind: 'complete', title: 'Your assigned onboarding steps are complete',
    description: 'You can revisit your checklist to review your completed work.', label: 'Review checklist', target: 'checklist'
  };
  return {
    kind: 'waiting', title: hasWork ? 'No new actions are available yet' : 'Your next step will appear here',
    description: hasWork ? 'Some activities become available in a later phase or on their scheduled date.' : 'Your onboarding team will assign your tasks here.',
    label: 'View checklist', target: 'checklist'
  };
}
