// Dropdown options for the academic profile (owners' meeting, spec 4.2.1: degree and
// specialization chosen from a list, not typed). Lists follow common usage in
// university staff directories and journal reviewer databases. People can still add
// their own entry, so existing profiles with other values keep working.

/** Highest (primary) degree only: one entry, not the whole CV. */
export const ACADEMIC_DEGREES = [
  'PhD',
  'DPhil',
  'MD',
  'MBBS',
  'DSc',
  'EdD',
  'DBA',
  'LLD',
  'JD',
  'MPhil',
  'MA',
  'MSc',
  'MEd',
  'MBA',
  'MPA',
  'MPH',
  'LLM',
  'MFA',
  'BA',
  'BSc',
  'BEd',
  'LLB',
  'BEng'
] as const

/** Broad specializations in policy, social science and related research (one or two words). */
export const SPECIALIZATIONS = [
  'Public Policy',
  'Political Science',
  'International Relations',
  'Economics',
  'Development Studies',
  'Public Administration',
  'Law',
  'Sociology',
  'Anthropology',
  'History',
  'Geography',
  'Environmental Studies',
  'Climate Policy',
  'Agriculture',
  'Public Health',
  'Health Policy',
  'Education',
  'Gender Studies',
  'Peace and Conflict',
  'Security Studies',
  'Governance',
  'Urban Planning',
  'Demography',
  'Finance',
  'Business',
  'Psychology',
  'Communication',
  'Philosophy',
  'Statistics',
  'Data Science',
  'Computer Science',
  'Engineering',
  'Energy',
  'Natural Resources',
  'Migration Studies',
  'African Studies'
] as const
