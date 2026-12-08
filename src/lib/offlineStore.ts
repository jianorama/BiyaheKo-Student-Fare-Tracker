import type {
  FareDisputeReport,
  FareRules,
  FreedomWallPost,
  FreedomWallReply,
  FreedomWallTopic,
  StudentProfile,
  TripRecord,
} from '../types';
import { DEFAULT_FARE_RULES } from './bulanData';

const KEYS = {
  STUDENT: 'biyaheko_student_profile_v1',
  STUDENT_META: 'biyaheko_student_meta_v1',
  TRIPS: 'biyaheko_trips_v1',
  REPORTS: 'biyaheko_reports_v1',
  FREEDOM_WALL: 'biyaheko_freedom_wall_v1',
  FARE_RULES: 'biyaheko_fare_rules_v1',
  SYNC_QUEUE: 'biyaheko_sync_queue_v1',
  DEVICE_STUDENT_ID: 'biyaheko_device_student_id_v1',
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

  // Persist full profile + ID images in IndexedDB (never overwrite full images with compact placeholder)
  if (student.idFrontImage !== '__idb__' && student.idBackImage !== '__idb__') {
    void idbSet(KEYS.STUDENT, student);
  }

  // Save compact metadata backup in localStorage so verified state is never lost on quota limits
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

  if (idbStudent && (!local || local.idFrontImage === '__idb__' || idbStudent.updatedAt >= local.updatedAt)) {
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
  try {
    if (!navigator.onLine) return getLocalFareRules();
    const res = await fetch('/api/fare-rules');
    if (!res.ok || !isJsonResponse(res)) return getLocalFareRules();
    const rules = (await res.json()) as FareRules;
    saveLocalFareRules(rules);
    return rules;
  } catch {
    return getLocalFareRules();
  }
}

export async function registerStudentOfflineFirst(
  input: Omit<StudentProfile, 'verificationStatus' | 'createdAt' | 'updatedAt'>
): Promise<{ student: StudentProfile; synced: boolean }> {
  const existing = (await hydrateLocalStudent()) || getLocalStudent();
  const now = new Date().toISOString();
  const resolvedFront =
    input.idFrontImage && input.idFrontImage !== '__idb__'
      ? input.idFrontImage
      : existing?.idFrontImage && existing.idFrontImage !== '__idb__'
      ? existing.idFrontImage
      : '';
  const resolvedBack =
    input.idBackImage && input.idBackImage !== '__idb__'
      ? input.idBackImage
      : existing?.idBackImage && existing.idBackImage !== '__idb__'
      ? existing.idBackImage
      : '';

  const optimistic: StudentProfile = {
    ...input,
    idFrontImage: resolvedFront || input.idFrontImage,
    idBackImage: resolvedBack || input.idBackImage,
    verificationStatus: 'verified',
    verificationNote:
      existing?.verificationStatus === 'verified' && existing.verificationNote
        ? existing.verificationNote
        : 'Verified automatically upon submission of front and back Bulan school ID.',
    createdAt: existing?.id === input.id ? existing.createdAt : now,
    updatedAt: now,
    pendingSync: true,
  };
  saveLocalStudent(optimistic);

  if (!navigator.onLine) {
    enqueueAction({
      id: `student-${optimistic.id}`,
      type: 'register_student',
      payload: optimistic,
      queuedAt: now,
    });
    return { student: optimistic, synced: false };
  }

  try {
    const res = await fetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(optimistic),
    });
    if (!isJsonResponse(res)) {
      enqueueAction({
        id: `student-${optimistic.id}`,
        type: 'register_student',
        payload: optimistic,
        queuedAt: now,
      });
      return { student: optimistic, synced: false };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Failed to register student.');
    }
    const saved = (await res.json()) as StudentProfile;
    saveLocalStudent({ ...saved, pendingSync: false });
    return { student: { ...saved, pendingSync: false }, synced: true };
  } catch (err) {
    // Only queue if network failed, rethrow validation errors
    if (err instanceof TypeError) {
      enqueueAction({
        id: `student-${optimistic.id}`,
        type: 'register_student',
        payload: optimistic,
        queuedAt: now,
      });
      return { student: optimistic, synced: false };
    }
    throw err;
  }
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

  try {
    const res = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trip),
    });
    if (!res.ok || !isJsonResponse(res)) throw new Error('Trip save failed');
    const saved = (await res.json()) as TripRecord;
    const syncedList = [
      { ...saved, pendingSync: false },
      ...existing.filter((t) => t.id !== trip.id),
    ].slice(0, 50);
    saveLocalTrips(syncedList);
    return { trips: syncedList, synced: true };
  } catch {
    enqueueAction({
      id: `trip-${trip.id}`,
      type: 'save_trip',
      payload: localTrip,
      queuedAt: new Date().toISOString(),
    });
    return { trips: updatedLocal, synced: false };
  }
}

