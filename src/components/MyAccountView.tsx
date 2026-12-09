import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  FileWarning,
  GraduationCap,
  HardDrive,
  Lock,
  LogOut,
  MapPin,
  MessagesSquare,
  Navigation,
  Phone,
  RefreshCw,
  School,
  SlidersHorizontal,
  Wallet,
  XCircle,
} from 'lucide-react';
import { formatPhp } from '../lib/bulanData';
import { isCloudSyncReady } from '../lib/cloudStore';
import { signInWithGoogle } from '../lib/firebase';
import type { StudentRegistrationPayload } from '../lib/offlineStore';
import type {
  FareDisputeReport,
  FareRules,
  FreedomWallPost,
  StudentProfile,
  TripRecord,
} from '../types';
import { StudentRegistrationView } from './StudentRegistrationView';

interface MyAccountViewProps {
  student: StudentProfile | null;
  isHydrating?: boolean;
  trips: TripRecord[];
  reports: FareDisputeReport[];
  freedomWall: FreedomWallPost[];
  fareRules: FareRules;
  isOnline: boolean;
  pendingSyncCount: number;
  onRegister: (
    profile: StudentRegistrationPayload
  ) => Promise<{ student: StudentProfile; synced: boolean }>;
  onRestoreAccount?: (student: StudentProfile) => void;
  onRefreshStatus: () => Promise<void>;
  onNavigateTab: (tab: 'track' | 'matrix' | 'reports' | 'wall' | 'account') => void;
  onSwitchAccount: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMemberSince(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return 'Active Member';
  }
}

