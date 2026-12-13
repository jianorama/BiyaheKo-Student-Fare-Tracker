import type { GasPriceTier } from './lib/bulanOrdinance';

export type EducationLevel = 'High School' | 'College';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export type AppRole = 'home' | 'student' | 'driver';

export type ReportStatus =
  | 'Submitted'
  | 'Under review'
  | 'Responded'
  | 'Resolved'
  | 'Rejected due to incomplete or invalid information';

export interface FareRules {
  id: string;
  versionName: string;
  effectiveDate: string;
  baseDistanceKm: number;
  baseRegularFare: number;
  perKmRegularFare: number;
  studentDiscountPercent: number;
  minimumStudentFare: number;
  gasPriceTier?: GasPriceTier;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  ownerUid?: string;
  studentNumber: string;
  fullName: string;
  email: string;
  address?: string;
  contactNumber?: string;
  schoolName: string;
  educationLevel: EducationLevel;
  gradeOrYear: string;
  track?: string;
  idFrontImage: string;
  idBackImage: string;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  consentAccepted: boolean;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface DriverProfile {
  id: string;
  ownerUid?: string;
  fullName: string;
  email?: string;
  plateNumber: string;
  todaName?: string;
  licenseNumber?: string;
  contactNumber?: string;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  consentAccepted: boolean;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: number;
}

export interface TripRecord {
  id: string;
  ownerUid?: string;
  studentId: string;
  originLabel: string;
  destinationLabel: string;
  distanceKm: number;
  durationSec: number;
  regularFare: number;
  studentFare: number;
  fareMatrixVersion: string;
  fareMatrixEffectiveDate: string;
  routeCoordinates: GpsPoint[];
  isSimulated: boolean;
  createdAt: string;
  pendingSync?: boolean;
}

export interface FareDisputeReport {
  id: string;
  ownerUid?: string;
  studentId: string;
  studentName: string;
  studentSchool: string;
  plateNumber: string;
  routeDescription: string;
  distanceKm: number;
  amountCharged: number;
  expectedStudentFare: number;
  fareMatrixVersion: string;
  incidentDatetime: string;
  additionalDetails: string;
  status: ReportStatus;
  driverReply?: string;
  driverRepliedAt?: string | null;
  adminResponse: string;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface AdminAnalytics {
  totalReports: number;
  totalStudents: number;
  verifiedStudents: number;
  pendingStudents: number;
  totalDrivers?: number;
  verifiedDrivers?: number;
  pendingDrivers?: number;
  averageOvercharge: number;
  statusBreakdown: { status: ReportStatus; count: number }[];
  topReportedRoutes: {
    routeDescription: string;
    reportCount: number;
    avgCharged: number;
    avgExpected: number;
  }[];
}

export type FreedomWallTopic = 'General' | 'Commute Tips' | 'Fare Check' | 'Shoutout';

export interface FreedomWallReply {
  id: string;
  postId: string;
  ownerUid?: string;
  studentId: string;
  authorName: string;
  authorSchool: string;
  authorVerified: boolean;
  content: string;
  isAnonymous: boolean;
  createdAt: string;
  pendingSync?: boolean;
}

export interface FreedomWallPost {
  id: string;
  ownerUid?: string;
  studentId: string;
  authorName: string;
  authorSchool: string;
  authorVerified: boolean;
  topic: FreedomWallTopic;
  content: string;
  isAnonymous: boolean;
  createdAt: string;
  replies: FreedomWallReply[];
  pendingSync?: boolean;
}
