import type {
  DriverProfile,
  FareDisputeReport,
  FareRules,
  FreedomWallPost,
  FreedomWallReply,
  FreedomWallTopic,
  StudentProfile,
  TripRecord,
} from '../types';
import { hashPassword, verifyPasswordHash } from './authCrypto';
import { DEFAULT_FARE_RULES } from './bulanData';
import {
  createCloudWallPost,
  createCloudWallReply,
  deleteCloudReport,
  deleteCloudTrip,
  deleteCloudWallPost,
  deleteCloudWallReply,
  fetchCloudDriverReports,
  fetchCloudFareRules,
  fetchCloudFreedomWall,
  fetchMyCloudDriver,
  fetchMyCloudReports,
  fetchMyCloudStudent,
  fetchMyCloudTrips,
  isCloudSyncReady,
  registerCloudDriver,
  registerCloudStudent,
  replyToCloudReportAsDriver,
  saveCloudTrip,
  submitCloudReport,
} from './cloudStore';

const KEYS = {
  STUDENT: 'biyaheko_student_profile_v1',
  STUDENT_META: 'biyaheko_student_meta_v1',
  DRIVER: 'biyaheko_driver_profile_v1',
  DRIVER_REPORTS: 'biyaheko_driver_reports_v1',
  TRIPS: 'biyaheko_trips_v1',
  REPORTS: 'biyaheko_reports_v1',
  FREEDOM_WALL: 'biyaheko_freedom_wall_v1',
  FARE_RULES: 'biyaheko_fare_rules_v1',
  SYNC_QUEUE: 'biyaheko_sync_queue_v1',
  DEVICE_STUDENT_ID: 'biyaheko_device_student_id_v1',
  DEVICE_DRIVER_ID: 'biyaheko_device_driver_id_v1',
};

const IDB_NAME = 'biyaheko_idb_v1';
const IDB_STORE = 'kv';

function openIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface SyncQueueItem {
  id: string;
  type:
    | 'register_student'
    | 'register_driver'
    | 'save_trip'
    | 'submit_report'
    | 'create_wall_post'
    | 'reply_wall_post';
  payload: unknown;
  queuedAt: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function getOrCreateDeviceStudentId(): string {
  try {
    const existing = localStorage.getItem(KEYS.DEVICE_STUDENT_ID);
    if (existing) return existing;
    const generated = `stu-${crypto.randomUUID()}`;
    localStorage.setItem(KEYS.DEVICE_STUDENT_ID, generated);
    return generated;
  } catch {
    return `stu-${crypto.randomUUID()}`;
  }
}

export function getOrCreateDeviceDriverId(): string {
  try {
    const existing = localStorage.getItem(KEYS.DEVICE_DRIVER_ID);
    if (existing) return existing;
    const generated = `drv-${crypto.randomUUID()}`;
    localStorage.setItem(KEYS.DEVICE_DRIVER_ID, generated);
    return generated;
  } catch {
    return `drv-${crypto.randomUUID()}`;
  }
}

export function getLocalStudent(): StudentProfile | null {
  return (
    readJson<StudentProfile | null>(KEYS.STUDENT, null) ||
    readJson<StudentProfile | null>(KEYS.STUDENT_META, null)
  );
}

export function saveLocalStudent(student: StudentProfile): void {
  try {
    localStorage.setItem(KEYS.DEVICE_STUDENT_ID, student.id);
  } catch {
    // Ignore storage errors
  }

  if (student.idFrontImage !== '__idb__' && student.idBackImage !== '__idb__') {
    void idbSet(KEYS.STUDENT, student);
  }

  const compact: StudentProfile = {
    ...student,
    idFrontImage: student.idFrontImage ? '__idb__' : '',
    idBackImage: student.idBackImage ? '__idb__' : '',
  };
  writeJson(KEYS.STUDENT_META, compact);

  const savedFull = writeJson(KEYS.STUDENT, student);
  if (!savedFull) {
    writeJson(KEYS.STUDENT, compact);
  }
}

export async function hydrateLocalStudent(): Promise<StudentProfile | null> {
  const local = getLocalStudent();
  const idbStudent = await idbGet<StudentProfile>(KEYS.STUDENT);

  if (
    idbStudent &&
    (!local || local.idFrontImage === '__idb__' || idbStudent.updatedAt >= local.updatedAt)
  ) {
    saveLocalStudent(idbStudent);
    return idbStudent;
  }

  return local;
}

export function clearLocalAccount(): void {
  try {
    localStorage.removeItem(KEYS.STUDENT);
    localStorage.removeItem(KEYS.STUDENT_META);
    localStorage.removeItem(KEYS.TRIPS);
    localStorage.removeItem(KEYS.REPORTS);
    localStorage.removeItem(KEYS.SYNC_QUEUE);
    const nextId = `stu-${crypto.randomUUID()}`;
    localStorage.setItem(KEYS.DEVICE_STUDENT_ID, nextId);
  } catch {
    // Ignore storage errors
  }
  void idbDelete(KEYS.STUDENT);
  if (navigator.onLine) {
    void fetch('/api/students/logout', { method: 'POST' }).catch(() => undefined);
  }
}

export function getLocalDriver(): DriverProfile | null {
  return readJson<DriverProfile | null>(KEYS.DRIVER, null);
}

export function saveLocalDriver(driver: DriverProfile): void {
  try {
    localStorage.setItem(KEYS.DEVICE_DRIVER_ID, driver.id);
  } catch {
    // Ignore
  }
  writeJson(KEYS.DRIVER, driver);
}

export function clearLocalDriver(): void {
  try {
    localStorage.removeItem(KEYS.DRIVER);
    localStorage.removeItem(KEYS.DRIVER_REPORTS);
    const nextId = `drv-${crypto.randomUUID()}`;
    localStorage.setItem(KEYS.DEVICE_DRIVER_ID, nextId);
  } catch {
    // Ignore
  }
}

export function getLocalDriverReports(): FareDisputeReport[] {
  return readJson<FareDisputeReport[]>(KEYS.DRIVER_REPORTS, []);
}

export function saveLocalDriverReports(reports: FareDisputeReport[]): void {
  writeJson(KEYS.DRIVER_REPORTS, reports);
}

export function getLocalTrips(): TripRecord[] {
  return readJson<TripRecord[]>(KEYS.TRIPS, []);
}

export function saveLocalTrips(trips: TripRecord[]): void {
  writeJson(KEYS.TRIPS, trips);
}

export function getLocalReports(): FareDisputeReport[] {
  return readJson<FareDisputeReport[]>(KEYS.REPORTS, []);
}

export function saveLocalReports(reports: FareDisputeReport[]): void {
  writeJson(KEYS.REPORTS, reports);
}

export function getLocalFreedomWall(): FreedomWallPost[] {
  return readJson<FreedomWallPost[]>(KEYS.FREEDOM_WALL, []);
}

export function saveLocalFreedomWall(posts: FreedomWallPost[]): void {
  writeJson(KEYS.FREEDOM_WALL, posts);
}

export function getLocalFareRules(): FareRules {
  return readJson<FareRules>(KEYS.FARE_RULES, DEFAULT_FARE_RULES);
}

export function saveLocalFareRules(rules: FareRules): void {
  writeJson(KEYS.FARE_RULES, rules);
}

export function getSyncQueue(): SyncQueueItem[] {
  return readJson<SyncQueueItem[]>(KEYS.SYNC_QUEUE, []);
}

function setSyncQueue(items: SyncQueueItem[]): void {
  writeJson(KEYS.SYNC_QUEUE, items);
}

function enqueueAction(item: SyncQueueItem): void {
  const current = getSyncQueue().filter((x) => x.id !== item.id);
  current.push(item);
  setSyncQueue(current);
}

function isJsonResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

export async function fetchAndCacheFareRules(): Promise<FareRules> {
  if (!navigator.onLine) return getLocalFareRules();

  if (isCloudSyncReady()) {
    try {
      const cloudRules = await fetchCloudFareRules();
      if (cloudRules) {
        saveLocalFareRules(cloudRules);
        return cloudRules;
      }
    } catch {
      // Fallback to Express API
    }
  }

  try {
    const res = await fetch('/api/fare-rules');
    if (!res.ok || !isJsonResponse(res)) return getLocalFareRules();
    const rules = (await res.json()) as FareRules;
    saveLocalFareRules(rules);
    return rules;
  } catch {
    return getLocalFareRules();
  }
}

export interface StudentRegistrationPayload
  extends Omit<StudentProfile, 'verificationStatus' | 'createdAt' | 'updatedAt' | 'passwordHash'> {
  password: string;
  confirmPassword: string;
}

export async function registerStudentOfflineFirst(
  input: StudentRegistrationPayload
): Promise<{ student: StudentProfile; synced: boolean }> {
  const existing = (await hydrateLocalStudent()) || getLocalStudent();
  if (existing && existing.id === input.id && existing.studentNumber === input.studentNumber) {
    throw new Error('Saved student account details cannot be edited after registration.');
  }

  if (!input.password || input.password.length < 6) {
    throw new Error('Please enter a password of at least 6 characters.');
  }
  if (input.password !== input.confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }
  if (!input.idFrontImage || input.idFrontImage === '__idb__') {
    throw new Error('Please upload the FRONT of your Bulan School ID.');
  }
  if (!input.idBackImage || input.idBackImage === '__idb__') {
    throw new Error('Please upload the BACK of your Bulan School ID.');
  }

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);

  const studentBase: StudentProfile = {
    id: input.id,
    studentNumber: input.studentNumber.trim(),
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    address: input.address?.trim() || '',
    contactNumber: input.contactNumber?.trim() || '',
    schoolName: input.schoolName.trim(),
    educationLevel: input.educationLevel,
    gradeOrYear: input.gradeOrYear.trim(),
    track: input.track?.trim() || '',
    idFrontImage: input.idFrontImage,
    idBackImage: input.idBackImage,
    consentAccepted: input.consentAccepted,
    passwordHash,
    verificationStatus: 'pending',
    verificationNote: 'Awaiting administrator review of front and back Bulan school ID.',
    createdAt: now,
    updatedAt: now,
    pendingSync: true,
  };
  saveLocalStudent(studentBase);

  const serverPayload = {
    ...studentBase,
    password: input.password,
    confirmPassword: input.confirmPassword,
  };

  if (!navigator.onLine) {
    enqueueAction({
      id: `student-${studentBase.id}`,
      type: 'register_student',
      payload: serverPayload,
      queuedAt: now,
    });
    return { student: studentBase, synced: false };
  }

  let syncedStudent: StudentProfile | null = null;
  let synced = false;

  try {
    const res = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serverPayload),
    });
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Failed to register student.');
      }
      const saved = (await res.json()) as StudentProfile;
      syncedStudent = { ...saved, passwordHash, pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) {
      throw err;
    }
  }

  if (isCloudSyncReady()) {
    try {
      const cloudSaved = await registerCloudStudent(syncedStudent || studentBase, passwordHash);
      syncedStudent = { ...(syncedStudent || studentBase), ...cloudSaved, pendingSync: false };
      synced = true;
    } catch {
      // Non-fatal if Express succeeded or if offline queue handles retry
    }
  }

  if (syncedStudent && synced) {
    saveLocalStudent(syncedStudent);
    return { student: syncedStudent, synced: true };
  }

  enqueueAction({
    id: `student-${studentBase.id}`,
    type: 'register_student',
    payload: serverPayload,
    queuedAt: now,
  });
  return { student: studentBase, synced: false };
}

