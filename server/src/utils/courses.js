export const DIPLOMA_COURSES = [
  { code: 'ADIS', label: 'ADIS — Diploma in Industrial Safety' },
  { code: 'FR', label: 'FR — Fire & Safety' },
  { code: 'FS', label: 'FS — Industrial Safety' },
  { code: 'EZ', label: 'EZ — Environmental Engineering' }
];

const COURSE_CODE_SET = new Set(DIPLOMA_COURSES.map((c) => c.code));

export function extractCourseCode(courseTrack) {
  const raw = String(courseTrack || '').trim().toUpperCase();
  if (!raw) return '';
  for (const code of COURSE_CODE_SET) {
    if (
      raw === code ||
      raw.startsWith(`${code} `) ||
      raw.startsWith(`${code}-`) ||
      raw.startsWith(`${code}—`) ||
      raw.startsWith(`${code}–`) ||
      raw.startsWith(`${code}:`)
    ) {
      return code;
    }
  }
  if (raw.includes('ADV') && raw.includes('INDUSTRIAL SAFETY')) return 'ADIS';
  if (raw.includes('DIPLOMA IN INDUSTRIAL SAFETY')) return 'ADIS';
  if (raw.includes('FIRE & SAFETY') || raw.includes('FIRE AND SAFETY')) return 'FR';
  if (raw.includes('ENVIRONMENTAL')) return 'EZ';
  if (raw === 'INDUSTRIAL SAFETY') return 'FS';
  return '';
}

export function normalizeCourseTrack(input) {
  const code = extractCourseCode(input);
  if (!code) return null;
  return DIPLOMA_COURSES.find((c) => c.code === code) || null;
}
