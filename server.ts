import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Demo admin credentials per AppDev specification (overridable via env vars)
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@biyaheko.ph').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@2026';
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`biyaheko-session-${ADMIN_EMAIL}-${process.cwd()}`).digest('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.join(DATA_DIR, 'biyaheko.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS fare_rules (
    id TEXT PRIMARY KEY,
    version_name TEXT NOT NULL,
    effective_date TEXT NOT NULL,
    base_distance_km REAL NOT NULL,
    base_regular_fare REAL NOT NULL,
    per_km_regular_fare REAL NOT NULL,
    student_discount_percent REAL NOT NULL,
    minimum_student_fare REAL NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    student_number TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    school_name TEXT NOT NULL,
    education_level TEXT NOT NULL,
    grade_or_year TEXT NOT NULL,
    track TEXT NOT NULL DEFAULT '',
    id_front_image TEXT NOT NULL,
    id_back_image TEXT NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending',
    verification_note TEXT NOT NULL DEFAULT '',
    consent_accepted INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trips (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    origin_label TEXT NOT NULL,
    destination_label TEXT NOT NULL,
    distance_km REAL NOT NULL,
    duration_sec INTEGER NOT NULL,
    regular_fare REAL NOT NULL,
    student_fare REAL NOT NULL,
    fare_matrix_version TEXT NOT NULL,
    fare_matrix_effective_date TEXT NOT NULL,
    route_coordinates TEXT NOT NULL,
    is_simulated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_school TEXT NOT NULL,
    plate_number TEXT NOT NULL,
    route_description TEXT NOT NULL,
    distance_km REAL NOT NULL,
    amount_charged REAL NOT NULL,
    expected_student_fare REAL NOT NULL,
    fare_matrix_version TEXT NOT NULL,
    incident_datetime TEXT NOT NULL,
    additional_details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Submitted',
    admin_response TEXT NOT NULL DEFAULT '',
    responded_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    plate_number TEXT NOT NULL,
    toda_name TEXT NOT NULL DEFAULT '',
    license_number TEXT NOT NULL DEFAULT '',
    contact_number TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'pending',
    verification_note TEXT NOT NULL DEFAULT '',
    consent_accepted INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS freedom_posts (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_school TEXT NOT NULL,
    author_verified INTEGER NOT NULL DEFAULT 1,
    topic TEXT NOT NULL DEFAULT 'General',
    content TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS freedom_replies (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_school TEXT NOT NULL,
    author_verified INTEGER NOT NULL DEFAULT 1,
    content TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

try {
  db.exec(`ALTER TABLE students ADD COLUMN address TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE students ADD COLUMN contact_number TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE students ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE reports ADD COLUMN driver_reply TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE reports ADD COLUMN driver_replied_at TEXT`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE drivers ADD COLUMN email TEXT NOT NULL DEFAULT ''`);
} catch {
  // Column already exists
}
try {
  db.exec(`ALTER TABLE fare_rules ADD COLUMN gas_price_tier TEXT NOT NULL DEFAULT '60-69'`);
} catch {
  // Column already exists
}

function hashServerPassword(rawPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyServerPassword(rawPassword: string, storedHash: string): boolean {
  if (!storedHash) return true;
  if (storedHash.startsWith('scrypt$')) {
    const [, salt, expected] = storedHash.split('$');
    if (!salt || !expected) return false;
    const derived = crypto.scryptSync(rawPassword, salt, 32);
    const expectedBuf = Buffer.from(expected, 'hex');
    return derived.length === expectedBuf.length && crypto.timingSafeEqual(derived, expectedBuf);
  }
  return false;
}

function makeSvgIdDataUrl(side: 'front' | 'back', name: string, school: string, idNo: string, level: string) {
  const svg =
    side === 'front'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
          <rect width="640" height="400" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
          <rect width="640" height="86" rx="18" fill="#1D4ED8"/>
          <rect y="64" width="640" height="22" fill="#1D4ED8"/>
          <rect y="86" width="640" height="8" fill="#F59E0B"/>
          <text x="32" y="42" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="700">${school}</text>
          <text x="32" y="66" fill="#DBEAFE" font-family="sans-serif" font-size="13">Bulan, Sorsogon · Official Student Identification Card</text>
          <rect x="32" y="120" width="136" height="164" rx="12" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2"/>
          <circle cx="100" cy="176" r="30" fill="#64748B"/>
          <path d="M56 260c0-26 20-44 44-44s44 18 44 44" fill="#64748B"/>
          <text x="196" y="148" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">STUDENT NAME</text>
          <text x="196" y="176" fill="#0F172A" font-family="sans-serif" font-size="22" font-weight="700">${name}</text>
          <text x="196" y="216" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">ID NUMBER</text>
          <text x="196" y="242" fill="#1D4ED8" font-family="monospace" font-size="19" font-weight="700">${idNo}</text>
          <text x="196" y="280" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">LEVEL / PROGRAM</text>
          <text x="196" y="304" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="600">${level}</text>
          <rect x="32" y="328" width="576" height="44" rx="8" fill="#F8FAFC" stroke="#E2E8F0"/>
          <text x="48" y="355" fill="#475569" font-family="sans-serif" font-size="13">VALID FOR SY 2026–2027 · BULAN STUDENT FARE ELIGIBLE</text>
        </svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
          <rect width="640" height="400" rx="20" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/>
          <rect y="28" width="640" height="46" fill="#0F172A"/>
          <text x="32" y="114" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="700">EMERGENCY &amp; VERIFICATION DETAILS (BACK)</text>
          <rect x="32" y="132" width="576" height="106" rx="12" fill="#FFFFFF" stroke="#E2E8F0"/>
          <text x="48" y="162" fill="#64748B" font-family="sans-serif" font-size="12" font-weight="700">CAMPUS REGISTRAR OFFICE</text>
          <text x="48" y="186" fill="#0F172A" font-family="sans-serif" font-size="15">${school}</text>
          <text x="48" y="214" fill="#475569" font-family="sans-serif" font-size="13">Bulan, Sorsogon 4706 · Tel: (056) 311-9800</text>
          <rect x="32" y="260" width="380" height="58" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
          <text x="48" y="286" fill="#64748B" font-family="sans-serif" font-size="11">REGISTRAR VALIDATION STAMP</text>
          <text x="48" y="306" fill="#059669" font-family="monospace" font-size="14" font-weight="700">ENROLLED · VERIFIED 2026-2027</text>
          <rect x="432" y="260" width="176" height="96" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
          <text x="456" y="312" fill="#0F172A" font-family="monospace" font-size="13" font-weight="700">${idNo}</text>
          <text x="32" y="356" fill="#64748B" font-family="sans-serif" font-size="12">This card is non-transferable and subject to municipal fare rules.</text>
        </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function seedInitialData() {
  const fareCount = db.prepare('SELECT COUNT(*) as c FROM fare_rules').get() as { c: number };
  if (fareCount.c === 0) {
    db.prepare(
      `INSERT INTO fare_rules (id, version_name, effective_date, base_distance_km, base_regular_fare, per_km_regular_fare, student_discount_percent, minimum_student_fare, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'bulan-matrix-2026-1',
      'Bulan Tricycle Fare Matrix v2026.1',
      '2026-01-15',
      2.0,
      15.0,
      3.0,
      20.0,
      12.0,
      new Date().toISOString()
    );
  }

  const studentCount = db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number };
  if (studentCount.c === 0) {
    const now = new Date().toISOString();
    const s1Front = makeSvgIdDataUrl(
      'front',
      'Maria Clara D. Santos',
      'Bulan National High School',
      'BNHS-2026-0814',
      'High School · Grade 11 (STEM)'
    );
    const s1Back = makeSvgIdDataUrl(
      'back',
      'Maria Clara D. Santos',
      'Bulan National High School',
      'BNHS-2026-0814',
      'High School · Grade 11 (STEM)'
    );
    const s2Front = makeSvgIdDataUrl(
      'front',
      'Rafael M. De Vera',
      'Sorsogon State University – Bulan Campus',
      '2024-0192-BLN',
      'College · 3rd Year'
    );
    const s2Back = makeSvgIdDataUrl(
      'back',
      'Rafael M. De Vera',
      'Sorsogon State University – Bulan Campus',
      '2024-0192-BLN',
      'College · 3rd Year'
    );

    const insertStudent = db.prepare(
      `INSERT INTO students (id, student_number, full_name, email, school_name, education_level, grade_or_year, track, id_front_image, id_back_image, verification_status, verification_note, consent_accepted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertStudent.run(
      'stu-demo-pending-01',
      'BNHS-2026-0814',
      'Maria Clara D. Santos',
      'mariaclara.santos@bulan.edu.ph',
      'Bulan National High School',
      'High School',
      'Grade 11',
      'Academic – STEM (Science, Technology, Engineering, and Mathematics)',
      s1Front,
      s1Back,
      'pending',
      '',
      1,
      now,
      now
    );

    insertStudent.run(
      'stu-demo-verified-02',
      '2024-0192-BLN',
      'Rafael M. De Vera',
      'rafael.devera@sorsu.edu.ph',
      'Sorsogon State University – Bulan Campus',
      'College',
      '3rd Year',
      '',
      s2Front,
      s2Back,
      'verified',
      'School ID verified against SorSU Bulan Campus registrar format.',
      1,
      now,
      now
    );
  }

  const reportCount = db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number };
  if (reportCount.c === 0) {
    const now = new Date().toISOString();
    const insertReport = db.prepare(
      `INSERT INTO reports (id, student_id, student_name, student_school, plate_number, route_description, distance_km, amount_charged, expected_student_fare, fare_matrix_version, incident_datetime, additional_details, status, admin_response, responded_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertReport.run(
      'rep-demo-01',
      'stu-demo-verified-02',
      'Rafael M. De Vera',
      'Sorsogon State University – Bulan Campus',
      'BLN 4021',
      'SorSU Bulan Campus to Bulan Public Market',
      1.45,
      25.0,
      13.0,
      'Bulan Tricycle Fare Matrix v2026.1',
      '2026-12-06T08:15',
      'Driver insisted on charging ₱25 regular special rate despite showing my valid student ID.',
      'Under review',
      'Logged for Bulan Tricycle Franchising and Regulatory review. Awaiting TODA operator verification.',
      now,
      now,
      now
    );
  }

  const wallCount = db.prepare('SELECT COUNT(*) as c FROM freedom_posts').get() as { c: number };
  if (wallCount.c === 0) {
    const t1 = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
    const t2 = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const t3 = new Date(Date.now() - 45 * 60 * 1000).toISOString();

    const insertPost = db.prepare(
      `INSERT INTO freedom_posts (id, student_id, author_name, author_school, author_verified, topic, content, is_anonymous, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertReply = db.prepare(
      `INSERT INTO freedom_replies (id, post_id, student_id, author_name, author_school, author_verified, content, is_anonymous, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertPost.run(
      'wall-demo-01',
      'stu-demo-verified-02',
      'Rafael M. De Vera',
      'Sorsogon State University – Bulan Campus',
      1,
      'Commute Tips',
      'Tip for morning commuters from SorSU Bulan Campus to Public Market: showing your verified student rate before boarding makes the trip super smooth. Usually ₱13–₱14 around 1.4 km!',
      0,
      t1
    );
    insertReply.run(
      'wrep-demo-01',
      'wall-demo-01',
      'stu-demo-pending-01',
      'Maria Clara D. Santos',
      'Bulan National High School',
      1,
      'Super helpful! Also the tricycle terminal near Zone 4 always honors the 20% student discount when you show your school ID.',
      0,
      t2
    );

    insertPost.run(
      'wall-demo-02',
      'stu-demo-pending-01',
      'Maria Clara D. Santos',
      'Bulan National High School',
      1,
      'General',
      'Good morning everyone in Bulan! Ingat sa byahe papuntang school today especially during rush hour near Magsaysay St.',
      0,
      t2
    );
    insertReply.run(
      'wrep-demo-02',
      'wall-demo-02',
      'stu-demo-verified-02',
      'Rafael M. De Vera',
      'Sorsogon State University – Bulan Campus',
      1,
      'Ingat din! Keep hydrated and stay safe sa biyahe.',
      0,
      t3
    );
  }
}

seedInitialData();

function signAdminToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    return Boolean(parsed.email === ADMIN_EMAIL && parsed.exp && parsed.exp > Date.now());
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https');
}

function setStudentCookie(req: Request, res: Response, studentId: string) {
  const secureFlags = isHttpsRequest(req) ? 'SameSite=None; Secure' : 'SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `biyaheko_student_id=${encodeURIComponent(studentId)}; Path=/; Max-Age=31536000; ${secureFlags}`
  );
}

function clearStudentCookie(req: Request, res: Response) {
  const secureFlags = isHttpsRequest(req) ? 'SameSite=None; Secure' : 'SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `biyaheko_student_id=; Path=/; Max-Age=0; ${secureFlags}`
  );
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  next();
}

function mapStudentRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentNumber: String(row.student_number),
    fullName: String(row.full_name),
    email: String(row.email),
    address: String(row.address || ''),
    contactNumber: String(row.contact_number || ''),
    schoolName: String(row.school_name),
    educationLevel: String(row.education_level),
    gradeOrYear: String(row.grade_or_year),
    track: String(row.track || ''),
    idFrontImage: String(row.id_front_image),
    idBackImage: String(row.id_back_image),
    verificationStatus: String(row.verification_status),
    verificationNote: String(row.verification_note || ''),
    consentAccepted: Boolean(row.consent_accepted),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDriverRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: String(row.email || ''),
    plateNumber: String(row.plate_number),
    todaName: String(row.toda_name || ''),
    licenseNumber: String(row.license_number || ''),
    contactNumber: String(row.contact_number || ''),
    verificationStatus: String(row.verification_status),
    verificationNote: String(row.verification_note || ''),
    consentAccepted: Boolean(row.consent_accepted),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapReportRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    studentName: String(row.student_name),
    studentSchool: String(row.student_school),
    plateNumber: String(row.plate_number),
    routeDescription: String(row.route_description),
    distanceKm: Number(row.distance_km),
    amountCharged: Number(row.amount_charged),
    expectedStudentFare: Number(row.expected_student_fare),
    fareMatrixVersion: String(row.fare_matrix_version),
    incidentDatetime: String(row.incident_datetime),
    additionalDetails: String(row.additional_details || ''),
    status: String(row.status),
    driverReply: String(row.driver_reply || ''),
    driverRepliedAt: row.driver_replied_at ? String(row.driver_replied_at) : null,
    adminResponse: String(row.admin_response || ''),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapTripRow(row: Record<string, unknown>) {
  let coords = [];
  try {
    coords = JSON.parse(String(row.route_coordinates || '[]'));
  } catch {
    coords = [];
  }
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    originLabel: String(row.origin_label),
    destinationLabel: String(row.destination_label),
    distanceKm: Number(row.distance_km),
    durationSec: Number(row.duration_sec),
    regularFare: Number(row.regular_fare),
    studentFare: Number(row.student_fare),
    fareMatrixVersion: String(row.fare_matrix_version),
    fareMatrixEffectiveDate: String(row.fare_matrix_effective_date),
    routeCoordinates: coords,
    isSimulated: Boolean(row.is_simulated),
    createdAt: String(row.created_at),
  };
}

function mapFareRulesRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    versionName: String(row.version_name),
    effectiveDate: String(row.effective_date),
    baseDistanceKm: Number(row.base_distance_km),
    baseRegularFare: Number(row.base_regular_fare),
    perKmRegularFare: Number(row.per_km_regular_fare),
    studentDiscountPercent: Number(row.student_discount_percent),
    minimumStudentFare: Number(row.minimum_student_fare),
    gasPriceTier: String(row.gas_price_tier || '60-69'),
    updatedAt: String(row.updated_at),
  };
}

function mapFreedomReplyRow(row: Record<string, unknown>) {
  const isAnonymous = Boolean(row.is_anonymous);
  return {
    id: String(row.id),
    postId: String(row.post_id),
    studentId: String(row.student_id),
    authorName: isAnonymous ? 'Bulan Student' : String(row.author_name),
    authorSchool: String(row.author_school),
    authorVerified: Boolean(row.author_verified),
    content: String(row.content),
    isAnonymous,
    createdAt: String(row.created_at),
  };
}

function mapFreedomPostRow(
  row: Record<string, unknown>,
  replies: ReturnType<typeof mapFreedomReplyRow>[]
) {
  const isAnonymous = Boolean(row.is_anonymous);
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    authorName: isAnonymous ? 'Bulan Student' : String(row.author_name),
    authorSchool: String(row.author_school),
    authorVerified: Boolean(row.author_verified),
    topic: String(row.topic || 'General'),
    content: String(row.content),
    isAnonymous,
    createdAt: String(row.created_at),
    replies,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Public Student & Fare Rules API
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/fare-rules', (_req, res) => {
    const row = db.prepare('SELECT * FROM fare_rules LIMIT 1').get() as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Fare rules not configured.' });
      return;
    }
    res.json(mapFareRulesRow(row));
  });

  app.post('/api/students', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `stu-${crypto.randomUUID()}`);
    const studentNumber = String(body.studentNumber || '').trim();
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim();
    const address = String(body.address || '').trim();
    const contactNumber = String(body.contactNumber || '').trim();
    const schoolName = String(body.schoolName || '').trim();
    const educationLevel = String(body.educationLevel || '').trim();
    const gradeOrYear = String(body.gradeOrYear || '').trim();
    const track = String(body.track || '').trim();
    const idFrontImage = String(body.idFrontImage || '');
    const idBackImage = String(body.idBackImage || '');
    const consentAccepted = body.consentAccepted === true;
    const rawPassword = String(body.password || '');
    const rawConfirmPassword = String(body.confirmPassword || '');

    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;

    if (existing) {
      res.status(403).json({
        error: 'Saved student account details cannot be edited after registration.',
      });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM students WHERE LOWER(TRIM(student_number)) = LOWER(?)')
      .get(studentNumber) as { id: string } | undefined;
    if (duplicate) {
      res.status(409).json({
        error: 'A student account with that School ID Number already exists. Please sign in instead.',
      });
      return;
    }

    if (!fullName || !schoolName || !educationLevel || !gradeOrYear || !studentNumber) {
      res.status(400).json({ error: 'Please complete all required student registration fields.' });
      return;
    }
    if (rawPassword && rawConfirmPassword && rawPassword !== rawConfirmPassword) {
      res.status(400).json({ error: 'Password and confirm password do not match.' });
      return;
    }
    if (!rawPassword || rawPassword.length < 6) {
      res.status(400).json({ error: 'Please enter a password of at least 6 characters.' });
      return;
    }
    if (!idFrontImage || idFrontImage === '__idb__') {
      res.status(400).json({ error: 'Front of School ID image is required.' });
      return;
    }
    if (!idBackImage || idBackImage === '__idb__') {
      res.status(400).json({ error: 'Back of School ID image is required.' });
      return;
    }
    if (!consentAccepted) {
      res.status(400).json({ error: 'Data privacy consent is required to submit verification.' });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = hashServerPassword(rawPassword);

    db.prepare(
      `INSERT INTO students (id, student_number, full_name, email, address, contact_number, school_name, education_level, grade_or_year, track, id_front_image, id_back_image, password_hash, verification_status, verification_note, consent_accepted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', '', 1, ?, ?)`
    ).run(
      id,
      studentNumber,
      fullName,
      email,
      address,
      contactNumber,
      schoolName,
      educationLevel,
      gradeOrYear,
      track,
      idFrontImage,
      idBackImage,
      passwordHash,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as Record<string, unknown>;
    setStudentCookie(req, res, id);
    res.status(201).json(mapStudentRow(created));
  });

  app.get('/api/students/current', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const cookieId = cookies.biyaheko_student_id;
    if (!cookieId) {
      res.status(404).json({ error: 'No active student session.' });
      return;
    }
    const row = db.prepare('SELECT * FROM students WHERE id = ?').get(cookieId) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }
    res.json(mapStudentRow(row));
  });

  const forgotPasswordAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/students/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier = String(body.identifier || body.studentNumber || body.email || '').trim();
    const password = String(body.password || '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'Please enter your School ID Number / Email and password.' });
      return;
    }
    const row = db
      .prepare(
        `SELECT * FROM students
         WHERE LOWER(TRIM(student_number)) = LOWER(?)
            OR (TRIM(email) <> '' AND LOWER(TRIM(email)) = LOWER(?))
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(identifier, identifier) as Record<string, unknown> | undefined;
    if (!row || !verifyServerPassword(password, String(row.password_hash || ''))) {
      res.status(401).json({ error: 'Invalid School ID Number / email or password.' });
      return;
    }
    const mapped = mapStudentRow(row);
    setStudentCookie(req, res, mapped.id);
    res.json(mapped);
  });

  app.post('/api/students/forgot-password', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier = String(body.identifier || body.studentNumber || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');

    const clientKey = `${req.ip || 'unknown'}:${identifier.toLowerCase()}`;
    const nowMs = Date.now();
    const bucket = forgotPasswordAttempts.get(clientKey);
    if (bucket && bucket.resetAt > nowMs && bucket.count >= 8) {
      res.status(429).json({
        error: 'Too many password reset attempts. Please wait 15 minutes and try again.',
      });
      return;
    }
    if (!bucket || bucket.resetAt <= nowMs) {
      forgotPasswordAttempts.set(clientKey, { count: 1, resetAt: nowMs + 15 * 60 * 1000 });
    } else {
      bucket.count += 1;
    }

    if (!identifier || !email) {
      res.status(400).json({
        error: 'Please enter both your School ID Number and registered Email Address.',
      });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT * FROM students
         WHERE (LOWER(TRIM(student_number)) = LOWER(?) OR (TRIM(email) <> '' AND LOWER(TRIM(email)) = LOWER(?)))
           AND TRIM(email) <> ''
           AND LOWER(TRIM(email)) = LOWER(?)
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(identifier, identifier, email) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({
        error:
          'We could not match that School ID Number with the registered Email Address. If you registered without an email, please contact your campus Administrator.',
      });
      return;
    }

    const now = new Date().toISOString();
    const nextHash = hashServerPassword(newPassword);
    db.prepare(`UPDATE students SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      nextHash,
      now,
      String(row.id)
    );

    forgotPasswordAttempts.delete(clientKey);
    res.json({
      ok: true,
      message: 'Password updated successfully. You can now sign in with your new password.',
    });
  });

  app.post('/api/students/lookup', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const studentNumber = String(body.studentNumber || '').trim();
    const password = String(body.password || '');
    if (!studentNumber) {
      res.status(400).json({ error: 'Please enter your School ID Number.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM students WHERE LOWER(TRIM(student_number)) = LOWER(?) ORDER BY updated_at DESC LIMIT 1')
      .get(studentNumber) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'No existing account found with that School ID Number.' });
      return;
    }
    const storedHash = String(row.password_hash || '');
    if (storedHash && (!password || !verifyServerPassword(password, storedHash))) {
      res.status(401).json({ error: 'Please enter the matching password for this School ID Number.' });
      return;
    }
    const mapped = mapStudentRow(row);
    setStudentCookie(req, res, mapped.id);
    res.json(mapped);
  });

  app.post('/api/students/logout', (req, res) => {
    clearStudentCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/students/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }
    setStudentCookie(req, res, String(row.id));
    res.json(mapStudentRow(row));
  });

  // Driver Registration, Login & Plate-Scoped Reports
  const forgotDriverPasswordAttempts = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/drivers', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `drv-${crypto.randomUUID()}`);
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim();
    const plateNumber = String(body.plateNumber || '').trim().toUpperCase();
    const todaName = String(body.todaName || '').trim();
    const licenseNumber = String(body.licenseNumber || '').trim();
    const contactNumber = String(body.contactNumber || '').trim();
    const rawPassword = String(body.password || '');
    const rawConfirmPassword = String(body.confirmPassword || '');
    const consentAccepted = body.consentAccepted === true;

    if (!fullName || !plateNumber) {
      res.status(400).json({ error: 'Driver full name and tricycle plate number are required.' });
      return;
    }
    if (rawPassword && rawConfirmPassword && rawPassword !== rawConfirmPassword) {
      res.status(400).json({ error: 'Password and confirm password do not match.' });
      return;
    }
    if (!rawPassword || rawPassword.length < 6) {
      res.status(400).json({ error: 'Please enter a password of at least 6 characters.' });
      return;
    }
    if (!consentAccepted) {
      res.status(400).json({ error: 'Data privacy consent is required to register as a driver.' });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM drivers WHERE UPPER(TRIM(plate_number)) = UPPER(?)')
      .get(plateNumber) as { id: string } | undefined;
    if (duplicate) {
      res.status(409).json({
        error: 'A driver account with that plate number is already registered. Please sign in.',
      });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = hashServerPassword(rawPassword);

    db.prepare(
      `INSERT INTO drivers (id, full_name, email, plate_number, toda_name, license_number, contact_number, password_hash, verification_status, verification_note, consent_accepted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified', '', 1, ?, ?)`
    ).run(
      id,
      fullName,
      email,
      plateNumber,
      todaName,
      licenseNumber,
      contactNumber,
      passwordHash,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json(mapDriverRow(created));
  });

  app.post('/api/drivers/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier = String(body.identifier || body.plateNumber || body.email || '').trim();
    const password = String(body.password || '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'Please enter your plate number / email and password.' });
      return;
    }
    const row = db
      .prepare(
        `SELECT * FROM drivers
         WHERE UPPER(TRIM(plate_number)) = UPPER(?)
            OR (TRIM(email) <> '' AND LOWER(TRIM(email)) = LOWER(?))
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(identifier, identifier) as Record<string, unknown> | undefined;
    if (!row || !verifyServerPassword(password, String(row.password_hash || ''))) {
      res.status(401).json({ error: 'Invalid tricycle plate number / email or password.' });
      return;
    }
    res.json(mapDriverRow(row));
  });

  app.post('/api/drivers/forgot-password', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier = String(body.identifier || body.plateNumber || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');

    const clientKey = `${req.ip || 'unknown'}:${identifier.toUpperCase()}`;
    const nowMs = Date.now();
    const bucket = forgotDriverPasswordAttempts.get(clientKey);
    if (bucket && bucket.resetAt > nowMs && bucket.count >= 8) {
      res.status(429).json({
        error: 'Too many password reset attempts. Please wait 15 minutes and try again.',
      });
      return;
    }
    if (!bucket || bucket.resetAt <= nowMs) {
      forgotDriverPasswordAttempts.set(clientKey, { count: 1, resetAt: nowMs + 15 * 60 * 1000 });
    } else {
      bucket.count += 1;
    }

    if (!identifier || !email) {
      res.status(400).json({
        error: 'Please enter both your Tricycle Plate Number and registered Email Address.',
      });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT * FROM drivers
         WHERE (UPPER(TRIM(plate_number)) = UPPER(?) OR (TRIM(email) <> '' AND LOWER(TRIM(email)) = LOWER(?)))
           AND TRIM(email) <> ''
           AND LOWER(TRIM(email)) = LOWER(?)
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(identifier, identifier, email) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({
        error:
          'We could not match that Tricycle Plate Number with the registered Email Address. If you registered without an email, please contact the Administrator.',
      });
      return;
    }

    const now = new Date().toISOString();
    const nextHash = hashServerPassword(newPassword);
    db.prepare(`UPDATE drivers SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      nextHash,
      now,
      String(row.id)
    );

    forgotDriverPasswordAttempts.delete(clientKey);
    res.json({
      ok: true,
      message: 'Password updated successfully. You can now sign in with your new password.',
    });
  });

  app.get('/api/drivers/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Driver account not found.' });
      return;
    }
    res.json(mapDriverRow(row));
  });

  app.get('/api/drivers/:id/reports', (req, res) => {
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!driver) {
      res.status(404).json({ error: 'Driver account not found.' });
      return;
    }
    if (String(driver.verification_status) === 'rejected') {
      res.json([]);
      return;
    }
    const plate = String(driver.plate_number).trim().toUpperCase();
    const rows = db
      .prepare('SELECT * FROM reports WHERE UPPER(TRIM(plate_number)) = ? ORDER BY created_at DESC LIMIT 100')
      .all(plate) as Record<string, unknown>[];
    res.json(rows.map(mapReportRow));
  });

  app.post('/api/drivers/reports/:reportId/reply', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const driverId = String(body.driverId || '').trim();
    const driverReply = String(body.driverReply || '').trim();
    if (!driverId || !driverReply) {
      res.status(400).json({ error: 'Driver reply text is required.' });
      return;
    }
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driverId) as
      | Record<string, unknown>
      | undefined;
    if (!driver || String(driver.verification_status) === 'rejected') {
      res.status(403).json({ error: 'Your driver account is restricted from replying to reports.' });
      return;
    }
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.reportId) as
      | Record<string, unknown>
      | undefined;
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (String(report.plate_number).trim().toUpperCase() !== String(driver.plate_number).trim().toUpperCase()) {
      res.status(403).json({ error: 'You can only reply to reports concerning your own plate number.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE reports SET driver_reply = ?, driver_replied_at = ?, updated_at = ? WHERE id = ?`
    ).run(driverReply, now, now, req.params.reportId);

    const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.reportId) as Record<
      string,
      unknown
    >;
    res.json(mapReportRow(updated));
  });

  app.get('/api/trips', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    if (!studentId) {
      res.json([]);
      return;
    }
    const rows = db
      .prepare('SELECT * FROM trips WHERE student_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(studentId) as Record<string, unknown>[];
    res.json(rows.map(mapTripRow));
  });

  app.post('/api/trips', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `trip-${crypto.randomUUID()}`);
    const studentId = String(body.studentId || '').trim();
    const studentRow = db.prepare('SELECT verification_status FROM students WHERE id = ?').get(studentId) as
      | { verification_status: string }
      | undefined;
    if (!studentRow || studentRow.verification_status === 'rejected') {
      res.status(403).json({
        error: 'Valid student account required to track and save tricycle trips.',
      });
      return;
    }

    const originLabel = String(body.originLabel || 'Bulan Origin').trim();
    const destinationLabel = String(body.destinationLabel || 'Bulan Destination').trim();
    const distanceKm = Number(body.distanceKm || 0);
    const durationSec = Math.max(0, Math.round(Number(body.durationSec || 0)));
    const regularFare = Number(body.regularFare || 0);
    const studentFare = Number(body.studentFare || 0);
    const fareMatrixVersion = String(body.fareMatrixVersion || 'Bulan Tricycle Fare Matrix v2026.1');
    const fareMatrixEffectiveDate = String(body.fareMatrixEffectiveDate || '2026-01-15');
    const routeCoordinates = JSON.stringify(Array.isArray(body.routeCoordinates) ? body.routeCoordinates : []);
    const isSimulated = body.isSimulated ? 1 : 0;
    const createdAt = String(body.createdAt || new Date().toISOString());

    db.prepare(
      `INSERT OR REPLACE INTO trips (id, student_id, origin_label, destination_label, distance_km, duration_sec, regular_fare, student_fare, fare_matrix_version, fare_matrix_effective_date, route_coordinates, is_simulated, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      studentId,
      originLabel,
      destinationLabel,
      distanceKm,
      durationSec,
      regularFare,
      studentFare,
      fareMatrixVersion,
      fareMatrixEffectiveDate,
      routeCoordinates,
      isSimulated,
      createdAt
    );

    const saved = db.prepare('SELECT * FROM trips WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json(mapTripRow(saved));
  });

  app.delete('/api/trips/:id', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!trip) {
      res.status(404).json({ error: 'Trip record not found.' });
      return;
    }
    if (!studentId || String(trip.student_id) !== studentId) {
      res.status(403).json({ error: 'You can only delete your own trip records.' });
      return;
    }
    db.prepare('DELETE FROM trips WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/reports', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    if (!studentId) {
      res.json([]);
      return;
    }
    const rows = db
      .prepare('SELECT * FROM reports WHERE student_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(studentId) as Record<string, unknown>[];
    res.json(rows.map(mapReportRow));
  });

  app.post('/api/reports', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `rep-${crypto.randomUUID()}`);
    const studentId = String(body.studentId || '').trim();
    const studentRow = db.prepare('SELECT verification_status FROM students WHERE id = ?').get(studentId) as
      | { verification_status: string }
      | undefined;
    if (!studentRow || studentRow.verification_status === 'rejected') {
      res.status(403).json({
        error: 'Valid student account required to submit fare dispute reports.',
      });
      return;
    }

    const studentName = String(body.studentName || 'Student').trim();
    const studentSchool = String(body.studentSchool || 'Bulan Student').trim();
    const plateNumber = String(body.plateNumber || '').trim().toUpperCase();
    const routeDescription = String(body.routeDescription || '').trim();
    const distanceKm = Number(body.distanceKm || 0);
    const amountCharged = Number(body.amountCharged || 0);
    const expectedStudentFare = Number(body.expectedStudentFare || 0);
    const fareMatrixVersion = String(body.fareMatrixVersion || 'Bulan Tricycle Fare Matrix v2026.1');
    const incidentDatetime = String(body.incidentDatetime || new Date().toISOString().slice(0, 16));
    const additionalDetails = String(body.additionalDetails || '').trim();

    if (!plateNumber || !routeDescription || distanceKm <= 0 || amountCharged <= 0) {
      res.status(400).json({ error: 'Plate number, route, distance, and amount charged are required.' });
      return;
    }

    const now = new Date().toISOString();
    const existing = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO reports (id, student_id, student_name, student_school, plate_number, route_description, distance_km, amount_charged, expected_student_fare, fare_matrix_version, incident_datetime, additional_details, status, driver_reply, driver_replied_at, admin_response, responded_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', '', NULL, '', NULL, ?, ?)`
      ).run(
        id,
        studentId,
        studentName,
        studentSchool,
        plateNumber,
        routeDescription,
        distanceKm,
        amountCharged,
        expectedStudentFare,
        fareMatrixVersion,
        incidentDatetime,
        additionalDetails,
        String(body.createdAt || now),
        now
      );
    }

    const saved = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json(mapReportRow(saved));
  });

  app.delete('/api/reports/:id', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (!studentId || String(report.student_id) !== studentId) {
      res.status(403).json({ error: 'You can only delete your own reports.' });
      return;
    }
    if (String(report.status) !== 'Submitted') {
      res.status(400).json({ error: 'Only unhandled reports (status: Submitted) can be deleted.' });
      return;
    }
    db.prepare('DELETE FROM reports WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Public Freedom Wall API (readable by everyone; posting & replying available to account holders)
  app.get('/api/freedom-wall', (_req, res) => {
    const postRows = db
      .prepare('SELECT * FROM freedom_posts ORDER BY created_at DESC LIMIT 120')
      .all() as Record<string, unknown>[];
    const replyRows = db
      .prepare('SELECT * FROM freedom_replies ORDER BY created_at ASC')
      .all() as Record<string, unknown>[];

    const repliesByPost = new Map<string, ReturnType<typeof mapFreedomReplyRow>[]>();
    for (const r of replyRows) {
      const mapped = mapFreedomReplyRow(r);
      const list = repliesByPost.get(mapped.postId) || [];
      list.push(mapped);
      repliesByPost.set(mapped.postId, list);
    }

    res.json(
      postRows.map((p) => {
        const postId = String(p.id);
        return mapFreedomPostRow(p, repliesByPost.get(postId) || []);
      })
    );
  });

  app.post('/api/freedom-wall/posts', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id = String(body.id || `wall-${crypto.randomUUID()}`);
    const studentId = String(body.studentId || '').trim();
    const content = String(body.content || '').trim();
    const topicRaw = String(body.topic || 'General').trim();
    const allowedTopics = ['General', 'Commute Tips', 'Fare Check', 'Shoutout'];
    const topic = allowedTopics.includes(topicRaw) ? topicRaw : 'General';
    const isAnonymous = body.isAnonymous === true ? 1 : 0;

    if (!studentId) {
      res.status(403).json({ error: 'Please create or sign in to a student account to post.' });
      return;
    }
    if (!content) {
      res.status(400).json({ error: 'Please write a message before posting to the Freedom Wall.' });
      return;
    }
    if (content.length > 600) {
      res.status(400).json({ error: 'Posts must be 600 characters or fewer.' });
      return;
    }

    const studentRow = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
      | Record<string, unknown>
      | undefined;
    const driverRow = !studentRow
      ? (db.prepare('SELECT * FROM drivers WHERE id = ?').get(studentId) as
          | Record<string, unknown>
          | undefined)
      : undefined;
    if (!studentRow && !driverRow) {
      res.status(403).json({ error: 'Only registered accounts can post on the Freedom Wall.' });
      return;
    }

    const authorName = studentRow ? String(studentRow.full_name) : String(driverRow!.full_name);
    const authorSchool = studentRow
      ? String(studentRow.school_name)
      : `Tricycle Driver${driverRow!.toda_name ? ` · ${String(driverRow!.toda_name)}` : ` · ${String(driverRow!.plate_number)}`}`;
    const authorVerified = studentRow
      ? String(studentRow.verification_status) === 'verified'
        ? 1
        : 0
      : String(driverRow!.verification_status) === 'verified'
      ? 1
      : 0;

    const now = String(body.createdAt || new Date().toISOString());
    const existing = db.prepare('SELECT id FROM freedom_posts WHERE id = ?').get(id);
    if (!existing) {
      db.prepare(
        `INSERT INTO freedom_posts (id, student_id, author_name, author_school, author_verified, topic, content, is_anonymous, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        studentId,
        authorName,
        authorSchool,
        authorVerified,
        topic,
        content,
        isAnonymous,
        now
      );
    }

    const saved = db.prepare('SELECT * FROM freedom_posts WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.status(201).json(mapFreedomPostRow(saved, []));
  });

  app.delete('/api/freedom-wall/posts/:id', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    const post = db.prepare('SELECT * FROM freedom_posts WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    if (!studentId || String(post.student_id) !== studentId) {
      res.status(403).json({ error: 'You can only delete your own posts.' });
      return;
    }
    db.prepare('DELETE FROM freedom_replies WHERE post_id = ?').run(req.params.id);
    db.prepare('DELETE FROM freedom_posts WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/freedom-wall/posts/:postId/replies', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const postId = req.params.postId;
    const id = String(body.id || `wrep-${crypto.randomUUID()}`);
    const studentId = String(body.studentId || '').trim();
    const content = String(body.content || '').trim();
    const isAnonymous = body.isAnonymous === true ? 1 : 0;

    if (!studentId) {
      res.status(403).json({ error: 'Please create or sign in to a student account to reply.' });
      return;
    }
    if (!content) {
      res.status(400).json({ error: 'Please write a reply before sending.' });
      return;
    }
    if (content.length > 400) {
      res.status(400).json({ error: 'Replies must be 400 characters or fewer.' });
      return;
    }

    const post = db.prepare('SELECT id FROM freedom_posts WHERE id = ?').get(postId);
    if (!post) {
      res.status(404).json({ error: 'Freedom Wall post not found.' });
      return;
    }

    const studentRow = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
      | Record<string, unknown>
      | undefined;
    const driverRow = !studentRow
      ? (db.prepare('SELECT * FROM drivers WHERE id = ?').get(studentId) as
          | Record<string, unknown>
          | undefined)
      : undefined;
    if (!studentRow && !driverRow) {
      res.status(403).json({ error: 'Only registered accounts can reply on the Freedom Wall.' });
      return;
    }

    const authorName = studentRow ? String(studentRow.full_name) : String(driverRow!.full_name);
    const authorSchool = studentRow
      ? String(studentRow.school_name)
      : `Tricycle Driver${driverRow!.toda_name ? ` · ${String(driverRow!.toda_name)}` : ` · ${String(driverRow!.plate_number)}`}`;
    const authorVerified = studentRow
      ? String(studentRow.verification_status) === 'verified'
        ? 1
        : 0
      : String(driverRow!.verification_status) === 'verified'
      ? 1
      : 0;

    const now = String(body.createdAt || new Date().toISOString());
    const existing = db.prepare('SELECT id FROM freedom_replies WHERE id = ?').get(id);
    if (!existing) {
      db.prepare(
        `INSERT INTO freedom_replies (id, post_id, student_id, author_name, author_school, author_verified, content, is_anonymous, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        postId,
        studentId,
        authorName,
        authorSchool,
        authorVerified,
        content,
        isAnonymous,
        now
      );
    }

    const saved = db.prepare('SELECT * FROM freedom_replies WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.status(201).json(mapFreedomReplyRow(saved));
  });

  app.delete('/api/freedom-wall/replies/:id', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    const reply = db.prepare('SELECT * FROM freedom_replies WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!reply) {
      res.status(404).json({ error: 'Reply not found.' });
      return;
    }
    if (!studentId || String(reply.student_id) !== studentId) {
      res.status(403).json({ error: 'You can only delete your own replies.' });
      return;
    }
    db.prepare('DELETE FROM freedom_replies WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // Administrator Portal API
  app.post('/api/admin/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    const emailMatch = email === ADMIN_EMAIL;
    const passA = Buffer.from(password);
    const passB = Buffer.from(ADMIN_PASSWORD);
    const passMatch = passA.length === passB.length && crypto.timingSafeEqual(passA, passB);

    if (!emailMatch || !passMatch) {
      res.status(401).json({ error: 'Invalid administrator email or password.' });
      return;
    }

    const token = signAdminToken(email);
    res.json({ token, email });
  });

  app.get('/api/admin/session', requireAdmin, (_req, res) => {
    res.json({ valid: true, email: ADMIN_EMAIL });
  });

  app.get('/api/admin/students', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM students ORDER BY updated_at DESC LIMIT 200').all() as Record<
      string,
      unknown
    >[];
    res.json(rows.map(mapStudentRow));
  });

  app.patch('/api/admin/students/:id', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const status = String(body.verificationStatus || '');
    const note = String(body.verificationNote || '').trim();
    if (!['pending', 'verified', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Student registration not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE students SET verification_status = ?, verification_note = ?, updated_at = ? WHERE id = ?').run(
      status,
      note,
      now,
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id) as Record<
      string,
      unknown
    >;
    res.json(mapStudentRow(updated));
  });

  app.get('/api/admin/drivers', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM drivers ORDER BY updated_at DESC LIMIT 200').all() as Record<
      string,
      unknown
    >[];
    res.json(rows.map(mapDriverRow));
  });

  app.patch('/api/admin/drivers/:id', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const status = String(body.verificationStatus || '');
    const note = String(body.verificationNote || '').trim();
    if (!['pending', 'verified', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Driver registration not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare('UPDATE drivers SET verification_status = ?, verification_note = ?, updated_at = ? WHERE id = ?').run(
      status,
      note,
      now,
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id) as Record<
      string,
      unknown
    >;
    res.json(mapDriverRow(updated));
  });

  app.get('/api/admin/reports', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 200').all() as Record<
      string,
      unknown
    >[];
    res.json(rows.map(mapReportRow));
  });

  app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const status = String(body.status || '');
    const adminResponse = String(body.adminResponse || '').trim();
    const allowedStatuses = [
      'Submitted',
      'Under review',
      'Responded',
      'Resolved',
      'Rejected due to incomplete or invalid information',
    ];
    if (!allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE reports SET status = ?, admin_response = ?, responded_at = ?, updated_at = ? WHERE id = ?`
    ).run(status, adminResponse, adminResponse ? now : null, now, req.params.id);

    const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json(mapReportRow(updated));
  });

  app.put('/api/admin/fare-rules', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const versionName = String(body.versionName || '').trim();
    const effectiveDate = String(body.effectiveDate || '').trim();
    const baseDistanceKm = Number(body.baseDistanceKm ?? 1);
    const baseRegularFare = Number(body.baseRegularFare ?? 15);
    const perKmRegularFare = Number(body.perKmRegularFare ?? 3);
    const studentDiscountPercent = Number(body.studentDiscountPercent ?? 20);
    const minimumStudentFare = Number(body.minimumStudentFare ?? 12);
    const allowedTiers = ['provisional', '50-59', '60-69', '70-79', '80-89', '90-99'];
    const rawTier = String(body.gasPriceTier || '60-69').trim();
    const gasPriceTier = allowedTiers.includes(rawTier) ? rawTier : '60-69';

    if (
      !versionName ||
      !effectiveDate ||
      !Number.isFinite(baseDistanceKm) ||
      baseDistanceKm <= 0 ||
      !Number.isFinite(baseRegularFare) ||
      baseRegularFare <= 0 ||
      !Number.isFinite(perKmRegularFare) ||
      perKmRegularFare < 0 ||
      !Number.isFinite(studentDiscountPercent) ||
      studentDiscountPercent < 0 ||
      !Number.isFinite(minimumStudentFare) ||
      minimumStudentFare < 0
    ) {
      res.status(400).json({ error: 'Valid fare matrix fields are required.' });
      return;
    }

    const now = new Date().toISOString();
    const existing = db.prepare('SELECT id FROM fare_rules LIMIT 1').get() as { id: string } | undefined;
    if (existing) {
      db.prepare(
        `UPDATE fare_rules
         SET version_name = ?, effective_date = ?, base_distance_km = ?, base_regular_fare = ?, per_km_regular_fare = ?, student_discount_percent = ?, minimum_student_fare = ?, gas_price_tier = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        versionName,
        effectiveDate,
        baseDistanceKm,
        baseRegularFare,
        perKmRegularFare,
        studentDiscountPercent,
        minimumStudentFare,
        gasPriceTier,
        now,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO fare_rules (id, version_name, effective_date, base_distance_km, base_regular_fare, per_km_regular_fare, student_discount_percent, minimum_student_fare, gas_price_tier, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'bulan-matrix-active',
        versionName,
        effectiveDate,
        baseDistanceKm,
        baseRegularFare,
        perKmRegularFare,
        studentDiscountPercent,
        minimumStudentFare,
        gasPriceTier,
        now
      );
    }

    const updated = db.prepare('SELECT * FROM fare_rules LIMIT 1').get() as Record<string, unknown>;
    res.json(mapFareRulesRow(updated));
  });

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
    const verifiedStudents = (
      db.prepare("SELECT COUNT(*) as c FROM students WHERE verification_status = 'verified'").get() as { c: number }
    ).c;
    const pendingStudents = (
      db.prepare("SELECT COUNT(*) as c FROM students WHERE verification_status = 'pending'").get() as { c: number }
    ).c;
    const totalDrivers = (db.prepare('SELECT COUNT(*) as c FROM drivers').get() as { c: number }).c;
    const verifiedDrivers = (
      db.prepare("SELECT COUNT(*) as c FROM drivers WHERE verification_status = 'verified'").get() as { c: number }
    ).c;
    const pendingDrivers = (
      db.prepare("SELECT COUNT(*) as c FROM drivers WHERE verification_status = 'pending'").get() as { c: number }
    ).c;
    const reports = db.prepare('SELECT * FROM reports').all() as Record<string, unknown>[];
    const totalReports = reports.length;
    const averageOvercharge =
      totalReports > 0
        ? Math.round(
            (reports.reduce(
              (acc, r) => acc + Math.max(0, Number(r.amount_charged) - Number(r.expected_student_fare)),
              0
            ) /
              totalReports) *
              100
          ) / 100
        : 0;

    const statusRows = db
      .prepare('SELECT status, COUNT(*) as count FROM reports GROUP BY status')
      .all() as Array<{ status: string; count: number }>;

    const topRoutes = db
      .prepare(
        `SELECT route_description as routeDescription,
                COUNT(*) as reportCount,
                ROUND(AVG(amount_charged), 2) as avgCharged,
                ROUND(AVG(expected_student_fare), 2) as avgExpected
         FROM reports
         GROUP BY route_description
         ORDER BY reportCount DESC
         LIMIT 6`
      )
      .all();

    res.json({
      totalReports,
      totalStudents,
      verifiedStudents,
      pendingStudents,
      totalDrivers,
      verifiedDrivers,
      pendingDrivers,
      averageOvercharge,
      statusBreakdown: statusRows,
      topReportedRoutes: topRoutes,
    });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BiyaheKo server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BiyaheKo server:', err);
  process.exit(1);
});