export async function loginStudentOfflineFirst(input: {
  studentNumber: string;
  password: string;
}): Promise<StudentProfile> {
  const num = input.studentNumber.trim();
  const pw = input.password;
  if (!num || !pw) {
    throw new Error('Please enter both your School ID Number / Email and password.');
  }

  const matchesIdentifier = (profile: StudentProfile): boolean => {
    const target = num.toLowerCase();
    return (
      profile.studentNumber.trim().toLowerCase() === target ||
      (Boolean(profile.email.trim()) && profile.email.trim().toLowerCase() === target)
    );
  };

  if (navigator.onLine) {
    try {
      const res = await fetch('/api/students/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: num, studentNumber: num, password: pw }),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json().catch(() => ({}))) as StudentProfile & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Invalid School ID Number / email or password.');
        }
        const passwordHash = await hashPassword(pw);
        const restored: StudentProfile = { ...data, passwordHash, pendingSync: false };
        saveLocalStudent(restored);
        return restored;
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      const cloudStudent = await fetchMyCloudStudent();
      if (
        cloudStudent &&
        matchesIdentifier(cloudStudent) &&
        cloudStudent.passwordHash &&
        (await verifyPasswordHash(pw, cloudStudent.passwordHash))
      ) {
        saveLocalStudent(cloudStudent);
        return cloudStudent;
      }
    }
  }

  const local = (await hydrateLocalStudent()) || getLocalStudent();
  if (
    local &&
    matchesIdentifier(local) &&
    local.passwordHash &&
    (await verifyPasswordHash(pw, local.passwordHash))
  ) {
    return local;
  }

  throw new Error('Invalid School ID Number / email or password.');
}

export async function resetStudentPasswordOfflineFirst(input: {
  identifier: string;
  email: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const identifier = input.identifier.trim();
  const email = input.email.trim().toLowerCase();
  const newPassword = input.newPassword;
  const confirmPassword = input.confirmPassword;

  if (!identifier || !email) {
    throw new Error('Please enter both your School ID Number and registered Email Address.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }
  if (newPassword !== confirmPassword) {
    throw new Error('New password and confirm password do not match.');
  }

  let serverMessage = '';
  if (navigator.onLine) {
    try {
      const res = await fetch('/api/students/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          email,
          newPassword,
          confirmPassword,
        }),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to reset password.');
        }
        serverMessage =
          data.message || 'Password updated successfully. You can now sign in with your new password.';
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }
  }

  const local = (await hydrateLocalStudent()) || getLocalStudent();
  const localMatches =
    local &&
    (local.studentNumber.trim().toLowerCase() === identifier.toLowerCase() ||
      local.email.trim().toLowerCase() === identifier.toLowerCase()) &&
    local.email.trim().toLowerCase() === email;

  if (localMatches && local) {
    const nextHash = await hashPassword(newPassword);
    saveLocalStudent({ ...local, passwordHash: nextHash, updatedAt: new Date().toISOString() });
    if (!serverMessage) {
      return {
        ok: true,
        message: 'Local account password updated. Sign in with your new password.',
      };
    }
  }

  if (serverMessage) {
    return { ok: true, message: serverMessage };
  }

  throw new Error('Unable to verify your School ID Number and registered Email Address while offline.');
}

export interface DriverRegistrationPayload {
  id: string;
  fullName: string;
  email?: string;
  plateNumber: string;
  todaName: string;
  licenseNumber: string;
  contactNumber: string;
  password: string;
  confirmPassword: string;
  consentAccepted: boolean;
}

export async function registerDriverOfflineFirst(
  input: DriverRegistrationPayload
): Promise<{ driver: DriverProfile; synced: boolean }> {
  if (!input.fullName.trim() || !input.plateNumber.trim()) {
    throw new Error('Driver full name and tricycle plate number are required.');
  }
  if (!input.password || input.password.length < 6) {
    throw new Error('Please enter a password of at least 6 characters.');
  }
  if (input.password !== input.confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }
  if (!input.consentAccepted) {
    throw new Error('Data Privacy Act of 2012 consent is required.');
  }

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(input.password);
  const driverBase: DriverProfile = {
    id: input.id,
    fullName: input.fullName.trim(),
    email: (input.email || '').trim(),
    plateNumber: input.plateNumber.trim().toUpperCase(),
    todaName: input.todaName.trim(),
    licenseNumber: input.licenseNumber.trim(),
    contactNumber: input.contactNumber.trim(),
    consentAccepted: true,
    passwordHash,
    verificationStatus: 'pending',
    verificationNote: 'Awaiting administrator verification.',
    createdAt: now,
    updatedAt: now,
    pendingSync: true,
  };
  saveLocalDriver(driverBase);

  const serverPayload = {
    ...driverBase,
    password: input.password,
    confirmPassword: input.confirmPassword,
  };

  if (!navigator.onLine) {
    enqueueAction({
      id: `driver-${driverBase.id}`,
      type: 'register_driver',
      payload: serverPayload,
      queuedAt: now,
    });
    return { driver: driverBase, synced: false };
  }

  let syncedDriver: DriverProfile | null = null;
  let synced = false;

  try {
    const res = await fetch('/api/drivers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serverPayload),
    });
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Failed to register driver.');
      }
      const saved = (await res.json()) as DriverProfile;
      syncedDriver = { ...saved, passwordHash, pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  if (isCloudSyncReady()) {
    try {
      const cloudSaved = await registerCloudDriver(syncedDriver || driverBase, passwordHash);
      syncedDriver = { ...(syncedDriver || driverBase), ...cloudSaved, pendingSync: false };
      synced = true;
    } catch {
      // Optional cloud sync fallback
    }
  }

  if (syncedDriver && synced) {
    saveLocalDriver(syncedDriver);
    return { driver: syncedDriver, synced: true };
  }

  enqueueAction({
    id: `driver-${driverBase.id}`,
    type: 'register_driver',
    payload: serverPayload,
    queuedAt: now,
  });
  return { driver: driverBase, synced: false };
}

export async function loginDriverOfflineFirst(input: {
  plateNumber: string;
  password: string;
}): Promise<DriverProfile> {
  const rawId = input.plateNumber.trim();
  const plate = rawId.toUpperCase();
  const pw = input.password;
  if (!rawId || !pw) {
    throw new Error('Please enter both your tricycle plate number / email and password.');
  }

  const matchesDriverIdentifier = (d: DriverProfile): boolean =>
    d.plateNumber.trim().toUpperCase() === plate ||
    (Boolean(d.email?.trim()) && d.email!.trim().toLowerCase() === rawId.toLowerCase());

  if (navigator.onLine) {
    try {
      const res = await fetch('/api/drivers/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: rawId, plateNumber: plate, password: pw }),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json().catch(() => ({}))) as DriverProfile & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Invalid tricycle plate number / email or password.');
        }
        const passwordHash = await hashPassword(pw);
        const restored: DriverProfile = { ...data, passwordHash, pendingSync: false };
        saveLocalDriver(restored);
        return restored;
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      const cloudDriver = await fetchMyCloudDriver();
      if (
        cloudDriver &&
        matchesDriverIdentifier(cloudDriver) &&
        cloudDriver.passwordHash &&
        (await verifyPasswordHash(pw, cloudDriver.passwordHash))
      ) {
        saveLocalDriver(cloudDriver);
        return cloudDriver;
      }
    }
  }

  const local = getLocalDriver();
  if (
    local &&
    matchesDriverIdentifier(local) &&
    local.passwordHash &&
    (await verifyPasswordHash(pw, local.passwordHash))
  ) {
    return local;
  }

  throw new Error('Invalid tricycle plate number / email or password.');
}

