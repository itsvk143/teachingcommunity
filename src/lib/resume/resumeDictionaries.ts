export const RESUME_PROCESSING_LIMITS = {
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
  MAX_PDF_PAGES: 15,
  MAX_OCR_PAGES: 3,
  MIN_READABLE_CHARS: 80,
  MIN_CHARS_PER_PAGE: 35,
  OCR_TIMEOUT_MS: 20_000,
  PARSE_TIMEOUT_MS: 28_000,
} as const;

export const SECTION_HEADER_ALIASES: Record<string, RegExp> = {
  summary: /^(?:professional\s+summary|career\s+objective|objective|profile\s+summary|about\s+me|summary)$/i,
  education: /^(?:education|educational\s+qualifications?|academic\s+(?:background|qualifications?|details)|qualifications?)$/i,
  experience: /^(?:work\s+experience|teaching\s+experience|professional\s+experience|employment\s+history|career\s+history|experience)$/i,
  subjects: /^(?:subjects?(?:\s+taught)?|core\s+subjects?|teaching\s+subjects?|areas?\s+of\s+expertise|speciali[sz]ation)$/i,
  skills: /^(?:skills|technical\s+skills|teaching\s+skills|key\s+skills|competencies|pedagogy|teaching\s+methodolog(?:y|ies))$/i,
  certifications: /^(?:certifications?|licenses?\s*&?\s*certifications?|professional\s+certifications?|trainings?\s*&?\s*certifications?)$/i,
  achievements: /^(?:achievements?|awards?(?:\s*&?\s*honou?rs?)?|honou?rs?|publications?|accomplishments?)$/i,
  personal: /^(?:personal\s+(?:details|information)|contact\s+(?:details|information))$/i,
  languages: /^(?:languages?(?:\s+known)?)$/i,
};

export interface QualificationRule {
  pattern: RegExp;
  level: 'ug' | 'pg' | 'doctorate' | 'professional';
  canonicalDegree: string;
  label: string;
}

