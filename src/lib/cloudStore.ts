import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  DriverProfile,
  FareDisputeReport,
  FareRules,
  FreedomWallPost,
  FreedomWallReply,
  StudentProfile,
  TripRecord,
  VerificationStatus,
} from '../types';

export function isCloudSyncReady(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

export function normalizePlateKey(plateNumber: string): string {
  const cleaned = plateNumber
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 64) || 'PLATE_UNKNOWN';
}

function safeRuleId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 120);
  return cleaned || `${prefix}-${crypto.randomUUID()}`;
}

export async function fetchCloudFareRules(): Promise<FareRules | null> {
  if (!isCloudSyncReady()) return null;
  try {
    const snap = await getDocs(query(collection(db, 'fareRules'), limit(1)));
    if (snap.empty) return null;
    const data = snap.docs[0].data() as FareRules;
    return data;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'fareRules');
  }
}

export async function updateCloudFareRules(rules: FareRules): Promise<FareRules> {
  if (!isCloudSyncReady()) {
    throw new Error('Google sign-in is required to sync fare rules to the cloud.');
  }
  const ruleId = safeRuleId(rules.id || 'bulan-matrix-2026-1', 'matrix');
  const payload: FareRules = {
    id: ruleId,
    versionName: rules.versionName.slice(0, 120),
    effectiveDate: rules.effectiveDate.slice(0, 32),
    baseDistanceKm: Number(rules.baseDistanceKm),
    baseRegularFare: Number(rules.baseRegularFare),
    perKmRegularFare: Number(rules.perKmRegularFare),
    studentDiscountPercent: Number(rules.studentDiscountPercent),
    minimumStudentFare: Number(rules.minimumStudentFare),
    gasPriceTier: rules.gasPriceTier || '60-69',
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'fareRules', ruleId), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fareRules/${ruleId}`);
  }
}

export async function registerCloudStudent(
  student: StudentProfile,
  passwordHash: string
): Promise<StudentProfile> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Sign in with Google to save your account online.');
  }
  const uid = auth.currentUser.uid;
  const studentId = safeRuleId(student.id, 'stu');
  const now = new Date().toISOString();

  const publicDoc = {
    id: studentId,
    ownerUid: uid,
    studentNumber: student.studentNumber.trim().slice(0, 64),
    fullName: student.fullName.trim().slice(0, 120),
    schoolName: student.schoolName.trim().slice(0, 160),
    educationLevel: student.educationLevel,
    gradeOrYear: student.gradeOrYear.trim().slice(0, 64),
    track: (student.track || '').trim().slice(0, 120),
    verificationStatus: 'verified' as const,
    verificationNote: '',
    consentAccepted: true,
    createdAt: student.createdAt || now,
    updatedAt: now,
  };

  const privateDoc = {
    ownerUid: uid,
    email: (student.email || auth.currentUser.email || '').trim().slice(0, 160),
    address: (student.address || '').trim().slice(0, 240),
    contactNumber: (student.contactNumber || '').trim().slice(0, 40),
    idFrontImage: (student.idFrontImage || '').slice(0, 390000),
    idBackImage: (student.idBackImage || '').slice(0, 390000),
    passwordHash: passwordHash.slice(0, 256),
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'students', studentId), publicDoc);
    await setDoc(doc(db, 'students', studentId, 'private', 'pii'), privateDoc);
    return {
      ...student,
      ...publicDoc,
      email: privateDoc.email,
      address: privateDoc.address,
      contactNumber: privateDoc.contactNumber,
      passwordHash: privateDoc.passwordHash,
      pendingSync: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `students/${studentId}`);
  }
}

export async function fetchMyCloudStudent(): Promise<StudentProfile | null> {
  if (!isCloudSyncReady() || !auth.currentUser) return null;
  const uid = auth.currentUser.uid;
  try {
    const q = query(collection(db, 'students'), where('ownerUid', '==', uid), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const pub = snap.docs[0].data() as Omit<StudentProfile, 'email' | 'idFrontImage' | 'idBackImage'>;
    let pii: Record<string, unknown> = {};
    try {
      const piiSnap = await getDoc(doc(db, 'students', pub.id, 'private', 'pii'));
      if (piiSnap.exists()) {
        pii = piiSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Private PII subcollection optional fallback
    }
    return {
      ...pub,
      email: String(pii.email || ''),
      address: String(pii.address || ''),
      contactNumber: String(pii.contactNumber || ''),
      idFrontImage: String(pii.idFrontImage || ''),
      idBackImage: String(pii.idBackImage || ''),
      passwordHash: String(pii.passwordHash || ''),
      pendingSync: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students');
  }
}

export async function registerCloudDriver(
  driver: DriverProfile,
  passwordHash: string
): Promise<DriverProfile> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Sign in with Google to save your driver account online.');
  }
  const uid = auth.currentUser.uid;
  const driverId = safeRuleId(driver.id, 'drv');
  const plateNumber = driver.plateNumber.trim().toUpperCase().slice(0, 32);
  const plateKey = normalizePlateKey(plateNumber);
  const now = new Date().toISOString();

  const publicDoc = {
    id: driverId,
    ownerUid: uid,
    fullName: driver.fullName.trim().slice(0, 120),
    plateNumber,
    todaName: (driver.todaName || '').trim().slice(0, 120),
    verificationStatus: 'verified' as const,
    verificationNote: '',
    consentAccepted: true,
    createdAt: driver.createdAt || now,
    updatedAt: now,
  };

  const privateDoc = {
    ownerUid: uid,
    licenseNumber: (driver.licenseNumber || '').trim().slice(0, 64),
    contactNumber: (driver.contactNumber || '').trim().slice(0, 40),
    passwordHash: passwordHash.slice(0, 256),
    updatedAt: now,
  };

  const plateDoc = {
    plateKey,
    plateNumber,
    driverId,
    ownerUid: uid,
    verificationStatus: 'verified' as const,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'drivers', driverId), publicDoc);
    await setDoc(doc(db, 'drivers', driverId, 'private', 'pii'), privateDoc);
    await setDoc(doc(db, 'driverPlates', plateKey), plateDoc);
    return {
      ...driver,
      ...publicDoc,
      licenseNumber: privateDoc.licenseNumber,
      contactNumber: privateDoc.contactNumber,
      passwordHash: privateDoc.passwordHash,
      pendingSync: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `drivers/${driverId}`);
  }
}

export async function fetchMyCloudDriver(): Promise<DriverProfile | null> {
  if (!isCloudSyncReady() || !auth.currentUser) return null;
  const uid = auth.currentUser.uid;
  try {
    const q = query(collection(db, 'drivers'), where('ownerUid', '==', uid), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const pub = snap.docs[0].data() as DriverProfile;
    let pii: Record<string, unknown> = {};
    try {
      const piiSnap = await getDoc(doc(db, 'drivers', pub.id, 'private', 'pii'));
      if (piiSnap.exists()) {
        pii = piiSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Optional private subdoc
    }
    return {
      ...pub,
      licenseNumber: String(pii.licenseNumber || ''),
      contactNumber: String(pii.contactNumber || ''),
      passwordHash: String(pii.passwordHash || ''),
      pendingSync: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'drivers');
  }
}

export async function saveCloudTrip(trip: TripRecord): Promise<TripRecord> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Google sign-in is required for cloud trip sync.');
  }
  const tripId = safeRuleId(trip.id, 'trip');
  const payload = {
    id: tripId,
    ownerUid: auth.currentUser.uid,
    studentId: safeRuleId(trip.studentId, 'stu'),
    originLabel: trip.originLabel.slice(0, 160),
    destinationLabel: trip.destinationLabel.slice(0, 160),
    distanceKm: Number(trip.distanceKm),
    durationSec: Math.round(Number(trip.durationSec || 0)),
    regularFare: Number(trip.regularFare),
    studentFare: Number(trip.studentFare),
    fareMatrixVersion: trip.fareMatrixVersion.slice(0, 120),
    fareMatrixEffectiveDate: trip.fareMatrixEffectiveDate.slice(0, 32),
    isSimulated: Boolean(trip.isSimulated),
    createdAt: trip.createdAt || new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'trips', tripId), payload);
    return { ...trip, ...payload, pendingSync: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trips/${tripId}`);
  }
}