export async function resetDriverPasswordOfflineFirst(input: {
  identifier: string;
  email: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const identifier = input.identifier.trim();
  const email = input.email.trim().toLowerCase();
  const newPassword = input.newPassword;
  const confirmPassword = input.confirmPassword;

  if (!identifier || !email) {
    throw new Error('Please enter both your Tricycle Plate Number and registered Email Address.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }
  if (newPassword !== confirmPassword) {
    throw new Error('New password and confirm password do not match.');
  }

  let serverMessage = '';
  if (navigator.onLine) {
    try {
      const res = await fetch('/api/drivers/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          email,
          newPassword,
          confirmPassword,
        }),
      });
      if (isJsonResponse(res)) {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to reset password.');
        }
        serverMessage =
          data.message || 'Password updated successfully. You can now sign in with your new password.';
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }
  }

  const local = getLocalDriver();
  const localMatches =
    local &&
    (local.plateNumber.trim().toUpperCase() === identifier.toUpperCase() ||
      (local.email || '').trim().toLowerCase() === identifier.toLowerCase()) &&
    (local.email || '').trim().toLowerCase() === email;

  if (localMatches && local) {
    const nextHash = await hashPassword(newPassword);
    saveLocalDriver({ ...local, passwordHash: nextHash, updatedAt: new Date().toISOString() });
    if (!serverMessage) {
      return {
        ok: true,
        message: 'Local driver password updated. Sign in with your new password.',
      };
    }
  }

  if (serverMessage) {
    return { ok: true, message: serverMessage };
  }

  throw new Error('Unable to verify your Tricycle Plate Number and registered Email Address while offline.');
}

export async function refreshDriverProfile(driver: DriverProfile): Promise<DriverProfile> {
  if (!navigator.onLine) return driver;
  if (isCloudSyncReady()) {
    try {
      const cloud = await fetchMyCloudDriver();
      if (cloud) {
        const merged = { ...driver, ...cloud, passwordHash: driver.passwordHash };
        saveLocalDriver(merged);
        return merged;
      }
    } catch {
      // Fallback to Express
    }
  }
  try {
    const res = await fetch(`/api/drivers/${encodeURIComponent(driver.id)}`);
    if (res.ok && isJsonResponse(res)) {
      const remote = (await res.json()) as DriverProfile;
      const merged = { ...driver, ...remote, passwordHash: driver.passwordHash, pendingSync: false };
      saveLocalDriver(merged);
      return merged;
    }
  } catch {
    // Keep cached driver
  }
  return driver;
}

