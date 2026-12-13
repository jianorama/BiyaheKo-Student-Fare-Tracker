import type { EducationLevel, FareRules, GpsPoint } from '../types';

export interface BulanSchool {
  name: string;
  barangay: string;
  levels: EducationLevel[];
}

export const BULAN_SCHOOLS: BulanSchool[] = [
  {
    name: 'Sorsogon State University – Bulan Campus',
    barangay: 'Zone 8, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'Holy Cross College of Bulan',
    barangay: 'Zone 4, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'Bulan National High School',
    barangay: 'Zone 4, Bulan, Sorsogon',
    levels: ['High School'],
  },
  {
    name: 'R.G. de Castro Colleges',
    barangay: 'Zone 4, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'St. Louise de Marillac School of Bulan',
    barangay: 'Zone 2, Bulan, Sorsogon',
    levels: ['High School', 'College'],
  },
  {
    name: 'Solis Institute of Technology',
    barangay: 'Managa-naga, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'A.G. Villaroya Technological Foundation Institute',
    barangay: 'Zone 3, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'Computer Arts and Technological College – Bulan',
    barangay: 'Zone 6, Bulan, Sorsogon',
    levels: ['College', 'High School'],
  },
  {
    name: 'Quezon National High School',
    barangay: 'Quezon, Bulan, Sorsogon',
    levels: ['High School'],
  },
  {
    name: 'San Francisco National High School',
    barangay: 'San Francisco, Bulan, Sorsogon',
    levels: ['High School'],
  },
  {
    name: 'Alcoba National High School',
    barangay: 'Alcoba, Bulan, Sorsogon',
    levels: ['High School'],
  },
  {
    name: 'Gate National High School',
    barangay: 'Gate, Bulan, Sorsogon',
    levels: ['High School'],
  },
  {
    name: 'J.P. Laurel High School',
    barangay: 'J.P. Laurel, Bulan, Sorsogon',
    levels: ['High School'],
  },
];

export const HIGH_SCHOOL_GRADES = [
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
];

export const SENIOR_HIGH_TRACKS = [
  'Academic – STEM (Science, Technology, Engineering, and Mathematics)',
  'Academic – ABM (Accountancy, Business, and Management)',
  'Academic – HUMSS (Humanities and Social Sciences)',
  'Academic – GAS (General Academic Strand)',
  'TVL – ICT (Information and Communications Technology)',
  'TVL – Home Economics',
  'TVL – Industrial Arts',
  'TVL – Agri-Fishery Arts',
  'Arts and Design Track',
  'Sports Track',
];

export const COLLEGE_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
];

export const DEFAULT_FARE_RULES: FareRules = {
  id: 'bulan-matrix-2026-1',
  versionName: 'Bulan Tricycle Fare Matrix v2026.1',
  effectiveDate: '2026-01-15',
  baseDistanceKm: 2.0,
  baseRegularFare: 15.0,
  perKmRegularFare: 3.0,
  studentDiscountPercent: 20,
  minimumStudentFare: 12.0,
  gasPriceTier: '60-69',
  updatedAt: '2026-01-15T00:00:00.000Z',
};

export interface SimulatedRoute {
  id: string;
  label: string;
  origin: string;
  destination: string;
  expectedDistanceKm: number;
  waypoints: Array<{ lat: number; lng: number }>;
}

export const SIMULATED_BULAN_ROUTES: SimulatedRoute[] = [
  {
    id: 'sorsu-to-market',
    label: 'SorSU Bulan Campus → Bulan Public Market',
    origin: 'SorSU Bulan Campus (Zone 8)',
    destination: 'Bulan Public Market (Zone 1)',
    expectedDistanceKm: 1.45,
    waypoints: [
      { lat: 12.6697, lng: 123.8768 },
      { lat: 12.6703, lng: 123.8752 },
      { lat: 12.6709, lng: 123.8736 },
      { lat: 12.6714, lng: 123.8722 },
      { lat: 12.6719, lng: 123.8710 },
      { lat: 12.6724, lng: 123.8698 },
      { lat: 12.6728, lng: 123.8685 },
      { lat: 12.6731, lng: 123.8672 },
    ],
  },
  {
    id: 'bnhs-to-pier',
    label: 'Bulan National High School → Bulan Port Terminal',
    origin: 'Bulan National High School (Zone 4)',
    destination: 'Bulan Port / Pier Terminal',
    expectedDistanceKm: 1.88,
    waypoints: [
      { lat: 12.6664, lng: 123.8734 },
      { lat: 12.6675, lng: 123.8722 },
      { lat: 12.6687, lng: 123.8710 },
      { lat: 12.6698, lng: 123.8696 },
      { lat: 12.6710, lng: 123.8682 },
      { lat: 12.6721, lng: 123.8669 },
      { lat: 12.6732, lng: 123.8655 },
      { lat: 12.6744, lng: 123.8641 },
    ],
  },
  {
    id: 'plaza-to-somagongsong',
    label: 'Bulan Town Plaza → Somagongsong Crossing',
    origin: 'Bulan Town Plaza (Zone 2)',
    destination: 'Somagongsong Crossing',
    expectedDistanceKm: 2.65,
    waypoints: [
      { lat: 12.6715, lng: 123.8718 },
      { lat: 12.6726, lng: 123.8742 },
      { lat: 12.6738, lng: 123.8769 },
      { lat: 12.6750, lng: 123.8795 },
      { lat: 12.6762, lng: 123.8822 },
      { lat: 12.6774, lng: 123.8850 },
      { lat: 12.6786, lng: 123.8878 },
      { lat: 12.6798, lng: 123.8904 },
    ],
  },
  {
    id: 'rgdcc-to-aquino',
    label: 'R.G. de Castro Colleges → Barangay Aquino',
    origin: 'R.G. de Castro Colleges (Zone 4)',
    destination: 'Barangay Aquino',
    expectedDistanceKm: 3.35,
    waypoints: [
      { lat: 12.6682, lng: 123.8745 },
      { lat: 12.6658, lng: 123.8768 },
      { lat: 12.6634, lng: 123.8792 },
      { lat: 12.6610, lng: 123.8818 },
      { lat: 12.6584, lng: 123.8842 },
      { lat: 12.6558, lng: 123.8869 },
      { lat: 12.6531, lng: 123.8894 },
      { lat: 12.6505, lng: 123.8920 },
    ],
  },
];

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateRouteDistanceKm(points: GpsPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const seg = haversineDistanceKm(prev.lat, prev.lng, curr.lat, curr.lng);
    // Filter out tiny jitter (< 4m) and GPS teleport spikes (> 0.5km between immediate 2s samples)
    if (seg >= 0.004 && seg <= 0.5) {
      total += seg;
    }
  }
  return Math.round(total * 100) / 100;
}

