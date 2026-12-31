import type { GridLesson, LessonActionType } from '../data/gridLessons';
import {
  LinkedLessonText,
  type GridDeepLinkTarget,
} from './LinkedLessonText';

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
  onRefocus?: () => void;
  onDeepLink?: (target: GridDeepLinkTarget) => void;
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
  onRefocus,
  onDeepLink,
  onDismiss,
}: GuidedCalloutBannerProps) {
  const steps = lesson.steps;
  const clampedIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const currentStep = steps[clampedIdx];
  const allStepsDone = steps.every((s) => completedStepIds.has(s.id));

  if (!currentStep) return null;

  const isCurrentDone = completedStepIds.has(currentStep.id);
  const firstIncompleteIdx = steps.findIndex((s) => !completedStepIds.has(s.id));
  const maxUnlockedIdx =
    firstIncompleteIdx === -1 ? steps.length - 1 : firstIncompleteIdx;

  return (
    <section
      id="guided-callout-banner"
      className={`guided-banner ${isMastered ? 'is-mastered' : ''}`}
      aria-label={`Guided walkthrough for ${lesson.title}`}
    >
      <div className="gb-top-row">
        <div className="gb-meta">
          <span className="domain-tag is-learning">Guide</span>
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
            const locked = i > maxUnlockedIdx;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                disabled={locked}
                aria-selected={active}
                aria-label={
                  locked
                    ? `Step ${i + 1}: ${s.title} (locked — complete previous step first)`
                    : `Step ${i + 1}: ${s.title}`
                }
                title={
                  locked
                    ? `Complete step ${i} first to unlock`
                    : `Step ${i + 1}: ${s.title}`
                }
                className={`gb-dot ${active ? 'is-active' : ''} ${done ? 'is-done' : ''} ${locked ? 'is-locked' : ''}`}
                onClick={() => {
                  if (!locked) onStepIndexChange(i);
                }}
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
          <span className="gb-step-prompt">
            <LinkedLessonText text={currentStep.prompt} onDeepLink={onDeepLink} />
          </span>
        </div>

        <div className="gb-actions">
          {onRefocus && (
            <button
              id="guide-refocus-btn"
              type="button"
              className="gb-btn is-refocus"
              title="Re-center map and restore this module's layers & highlights"
              onClick={onRefocus}
            >
              ⌖ Re-focus
            </button>
          )}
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
              id="guide-verify-btn"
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
              disabled={!isCurrentDone}
              className={`gb-btn ${isCurrentDone ? 'is-primary' : ''}`}
              title={
                isCurrentDone
                  ? `Continue to step ${clampedIdx + 2}`
                  : 'Complete this step first to unlock the next step'
              }
              onClick={() => {
                if (isCurrentDone) {
                  onStepIndexChange(clampedIdx + 1);
                }
              }}
            >
              {isCurrentDone ? 'Next ›' : '🔒 Next'}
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
              disabled={!allStepsDone}
              className={`gb-btn ${allStepsDone ? 'is-primary' : ''}`}
              title={
                allStepsDone
                  ? 'Open Quick Check to verify mastery and unlock the next module'
                  : 'Complete all walkthrough steps first to unlock Quick Check'
              }
              onClick={() => {
                if (allStepsDone) {
                  onOpenTakeawayCheck();
                }
              }}
            >
              {allStepsDone ? 'Quick Check →' : '🔒 Quick Check'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