export async function submitReportOfflineFirst(
  reportInput: Omit<
    FareDisputeReport,
    'status' | 'adminResponse' | 'respondedAt' | 'createdAt' | 'updatedAt'
  >
): Promise<{ reports: FareDisputeReport[]; synced: boolean }> {
  const now = new Date().toISOString();
  const optimistic: FareDisputeReport = {
    ...reportInput,
    status: 'Submitted',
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

  try {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(optimistic),
    });
    if (!isJsonResponse(res)) {
      enqueueAction({
        id: `report-${optimistic.id}`,
        type: 'submit_report',
        payload: optimistic,
        queuedAt: now,
      });
      return { reports: updatedLocal, synced: false };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not submit fare dispute report.');
    }
    const saved = (await res.json()) as FareDisputeReport;
    const syncedList = [
      { ...saved, pendingSync: false },
      ...existing.filter((r) => r.id !== optimistic.id),
    ];
    saveLocalReports(syncedList);
    return { reports: syncedList, synced: true };
  } catch (err) {
    if (err instanceof TypeError) {
      enqueueAction({
        id: `report-${optimistic.id}`,
        type: 'submit_report',
        payload: optimistic,
        queuedAt: now,
      });
      return { reports: updatedLocal, synced: false };
    }
    throw err;
  }
}

export async function lookupVerifiedStudentByNumber(
  studentNumber: string
): Promise<StudentProfile> {
  const res = await fetch('/api/students/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentNumber: studentNumber.trim() }),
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
    throw new Error(data.error || 'No verified account found for that School ID Number.');
  }
  const restored: StudentProfile = { ...data, pendingSync: false };
  saveLocalStudent(restored);
  return restored;
}

export async function fetchAndCacheFreedomWall(): Promise<FreedomWallPost[]> {
  try {
    if (!navigator.onLine) return getLocalFreedomWall();
    const res = await fetch('/api/freedom-wall');
    if (!res.ok || !isJsonResponse(res)) return getLocalFreedomWall();
    const posts = (await res.json()) as FreedomWallPost[];
    saveLocalFreedomWall(posts);
    return posts;
  } catch {
    return getLocalFreedomWall();
  }
}