export const QUALIFICATION_RULES: QualificationRule[] = [
  { pattern: /\b(?:ph\.?\s*d\.?|doctor\s+of\s+philosophy|doctorate)\b/i, level: 'doctorate', canonicalDegree: 'PhD', label: 'Ph.D.' },
  { pattern: /\bm\.?\s*ed\.?\b|\bmaster\s+of\s+education\b/i, level: 'pg', canonicalDegree: 'M.Ed', label: 'M.Ed.' },
  { pattern: /\bm\.?\s*sc\.?\b|\bmaster\s+of\s+science\b/i, level: 'pg', canonicalDegree: 'M.Sc', label: 'M.Sc' },
  { pattern: /\bm\.?\s*tech\.?\b|\bmaster\s+of\s+technology\b|\bm\.?\s*e\.?\b(?=\s+(?:in|from|cse|ece|eee|me|ce)\b)/i, level: 'pg', canonicalDegree: 'M.Tech', label: 'M.Tech' },
  { pattern: /\bm\.?\s*a\.?\b(?=\s*[\(\/\-,]|\s+(?:in|from|english|hindi|history|geography|pol|econ|soc|psych)\b)|\bmaster\s+of\s+arts\b/i, level: 'pg', canonicalDegree: 'MA', label: 'M.A.' },
  { pattern: /\bm\.?\s*com\.?\b|\bmaster\s+of\s+commerce\b/i, level: 'pg', canonicalDegree: 'M.Com', label: 'M.Com' },
  { pattern: /\bm\.?\s*b\.?\s*a\.?\b|\bmaster\s+of\s+business\s+administration\b/i, level: 'pg', canonicalDegree: 'MBA', label: 'MBA' },
  { pattern: /\bm\.?\s*c\.?\s*a\.?\b|\bmaster\s+of\s+computer\s+applications\b/i, level: 'pg', canonicalDegree: 'MCA', label: 'MCA' },
  { pattern: /\bl\.?\s*l\.?\s*m\.?\b/i, level: 'pg', canonicalDegree: 'LLM', label: 'LLM' },

  { pattern: /\bb\.?\s*ed\.?\b|\bbachelor\s+of\s+education\b/i, level: 'professional', canonicalDegree: 'B.Ed', label: 'B.Ed.' },
  { pattern: /\bd\.?\s*el\.?\s*ed\.?\b|\bb\.?\s*t\.?\s*c\.?\b|\bdiploma\s+in\s+elementary\s+education\b/i, level: 'professional', canonicalDegree: 'D.El.Ed', label: 'D.El.Ed' },
  { pattern: /\bb\.?\s*el\.?\s*ed\.?\b/i, level: 'professional', canonicalDegree: 'B.El.Ed', label: 'B.El.Ed' },
  { pattern: /\bb\.?\s*p\.?\s*ed\.?\b/i, level: 'professional', canonicalDegree: 'B.P.Ed', label: 'B.P.Ed' },

  { pattern: /\bb\.?\s*tech\.?\b|\bbachelor\s+of\s+technology\b|\bb\.?\s*e\.?\b(?=\s+(?:in|from|cse|ece|eee|me|ce)\b)/i, level: 'ug', canonicalDegree: 'B.Tech', label: 'B.Tech' },
  { pattern: /\bb\.?\s*sc\.?\b|\bbachelor\s+of\s+science\b/i, level: 'ug', canonicalDegree: 'B.Sc', label: 'B.Sc' },
  { pattern: /\bm\.?\s*b\.?\s*b\.?\s*s\.?\b/i, level: 'ug', canonicalDegree: 'MBBS', label: 'MBBS' },
  { pattern: /\bb\.?\s*com\.?\b|\bbachelor\s+of\s+commerce\b/i, level: 'ug', canonicalDegree: 'B.Com', label: 'B.Com' },
  { pattern: /\bb\.?\s*b\.?\s*a\.?\b|\bbachelor\s+of\s+business\s+administration\b/i, level: 'ug', canonicalDegree: 'BBA', label: 'BBA' },
  { pattern: /\bb\.?\s*a\.?\b(?=\s*[\(\/\-,]|\s+(?:in|from|hons|english|hindi|history|geography|pol|econ|soc|psych|ll\.?b)\b)|\bbachelor\s+of\s+arts\b/i, level: 'ug', canonicalDegree: 'BA', label: 'B.A.' },
  { pattern: /\bb\.?\s*pharm\.?\b/i, level: 'ug', canonicalDegree: 'B.Pharm', label: 'B.Pharm' },
  { pattern: /\bl\.?\s*l\.?\s*b\.?\b/i, level: 'ug', canonicalDegree: 'LLB', label: 'LLB' },

  { pattern: /\b(?:ugc[\s\-]?net|csir[\s\-]?net|nta[\s\-]?net)\b/i, level: 'professional', canonicalDegree: 'NET', label: 'UGC/CSIR NET' },
  { pattern: /\bctet\b|\bcentral\s+teacher\s+eligibility\s+test\b/i, level: 'professional', canonicalDegree: 'CTET', label: 'CTET' },
  { pattern: /\b(?:stet|uptet|htet|rtet|otet|mptet|btet|state\s+tet)\b/i, level: 'professional', canonicalDegree: 'TET', label: 'State TET' },
  { pattern: /\bchartered\s+accountant\b|\b(?:ca)\s+(?:final|inter|qualified)\b/i, level: 'professional', canonicalDegree: 'CA', label: 'CA' },
];

export const SUBJECT_DICTIONARY: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: 'Physics', patterns: [/\bphysics\b/i, /\belectrostatics|mechanics|optics|thermodynamics\b/i] },
  { canonical: 'Chemistry', patterns: [/\bchemistry\b/i, /\borganic\s+chemistry\b/i, /\binorganic\s+chemistry\b/i, /\bphysical\s+chemistry\b/i] },
  { canonical: 'Mathematics', patterns: [/\bmathematics\b/i, /\bmaths\b/i, /\bapplied\s+mathematics\b/i, /\bcalculus\b/i, /\balgebra\b/i] },
  { canonical: 'Biology', patterns: [/\bbiology\b/i, /\blife\s+sciences?\b/i] },
  { canonical: 'Botany', patterns: [/\bbotany\b/i] },
  { canonical: 'Zoology', patterns: [/\bzoology\b/i] },
  { canonical: 'English', patterns: [/\benglish(?:\s+(?:language|literature|communicative|core|proficiency))?\b/i] },
  { canonical: 'Computer Science', patterns: [/\bcomputer\s+science\b/i, /\binformatics\s+practices\b/i, /\bcomputer\s+applications?\b/i, /\bcoding\b/i, /\bpython\b/i, /\bjava\b/i] },
  { canonical: 'Economics', patterns: [/\beconomics\b/i, /\bmicroeconomics\b/i, /\bmacroeconomics\b/i] },
  { canonical: 'Accountancy', patterns: [/\baccountancy\b/i, /\baccounting\b/i, /\bfinancial\s+accounting\b/i] },
  { canonical: 'Business Studies', patterns: [/\bbusiness\s+studies\b/i, /\bcommerce\b/i] },
  { canonical: 'History', patterns: [/\bhistory\b/i] },
  { canonical: 'Geography', patterns: [/\bgeography\b/i] },
  { canonical: 'Political Science', patterns: [/\bpolitical\s+science\b/i, /\bcivics\b/i, /\bpolity\b/i] },
  { canonical: 'Social Studies', patterns: [/\bsocial\s+studies\b/i, /\bsocial\s+science\b/i, /\bsst\b/i] },
  { canonical: 'Hindi', patterns: [/\bhindi\b/i] },
  { canonical: 'Sanskrit', patterns: [/\bsanskrit\b/i] },
  { canonical: 'Psychology', patterns: [/\bpsychology\b/i] },
  { canonical: 'Sociology', patterns: [/\bsociology\b/i] },
  { canonical: 'Environmental Science', patterns: [/\benvironmental\s+(?:science|studies)\b/i, /\bevs\b/i] },
  { canonical: 'Biotechnology', patterns: [/\bbiotechnology\b/i] },
  { canonical: 'Statistics', patterns: [/\bstatistics\b/i] },
  { canonical: 'Quantitative Aptitude', patterns: [/\bquantitative\s+(?:aptitude|ability)\b/i] },
  { canonical: 'Logical Reasoning', patterns: [/\blogical\s+reasoning\b/i, /\bmental\s+ability\b/i, /\breasoning\b/i] },
  { canonical: 'General Knowledge', patterns: [/\bgeneral\s+(?:knowledge|awareness|studies)\b/i] },
];