export async function fetchMyCloudTrips(): Promise<TripRecord[]> {
  if (!isCloudSyncReady() || !auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'trips'),
      where('ownerUid', '==', auth.currentUser.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Omit<TripRecord, 'routeCoordinates'>;
        return { ...raw, routeCoordinates: [], pendingSync: false } as TripRecord;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'trips');
  }
}

export async function deleteCloudTrip(tripId: string): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safeId = safeRuleId(tripId, 'trip');
  try {
    await deleteDoc(doc(db, 'trips', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `trips/${safeId}`);
  }
}

export async function submitCloudReport(report: FareDisputeReport): Promise<FareDisputeReport> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Google sign-in is required for cloud report sync.');
  }
  const reportId = safeRuleId(report.id, 'rep');
  const plateNumber = report.plateNumber.trim().toUpperCase().slice(0, 32);
  const plateKey = normalizePlateKey(plateNumber);
  const now = new Date().toISOString();
  const payload = {
    id: reportId,
    ownerUid: auth.currentUser.uid,
    studentId: safeRuleId(report.studentId, 'stu'),
    studentName: report.studentName.slice(0, 120),
    studentSchool: report.studentSchool.slice(0, 160),
    plateNumber,
    plateKey,
    routeDescription: report.routeDescription.slice(0, 240),
    distanceKm: Number(report.distanceKm),
    amountCharged: Number(report.amountCharged),
    expectedStudentFare: Number(report.expectedStudentFare),
    fareMatrixVersion: report.fareMatrixVersion.slice(0, 120),
    incidentDatetime: report.incidentDatetime.slice(0, 48),
    additionalDetails: (report.additionalDetails || '').slice(0, 1000),
    status: 'Submitted' as const,
    driverReply: '',
    driverRepliedAt: null,
    adminResponse: '',
    respondedAt: null,
    createdAt: report.createdAt || now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'reports', reportId), payload);
    return { ...report, ...payload, pendingSync: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function fetchMyCloudReports(): Promise<FareDisputeReport[]> {
  if (!isCloudSyncReady() || !auth.currentUser) return [];
  try {
    const q = query(
      collection(db, 'reports'),
      where('ownerUid', '==', auth.currentUser.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as FareDisputeReport), pendingSync: false }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function fetchCloudDriverReports(plateNumber: string): Promise<FareDisputeReport[]> {
  if (!isCloudSyncReady() || !auth.currentUser) return [];
  const plateKey = normalizePlateKey(plateNumber);
  try {
    const q = query(collection(db, 'reports'), where('plateKey', '==', plateKey), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as FareDisputeReport), pendingSync: false }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function replyToCloudReportAsDriver(
  reportId: string,
  driverReply: string
): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safeId = safeRuleId(reportId, 'rep');
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'reports', safeId), {
      driverReply: driverReply.trim().slice(0, 1000),
      driverRepliedAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${safeId}`);
  }
}

export async function deleteCloudReport(reportId: string): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safeId = safeRuleId(reportId, 'rep');
  try {
    await deleteDoc(doc(db, 'reports', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reports/${safeId}`);
  }
}

export async function fetchCloudFreedomWall(): Promise<FreedomWallPost[]> {
  if (!isCloudSyncReady()) return [];
  try {
    const q = query(
      collection(db, 'freedomPosts'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const posts = await Promise.all(
      snap.docs.map(async (postDoc) => {
        const p = postDoc.data() as Omit<FreedomWallPost, 'replies'>;
        let replies: FreedomWallReply[] = [];
        try {
          const repSnap = await getDocs(
            query(
              collection(db, 'freedomPosts', postDoc.id, 'replies'),
              orderBy('createdAt', 'asc'),
              limit(30)
            )
          );
          replies = repSnap.docs.map((rd) => ({
            ...(rd.data() as FreedomWallReply),
            pendingSync: false,
          }));
        } catch {
          replies = [];
        }
        return {
          ...p,
          replies,
          pendingSync: false,
        } as FreedomWallPost;
      })
    );
    return posts;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'freedomPosts');
  }
}

export async function createCloudWallPost(post: FreedomWallPost): Promise<FreedomWallPost> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Sign in with Google to post live on the online Freedom Wall.');
  }
  const postId = safeRuleId(post.id, 'wall');
  const payload = {
    id: postId,
    ownerUid: auth.currentUser.uid,
    studentId: safeRuleId(post.studentId, 'stu'),
    authorName: post.isAnonymous ? 'Bulan Commuter' : post.authorName.slice(0, 120),
    authorSchool: post.authorSchool.slice(0, 160),
    authorVerified: Boolean(post.authorVerified),
    topic: post.topic,
    content: post.content.slice(0, 600),
    isAnonymous: Boolean(post.isAnonymous),
    createdAt: post.createdAt || new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'freedomPosts', postId), payload);
    return { ...payload, replies: [], pendingSync: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `freedomPosts/${postId}`);
  }
}

