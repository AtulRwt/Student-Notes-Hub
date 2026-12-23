import type { ReactNode } from 'react';

const MAX_SEARCH_TERM_LENGTH = 500;
const MAX_HIGHLIGHT_TERMS = 10;
const MAX_TERM_LENGTH = 200;
const MAX_PATTERN_LENGTH = 2000;

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightText(text: string, searchTerm?: string): ReactNode {
  if (!text || !searchTerm || searchTerm.trim() === '') {
    return text;
  }

  let termToUse = searchTerm.trim();
  if (termToUse.length >= 2 && termToUse.startsWith('"') && termToUse.endsWith('"')) {
    termToUse = termToUse.slice(1, -1).trim();
  }

  if (termToUse.length > MAX_SEARCH_TERM_LENGTH) {
    termToUse = termToUse.slice(0, MAX_SEARCH_TERM_LENGTH).trim();
  }

  if (!termToUse) {
    return text;
  }

  const seen = new Set<string>();
  const terms = termToUse
    .split(/\s+/)
    .map((term) => (term.length > MAX_TERM_LENGTH ? term.slice(0, MAX_TERM_LENGTH) : term))
    .filter((term) => {
      if (term.length <= 1) return false;
      const lower = term.toLowerCase();
      if (seen.has(lower)) return false;
      seen.add(lower);
      return true;
    })
    .slice(0, MAX_HIGHLIGHT_TERMS)
    .sort((a, b) => b.length - a.length);

  if (terms.length === 0) {
    return text;
  }

  const partsPattern: string[] = [];
  let totalPatternLength = 0;
  for (const term of terms) {
    const escaped = escapeRegExp(term);
    const part = term.length > 3 && /^\w/.test(term) ? `\\b${escaped}` : escaped;
    const nextLength = totalPatternLength + (partsPattern.length > 0 ? 1 : 0) + part.length;
    if (nextLength > MAX_PATTERN_LENGTH) {
      break;
    }
    partsPattern.push(part);
    totalPatternLength = nextLength;
  }

  if (partsPattern.length === 0) {
    return text;
  }

  try {
    const combinedPattern = partsPattern.join('|');
    const splitRegex = new RegExp(`(${combinedPattern})`, 'gi');
    const matchRegex = new RegExp(`^(?:${combinedPattern})$`, 'i');

    const segments = text.split(splitRegex);

    return segments.map((segment, index) => {
      if (segment && matchRegex.test(segment)) {
        return (
          <mark
            key={index}
            className="bg-blue-500/20 text-blue-400 px-0.5 rounded-sm"
          >
            {segment}
          </mark>
        );
      }
      return segment;
    });
  } catch {
    return text;
  }
}