export const BOARD_DICTIONARY: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: 'CBSE', patterns: [/\bcbse\b/i, /\bcentral\s+board\s+of\s+secondary\s+education\b/i] },
  { canonical: 'ICSE', patterns: [/\bicse\b/i] },
  { canonical: 'ISC', patterns: [/\bisc\b/i] },
  { canonical: 'State Board', patterns: [/\bstate\s+boards?\b/i, /\bchse\b/i, /\bup\s+board\b/i, /\bmaharashtra\s+board\b/i, /\bbseb\b/i, /\bwbchse\b/i, /\bhsc\b/i] },
  { canonical: 'IB', patterns: [/\bib\s+(?:board|diploma|myp|pyp)\b/i, /\binternational\s+baccalaureate\b/i] },
  { canonical: 'IGCSE', patterns: [/\bigcse\b/i, /\bcambridge\b/i] },
  { canonical: 'NIOS', patterns: [/\bnios\b/i] },
];

export const EXAM_DICTIONARY: Array<{ canonical: string; categoryKey: string; patterns: RegExp[] }> = [
  { canonical: 'JEE Mains', categoryKey: 'Science', patterns: [/\bjee[\s\-]*mains?\b/i, /\biit[\s\-]*jee\b/i, /\bjee\b/i] },
  { canonical: 'JEE Advanced', categoryKey: 'Science', patterns: [/\bjee[\s\-]*advanced\b/i] },
  { canonical: 'NEET UG', categoryKey: 'Science', patterns: [/\bneet(?:\s*[\-\/]?\s*ug)?\b/i, /\baipmt\b/i] },
  { canonical: 'Foundation for JEE/NEET (Class 8-10)', categoryKey: 'School_Foundation', patterns: [/\bfoundation\b/i, /\bpre[\s\-]*foundation\b/i] },
  { canonical: 'SOF Olympiads (IMO/NSO/IEO/IGKO)', categoryKey: 'School_Foundation', patterns: [/\bolympiads?\b/i, /\bsof\b/i, /\bimo\b/i, /\bnso\b/i] },
  { canonical: 'NTSE (National Talent Search Exam)', categoryKey: 'School_Foundation', patterns: [/\bntse\b/i] },
  { canonical: 'CBSE (Class 1-10)', categoryKey: 'School_Foundation', patterns: [/\bcbse\b/i] },
  { canonical: 'CBSE / ISC Class 11-12 (Science)', categoryKey: 'Science', patterns: [/\b(?:11|12|xi|xii|senior\s+secondary|higher\s+secondary).{0,24}(?:cbse|isc)\b|\b(?:cbse|isc).{0,24}(?:11|12|xi|xii|senior\s+secondary)\b/i] },
  { canonical: 'ICSE (Class 1-10)', categoryKey: 'School_Foundation', patterns: [/\bicse\b/i] },
  { canonical: 'State Boards (All States)', categoryKey: 'School_Foundation', patterns: [/\bstate\s+boards?\b/i] },
  { canonical: 'CUET UG (Science Domain)', categoryKey: 'Science', patterns: [/\bcuet\b/i] },
  { canonical: 'SSC (CGL/CHSL/MTS/CPO/GD)', categoryKey: 'Govt_Competitive', patterns: [/\bssc\b/i] },
  { canonical: 'Banking (IBPS/SBI PO/Clerk/SO)', categoryKey: 'Govt_Competitive', patterns: [/\bibps\b/i, /\bsbi\s+po\b/i, /\bbanking\b/i] },
  { canonical: 'UPSC CSE (Civil Services)', categoryKey: 'Govt_Competitive', patterns: [/\bupsc\b/i] },
  { canonical: 'Teaching (CTET/State TET/DSSSB/KVS/NVS)', categoryKey: 'Govt_Competitive', patterns: [/\bctet\b/i, /\bstate\s+tet\b/i, /\bdsssb\b/i, /\bkvs\b/i, /\bnvs\b/i] },
  { canonical: 'GATE (Engineering)', categoryKey: 'PostGrad_Research', patterns: [/\bgate\b/i] },
  { canonical: 'UGC NET (Humanities/Commerce/Languages)', categoryKey: 'PostGrad_Research', patterns: [/\bugc[\s\-]?net\b/i] },
  { canonical: 'CSIR NET (Science)', categoryKey: 'PostGrad_Research', patterns: [/\bcsir[\s\-]?net\b/i] },
  { canonical: 'CLAT / AILET / SLAT (Law)', categoryKey: 'Arts_Humanities', patterns: [/\bclat\b/i, /\bailet\b/i] },
  { canonical: 'CA Foundation / Inter', categoryKey: 'Commerce', patterns: [/\bca\s+foundation\b/i, /\bca\s+inter\b/i] },
];

