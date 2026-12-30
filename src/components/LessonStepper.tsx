import { GRID_CHAPTERS, GRID_LESSONS, type GridLesson } from '../data/gridLessons';

export interface LessonStepperProps {
  activeLessonId: string;
  completedIds: Set<string>;
  unlockedIds: Set<string>;
  onSelectLesson: (lesson: GridLesson) => void;
}

export function LessonStepper({
  activeLessonId,
  completedIds,
  unlockedIds,
  onSelectLesson,
}: LessonStepperProps) {
  const activeLesson =
    GRID_LESSONS.find((l) => l.id === activeLessonId) ?? GRID_LESSONS[0];
  const chapterLessons = GRID_LESSONS.filter(
    (l) => l.chapter === activeLesson.chapter
  );

  return (
    <footer className="lesson-stepper" aria-label="Progressive Learning Modules">
      {/* Macro → Facility chapter sequence */}
      <div className="stepper-rail is-chapters">
        <span className="stepper-rail-label mono">Chapters</span>
        <div className="chapter-pills">
          {GRID_CHAPTERS.map((ch) => {
            const chItems = GRID_LESSONS.filter((l) => l.chapter === ch.id);
            const doneCount = chItems.filter((l) => completedIds.has(l.id)).length;
            const isCurrent = ch.id === activeLesson.chapter;
            const firstUnlocked = chItems.find((l) => unlockedIds.has(l.id));
            const isLocked = !firstUnlocked;
            const prevChapterLast =
              ch.id > 1
                ? GRID_LESSONS.filter((l) => l.chapter === ch.id - 1).slice(-1)[0]
                : undefined;
            const lockTitle = prevChapterLast
              ? `Locked — master ${prevChapterLast.chapter}.${prevChapterLast.indexInChapter} "${prevChapterLast.shortTitle}" to unlock`
              : `${ch.title} (${ch.scale} scale)`;

            return (
              <button
                key={ch.id}
                id={`chapter-${ch.id}-btn`}
                type="button"
                disabled={isLocked}
                className={`chapter-pill ${isCurrent ? 'is-active' : ''} ${isLocked ? 'is-locked' : ''} ${doneCount === ch.count ? 'is-done' : ''}`}
                onClick={() => {
                  if (firstUnlocked) onSelectLesson(firstUnlocked);
                }}
                title={isLocked ? lockTitle : `${ch.title} (${ch.scale} scale)`}
              >
                <span>
                  {isLocked ? '🔒 ' : ''}
                  {ch.id}. {ch.shortTitle}
                </span>
                <span className="chapter-scale">{ch.scale}</span>
                <span className="chapter-progress mono">
                  {doneCount}/{ch.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lessons inside current chapter */}
      <div className="stepper-rail is-lessons">
        <span className="stepper-rail-label mono">
          Ch. {activeLesson.chapter} Modules
        </span>
        <div className="lesson-steps-row">
          {chapterLessons.map((lesson) => {
            const isActive = lesson.id === activeLesson.id;
            const isDone = completedIds.has(lesson.id);
            const isLocked = !unlockedIds.has(lesson.id);
            const globalIdx = GRID_LESSONS.findIndex((l) => l.id === lesson.id);
            const prevLesson = globalIdx > 0 ? GRID_LESSONS[globalIdx - 1] : undefined;
            const title =
              isLocked && prevLesson
                ? `Locked — complete steps and pass Quick Check for ${prevLesson.chapter}.${prevLesson.indexInChapter} "${prevLesson.shortTitle}" first`
                : lesson.title;

            return (
              <button
                key={lesson.id}
                id={`lesson-${lesson.id}-btn`}
                type="button"
                disabled={isLocked}
                className={`lesson-step-btn ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${isLocked ? 'is-locked' : ''}`}
                onClick={() => {
                  if (!isLocked) onSelectLesson(lesson);
                }}
                title={title}
              >
                <span className="step-num mono">
                  {isLocked
                    ? '🔒'
                    : isDone && !isActive
                      ? '✓'
                      : `${lesson.chapter}.${lesson.indexInChapter}`}
                </span>
                <span className="step-title">{lesson.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