export const MyAccountView: React.FC<MyAccountViewProps> = ({
  student,
  isHydrating = false,
  trips,
  reports,
  freedomWall,
  fareRules,
  isOnline,
  pendingSyncCount,
  onRegister,
  onRestoreAccount,
  onRefreshStatus,
  onNavigateTab,
  onSwitchAccount,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [cloudReady, setCloudReady] = useState(() => isCloudSyncReady());
  const [confirmSwitch, setConfirmSwitch] = useState(false);

  const metrics = useMemo(() => {
    const totalKm = trips.reduce((sum, t) => sum + t.distanceKm, 0);
    const totalStudentFare = trips.reduce((sum, t) => sum + t.studentFare, 0);
    const totalRegularFare = trips.reduce((sum, t) => sum + t.regularFare, 0);
    const totalSavings = Math.max(0, totalRegularFare - totalStudentFare);
    const myPostsCount = student
      ? freedomWall.filter((p) => p.studentId === student.id).length
      : 0;
    const myRepliesCount = student
      ? freedomWall.reduce(
          (sum, p) => sum + p.replies.filter((r) => r.studentId === student.id).length,
          0
        )
      : 0;
    return {
      totalKm: Math.round(totalKm * 100) / 100,
      totalSavings,
      myPostsCount,
      myRepliesCount,
    };
  }, [trips, freedomWall, student]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await onRefreshStatus();
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      await signInWithGoogle();
      setCloudReady(true);
      await onRefreshStatus();
    } catch {
      // User dismissed sign-in
    }
  };

  if (!student && isHydrating) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
        <RefreshCw className="w-7 h-7 text-teal-700 animate-spin mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Restoring Your Student Account</h2>
        <p className="text-xs text-slate-600">
          Checking your registered student session on this device...
        </p>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="space-y-6">
        <StudentRegistrationView
          student={null}
          onRestoreAccount={onRestoreAccount}
          onRegister={onRegister}
          onRefreshStatus={onRefreshStatus}
        />
      </div>
    );
  }

  const initials = getInitials(student.fullName);
  const yearSummary = student.track
    ? `${student.gradeOrYear} · ${student.track.split('–')[0].trim()}`
    : `${student.gradeOrYear} (${student.educationLevel})`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 space-y-4">
        <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-8 pb-12 px-6 text-center text-white">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-teal-300/35 to-teal-900/40 border-2 border-teal-200/70 flex items-center justify-center shadow-inner">
              <span className="font-display text-2xl font-extrabold tracking-tight text-white">
                {initials}
              </span>
            </div>

            <h1 className="text-xl font-bold mt-3.5 tracking-tight">{student.fullName}</h1>
            <p className="text-sm font-mono text-teal-100 mt-0.5">{student.studentNumber}</p>

            <div className="mt-2.5 flex items-center justify-center">
              {student.verificationStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-900 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                  Approved Student
                </span>
              ) : student.verificationStatus === 'rejected' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 text-red-900 text-xs font-semibold">
                  <XCircle className="w-3.5 h-3.5 text-red-700" />
                  Rejected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-900 text-xs font-semibold">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  Pending Admin Approval
                </span>
              )}
            </div>

            <svg
              viewBox="0 0 400 24"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 w-full h-5 text-white fill-current"
              aria-hidden="true"
            >
              <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
            </svg>
          </div>

          <div className="divide-y divide-slate-100 px-5 pb-2">
            <div className="py-3.5 flex items-start gap-3.5">
              <School className="w-5 h-5 text-rose-700 shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  School
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                  {student.schoolName}
                </p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <BookOpen className="w-5 h-5 text-teal-700 shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Year Level
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">{yearSummary}</p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <MapPin className="w-5 h-5 text-red-600 shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Address
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                  {student.address || 'Bulan, Sorsogon'}
                </p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <Phone className="w-5 h-5 text-blue-700 shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Contact
                </p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {student.contactNumber || student.email || 'Not provided'}
                </p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <Calendar className="w-5 h-5 text-slate-700 shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Member Since
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {formatMemberSince(student.createdAt)}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          className={`rounded-2xl p-4 sm:p-5 text-white flex items-center gap-4 ${
            student.verificationStatus === 'verified'
              ? 'bg-gradient-to-r from-[#0D9488] to-[#14B8A6]'
              : student.verificationStatus === 'rejected'
              ? 'bg-gradient-to-r from-red-700 to-red-600'
              : 'bg-gradient-to-r from-amber-600 to-amber-500'
          }`}
        >
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-snug">
              {student.verificationStatus === 'verified'
                ? 'Student Verified!'
                : student.verificationStatus === 'rejected'
                ? 'Verification Rejected'
                : 'Verification Pending'}
            </h2>
            <p className="text-xs text-white/90 mt-0.5">
              {student.verificationStatus === 'verified'
                ? `Student rate (${fareRules.studentDiscountPercent}% discount) is active for rides and reports.`
                : student.verificationNote ||
                  'Your account is awaiting administrator review before rides and reports unlock.'}
            </p>
          </div>
        </section>

        {/* Read-only lock notice + Action Menu Card */}
        <section className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-sm">
          <div className="px-4 sm:px-5 py-3 flex items-center gap-3 bg-slate-50/70">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="text-xs text-slate-600">
              Saved registration details are locked and cannot be edited after registration.
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <FileWarning className="w-5 h-5 text-amber-600" />
              <span className="text-sm font-semibold text-slate-900">
                My Fare Reports ({reports.length})
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('matrix')}
            className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="w-5 h-5 text-teal-700" />
              <span className="text-sm font-semibold text-slate-900">Fare Matrix & Rates</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          {!cloudReady && isOnline && (
            <button
              type="button"
              onClick={() => void handleConnectGoogle()}
              className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <Cloud className="w-5 h-5 text-teal-700" />
                <span className="text-sm font-semibold text-slate-900">
                  Connect Google Online Cloud Sync
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleManualSync()}
            disabled={syncing || !isOnline}
            className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left disabled:opacity-60"
          >
            <div className="flex items-center gap-3">
              <RefreshCw className={`w-5 h-5 text-teal-700 ${syncing ? 'animate-spin' : ''}`} />
              <span className="text-sm font-semibold text-slate-900">
                {isOnline ? 'Refresh Approval & Sync Records' : 'Offline Mode Active'}
              </span>
            </div>
            <span className="text-xs text-slate-500">
              {pendingSyncCount === 0 ? 'Synced' : `${pendingSyncCount} queued`}
            </span>
          </button>

          {!confirmSwitch ? (
            <button
              type="button"
              onClick={() => setConfirmSwitch(true)}
              className="w-full min-h-[54px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <LogOut className="w-5 h-5 text-slate-600" />
                <span className="text-sm font-semibold text-slate-900">Sign Out / Switch Account</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          ) : (
            <div className="px-4 sm:px-5 py-3 bg-red-50 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-red-900">
                Sign out from this device?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSwitch(false);
                    onSwitchAccount();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSwitch(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="lg:col-span-7 space-y-6">
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5" aria-label="Account Metrics">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Trips</span>
              <Navigation className="w-4 h-4 text-teal-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {trips.length}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {metrics.totalKm.toFixed(2)} km
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Saved</span>
              <Wallet className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {formatPhp(metrics.totalSavings)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {fareRules.studentDiscountPercent}% off
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Freedom Wall</span>
              <MessagesSquare className="w-4 h-4 text-teal-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {metrics.myPostsCount}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {metrics.myRepliesCount} replies
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Reports</span>
              <HardDrive className="w-4 h-4 text-slate-600" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {reports.length}
            </p>
            <p className="text-xs text-slate-500">{isOnline ? 'Online' : 'Offline'}</p>
          </div>
        </section>

        <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900">Submitted School ID (Read-Only)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {student.verificationNote || 'Submitted Bulan student identification card'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600">Front of School ID</p>
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                {student.idFrontImage && student.idFrontImage !== '__idb__' ? (
                  <img
                    src={student.idFrontImage}
                    alt="Front of submitted school ID"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-teal-700 font-medium">ID photo on file</span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600">Back of School ID</p>
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                {student.idBackImage && student.idBackImage !== '__idb__' ? (
                  <img
                    src={student.idBackImage}
                    alt="Back of submitted school ID"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-teal-700 font-medium">ID photo on file</span>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent Trips</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('track')}
                className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
              >
                Track Ride
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {trips.length === 0 ? (
              <p className="py-5 text-xs text-slate-500 text-center">
                No trips logged yet. Start a ride in Track Ride.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {trips.slice(0, 3).map((trip) => (
                  <li
                    key={trip.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {trip.originLabel} → {trip.destinationLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {trip.distanceKm.toFixed(2)} km ·{' '}
                        {new Date(trip.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="text-xs font-bold font-mono tabular-nums text-teal-700 shrink-0">
                      {formatPhp(trip.studentFare)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Freedom Wall</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('wall')}
                className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
              >
                Open Wall
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {freedomWall.length === 0 ? (
              <p className="py-5 text-xs text-slate-500 text-center">
                No public Freedom Wall posts yet. Share your thoughts!
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {freedomWall.slice(0, 3).map((post) => (
                  <li key={post.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {post.authorName} · <span className="text-teal-700">{post.topic}</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {post.replies.length} {post.replies.length === 1 ? 'reply' : 'replies'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-1">{post.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