export const CLASS_LEVEL_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Pre-Primary', pattern: /\b(?:pre[\s\-]?primary|nursery|kindergarten|lkg|ukg)\b/i },
  { label: 'Primary (Classes 1-5)', pattern: /\b(?:primary|prt|classes?\s*1\s*(?:to|-|–)\s*5|grades?\s*1\s*(?:to|-|–)\s*5)\b/i },
  { label: 'Middle / Upper Primary (Classes 6-8)', pattern: /\b(?:middle\s+school|upper\s+primary|classes?\s*6\s*(?:to|-|–)\s*8|grades?\s*6\s*(?:to|-|–)\s*8)\b/i },
  { label: 'Secondary (Classes 9-10)', pattern: /\b(?:secondary|tgt|classes?\s*(?:9|ix)\s*(?:to|-|–|&|,)?\s*(?:10|x)|grades?\s*9\s*(?:to|-|–|&)?\s*10)\b/i },
  { label: 'Senior Secondary / Higher Secondary (Classes 11-12)', pattern: /\b(?:senior\s+secondary|higher\s+secondary|pgt|classes?\s*(?:11|xi)\s*(?:to|-|–|&|,)?\s*(?:12|xii)|grades?\s*11\s*(?:to|-|–|&)?\s*12|\+2)\b/i },
];