export async function createWallPostOfflineFirst(input: {
  student: StudentProfile;
  topic: FreedomWallTopic;
  content: string;
  isAnonymous: boolean;
}): Promise<{ posts: FreedomWallPost[]; synced: boolean }> {
  const now = new Date().toISOString();
  const optimistic: FreedomWallPost = {
    id: `wall-${crypto.randomUUID()}`,
    studentId: input.student.id,
    authorName: input.isAnonymous ? 'Bulan Student' : input.student.fullName,
    authorSchool: input.student.schoolName,
    authorVerified: input.student.verificationStatus === 'verified',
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
    studentId: input.student.id,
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

  try {
    const res = await fetch('/api/freedom-wall/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!isJsonResponse(res)) {
      enqueueAction({
        id: `wall-post-${optimistic.id}`,
        type: 'create_wall_post',
        payload,
        queuedAt: now,
      });
      return { posts: updatedLocal, synced: false };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      saveLocalFreedomWall(existing);
      throw new Error(errData.error || 'Could not post to the Freedom Wall.');
    }
    const saved = (await res.json()) as FreedomWallPost;
    const syncedList = [
      { ...saved, pendingSync: false },
      ...existing.filter((p) => p.id !== saved.id),
    ];
    saveLocalFreedomWall(syncedList);
    return { posts: syncedList, synced: true };
  } catch (err) {
    if (err instanceof TypeError) {
      enqueueAction({
        id: `wall-post-${optimistic.id}`,
        type: 'create_wall_post',
        payload,
        queuedAt: now,
      });
      return { posts: updatedLocal, synced: false };
    }
    throw err;
  }
}

export async function replyWallPostOfflineFirst(input: {
  student: StudentProfile;
  postId: string;
  content: string;
  isAnonymous: boolean;
}): Promise<{ posts: FreedomWallPost[]; synced: boolean }> {
  const now = new Date().toISOString();
  const optimisticReply: FreedomWallReply = {
    id: `wrep-${crypto.randomUUID()}`,
    postId: input.postId,
    studentId: input.student.id,
    authorName: input.isAnonymous ? 'Bulan Student' : input.student.fullName,
    authorSchool: input.student.schoolName,
    authorVerified: input.student.verificationStatus === 'verified',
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
    studentId: input.student.id,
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

  try {
    const res = await fetch(
      `/api/freedom-wall/posts/${encodeURIComponent(input.postId)}/replies`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    if (!isJsonResponse(res)) {
      enqueueAction({
        id: `wall-reply-${optimisticReply.id}`,
        type: 'reply_wall_post',
        payload,
        queuedAt: now,
      });
      return { posts: updatedLocal, synced: false };
    }
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      saveLocalFreedomWall(existing);
      throw new Error(errData.error || 'Could not send reply.');
    }
    const savedReply = (await res.json()) as FreedomWallReply;
    const syncedList = existing.map((post) =>
      post.id === input.postId
        ? {
            ...post,
            replies: [
              ...post.replies.filter((r) => r.id !== savedReply.id),
              { ...savedReply, pendingSync: false },
            ],
          }
        : post
    );
    saveLocalFreedomWall(syncedList);
    return { posts: syncedList, synced: true };
  } catch (err) {
    if (err instanceof TypeError) {
      enqueueAction({
        id: `wall-reply-${optimisticReply.id}`,
        type: 'reply_wall_post',
        payload,
        queuedAt: now,
      });
      return { posts: updatedLocal, synced: false };
    }
    throw err;
  }
}

export async function deleteWallPostRemote(
  postId: string,
  studentId: string
): Promise<FreedomWallPost[]> {
  const existing = getLocalFreedomWall();
  try {
    const res = await fetch(
      `/api/freedom-wall/posts/${encodeURIComponent(postId)}?studentId=${encodeURIComponent(studentId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok && isJsonResponse(res)) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not delete post.');
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
  }
  const next = existing.filter((p) => p.id !== postId);
  saveLocalFreedomWall(next);
  return next;
}

export async function deleteWallReplyRemote(
  postId: string,
  replyId: string,
  studentId: string
): Promise<FreedomWallPost[]> {
  const existing = getLocalFreedomWall();
  try {
    const res = await fetch(
      `/api/freedom-wall/replies/${encodeURIComponent(replyId)}?studentId=${encodeURIComponent(studentId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok && isJsonResponse(res)) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Could not delete reply.');
    }
  } catch (err) {
    if (!(err instanceof TypeError)) throw err;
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
    try {
      const sRes = await fetch(`/api/students/${encodeURIComponent(activeStudentId)}`);
      if (sRes.ok && isJsonResponse(sRes)) {
        student = { ...((await sRes.json()) as StudentProfile), pendingSync: false };
        saveLocalStudent(student);
        activeStudentId = student.id;
      } else if (sRes.status === 404 && isJsonResponse(sRes)) {
        // First check if the server still has an active session cookie
        const curRes = await fetch('/api/students/current');
        if (curRes.ok && isJsonResponse(curRes)) {
          student = { ...((await curRes.json()) as StudentProfile), pendingSync: false };
          saveLocalStudent(student);
          activeStudentId = student.id;
        } else if (student?.studentNumber) {
          // Try restoring by School ID Number if already verified on server
          const lookupRes = await fetch('/api/students/lookup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentNumber: student.studentNumber }),
          });
          if (lookupRes.ok && isJsonResponse(lookupRes)) {
            student = { ...((await lookupRes.json()) as StudentProfile), pendingSync: false };
            saveLocalStudent(student);
            activeStudentId = student.id;
          } else if (
            student.idFrontImage &&
            student.idFrontImage !== '__idb__' &&
            student.idBackImage &&
            student.idBackImage !== '__idb__'
          ) {
            // Re-persist locally verified student back to server if DB was reset after an update
            const restoreRes = await fetch('/api/students', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(student),
            });
            if (restoreRes.ok && isJsonResponse(restoreRes)) {
              student = { ...((await restoreRes.json()) as StudentProfile), pendingSync: false };
              saveLocalStudent(student);
              activeStudentId = student.id;
            }
          }
        }
      }
    } catch {
      // Keep local student cache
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
    try {
      const wRes = await fetch('/api/freedom-wall');
      if (wRes.ok && isJsonResponse(wRes)) {
        const remotePosts = (await wRes.json()) as FreedomWallPost[];
        const queuedPostIds = new Set(
          remaining
            .filter((q) => q.type === 'create_wall_post')
            .map((q) => (q.payload as { id: string }).id)
        );
        const unsyncedPosts = freedomWall.filter((p) => queuedPostIds.has(p.id));
        const mergedMap = new Map<string, FreedomWallPost>();
        for (const p of [...unsyncedPosts, ...remotePosts]) {
          if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
        }
        freedomWall = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        saveLocalFreedomWall(freedomWall);
      }
    } catch {
      // Keep local freedom wall cache
    }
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
