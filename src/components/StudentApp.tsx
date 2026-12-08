import React, { useCallback, useEffect, useState } from 'react';
import {
  Calculator,
  MessagesSquare,
  Navigation,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  clearLocalAccount,
  createWallPostOfflineFirst,
  deleteWallPostRemote,
  deleteWallReplyRemote,
  fetchAndCacheFareRules,
  fetchAndCacheFreedomWall,
  getLocalFareRules,
  getLocalFreedomWall,
  getLocalStudent,
  getLocalTrips,
  getOrCreateDeviceStudentId,
  getSyncQueue,
  hydrateLocalStudent,
  registerStudentOfflineFirst,
  replyWallPostOfflineFirst,
  saveTripOfflineFirst,
  syncWithServer,
} from '../lib/offlineStore';
import { formatPhp } from '../lib/bulanData';
import { useOnlineStatus } from '../lib/usePWAInstall';
import type {
  FareRules,
  FreedomWallPost,
  FreedomWallTopic,
  StudentProfile,
  TripRecord,
} from '../types';
import { FareMatrixView } from './FareMatrixView';
import { FreedomWallView } from './FreedomWallView';
import { MyAccountView } from './MyAccountView';
import { RideTrackerView } from './RideTrackerView';

type StudentTab = 'track' | 'matrix' | 'wall' | 'account';
const ACTIVE_TAB_KEY = 'biyaheko_active_tab_v1';

function getInitialTab(): StudentTab {
  try {
    const saved = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (saved === 'track' || saved === 'matrix' || saved === 'wall' || saved === 'account') {
      return saved;
    }
    if (saved === 'reports') {
      return 'wall';
    }
  } catch {
    // Ignore storage errors
  }
  return 'track';
}