export function calculateFares(
  distanceKm: number,
  rules: FareRules
): {
  regularFare: number;
  studentFare: number;
  savings: number;
  extraKm: number;
} {
  const safeDist = Math.max(0, distanceKm);
  const extraKm = Math.max(0, safeDist - rules.baseDistanceKm);
  const rawRegular = rules.baseRegularFare + extraKm * rules.perKmRegularFare;
  // Round to nearest 0.50 PHP for practical tricycle fare cash handling
  const regularFare = Math.round(rawRegular * 2) / 2;
  const discountMultiplier = Math.max(0, 1 - rules.studentDiscountPercent / 100);
  const rawStudent = Math.max(rules.minimumStudentFare, regularFare * discountMultiplier);
  const studentFare = Math.round(rawStudent * 2) / 2;
  const savings = Math.max(0, Math.round((regularFare - studentFare) * 2) / 2);

  return {
    regularFare,
    studentFare,
    savings,
    extraKm: Math.round(extraKm * 100) / 100,
  };
}

export function formatPhp(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function createSampleSchoolIdImage(
  side: 'front' | 'back',
  studentName = 'Jian Cristine E. Obligado',
  school = 'Sorsogon State University – Bulan Campus',
  studentNo = '2024-0341-BLN',
  level = 'College · 3rd Year'
): string {
  const safeName = studentName.slice(0, 32).replace(/[<>&"]/g, '');
  const safeSchool = school.slice(0, 42).replace(/[<>&"]/g, '');
  const safeNo = studentNo.slice(0, 20).replace(/[<>&"]/g, '');
  const safeLevel = level.slice(0, 28).replace(/[<>&"]/g, '');

  const svg =
    side === 'front'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
          <rect width="640" height="400" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
          <rect width="640" height="86" rx="18" fill="#1D4ED8"/>
          <rect y="64" width="640" height="22" fill="#1D4ED8"/>
          <rect y="86" width="640" height="8" fill="#F59E0B"/>
          <text x="32" y="42" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="700">${safeSchool}</text>
          <text x="32" y="66" fill="#DBEAFE" font-family="sans-serif" font-size="13">Bulan, Sorsogon · Official Student Identification Card</text>
          <rect x="32" y="120" width="136" height="164" rx="12" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2"/>
          <circle cx="100" cy="176" r="30" fill="#64748B"/>
          <path d="M56 260c0-26 20-44 44-44s44 18 44 44" fill="#64748B"/>
          <text x="196" y="148" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">STUDENT NAME</text>
          <text x="196" y="176" fill="#0F172A" font-family="sans-serif" font-size="22" font-weight="700">${safeName}</text>
          <text x="196" y="216" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">ID NUMBER</text>
          <text x="196" y="242" fill="#1D4ED8" font-family="monospace" font-size="19" font-weight="700">${safeNo}</text>
          <text x="196" y="280" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">LEVEL / PROGRAM</text>
          <text x="196" y="304" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="600">${safeLevel}</text>
          <rect x="32" y="328" width="576" height="44" rx="8" fill="#F8FAFC" stroke="#E2E8F0"/>
          <text x="48" y="355" fill="#475569" font-family="sans-serif" font-size="13">VALID FOR SY 2026–2027 · BULAN STUDENT FARE ELIGIBLE</text>
        </svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
          <rect width="640" height="400" rx="20" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/>
          <rect y="28" width="640" height="46" fill="#0F172A"/>
          <text x="32" y="114" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="700">EMERGENCY &amp; VERIFICATION DETAILS (BACK)</text>
          <rect x="32" y="132" width="576" height="106" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
          <text x="48" y="162" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">CAMPUS REGISTRAR OFFICE</text>
          <text x="48" y="186" fill="#0F172A" font-family="sans-serif" font-size="15">${safeSchool}</text>
          <text x="48" y="214" fill="#475569" font-family="sans-serif" font-size="13">Bulan, Sorsogon 4706 · Tel: (056) 311-9800</text>
          <rect x="32" y="260" width="380" height="58" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
          <text x="48" y="286" fill="#64748B" font-family="sans-serif" font-size="11">REGISTRAR VALIDATION STAMP</text>
          <text x="48" y="306" fill="#059669" font-family="monospace" font-size="14" font-weight="700">ENROLLED · VERIFIED 2026-2027</text>
          <rect x="432" y="260" width="176" height="96" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
          <text x="456" y="312" fill="#0F172A" font-family="monospace" font-size="13" font-weight="700">${safeNo}</text>
          <text x="32" y="356" fill="#64748B" font-family="sans-serif" font-size="12">This card is non-transferable and subject to municipal fare rules.</text>
        </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
