export const DIPLOMA_COURSES = [
  { code: 'ADIS', label: 'ADIS — Advanced Diploma in Industrial Safety' },
  { code: 'FR', label: 'FR — Fire & Safety' },
  { code: 'FS', label: 'FS — Industrial Safety' },
  { code: 'EZ', label: 'EZ — Environmental Engineering' }
];

export const COURSE_SEMESTERS = {
  ADIS: ['Semester I', 'Semester II']
};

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

export function getCatalogSemesters({ courseCode, dbSemesters = [] }) {
  const base = COURSE_SEMESTERS[courseCode] || (courseCode === '' || courseCode === 'ALL' ? COURSE_SEMESTERS.ADIS : []);
  return Array.from(new Set([...base, ...dbSemesters.filter(Boolean)]));
}

export function getCatalogSubjectCodes({ courseCode, semester = 'ALL', dbSubjectCodes = [] }) {
  const includeAdis = courseCode === 'ADIS' || courseCode === '' || courseCode === 'ALL';
  const base = includeAdis
    ? ADIS_SUBJECTS.filter((s) => !semester || semester === 'ALL' || s.semester === semester).map((s) => s.code)
    : [];
  return Array.from(new Set([...base, ...dbSubjectCodes.filter(Boolean)]));
}
