import { Fragment, useMemo } from 'react';

export type GridDeepLinkTarget =
  | { kind: 'station'; id: string; zoom?: number; label: string }
  | { kind: 'line'; id: string; stationIds?: string[]; label: string }
  | { kind: 'discos'; label: string }
  | { kind: 'voltage-330'; label: string };

interface DeepLinkRule {
  pattern: string;
  target: GridDeepLinkTarget;
}

/**
 * Longest-first infrastructure deep-link dictionary verified against nigeriaGridDataset.json.
 * Every phrase jumps, zooms, and highlights the referenced equipment directly on the map.
 */
const DEEP_LINK_RULES: DeepLinkRule[] = [
  // Multi-node transmission corridors (matched BEFORE individual station names)
  {
    pattern: 'Egbin → Ikeja West',
    target: {
      kind: 'line',
      id: 'ln-egb-ikw',
      stationIds: ['gen-egbin', 'ts-ikeja-west'],
      label: 'Egbin – Ikeja West 330 kV corridor',
    },
  },
  {
    pattern: 'Kainji → Jebba',
    target: {
      kind: 'line',
      id: 'ln-knj-jeb',
      stationIds: ['gen-kainji', 'gen-jebba'],
      label: 'Kainji – Jebba 330 kV hydro link',
    },
  },
  // Specific multi-word facility phrases
  {
    pattern: 'Victoria Island 33/11 kV DisCo injection substation',
    target: {
      kind: 'station',
      id: 'dist-vi-ekedc',
      zoom: 11.2,
      label: 'Victoria Island 33/11 kV Injection Substation',
    },
  },
  {
    pattern: 'Ikeja West 330 kV Hub',
    target: { kind: 'station', id: 'ts-ikeja-west', zoom: 9.4, label: 'Ikeja West 330 kV Hub' },
  },
  {
    pattern: 'Egbin Power Station',
    target: { kind: 'station', id: 'gen-egbin', zoom: 9.8, label: 'Egbin Thermal Power Station' },
  },
  {
    pattern: 'Osogbo 330/132 kV',
    target: { kind: 'station', id: 'ts-osogbo', zoom: 9.2, label: 'Osogbo NCC Substation' },
  },
  {
    pattern: 'Victoria Island',
    target: {
      kind: 'station',
      id: 'dist-vi-ekedc',
      zoom: 11.2,
      label: 'Victoria Island 33/11 kV Injection Substation',
    },
  },
  {
    pattern: 'Birnin Kebbi',
    target: { kind: 'station', id: 'ts-birnin-kebbi', zoom: 8.8, label: 'Birnin Kebbi 330/132 kV' },
  },
  {
    pattern: 'Ikeja West',
    target: { kind: 'station', id: 'ts-ikeja-west', zoom: 9.4, label: 'Ikeja West 330 kV Hub' },
  },
  // Individual stations & generating plants
  {
    pattern: 'Kainji',
    target: { kind: 'station', id: 'gen-kainji', zoom: 9.6, label: 'Kainji Hydroelectric Plant' },
  },
  {
    pattern: 'Jebba',
    target: { kind: 'station', id: 'gen-jebba', zoom: 9.5, label: 'Jebba Hydroelectric Plant' },
  },
  {
    pattern: 'Shiroro',
    target: { kind: 'station', id: 'gen-shiroro', zoom: 9.4, label: 'Shiroro Hydroelectric Plant' },
  },
  {
    pattern: 'Egbin',
    target: { kind: 'station', id: 'gen-egbin', zoom: 9.8, label: 'Egbin Thermal Power Station' },
  },
  {
    pattern: 'Afam',
    target: { kind: 'station', id: 'gen-afam', zoom: 9.5, label: 'Afam IV–VI Power Station' },
  },
  {
    pattern: 'Osogbo',
    target: { kind: 'station', id: 'ts-osogbo', zoom: 9.2, label: 'Osogbo NCC Substation' },
  },
  {
    pattern: 'Katampe',
    target: { kind: 'station', id: 'ts-katampe', zoom: 9.4, label: 'Katampe (Abuja) 330 kV Hub' },
  },
  {
    pattern: 'Benin',
    target: { kind: 'station', id: 'ts-benin', zoom: 9.0, label: 'Benin (Ihovbor Main) 330 kV' },
  },
  {
    pattern: 'Kaduna',
    target: { kind: 'station', id: 'ts-kaduna', zoom: 9.0, label: 'Kaduna (Mando) 330 kV' },
  },
  {
    pattern: 'Kano',
    target: { kind: 'station', id: 'ts-kano', zoom: 9.0, label: 'Kumbotso (Kano) 330 kV' },
  },
  {
    pattern: 'Jos',
    target: { kind: 'station', id: 'ts-jos', zoom: 9.0, label: 'Jos (Makeri) 330 kV' },
  },
  {
    pattern: 'Maiduguri',
    target: { kind: 'station', id: 'ts-maiduguri', zoom: 9.0, label: 'Maiduguri (Molai) 330 kV' },
  },
  {
    pattern: 'Alagbon',
    target: { kind: 'station', id: 'ts132-alagbon', zoom: 10.6, label: 'Alagbon 132/33 kV Substation' },
  },
  // Key regional / network layers
  {
    pattern: '11 DisCo franchise zones',
    target: { kind: 'discos', label: '11 DisCo franchise zones' },
  },
  {
    pattern: '11 DisCo territories',
    target: { kind: 'discos', label: '11 DisCo territories' },
  },
  {
    pattern: '330 kV backbone',
    target: { kind: 'voltage-330', label: '330 kV backbone' },
  },
  {
    pattern: '330 kV spine',
    target: { kind: 'voltage-330', label: '330 kV spine' },
  },
  {
    pattern: '330 kV highway',
    target: { kind: 'voltage-330', label: '330 kV highway' },
  },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const RULE_BY_TEXT = new Map<string, GridDeepLinkTarget>(
  DEEP_LINK_RULES.map((r) => [r.pattern.toLowerCase(), r.target])
);

const COMBINED_REGEX = new RegExp(
  `(?<![A-Za-z0-9])(${DEEP_LINK_RULES.map((r) => escapeRegex(r.pattern)).join('|')})(?![A-Za-z0-9])`,
  'g'
);

function targetKey(t: GridDeepLinkTarget): string {
  if (t.kind === 'station' || t.kind === 'line') return `${t.kind}:${t.id}`;
  return t.kind;
}

function glyphForTarget(t: GridDeepLinkTarget): string {
  if (t.kind === 'line') return '⇄';
  if (t.kind === 'discos') return '⬡';
  if (t.kind === 'voltage-330') return '⚡';
  return '⌖';
}

export interface LinkedLessonTextProps {
  text: string;
  onDeepLink?: (target: GridDeepLinkTarget) => void;
}

/**
 * Renders lesson copy with subtle inline deep-link triggers that pan, zoom,
 * highlight, and inspect the referenced Nigeria grid infrastructure on click.
 * Each target is linked at most once per text block to keep copy readable.
 */
export function LinkedLessonText({ text, onDeepLink }: LinkedLessonTextProps) {
  const segments = useMemo(() => {
    if (!onDeepLink || !text) return [{ type: 'text' as const, value: text }];

    const out: Array<
      | { type: 'text'; value: string }
      | { type: 'link'; value: string; target: GridDeepLinkTarget }
    > = [];
    const seen = new Set<string>();
    let lastIndex = 0;

    for (const match of text.matchAll(COMBINED_REGEX)) {
      const matchedText = match[0];
      const matchIndex = match.index ?? 0;
      const target = RULE_BY_TEXT.get(matchedText.toLowerCase());
      if (!target) continue;

      const key = targetKey(target);
      if (seen.has(key)) continue;
      seen.add(key);

      if (matchIndex > lastIndex) {
        out.push({ type: 'text', value: text.slice(lastIndex, matchIndex) });
      }
      out.push({ type: 'link', value: matchedText, target });
      lastIndex = matchIndex + matchedText.length;
    }

    if (lastIndex < text.length) {
      out.push({ type: 'text', value: text.slice(lastIndex) });
    }
    return out;
  }, [text, onDeepLink]);

  if (!onDeepLink) return <>{text}</>;

  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'text' ? (
          <Fragment key={idx}>{seg.value}</Fragment>
        ) : (
          <button
            key={`${seg.value}-${idx}`}
            type="button"
            className={`map-deeplink is-${seg.target.kind}`}
            data-deeplink={targetKey(seg.target)}
            title={`Jump to ${seg.target.label} on the map`}
            onClick={(e) => {
              e.stopPropagation();
              onDeepLink(seg.target);
            }}
          >
            <span className="mdl-glyph" aria-hidden="true">
              {glyphForTarget(seg.target)}
            </span>
            <span>{seg.value}</span>
          </button>
        )
      )}
    </>
  );
}