export async function fetchDriverReportsOfflineFirst(
  driver: DriverProfile
): Promise<FareDisputeReport[]> {
  if (driver.verificationStatus !== 'verified') {
    saveLocalDriverReports([]);
    return [];
  }
  if (!navigator.onLine) return getLocalDriverReports();

  if (isCloudSyncReady()) {
    try {
      const cloudReps = await fetchCloudDriverReports(driver.plateNumber);
      if (cloudReps.length > 0) {
        saveLocalDriverReports(cloudReps);
        return cloudReps;
      }
    } catch {
      // Fallback to Express
    }
  }

  try {
    const res = await fetch(`/api/drivers/${encodeURIComponent(driver.id)}/reports`);
    if (res.ok && isJsonResponse(res)) {
      const rows = (await res.json()) as FareDisputeReport[];
      saveLocalDriverReports(rows);
      return rows;
    }
  } catch {
    // Keep local
  }
  return getLocalDriverReports();
}

export async function replyToReportAsDriverOfflineFirst(input: {
  driver: DriverProfile;
  reportId: string;
  driverReply: string;
}): Promise<FareDisputeReport[]> {
  const replyText = input.driverReply.trim();
  if (!replyText) throw new Error('Please write your explanation before sending.');
  if (input.driver.verificationStatus !== 'verified') {
    throw new Error('Only approved drivers can reply to fare reports.');
  }

  let updatedReport: FareDisputeReport | null = null;
  if (navigator.onLine) {
    try {
      const res = await fetch(
        `/api/drivers/reports/${encodeURIComponent(input.reportId)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ driverId: input.driver.id, driverReply: replyText }),
        }
      );
      if (isJsonResponse(res)) {
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || 'Could not send driver reply.');
        }
        updatedReport = (await res.json()) as FareDisputeReport;
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      await replyToCloudReportAsDriver(input.reportId, replyText);
    }
  }

  const now = new Date().toISOString();
  const next = getLocalDriverReports().map((r) =>
    r.id === input.reportId
      ? updatedReport || { ...r, driverReply: replyText, driverRepliedAt: now, updatedAt: now }
      : r
  );
  saveLocalDriverReports(next);
  return next;
}

export async function saveTripOfflineFirst(
  trip: TripRecord
): Promise<{ trips: TripRecord[]; synced: boolean }> {
  const existing = getLocalTrips();
  const localTrip: TripRecord = { ...trip, pendingSync: true };
  const updatedLocal = [localTrip, ...existing.filter((t) => t.id !== trip.id)].slice(0, 50);
  saveLocalTrips(updatedLocal);

  if (!navigator.onLine) {
    enqueueAction({
      id: `trip-${trip.id}`,
      type: 'save_trip',
      payload: localTrip,
      queuedAt: new Date().toISOString(),
    });
    return { trips: updatedLocal, synced: false };
  }

  let synced = false;
  let savedTrip = localTrip;

  try {
    const res = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trip),
    });
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        saveLocalTrips(existing);
        throw new Error(errData.error || 'Only approved students can save trips.');
      }
      savedTrip = { ...((await res.json()) as TripRecord), pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  if (isCloudSyncReady()) {
    try {
      const cloudSaved = await saveCloudTrip(trip);
      savedTrip = { ...savedTrip, ...cloudSaved, pendingSync: false };
      synced = true;
    } catch {
      // Cloud sync optional if Express saved
    }
  }

  if (synced) {
    const syncedList = [savedTrip, ...existing.filter((t) => t.id !== trip.id)].slice(0, 50);
    saveLocalTrips(syncedList);
    return { trips: syncedList, synced: true };
  }

  enqueueAction({
    id: `trip-${trip.id}`,
    type: 'save_trip',
    payload: localTrip,
    queuedAt: new Date().toISOString(),
  });
  return { trips: updatedLocal, synced: false };
}

export async function deleteTripOfflineFirst(
  tripId: string,
  studentId: string
): Promise<TripRecord[]> {
  const existing = getLocalTrips();
  if (navigator.onLine) {
    try {
      const res = await fetch(
        `/api/trips/${encodeURIComponent(tripId)}?studentId=${encodeURIComponent(studentId)}`,
        { method: 'DELETE' }
      );
      if (isJsonResponse(res) && !res.ok && res.status !== 404) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not delete trip.');
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      await deleteCloudTrip(tripId).catch(() => undefined);
    }
  }
  const next = existing.filter((t) => t.id !== tripId);
  saveLocalTrips(next);
  setSyncQueue(getSyncQueue().filter((q) => q.id !== `trip-${tripId}`));
  return next;
}

export async function submitReportOfflineFirst(
  reportInput: Omit<
    FareDisputeReport,
    'status' | 'adminResponse' | 'respondedAt' | 'createdAt' | 'updatedAt' | 'driverReply' | 'driverRepliedAt'
  >
): Promise<{ reports: FareDisputeReport[]; synced: boolean }> {
  const now = new Date().toISOString();
  const optimistic: FareDisputeReport = {
    ...reportInput,
    status: 'Submitted',
    driverReply: '',
    driverRepliedAt: null,
    adminResponse: '',
    respondedAt: null,
    createdAt: now,
    updatedAt: now,
    pendingSync: true,
  };
  const existing = getLocalReports();
  const updatedLocal = [optimistic, ...existing.filter((r) => r.id !== optimistic.id)];
  saveLocalReports(updatedLocal);

  if (!navigator.onLine) {
    enqueueAction({
      id: `report-${optimistic.id}`,
      type: 'submit_report',
      payload: optimistic,
      queuedAt: now,
    });
    return { reports: updatedLocal, synced: false };
  }

  let synced = false;
  let savedReport = optimistic;

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(optimistic),
    });
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        saveLocalReports(existing);
        throw new Error(errData.error || 'Could not submit fare dispute report.');
      }
      savedReport = { ...((await res.json()) as FareDisputeReport), pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  if (isCloudSyncReady()) {
    try {
      const cloudSaved = await submitCloudReport(optimistic);
      savedReport = { ...savedReport, ...cloudSaved, pendingSync: false };
      synced = true;
    } catch {
      // Optional cloud sync
    }
  }

  if (synced) {
    const syncedList = [savedReport, ...existing.filter((r) => r.id !== optimistic.id)];
    saveLocalReports(syncedList);
    return { reports: syncedList, synced: true };
  }

  enqueueAction({
    id: `report-${optimistic.id}`,
    type: 'submit_report',
    payload: optimistic,
    queuedAt: now,
  });
  return { reports: updatedLocal, synced: false };
}

export async function deleteReportOfflineFirst(
  reportId: string,
  studentId: string
): Promise<FareDisputeReport[]> {
  const existing = getLocalReports();
  const target = existing.find((r) => r.id === reportId);
  if (target && target.status !== 'Submitted') {
    throw new Error('Only unhandled reports (status: Submitted) can be deleted.');
  }

  if (navigator.onLine) {
    try {
      const res = await fetch(
        `/api/reports/${encodeURIComponent(reportId)}?studentId=${encodeURIComponent(studentId)}`,
        { method: 'DELETE' }
      );
      if (isJsonResponse(res) && !res.ok && res.status !== 404) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not delete report.');
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      await deleteCloudReport(reportId).catch(() => undefined);
    }
  }

  const next = existing.filter((r) => r.id !== reportId);
  saveLocalReports(next);
  setSyncQueue(getSyncQueue().filter((q) => q.id !== `report-${reportId}`));
  return next;
}

export async function lookupVerifiedStudentByNumber(
  studentNumber: string,
  password = ''
): Promise<StudentProfile> {
  if (password) {
    return loginStudentOfflineFirst({ studentNumber, password });
  }
  const res = await fetch('/api/students/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentNumber: studentNumber.trim(), password }),
  });
  if (!isJsonResponse(res)) {
    const local = (await hydrateLocalStudent()) || getLocalStudent();
    if (
      local &&
      local.studentNumber.trim().toLowerCase() === studentNumber.trim().toLowerCase()
    ) {
      return local;
    }
    throw new Error('Account lookup requires an active server connection.');
  }
  const data = (await res.json().catch(() => ({}))) as StudentProfile & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'No existing account found for that School ID Number.');
  }
  const restored: StudentProfile = { ...data, pendingSync: false };
  saveLocalStudent(restored);
  return restored;
}

export async function fetchAndCacheFreedomWall(): Promise<FreedomWallPost[]> {
  if (!navigator.onLine) return getLocalFreedomWall();

  if (isCloudSyncReady()) {
    try {
      const cloudPosts = await fetchCloudFreedomWall();
      if (cloudPosts.length > 0) {
        saveLocalFreedomWall(cloudPosts);
        return cloudPosts;
      }
    } catch {
      // Fallback to Express
    }
  }

  try {
    const res = await fetch('/api/freedom-wall');
    if (!res.ok || !isJsonResponse(res)) return getLocalFreedomWall();
    const posts = (await res.json()) as FreedomWallPost[];
    saveLocalFreedomWall(posts);
    return posts;
  } catch {
    return getLocalFreedomWall();
  }
}

function getWallAuthorMeta(author: StudentProfile | DriverProfile): {
  id: string;
  fullName: string;
  schoolOrToda: string;
  verified: boolean;
} {
  if ('studentNumber' in author) {
    return {
      id: author.id,
      fullName: author.fullName,
      schoolOrToda: author.schoolName,
      verified: author.verificationStatus === 'verified',
    };
  }
  return {
    id: author.id,
    fullName: author.fullName,
    schoolOrToda: `Tricycle Driver${author.todaName ? ` · ${author.todaName}` : ` · ${author.plateNumber}`}`,
    verified: author.verificationStatus === 'verified',
  };
}

export async function createWallPostOfflineFirst(input: {
  student: StudentProfile | DriverProfile;
  topic: FreedomWallTopic;
  content: string;
  isAnonymous: boolean;
}): Promise<{ posts: FreedomWallPost[]; synced: boolean }> {
  const now = new Date().toISOString();
  const meta = getWallAuthorMeta(input.student);
  const optimistic: FreedomWallPost = {
    id: `wall-${crypto.randomUUID()}`,
    studentId: meta.id,
    authorName: input.isAnonymous ? 'Bulan Commuter' : meta.fullName,
    authorSchool: meta.schoolOrToda,
    authorVerified: meta.verified,
    topic: input.topic,
    content: input.content,
    isAnonymous: input.isAnonymous,
    createdAt: now,
    replies: [],
    pendingSync: true,
  };

  const existing = getLocalFreedomWall();
  const updatedLocal = [optimistic, ...existing.filter((p) => p.id !== optimistic.id)];
  saveLocalFreedomWall(updatedLocal);

  const payload = {
    id: optimistic.id,
    studentId: meta.id,
    topic: input.topic,
    content: input.content,
    isAnonymous: input.isAnonymous,
    createdAt: now,
  };

  if (!navigator.onLine) {
    enqueueAction({
      id: `wall-post-${optimistic.id}`,
      type: 'create_wall_post',
      payload,
      queuedAt: now,
    });
    return { posts: updatedLocal, synced: false };
  }

  let synced = false;
  let savedPost = optimistic;

  try {
    const res = await fetch('/api/freedom-wall/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        saveLocalFreedomWall(existing);
        throw new Error(errData.error || 'Could not post to the Freedom Wall.');
      }
      savedPost = { ...((await res.json()) as FreedomWallPost), pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  if (isCloudSyncReady()) {
    try {
      const cloudSaved = await createCloudWallPost(optimistic);
      savedPost = { ...savedPost, ...cloudSaved, pendingSync: false };
      synced = true;
    } catch {
      // Non-fatal fallback
    }
  }

  if (synced) {
    const syncedList = [savedPost, ...existing.filter((p) => p.id !== savedPost.id)];
    saveLocalFreedomWall(syncedList);
    return { posts: syncedList, synced: true };
  }

  enqueueAction({
    id: `wall-post-${optimistic.id}`,
    type: 'create_wall_post',
    payload,
    queuedAt: now,
  });
  return { posts: updatedLocal, synced: false };
}

export async function replyWallPostOfflineFirst(input: {
  student: StudentProfile | DriverProfile;
  postId: string;
  content: string;
  isAnonymous: boolean;
}): Promise<{ posts: FreedomWallPost[]; synced: boolean }> {
  const now = new Date().toISOString();
  const meta = getWallAuthorMeta(input.student);
  const optimisticReply: FreedomWallReply = {
    id: `wrep-${crypto.randomUUID()}`,
    postId: input.postId,
    studentId: meta.id,
    authorName: input.isAnonymous ? 'Bulan Commuter' : meta.fullName,
    authorSchool: meta.schoolOrToda,
    authorVerified: meta.verified,
    content: input.content,
    isAnonymous: input.isAnonymous,
    createdAt: now,
    pendingSync: true,
  };

  const existing = getLocalFreedomWall();
  const updatedLocal = existing.map((post) =>
    post.id === input.postId
      ? { ...post, replies: [...post.replies, optimisticReply] }
      : post
  );
  saveLocalFreedomWall(updatedLocal);

  const payload = {
    id: optimisticReply.id,
    postId: input.postId,
    studentId: meta.id,
    content: input.content,
    isAnonymous: input.isAnonymous,
    createdAt: now,
  };

  if (!navigator.onLine) {
    enqueueAction({
      id: `wall-reply-${optimisticReply.id}`,
      type: 'reply_wall_post',
      payload,
      queuedAt: now,
    });
    return { posts: updatedLocal, synced: false };
  }

  let synced = false;
  let savedReply = optimisticReply;

  try {
    const res = await fetch(
      `/api/freedom-wall/posts/${encodeURIComponent(input.postId)}/replies`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (isJsonResponse(res)) {
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        saveLocalFreedomWall(existing);
        throw new Error(errData.error || 'Could not send reply.');
      }
      savedReply = { ...((await res.json()) as FreedomWallReply), pendingSync: false };
      synced = true;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }

  if (isCloudSyncReady()) {
    try {
      const cloudReply = await createCloudWallReply(optimisticReply);
      savedReply = { ...savedReply, ...cloudReply, pendingSync: false };
      synced = true;
    } catch {
      // Optional cloud sync
    }
  }

  if (synced) {
    const syncedList = existing.map((post) =>
      post.id === input.postId
        ? {
            ...post,
            replies: [...post.replies.filter((r) => r.id !== savedReply.id), savedReply],
          }
        : post
    );
    saveLocalFreedomWall(syncedList);
    return { posts: syncedList, synced: true };
  }

  enqueueAction({
    id: `wall-reply-${optimisticReply.id}`,
    type: 'reply_wall_post',
    payload,
    queuedAt: now,
  });
  return { posts: updatedLocal, synced: false };
}

export async function deleteWallPostRemote(
  postId: string,
  authorId: string
): Promise<FreedomWallPost[]> {
  const existing = getLocalFreedomWall();
  if (navigator.onLine) {
    try {
      const res = await fetch(
        `/api/freedom-wall/posts/${encodeURIComponent(postId)}?studentId=${encodeURIComponent(authorId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok && isJsonResponse(res) && res.status !== 404) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not delete post.');
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      await deleteCloudWallPost(postId).catch(() => undefined);
    }
  }
  const next = existing.filter((p) => p.id !== postId);
  saveLocalFreedomWall(next);
  return next;
}

export async function deleteWallReplyRemote(
  postId: string,
  replyId: string,
  authorId: string
): Promise<FreedomWallPost[]> {
  const existing = getLocalFreedomWall();
  if (navigator.onLine) {
    try {
      const res = await fetch(
        `/api/freedom-wall/replies/${encodeURIComponent(replyId)}?studentId=${encodeURIComponent(authorId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok && isJsonResponse(res) && res.status !== 404) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Could not delete reply.');
      }
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }

    if (isCloudSyncReady()) {
      await deleteCloudWallReply(postId, replyId).catch(() => undefined);
    }
  }
  const next = existing.map((p) =>
    p.id === postId ? { ...p, replies: p.replies.filter((r) => r.id !== replyId) } : p
  );
  saveLocalFreedomWall(next);
  return next;
}

export async function syncWithServer(studentId: string): Promise<{
  student: StudentProfile | null;
  trips: TripRecord[];
  reports: FareDisputeReport[];
  freedomWall: FreedomWallPost[];
  fareRules: FareRules;
  pendingCount: number;
}> {
  const queue = getSyncQueue().sort((a, b) => {
    if (a.type === 'register_student' && b.type !== 'register_student') return -1;
    if (b.type === 'register_student' && a.type !== 'register_student') return 1;
    if (a.type === 'create_wall_post' && b.type === 'reply_wall_post') return -1;
    if (b.type === 'create_wall_post' && a.type === 'reply_wall_post') return 1;
    return 0;
  });
  const remaining: SyncQueueItem[] = [];

  if (navigator.onLine) {
    for (const item of queue) {
      try {
        if (item.type === 'register_student') {
          const res = await fetch('/api/students', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        } else if (item.type === 'register_driver') {
          const res = await fetch('/api/drivers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        } else if (item.type === 'save_trip') {
          const res = await fetch('/api/trips', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        } else if (item.type === 'submit_report') {
          const res = await fetch('/api/reports', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        } else if (item.type === 'create_wall_post') {
          const res = await fetch('/api/freedom-wall/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.payload),
          });
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        } else if (item.type === 'reply_wall_post') {
          const payload = item.payload as { postId: string };
          const res = await fetch(
            `/api/freedom-wall/posts/${encodeURIComponent(payload.postId)}/replies`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(item.payload),
            }
          );
          if (!isJsonResponse(res) || (!res.ok && res.status >= 500)) remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    setSyncQueue(remaining);
  } else {
    remaining.push(...queue);
  }

  let student = await hydrateLocalStudent();
  let trips = getLocalTrips();
  let reports = getLocalReports();
  const fareRules = await fetchAndCacheFareRules();
  let activeStudentId = student?.id || studentId;

  if (navigator.onLine) {
    if (isCloudSyncReady()) {
      try {
        const cloudStudent = await fetchMyCloudStudent();
        if (cloudStudent) {
          student = {
            ...(student || cloudStudent),
            ...cloudStudent,
            passwordHash: student?.passwordHash || cloudStudent.passwordHash,
            pendingSync: false,
          };
          saveLocalStudent(student);
          activeStudentId = student.id;
        }
      } catch {
        // Fallback to Express
      }
    }

    try {
      const sRes = await fetch(`/api/students/${encodeURIComponent(activeStudentId)}`);
      if (sRes.ok && isJsonResponse(sRes)) {
        const remote = (await sRes.json()) as StudentProfile;
        student = {
          ...remote,
          passwordHash: student?.passwordHash,
          pendingSync: false,
        };
        saveLocalStudent(student);
        activeStudentId = student.id;
      } else if (sRes.status === 404 && isJsonResponse(sRes)) {
        const curRes = await fetch('/api/students/current');
        if (curRes.ok && isJsonResponse(curRes)) {
          const remote = (await curRes.json()) as StudentProfile;
          student = { ...remote, passwordHash: student?.passwordHash, pendingSync: false };
          saveLocalStudent(student);
          activeStudentId = student.id;
        }
      }
    } catch {
      // Keep local student cache
    }

    if (isCloudSyncReady()) {
      try {
        const cloudTrips = await fetchMyCloudTrips();
        if (cloudTrips.length > 0) {
          trips = cloudTrips;
          saveLocalTrips(trips);
        }
      } catch {
        // Fallback to Express
      }
    }

    try {
      const tRes = await fetch(`/api/trips?studentId=${encodeURIComponent(activeStudentId)}`);
      if (tRes.ok && isJsonResponse(tRes)) {
        const remoteTrips = (await tRes.json()) as TripRecord[];
        const queuedTripIds = new Set(
          remaining.filter((q) => q.type === 'save_trip').map((q) => (q.payload as TripRecord).id)
        );
        const unsyncedTrips = trips.filter((t) => queuedTripIds.has(t.id));
        const mergedMap = new Map<string, TripRecord>();
        for (const t of [...unsyncedTrips, ...remoteTrips]) {
          if (!mergedMap.has(t.id)) mergedMap.set(t.id, t);
        }
        trips = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        saveLocalTrips(trips);
      }
    } catch {
      // Keep local trip cache
    }

    if (isCloudSyncReady()) {
      try {
        const cloudReps = await fetchMyCloudReports();
        if (cloudReps.length > 0) {
          reports = cloudReps;
          saveLocalReports(reports);
        }
      } catch {
        // Fallback to Express
      }
    }

    try {
      const rRes = await fetch(`/api/reports?studentId=${encodeURIComponent(activeStudentId)}`);
      if (rRes.ok && isJsonResponse(rRes)) {
        const remoteReports = (await rRes.json()) as FareDisputeReport[];
        const queuedReportIds = new Set(
          remaining
            .filter((q) => q.type === 'submit_report')
            .map((q) => (q.payload as FareDisputeReport).id)
        );
        const unsyncedReports = reports.filter((r) => queuedReportIds.has(r.id));
        const mergedMap = new Map<string, FareDisputeReport>();
        for (const r of [...unsyncedReports, ...remoteReports]) {
          if (!mergedMap.has(r.id)) mergedMap.set(r.id, r);
        }
        reports = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        saveLocalReports(reports);
      }
    } catch {
      // Keep local reports cache
    }
  }

  let freedomWall = getLocalFreedomWall();
  if (navigator.onLine) {
    freedomWall = await fetchAndCacheFreedomWall();
  }

  return {
    student,
    trips,
    reports,
    freedomWall,
    fareRules,
    pendingCount: remaining.length,
  };
}