export async function createCloudWallReply(reply: FreedomWallReply): Promise<FreedomWallReply> {
  if (!isCloudSyncReady() || !auth.currentUser) {
    throw new Error('Sign in with Google to reply live on the online Freedom Wall.');
  }
  const postId = safeRuleId(reply.postId, 'wall');
  const replyId = safeRuleId(reply.id, 'wrep');
  const payload = {
    id: replyId,
    postId,
    ownerUid: auth.currentUser.uid,
    studentId: safeRuleId(reply.studentId, 'stu'),
    authorName: reply.isAnonymous ? 'Bulan Commuter' : reply.authorName.slice(0, 120),
    authorSchool: reply.authorSchool.slice(0, 160),
    authorVerified: Boolean(reply.authorVerified),
    content: reply.content.slice(0, 400),
    isAnonymous: Boolean(reply.isAnonymous),
    createdAt: reply.createdAt || new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'freedomPosts', postId, 'replies', replyId), payload);
    return { ...payload, pendingSync: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `freedomPosts/${postId}/replies/${replyId}`);
  }
}

export async function deleteCloudWallPost(postId: string): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safePostId = safeRuleId(postId, 'wall');
  try {
    await deleteDoc(doc(db, 'freedomPosts', safePostId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `freedomPosts/${safePostId}`);
  }
}

