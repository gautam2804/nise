export const COURSE_OPTIONS = [
  { code: 'ADIS', value: 'ADIS — Advanced Diploma in Industrial Safety', label: 'ADIS — Advanced Diploma in Industrial Safety' },
  { code: 'FR', value: 'FR — Fire & Safety', label: 'FR — Fire & Safety' },
  { code: 'FS', value: 'FS — Industrial Safety', label: 'FS — Industrial Safety' },
  { code: 'EZ', value: 'EZ — Environmental Engineering', label: 'EZ — Environmental Engineering' }
];

export const SEMESTER_OPTIONS = ['Semester I', 'Semester II'];

export const ADIS_SUBJECTS = [
  {
    code: '28040',
    abbr: 'ISM',
    name: 'Industrial Safety Management, Quality Control in Occupational Safety and Health',
    semester: 'Semester I',
    categories: ['textbooks', 'question-banks', 'training-ppt', 'practical-journals'],
    hasMockTest: true
  },
  {
    code: '28126',
    abbr: 'OSH',
    name: 'Occupational Safety and Health Legislation',
    semester: 'Semester I',
    categories: ['textbooks', 'question-banks', 'training-ppt'],
    hasMockTest: true
  },
  {
    code: '28127',
    abbr: 'CPS',
    name: 'Chemical and Process Safety Management',
    semester: 'Semester I',
    categories: ['textbooks', 'question-banks', 'training-ppt'],
    hasMockTest: true
  },
  {
    code: '28041',
    abbr: 'IHO',
    name: 'Industrial Hygiene and Occupational Health',
    semester: 'Semester I',
    categories: ['textbooks', 'question-banks', 'training-ppt', 'practical-journals'],
    hasMockTest: true
  },
  {
    code: '28042',
    abbr: 'EGE',
    name: 'Environment Management',
    semester: 'Semester I',
    categories: ['textbooks', 'question-banks', 'training-ppt', 'practical-journals'],
    hasMockTest: true
  },
  {
    code: '28214',
    abbr: 'CTS',
    name: 'Construction Safety',
    semester: 'Semester II',
    categories: ['textbooks', 'question-banks', 'training-ppt'],
    hasMockTest: true
  },
  {
    code: '28215',
    abbr: 'SEI',
    name: 'Safety in Engineering Industries',
    semester: 'Semester II',
    categories: ['textbooks', 'question-banks', 'training-ppt', 'practical-journals'],
    hasMockTest: true
  },
  {
    code: '28084',
    abbr: 'PIT',
    name: 'Project',
    semester: 'Semester II',
    categories: ['training-ppt'],
    hasMockTest: false
  },
  {
    code: '28715',
    abbr: 'IAI',
    name: 'Industrial Training',
    semester: 'Semester II',
    categories: ['training-ppt'],
    hasMockTest: false
  }
];

export const SUBJECT_BY_CODE = Object.fromEntries(ADIS_SUBJECTS.map((s) => [s.code, s]));

const COURSE_CODES = new Set(['ADIS', 'FR', 'FS', 'EZ']);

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

export function getSubjectMeta(code) {
  return SUBJECT_BY_CODE[String(code || '').trim()] || null;
}

export function getSubjectsForCourseAndSemester(courseCode, semester = 'ALL', extraCodes = []) {
  const includeAdis = courseCode === 'ADIS' || !courseCode || courseCode === 'ALL';
  const base = includeAdis
    ? ADIS_SUBJECTS.filter((s) => !semester || semester === 'ALL' || s.semester === semester).map((s) => s.code)
    : [];
  return Array.from(new Set([...base, ...extraCodes.filter(Boolean)]));
}

export function isCategoryApplicableForSubject(subjectCode, categorySlug) {
  if (!subjectCode || subjectCode === 'ALL' || !categorySlug || categorySlug === 'all') return true;
  const meta = getSubjectMeta(subjectCode);
  if (!meta) return true;
  return meta.categories.includes(categorySlug);
}

export function formatSubjectOption(code) {
  const meta = getSubjectMeta(code);
  if (meta) return `${meta.code} — ${meta.name} (${meta.abbr})`;
  return String(code);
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
