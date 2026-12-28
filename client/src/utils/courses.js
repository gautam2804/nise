export const COURSE_OPTIONS = [
  { code: 'ADIS', value: 'ADIS — Diploma in Industrial Safety', label: 'ADIS — Diploma in Industrial Safety' },
  { code: 'FR', value: 'FR — Fire & Safety', label: 'FR — Fire & Safety' },
  { code: 'FS', value: 'FS — Industrial Safety', label: 'FS — Industrial Safety' },
  { code: 'EZ', value: 'EZ — Environmental Engineering', label: 'EZ — Environmental Engineering' }
];

export const SEMESTER_OPTIONS = ['Semester I', 'Semester II', 'Semester III', 'Semester IV'];

export const SUBJECT_LABELS = {
  '28214': '28214 — Construction Safety',
  '28215': '28215 — Safety In Engineering Industries'
};

const COURSE_CODES = new Set(COURSE_CODES_LIST());
function COURSE_CODES_LIST() {
  return ['ADIS', 'FR', 'FS', 'EZ'];
}

export function extractCourseCode(courseTrack) {
  const raw = String(courseTrack || '').trim().toUpperCase();
  if (!raw) return '';
  for (const code of COURSE_CODES) {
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

export function getCourseOptionByTrack(courseTrack) {
  const code = extractCourseCode(courseTrack);
  return COURSE_OPTIONS.find((c) => c.code === code) || null;
}

export function formatSubjectOption(code) {
  return SUBJECT_LABELS[String(code)] || String(code);
}

export function cleanMaterialTitle(title, subjectCode) {
  let t = String(title || '').trim();
  const code = String(subjectCode || '').trim();
  if (!code || !t) return t;
  const esc = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  t = t.replace(new RegExp(`\\s*\\(\\s*(?:Sub(?:ject)?\\s*Code\\s*:?\\s*)?${esc}\\s*\\)`, 'gi'), '');
  t = t.replace(new RegExp(`^${esc}\\s*[-:—–]?\\s*`, 'i'), '');
  return t.replace(/\s{2,}/g, ' ').trim();
}