export async function deleteCloudWallReply(postId: string, replyId: string): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safePostId = safeRuleId(postId, 'wall');
  const safeReplyId = safeRuleId(replyId, 'wrep');
  try {
    await deleteDoc(doc(db, 'freedomPosts', safePostId, 'replies', safeReplyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `freedomPosts/${safePostId}/replies/${safeReplyId}`);
  }
}

export async function adminFetchCloudStudents(): Promise<StudentProfile[]> {
  if (!isCloudSyncReady()) return [];
  try {
    const snap = await getDocs(query(collection(db, 'students'), limit(100)));
    return snap.docs.map((d) => ({
      ...(d.data() as StudentProfile),
      email: '',
      idFrontImage: '',
      idBackImage: '',
      pendingSync: false,
    }));
  } catch {
    return [];
  }
}

export async function adminUpdateCloudStudentStatus(
  studentId: string,
  verificationStatus: VerificationStatus,
  verificationNote: string
): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safeId = safeRuleId(studentId, 'stu');
  try {
    await updateDoc(doc(db, 'students', safeId), {
      verificationStatus,
      verificationNote: verificationNote.slice(0, 500),
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Fallback gracefully if admin is using Express session only
  }
}

export async function adminUpdateCloudDriverStatus(
  driverId: string,
  plateNumber: string,
  verificationStatus: VerificationStatus,
  verificationNote: string
): Promise<void> {
  if (!isCloudSyncReady()) return;
  const safeId = safeRuleId(driverId, 'drv');
  const plateKey = normalizePlateKey(plateNumber);
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'drivers', safeId), {
      verificationStatus,
      verificationNote: verificationNote.slice(0, 500),
      updatedAt: now,
    });
    await updateDoc(doc(db, 'driverPlates', plateKey), {
      verificationStatus,
      updatedAt: now,
    });
  } catch {
    // Fallback gracefully if admin is using Express session only
  }
}