export const StudentApp: React.FC = () => {
  const [activeTab, setActiveTabState] = useState<StudentTab>(() => getInitialTab());
  const setActiveTab = useCallback((tab: StudentTab) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem(ACTIVE_TAB_KEY, tab);
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [student, setStudent] = useState<StudentProfile | null>(() => getLocalStudent());
  const [isHydratingStudent, setIsHydratingStudent] = useState<boolean>(() => !getLocalStudent());
  const [trips, setTrips] = useState<TripRecord[]>(() => getLocalTrips());
  const [freedomWall, setFreedomWall] = useState<FreedomWallPost[]>(() => getLocalFreedomWall());
  const [fareRules, setFareRules] = useState<FareRules>(() => getLocalFareRules());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getSyncQueue().length);
  const [wallPrefill, setWallPrefill] = useState<string | null>(null);

  const isOnline = useOnlineStatus();

  const runSync = useCallback(async () => {
    const hydrated = await hydrateLocalStudent();
    if (hydrated) setStudent(hydrated);
    const studentId = hydrated?.id || getLocalStudent()?.id || getOrCreateDeviceStudentId();
    const result = await syncWithServer(studentId);
    if (result.student) setStudent(result.student);
    setTrips(result.trips);
    setFreedomWall(result.freedomWall);
    setFareRules(result.fareRules);
    setPendingSyncCount(result.pendingCount);
  }, []);

  const refreshFreedomWall = useCallback(async () => {
    const posts = await fetchAndCacheFreedomWall();
    setFreedomWall(posts);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAndCacheFareRules().then(setFareRules);
    void fetchAndCacheFreedomWall().then(setFreedomWall);

    void hydrateLocalStudent().then((cached) => {
      if (!active) return;
      if (cached) {
        setStudent(cached);
        setIsHydratingStudent(false);
      }
      if (isOnline) {
        void runSync().finally(() => {
          if (active) setIsHydratingStudent(false);
        });
      } else {
        setIsHydratingStudent(false);
      }
    });

    return () => {
      active = false;
    };
  }, [isOnline, runSync]);

  const handleSaveTrip = async (trip: TripRecord) => {
    const res = await saveTripOfflineFirst(trip);
    setTrips(res.trips);
    setPendingSyncCount(getSyncQueue().length);
  };

  const handleRegisterStudent = async (
    input: Omit<StudentProfile, 'verificationStatus' | 'createdAt' | 'updatedAt'>
  ) => {
    const res = await registerStudentOfflineFirst(input);
    setStudent(res.student);
    setPendingSyncCount(getSyncQueue().length);
    return res;
  };

  const handleCreateWallPost = async (input: {
    topic: FreedomWallTopic;
    content: string;
    isAnonymous: boolean;
  }) => {
    if (!student) {
      throw new Error('Please create or sign in to a student account to post.');
    }
    const res = await createWallPostOfflineFirst({
      student,
      ...input,
    });
    setFreedomWall(res.posts);
    setPendingSyncCount(getSyncQueue().length);
    return { synced: res.synced };
  };

  const handleReplyWallPost = async (
    postId: string,
    input: { content: string; isAnonymous: boolean }
  ) => {
    if (!student) {
      throw new Error('Please create or sign in to a student account to reply.');
    }
    const res = await replyWallPostOfflineFirst({
      student,
      postId,
      ...input,
    });
    setFreedomWall(res.posts);
    setPendingSyncCount(getSyncQueue().length);
    return { synced: res.synced };
  };

  const handleDeleteWallPost = async (postId: string) => {
    if (!student) return;
    const next = await deleteWallPostRemote(postId, student.id);
    setFreedomWall(next);
  };

  const handleDeleteWallReply = async (postId: string, replyId: string) => {
    if (!student) return;
    const next = await deleteWallReplyRemote(postId, replyId, student.id);
    setFreedomWall(next);
  };

  const handleOpenWallFromTrip = (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => {
    const routePart = prefill.routeDescription
      ? `${prefill.routeDescription} (${prefill.distanceKm.toFixed(2)} km)`
      : `a ${prefill.distanceKm.toFixed(1)} km trip`;
    setWallPrefill(
      `Fare check for ${routePart}: expected student fare is ${formatPhp(prefill.expectedStudentFare)}. `
    );
    setActiveTab('wall');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchAccount = () => {
    clearLocalAccount();
    setStudent(null);
    setTrips([]);
    setPendingSyncCount(0);
  };

  const handleRestoreAccount = (restored: StudentProfile) => {
    setStudent(restored);
    void runSync();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F8F7] text-slate-900">
      {/* Desktop 3-Zone Top Bar & Mobile Compact Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className="font-display text-lg md:text-xl font-extrabold tracking-tight text-[#0F766E] whitespace-nowrap shrink-0"
          >
            BiyaheKo
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium"
            aria-label="Student Navigation"
          >
            {(
              [
                ['track', 'Track Ride'],
                ['matrix', 'Fare Matrix'],
                ['wall', 'Freedom Wall'],
                ['account', 'My Account'],
              ] as Array<[StudentTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === id
                    ? 'text-teal-700 border-teal-700 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('wall')}
              className="min-h-[38px] md:min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Freedom Wall
            </button>
          </div>
        </div>
      </header>

      {/* Non-intrusive Offline Banner (shown only when offline) */}
      {!isOnline && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center gap-2 text-xs text-amber-950">
            <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Offline Mode — Ride tracking, fare matrix, and cached Freedom Wall remain accessible.
            </span>
          </div>
        </div>
      )}

      {/* Main Content Area (padded for fixed mobile bottom tab bar) */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-12">
        {activeTab === 'track' && (
          <RideTrackerView
            student={student}
            fareRules={fareRules}
            trips={trips}
            onSaveTrip={handleSaveTrip}
            onReportTrip={handleOpenWallFromTrip}
            onGoToRegistration={() => setActiveTab('account')}
          />
        )}

        {activeTab === 'matrix' && (
          <FareMatrixView
            fareRules={fareRules}
            onReportWithEstimate={handleOpenWallFromTrip}
          />
        )}

        {activeTab === 'wall' && (
          <FreedomWallView
            student={student}
            posts={freedomWall}
            prefillMessage={wallPrefill}
            onClearPrefill={() => setWallPrefill(null)}
            onCreatePost={handleCreateWallPost}
            onReplyPost={handleReplyWallPost}
            onDeletePost={handleDeleteWallPost}
            onDeleteReply={handleDeleteWallReply}
            onRefreshWall={refreshFreedomWall}
            onGoToAccount={() => setActiveTab('account')}
          />
        )}

        {activeTab === 'account' && (
          <MyAccountView
            student={student}
            isHydrating={isHydratingStudent}
            trips={trips}
            freedomWall={freedomWall}
            fareRules={fareRules}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            onRegister={handleRegisterStudent}
            onRestoreAccount={handleRestoreAccount}
            onRefreshStatus={runSync}
            onNavigateTab={setActiveTab}
            onSwitchAccount={handleSwitchAccount}
          />
        )}
      </main>

      {/* Quiet Desktop Footer (strictly zero admin references) */}
      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-slate-500">
          <span>BiyaheKo: Student Fare Tracker · Bulan, Sorsogon</span>
          <span>Offline-First Student Tricycle Fare Monitoring</span>
        </div>
      </footer>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (56px height, >=44px touch targets) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          {(
            [
              ['track', 'Track Ride', Navigation],
              ['matrix', 'Fare Matrix', Calculator],
              ['wall', 'Freedom Wall', MessagesSquare],
              ['account', 'My Account', UserCheck],
            ] as Array<[StudentTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-teal-700 font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none tracking-tight whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

    </div>
  );
};

