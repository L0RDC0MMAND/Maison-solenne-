import { GRID_CHAPTERS, GRID_LESSONS, type GridLesson } from '../data/gridLessons';

export interface LessonStepperProps {
  activeLessonId: string;
  completedIds: Set<string>;
  onSelectLesson: (lesson: GridLesson) => void;
}

export function LessonStepper({
  activeLessonId,
  completedIds,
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
      <div className="chapter-pills">
        {GRID_CHAPTERS.map((ch) => {
          const chItems = GRID_LESSONS.filter((l) => l.chapter === ch.id);
          const doneCount = chItems.filter((l) => completedIds.has(l.id)).length;
          const isCurrent = ch.id === activeLesson.chapter;
          return (
            <button
              key={ch.id}
              id={`chapter-${ch.id}-btn`}
              type="button"
              className={`chapter-pill ${isCurrent ? 'is-active' : ''}`}
              onClick={() => onSelectLesson(chItems[0])}
              title={`${ch.title} (${ch.scale} scale)`}
            >
              <span>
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

      {/* Lessons inside current chapter */}
      <div className="lesson-steps-row">
        {chapterLessons.map((lesson) => {
          const isActive = lesson.id === activeLesson.id;
          const isDone = completedIds.has(lesson.id);
          return (
            <button
              key={lesson.id}
              id={`lesson-${lesson.id}-btn`}
              type="button"
              className={`lesson-step-btn ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
              onClick={() => onSelectLesson(lesson)}
            >
              <span className="step-num mono">
                {isDone && !isActive ? '✓' : `${lesson.chapter}.${lesson.indexInChapter}`}
              </span>
              <span className="step-title">{lesson.shortTitle}</span>
            </button>
          );
        })}
      </div>
    </footer>
  );
}
