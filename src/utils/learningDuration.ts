/**
 * Mirrors GMA-WEB `src/utils/learningDuration.ts` so app display matches
 * Firestore values written by Learning Publication (`normalizeLearningDurationForStorage`).
 */

const APPROX_MINUTES_RE = /^approximately\s+(\d+)\s+minutes?$/i;
const APPROX_SECONDS_RE = /^approximately\s+(\d+)\s*sec(?:ond)?s?$/i;

function parseTimeToTotalSeconds(
  part1: string,
  part2: string,
  part3?: string,
): number {
  if (part3) {
    return Number(part1) * 3600 + Number(part2) * 60 + Number(part3);
  }
  return Number(part1) * 60 + Number(part2);
}

function formatSecondsLabel(totalSeconds: number): string {
  return `Approximately ${totalSeconds}sec`;
}

function formatMinutesLabel(minutes: number): string {
  const label = minutes === 1 ? "minute" : "minutes";
  return `Approximately ${minutes} ${label}`;
}

export function parseLearningDurationSeconds(duration: string): number | null {
  const trimmed = duration.trim();
  if (!trimmed) return null;

  const approxSecondsMatch = trimmed.match(APPROX_SECONDS_RE);
  if (approxSecondsMatch) return Number(approxSecondsMatch[1]);

  const approxMinutesMatch = trimmed.match(APPROX_MINUTES_RE);
  if (approxMinutesMatch) return Number(approxMinutesMatch[1]) * 60;

  const minutesMatch = trimmed.match(/^(\d+)\s*minutes?$/i);
  if (minutesMatch) return Number(minutesMatch[1]) * 60;

  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 60;

  const timeMatch = trimmed.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (timeMatch) {
    const [, part1, part2, part3] = timeMatch;
    return parseTimeToTotalSeconds(part1, part2, part3);
  }

  return null;
}

export function parseLearningDurationMinutes(duration: string): number | null {
  const totalSeconds = parseLearningDurationSeconds(duration);
  if (totalSeconds === null) return null;
  return Math.round(totalSeconds / 60);
}

/** Same display string as WEB admin / preview (`formatLearningDuration`). */
export function formatLearningDuration(duration: string): string {
  const totalSeconds = parseLearningDurationSeconds(duration);
  if (totalSeconds === null) {
    const trimmed = duration.trim();
    return trimmed || "—";
  }

  if (totalSeconds < 60) {
    return formatSecondsLabel(totalSeconds);
  }

  const minutes = Math.round(totalSeconds / 60);
  return formatMinutesLabel(minutes);
}

/** @deprecated Use formatLearningDuration — kept for existing imports. */
export function formatLearningDurationLabel(duration: string): string {
  return formatLearningDuration(duration);
}

/** @deprecated Use parseLearningDurationSeconds — kept for sorting. */
export function parseDurationToSeconds(duration: string): number {
  return parseLearningDurationSeconds(duration) ?? 0;
}