export const SKILL_DICTIONARY: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: 'Classroom Management', patterns: [/\bclassroom\s+management\b/i, /\bdiscipline\s+management\b/i] },
  { canonical: 'Lesson Planning', patterns: [/\blesson\s+plan(?:ning|s)?\b/i, /\bsession\s+plan(?:ning)?\b/i] },
  { canonical: 'Curriculum Development', patterns: [/\bcurriculum\s+(?:development|design|planning)\b/i, /\bsyllabus\s+design\b/i] },
  { canonical: 'Student Assessment', patterns: [/\bstudent\s+assessment\b/i, /\btest\s+series\b/i, /\bevaluation\b/i, /\bquestion\s+paper\b/i, /\bmock\s+tests?\b/i] },
  { canonical: 'Online Teaching', patterns: [/\bonline\s+teaching\b/i, /\blive\s+classes?\b/i, /\bvirtual\s+classroom\b/i, /\bzoom\b/i, /\bgoogle\s+meet\b/i] },
  { canonical: 'Digital Teaching', patterns: [/\bdigital\s+teaching\b/i, /\bsmart\s+board\b/i, /\bdigital\s+board\b/i, /\bpen\s+tab\b/i, /\blms\b/i] },
  { canonical: 'Educational Technology', patterns: [/\beducational\s+technology\b/i, /\bedtech\b/i, /\binteractive\s+learning\b/i] },
  { canonical: 'Doubt Clearing & Mentoring', patterns: [/\bdoubt\s+(?:clearing|solving|resolution)\b/i, /\bmentoring\b/i, /\bacademic\s+counseling\b/i] },
  { canonical: 'Content Creation & Study Material', patterns: [/\bstudy\s+material\b/i, /\bcontent\s+(?:development|creation|writing)\b/i, /\bmodule\s+preparation\b/i] },
  { canonical: 'Laboratory & Practical Instruction', patterns: [/\blab(?:oratory)?\s+(?:sessions?|practicals?|experiments?)\b/i] },
];

export const TEACHING_ROLE_KEYWORDS = [
  /\bteacher\b/i,
  /\bfaculty\b/i,
  /\blecturer\b/i,
  /\bprofessor\b/i,
  /\btutor\b/i,
  /\beducator\b/i,
  /\binstructor\b/i,
  /\bmentor\b/i,
  /\bpgt\b/i,
  /\btgt\b/i,
  /\bprt\b/i,
  /\bhod\b/i,
  /\bhead\s+of\s+department\b/i,
  /\bacademic\s+(?:head|coordinator|director)\b/i,
  /\bsubject\s+matter\s+expert\b/i,
  /\bsme\b/i,
  /\bteaching\s+fellow\b/i,
  /\btrainer\b/i,
];

export const NON_TEACHING_ROLE_KEYWORDS = [
  /\bsoftware\s+engineer\b/i,
  /\bsales\s+executive\b/i,
  /\bmarketing\s+executive\b/i,
  /\baccountant\b/i,
  /\bintern\b(?!.*teaching)/i,
  /\bdata\s+entry\b/i,
  /\bbusiness\s+development\b/i,
  /\boperations\s+associate\b/i,
];

export const KNOWN_LANGUAGES = [
  'English',
  'Hindi',
  'Bengali',
  'Assamese',
  'Odia',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Marathi',
  'Gujarati',
  'Punjabi',
  'Urdu',
  'Sanskrit',
  'French',
  'German',
  'Spanish',
] as const;

export const ALLOWED_DESIGNATIONS = [
  'LECTURER',
  'HOD',
  'BRANCH HEAD',
  'CITY HEAD',
  'STATE HEAD',
  'CLUSTER HEAD',
] as const;
