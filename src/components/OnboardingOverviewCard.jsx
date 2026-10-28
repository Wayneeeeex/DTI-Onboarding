import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, ClipboardList, Layers, Play } from 'lucide-react';
import { formatShortDate } from '../lib/utils';

export default function OnboardingOverviewCard({
  user, currentPhase, hasWork, urgentCount, loading, error, nextStep,
  onChecklist, onUrgent, onContinue
}) {
  const progress = !loading && !error && hasWork && Number.isFinite(user.progressPercent)
    ? Math.max(0, Math.min(100, user.progressPercent)) : null;
  const hasStepCounts = !loading && !error && Number.isFinite(user.stepsComplete) &&
    Number.isFinite(user.stepsTotal) && user.stepsTotal > 0 && user.stepsComplete >= 0 && user.stepsComplete <= user.stepsTotal;
  const complete = progress === 100 && nextStep.kind === 'complete';
  const needsAttention = !loading && !error && urgentCount > 0;
  const StatusIcon = needsAttention || error ? AlertCircle : complete ? CheckCircle2 : Layers;
  const status = loading ? 'Updating your status' : error ? 'Status unavailable' : needsAttention
    ? `${urgentCount} item${urgentCount === 1 ? '' : 's'} need${urgentCount === 1 ? 's' : ''} attention`
    : complete ? 'Assigned steps complete' : hasWork ? 'Onboarding in progress' : 'Waiting for assignments';
  const description = loading ? 'We’re bringing together your latest onboarding status.'
    : error ? 'Your latest status could not be loaded. You can still open your checklist to review your onboarding.'
      : needsAttention ? 'Review requested changes and meeting follow-ups so you know what needs your attention next.'
        : complete ? 'Your currently assigned steps are complete. Your checklist and learning resources are here whenever you need them.'
          : hasWork ? 'One place for your documents, learning activities and team check-ins. See what’s done and what comes next.'
            : 'Your onboarding team will add your required steps here. Your checklist will keep everything in one place.';

  return <section className="onboarding-overview" aria-labelledby="onboarding-overview-title"
    data-attention={needsAttention || undefined} aria-busy={loading || undefined}>
    <div className="onboarding-overview__main">
      <div className="onboarding-overview__heading">
        <span className="onboarding-overview__icon" aria-hidden="true"><ClipboardList size={22} /></span>
        <span className="onboarding-overview__eyebrow">Your onboarding</span>
      </div>
      <h2 id="onboarding-overview-title">Your onboarding journey</h2>
      <p className="onboarding-overview__description">{description}</p>

      <dl className="onboarding-overview__details">
        <div>
          <dt><Layers size={14} aria-hidden="true" /> Current phase</dt>
          <dd>{loading ? 'Loading…' : error ? 'Unavailable' : currentPhase?.name || (complete ? 'Assigned steps complete' : 'Not yet assigned')}</dd>
        </div>
        <div>
          <dt><CalendarDays size={14} aria-hidden="true" /> Official start date</dt>
          <dd>{user.startDate ? formatShortDate(user.startDate) : 'Not yet set'}</dd>
        </div>
      </dl>

      <div className="onboarding-overview__actions">
        <button type="button" className="onboarding-overview__primary" disabled={loading || !(needsAttention ? onUrgent : onChecklist)}
          onClick={needsAttention ? onUrgent : onChecklist}>
          {needsAttention ? 'Review items needing attention' : 'Open my checklist'}<ArrowRight size={16} aria-hidden="true" />
        </button>
        {!loading && !error && onContinue && nextStep.kind === 'module' && <button type="button"
          className="onboarding-overview__secondary" onClick={onContinue}>
          <Play size={14} aria-hidden="true" />{nextStep.label}
        </button>}
      </div>
    </div>

    <aside className="onboarding-overview__summary" aria-label="Onboarding progress summary">
      <span className="onboarding-overview__status" data-muted={loading || !!error || !hasWork || undefined}>
        <StatusIcon size={14} aria-hidden="true" />{status}
      </span>
      <div className="onboarding-overview__progress" role={progress === null ? 'img' : 'progressbar'}
        aria-label={progress === null ? 'Onboarding progress is not available yet' : 'Overall onboarding progress'}
        aria-valuemin={progress === null ? undefined : 0} aria-valuemax={progress === null ? undefined : 100}
        aria-valuenow={progress === null ? undefined : progress}>
        <svg viewBox="0 0 96 96" aria-hidden="true">
          <circle cx="48" cy="48" r="40" className="onboarding-overview__track" />
          {progress !== null && <circle cx="48" cy="48" r="40" className="onboarding-overview__fill"
            strokeDasharray={`${2 * Math.PI * 40}`} strokeDashoffset={`${2 * Math.PI * 40 * (1 - progress / 100)}`} />}
        </svg>
        <span aria-hidden="true">{progress === null ? '—' : Math.round(progress)}{progress !== null && <small>%</small>}</span>
      </div>
      <strong className="onboarding-overview__progress-label">Overall completion</strong>
      <p className="onboarding-overview__progress-caption">{hasStepCounts
        ? `${user.stepsComplete} of ${user.stepsTotal} assigned steps complete`
        : loading ? 'Checking your assigned steps…' : error ? 'Progress is temporarily unavailable'
          : hasWork ? 'Across your assigned onboarding steps' : 'Progress appears when steps are assigned'}</p>
    </aside>
  </section>;
}
