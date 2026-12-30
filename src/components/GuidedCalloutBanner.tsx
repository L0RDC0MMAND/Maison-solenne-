import type { GridLesson, LessonActionType } from '../data/gridLessons';

export interface GuidedCalloutBannerProps {
  lesson: GridLesson;
  stepIndex: number;
  completedStepIds: Set<string>;
  isMastered: boolean;
  onStepIndexChange: (nextIdx: number) => void;
  onCompleteStep: (stepId: string) => void;
  onRunAction: (action: LessonActionType) => void;
  onOpenTakeawayCheck: () => void;
  onNextLesson: () => void;
  canGoNext: boolean;
  onDismiss: () => void;
}

/**
 * Compact interactive on-map callout banner guiding users step-by-step through
 * the current module without obstructing the topographic map.
 */
export function GuidedCalloutBanner({
  lesson,
  stepIndex,
  completedStepIds,
  isMastered,
  onStepIndexChange,
  onCompleteStep,
  onRunAction,
  onOpenTakeawayCheck,
  onNextLesson,
  canGoNext,
  onDismiss,
}: GuidedCalloutBannerProps) {
  const steps = lesson.steps;
  const clampedIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const currentStep = steps[clampedIdx];
  const allStepsDone = steps.every((s) => completedStepIds.has(s.id));

  if (!currentStep) return null;

  const isCurrentDone = completedStepIds.has(currentStep.id);

  return (
    <section
      id="guided-callout-banner"
      className={`guided-banner ${isMastered ? 'is-mastered' : ''}`}
      aria-label={`Guided walkthrough for ${lesson.title}`}
    >
      <div className="gb-top-row">
        <div className="gb-meta">
          <span className="gb-module-pill mono">
            {lesson.chapter}.{lesson.indexInChapter}
          </span>
          <span className="gb-title">{lesson.title}</span>
          {isMastered && <span className="gb-mastered-pill">Mastered ✓</span>}
        </div>
        <div className="gb-dots" role="tablist" aria-label="Module steps">
          {steps.map((s, i) => {
            const done = completedStepIds.has(s.id);
            const active = i === clampedIdx;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Step ${i + 1}: ${s.title}`}
                className={`gb-dot ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
                onClick={() => onStepIndexChange(i)}
              />
            );
          })}
        </div>
        <button
          id="dismiss-guide-btn"
          type="button"
          className="gb-close-btn"
          aria-label="Hide guided banner"
          onClick={onDismiss}
        >
          ×
        </button>
      </div>

      <div className="gb-body-row">
        <div className="gb-text">
          <strong className="gb-step-title">
            <span className="mono gb-step-num">
              {isCurrentDone ? '✓' : `${clampedIdx + 1}/${steps.length}`}
            </span>{' '}
            {currentStep.title}
          </strong>
          <span className="gb-step-prompt">{currentStep.prompt}</span>
        </div>

        <div className="gb-actions">
          {currentStep.actionLabel && currentStep.actionType && (
            <button
              id="guide-action-btn"
              type="button"
              className="gb-btn is-primary"
              onClick={() => {
                onCompleteStep(currentStep.id);
                onRunAction(currentStep.actionType!);
              }}
            >
              {currentStep.actionLabel}
            </button>
          )}

          {!isCurrentDone && !currentStep.actionType && (
            <button
              type="button"
              className="gb-btn is-done-btn"
              onClick={() => onCompleteStep(currentStep.id)}
            >
              Got it ✓
            </button>
          )}

          {clampedIdx < steps.length - 1 ? (
            <button
              id="guide-next-step-btn"
              type="button"
              className="gb-btn"
              onClick={() => {
                onCompleteStep(currentStep.id);
                onStepIndexChange(clampedIdx + 1);
              }}
            >
              Next ›
            </button>
          ) : isMastered && canGoNext ? (
            <button
              id="guide-next-module-btn"
              type="button"
              className="gb-btn is-primary"
              onClick={onNextLesson}
            >
              Next Module →
            </button>
          ) : (
            <button
              id="guide-check-btn"
              type="button"
              className={`gb-btn ${allStepsDone ? 'is-primary' : ''}`}
              onClick={() => {
                onCompleteStep(currentStep.id);
                onOpenTakeawayCheck();
              }}
            >
              Quick Check →
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
