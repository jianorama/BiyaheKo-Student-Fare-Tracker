/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowRight, GraduationCap, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { StudentApp } from './components/StudentApp';
import type { AppRole } from './types';

const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((mod) => ({ default: mod.AdminPortal }))
);
const DriverPortal = lazy(() =>
  import('./components/DriverPortal').then((mod) => ({ default: mod.DriverPortal }))
);

const ROLE_KEY = 'biyaheko_role_v1';

function isAdminHash(): boolean {
  return window.location.hash === '#admin-portal';
}

function getInitialRole(): AppRole {
  try {
    const saved = sessionStorage.getItem(ROLE_KEY);
    if (saved === 'student' || saved === 'driver') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'home';
}

export default function App() {
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminHash());
  const [role, setRole] = useState<AppRole>(() => getInitialRole());
  const [quotaError, setQuotaError] = useState(false);

  const selectRole = (next: AppRole) => {
    setRole(next);
    try {
      if (next === 'home') {
        sessionStorage.removeItem(ROLE_KEY);
      } else {
        sessionStorage.setItem(ROLE_KEY, next);
      }
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setAdminMode(isAdminHash());
    };
    const onQuotaExceeded = () => setQuotaError(true);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const quotaBanner = quotaError ? (
    <div
      role="alert"
      className="sticky top-0 z-50 bg-amber-100 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs sm:text-sm text-center"
    >
      Google Maps usage quota reached for the demo key. Switch to Manual Distance mode or{' '}
      <a
        href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline hover:text-amber-800"
      >
        view Google Maps API setup guide
      </a>
      .
    </div>
  ) : null;

  if (adminMode) {
    return (
      <>
        {quotaBanner}
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F2F8F7] flex items-center justify-center text-sm text-slate-600">
              Loading portal...
            </div>
          }
        >
          <AdminPortal />
        </Suspense>
      </>
    );
  }

  if (role === 'student') {
    return (
      <>
        {quotaBanner}
        <StudentApp onBackHome={() => selectRole('home')} />
      </>
    );
  }

  if (role === 'driver') {
    return (
      <>
        {quotaBanner}
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F2F8F7] flex items-center justify-center text-sm text-slate-600">
              Loading driver portal...
            </div>
          }
        >
          <DriverPortal onBackHome={() => selectRole('home')} />
        </Suspense>
      </>
    );
  }

  // Home Page Role Chooser (No admin link visible on home page)
  return (
    <div className="min-h-screen flex flex-col bg-[#F2F8F7] text-slate-900">
      {quotaBanner}

      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="font-display text-xl font-extrabold tracking-tight text-[#0F766E]">
            BiyaheKo
          </span>
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-teal-700" />
            Bulan, Sorsogon
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="max-w-4xl w-full space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance">
              Bulan Student &amp; Tricycle Fare Monitoring
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Track tricycle distances, calculate official student-discounted fares, file or answer
              overcharge reports, and connect on the public Freedom Wall.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <button
              type="button"
              onClick={() => selectRole('student')}
              className="group text-left bg-white rounded-3xl border border-slate-200 hover:border-teal-600 p-6 sm:p-7 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0E7490] to-[#0F766E] text-white flex items-center justify-center shadow-sm">
                  <GraduationCap className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-slate-900 group-hover:text-teal-800 transition-colors">
                    I am a Student
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Register with your Bulan School ID, track tricycle rides via GPS or manual
                    distance, submit fare reports, and join the Freedom Wall.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
                <span>Continue as Student</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectRole('driver')}
              className="group text-left bg-white rounded-3xl border border-slate-200 hover:border-teal-600 p-6 sm:p-7 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                  <Truck className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-slate-900 group-hover:text-teal-800 transition-colors">
                    I am a Driver
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Register your tricycle plate number and TODA route, view official fare rules,
                    reply to fare reports targeting your plate, and read the Freedom Wall.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
                <span>Continue as Driver</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          </div>

          <div className="text-center space-y-1.5">
            <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>Protected under the Philippine Data Privacy Act of 2012 (RA 10173).</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Sorsogon State University – CICT Bulan Campus (BSIT 3-4) · Municipal Ordinance No.
              2022-21 Reference
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
