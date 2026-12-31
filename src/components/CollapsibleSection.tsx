import { type ReactNode, useState } from 'react';

export type AccordionDomain = 'learning' | 'controls' | 'telemetry' | 'nav';
export type AccordionSummaryTone = 'neutral' | 'live' | 'warn' | 'static';

export interface CollapsibleSectionProps {
  id: string;
  title: string;
  tag?: string;
  domain?: AccordionDomain;
  summary?: string;
  summaryTone?: AccordionSummaryTone;
  nested?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Accessible, domain-styled collapsible accordion used to tuck secondary controls,
 * diagnostic toggles, and advanced telemetry streams cleanly one click away.
 */
export function CollapsibleSection({
  id,
  title,
  tag,
  domain = 'controls',
  summary,
  summaryTone = 'neutral',
  nested = false,
  defaultOpen = false,
  open,
  onToggle,
  ariaLabel,
  children,
}: CollapsibleSectionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const btnId = `${id}-btn`;
  const panelId = `${id}-panel`;

  const handleClick = () => {
    const next = !isOpen;
    if (!isControlled) setInternalOpen(next);
    onToggle?.(next);
  };

  return (
    <section
      className={`cs-accordion is-${domain} ${nested ? 'is-nested' : ''} ${isOpen ? 'is-open' : ''}`}
      aria-label={ariaLabel ?? title}
    >
      <button
        id={btnId}
        type="button"
        className="cs-accordion-head"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleClick}
      >
        <span className="cs-head-left">
          {tag && (
            <span className={`domain-tag is-${domain} cs-tag`}>{tag}</span>
          )}
          <span className="cs-title">{title}</span>
        </span>
        <span className="cs-head-right">
          {summary && (
            <span className={`cs-summary mono tone-${summaryTone}`}>{summary}</span>
          )}
          <span className="cs-chevron" aria-hidden="true">
            ▸
          </span>
        </span>
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={btnId}
          className="cs-accordion-body"
        >
          {children}
        </div>
      )}
    </section>
  );
}
