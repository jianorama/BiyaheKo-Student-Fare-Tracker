import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  FileWarning,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Settings2,
  Truck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatPhp } from '../lib/bulanData';
import { GAS_PRICE_TIERS, type GasPriceTier } from '../lib/bulanOrdinance';
import {
  adminUpdateCloudDriverStatus,
  adminUpdateCloudStudentStatus,
  updateCloudFareRules,
} from '../lib/cloudStore';
import type {
  AdminAnalytics,
  DriverProfile,
  FareDisputeReport,
  FareRules,
  ReportStatus,
  StudentProfile,
  VerificationStatus,
} from '../types';

type AdminTab = 'verifications' | 'complaints' | 'matrix';

const ADMIN_TOKEN_KEY = 'biyaheko_admin_token_v1';

const REPORT_STATUSES: ReportStatus[] = [
  'Submitted',
  'Under review',
  'Responded',
  'Resolved',
  'Rejected due to incomplete or invalid information',
];

function getStoredAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredAdminToken(value: string): void {
  try {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, value);
  } catch {
    // Ignore storage restriction errors
  }
}

function clearStoredAdminToken(): void {
  try {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Ignore storage restriction errors
  }
}

export const AdminPortal: React.FC = () => {
  const [token, setToken] = useState<string>(() => getStoredAdminToken());
  const [adminEmail, setAdminEmail] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('verifications');
  const [verifyTarget, setVerifyTarget] = useState<'students' | 'drivers'>('students');
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [reports, setReports] = useState<FareDisputeReport[]>([]);
  const [fareRules, setFareRules] = useState<FareRules | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Filters
  const [studentFilter, setStudentFilter] = useState<'all' | VerificationStatus>('all');
  const [reportFilter, setReportFilter] = useState<'all' | ReportStatus>('all');

  // Selected review drafts
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [verificationNote, setVerificationNote] = useState('');
  const [driverVerificationNote, setDriverVerificationNote] = useState('');
  const [zoomImage, setZoomImage] = useState<{ src: string; title: string } | null>(null);

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [draftReportStatus, setDraftReportStatus] = useState<ReportStatus>('Under review');
  const [draftAdminResponse, setDraftAdminResponse] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Fare matrix form state
  const [matrixForm, setMatrixForm] = useState<FareRules | null>(null);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadAdminData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const [sRes, dRes, rRes, fRes, aRes] = await Promise.all([
        fetch('/api/admin/students', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/drivers', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/admin/reports', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/fare-rules'),
        fetch('/api/admin/analytics', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (sRes.status === 401 || rRes.status === 401) {
        clearStoredAdminToken();
        setToken('');
        return;
      }

      if (sRes.ok) {
        const sList = (await sRes.json()) as StudentProfile[];
        setStudents(sList);
        if (!selectedStudentId && sList.length > 0) {
          setSelectedStudentId(sList[0].id);
          setVerificationNote(sList[0].verificationNote || '');
        }
      }
      if (dRes.ok) {
        const dList = (await dRes.json()) as DriverProfile[];
        setDrivers(dList);
        if (!selectedDriverId && dList.length > 0) {
          setSelectedDriverId(dList[0].id);
          setDriverVerificationNote(dList[0].verificationNote || '');
        }
      }
      if (rRes.ok) {
        const rList = (await rRes.json()) as FareDisputeReport[];
        setReports(rList);
        if (!selectedReportId && rList.length > 0) {
          setSelectedReportId(rList[0].id);
          setDraftReportStatus(rList[0].status);
          setDraftAdminResponse(rList[0].adminResponse || '');
        }
      }
      if (fRes.ok) {
        const rules = (await fRes.json()) as FareRules;
        setFareRules(rules);
        setMatrixForm(rules);
      }
      if (aRes.ok) {
        setAnalytics((await aRes.json()) as AdminAnalytics);
      }
    } finally {
      setLoadingData(false);
    }
  }, [token, selectedStudentId, selectedDriverId, selectedReportId]);

  useEffect(() => {
    if (token) {
      void fetch('/api/admin/session', {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (!res.ok) {
            clearStoredAdminToken();
            setToken('');
            return;
          }
          const data = (await res.json().catch(() => ({}))) as { email?: string };
          if (data.email) {
            setAdminEmail(data.email);
            await loadAdminData();
          }
        })
        .catch(() => undefined);
    }
  }, [token, loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        setLoginError('Admin server is unavailable on this host.');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        email?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Authentication failed.');
        return;
      }
      setStoredAdminToken(data.token);
      setToken(data.token);
      setAdminEmail(data.email || loginEmail.trim());
      setLoginPassword('');
    } catch {
      setLoginError('Unable to reach server. Please ensure connectivity.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    clearStoredAdminToken();
    setToken('');
    setAdminEmail('');
  };

  const handleReturnToStudentApp = () => {
    window.location.hash = '';
  };

  const filteredStudents = useMemo(() => {
    if (studentFilter === 'all') return students;
    return students.filter((s) => s.verificationStatus === studentFilter);
  }, [students, studentFilter]);

  const filteredDrivers = useMemo(() => {
    if (studentFilter === 'all') return drivers;
    return drivers.filter((d) => d.verificationStatus === studentFilter);
  }, [drivers, studentFilter]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || filteredStudents[0] || null,
    [students, selectedStudentId, filteredStudents]
  );

  const activeDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) || filteredDrivers[0] || null,
    [drivers, selectedDriverId, filteredDrivers]
  );

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => r.status === reportFilter);
  }, [reports, reportFilter]);

  const activeReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || filteredReports[0] || null,
    [reports, selectedReportId, filteredReports]
  );

  const handleVerifyDecision = async (studentId: string, status: VerificationStatus) => {
    setSavingUpdate(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          verificationStatus: status,
          verificationNote: verificationNote.trim(),
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as StudentProfile;
        await adminUpdateCloudStudentStatus(studentId, status, verificationNote.trim());
        setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setActionBanner(
          `Student ${updated.fullName} marked as ${
            status === 'verified' ? 'Approved' : 'Rejected'
          }.`
        );
        void loadAdminData();
      } else {
        setActionBanner('Unable to update student verification status.');
      }
    } catch {
      setActionBanner('Network error while updating verification status.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleVerifyDriverDecision = async (driverId: string, status: VerificationStatus) => {
    setSavingUpdate(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/admin/drivers/${encodeURIComponent(driverId)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          verificationStatus: status,
          verificationNote: driverVerificationNote.trim(),
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as DriverProfile;
        await adminUpdateCloudDriverStatus(
          driverId,
          updated.plateNumber,
          status,
          driverVerificationNote.trim()
        );
        setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        setActionBanner(
          `Driver ${updated.fullName} (${updated.plateNumber}) marked as ${
            status === 'verified' ? 'Approved' : 'Rejected'
          }.`
        );
        void loadAdminData();
      } else {
        setActionBanner('Unable to update driver verification status.');
      }
    } catch {
      setActionBanner('Network error while updating driver verification.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleUpdateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReport) return;
    setSavingUpdate(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(activeReport.id)}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: draftReportStatus,
          adminResponse: draftAdminResponse.trim(),
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as FareDisputeReport;
        setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        setActionBanner(`Report ${updated.plateNumber} updated to "${updated.status}".`);
        void loadAdminData();
      } else {
        setActionBanner('Unable to update report status.');
      }
    } catch {
      setActionBanner('Network error while updating report status.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleSaveFareMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matrixForm) return;
    setSavingUpdate(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/admin/fare-rules', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(matrixForm),
      });
      if (res.ok) {
        const updated = (await res.json()) as FareRules;
        await updateCloudFareRules(updated).catch(() => undefined);
        setFareRules(updated);
        setMatrixForm(updated);
        setActionBanner(`Updated active fare matrix to ${updated.versionName}.`);
      } else {
        setActionBanner('Unable to save fare matrix rules.');
      }
    } catch {
      setActionBanner('Network error while saving fare matrix rules.');
    } finally {
      setSavingUpdate(false);
    }
  };

  // Unauthenticated Admin Login View
  if (!token) {
    return (
      <div className="min-h-screen bg-[#F2F8F7] flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-7 pb-10 px-6 text-white">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/15 border border-teal-200/40 text-white flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">BiyaheKo Admin Portal</h1>
                <p className="text-xs text-teal-100">Authorized Personnel Access Only</p>
              </div>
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

          <div className="p-6 sm:p-8 pt-3 space-y-6">
          {loginError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="off"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@biyaheko.ph"
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="admin-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                autoComplete="new-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {loggingIn ? 'Signing In...' : 'Sign In to Admin Portal'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <button
              type="button"
              onClick={handleReturnToStudentApp}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-teal-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Student App
            </button>
            <span>Bulan, Sorsogon</span>
          </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F8F7] text-slate-900 flex flex-col">
      {/* Admin 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-4 shrink-0">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F766E] whitespace-nowrap">
              BiyaheKo Admin
            </span>
          </div>

          <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('verifications')}
              className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === 'verifications'
                  ? 'border-teal-700 text-teal-700 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Account Verifications
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('complaints')}
              className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === 'complaints'
                  ? 'border-teal-700 text-teal-700 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Complaint Management
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('matrix')}
              className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === 'matrix'
                  ? 'border-teal-700 text-teal-700 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Fare Matrix & Analytics
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReturnToStudentApp}
              className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Role Home
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Sub-toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Signed in as <span className="font-semibold text-slate-800">{adminEmail}</span>
            <span aria-hidden="true"> · </span>
            <span>{students.length} students</span>
            <span aria-hidden="true"> · </span>
            <span>{drivers.length} drivers</span>
            <span aria-hidden="true"> · </span>
            <span>{reports.length} fare reports</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loadingData}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-xl flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Refresh Records
          </button>
        </div>

        {actionBanner && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{actionBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-emerald-800 hover:text-emerald-950"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: STUDENT & DRIVER VERIFICATION MANAGEMENT */}
        {activeTab === 'verifications' && (
          <div className="space-y-4">
            <div className="inline-flex p-1 bg-white rounded-xl border border-slate-200 shadow-sm">
              <button
                type="button"
                onClick={() => setVerifyTarget('students')}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                  verifyTarget === 'students'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                Students ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setVerifyTarget('drivers')}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                  verifyTarget === 'drivers'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Truck className="w-4 h-4" />
                Drivers ({drivers.length})
              </button>
            </div>

            {verifyTarget === 'drivers' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm">
                  <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Truck className="w-5 h-5 text-teal-700" />
                    Driver Registrations
                  </h1>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {(['all', 'pending', 'verified', 'rejected'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStudentFilter(status)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                          studentFilter === status
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                  {filteredDrivers.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      No driver registrations match this filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {filteredDrivers.map((drv) => {
                        const selected = activeDriver?.id === drv.id;
                        return (
                          <button
                            key={drv.id}
                            type="button"
                            onClick={() => {
                              setSelectedDriverId(drv.id);
                              setDriverVerificationNote(drv.verificationNote || '');
                            }}
                            className={`w-full text-left py-3.5 px-3 rounded-xl transition-colors flex items-start justify-between gap-3 ${
                              selected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {drv.fullName}
                              </p>
                              <p className="text-xs font-mono text-teal-800 mt-0.5">
                                {drv.plateNumber}
                              </p>
                              <p className="text-xs text-slate-500 truncate mt-0.5">
                                {drv.todaName || 'Bulan TODA'}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-semibold shrink-0 flex items-center gap-1 ${
                                drv.verificationStatus === 'verified'
                                  ? 'text-emerald-700'
                                  : drv.verificationStatus === 'rejected'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {drv.verificationStatus}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
                  {!activeDriver ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      Select a driver registration to approve or decline.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                        <div>
                          <h2 className="text-xl font-bold text-slate-900">{activeDriver.fullName}</h2>
                          <p className="text-sm font-mono font-semibold text-teal-800 mt-0.5">
                            Plate: {activeDriver.plateNumber}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            TODA: {activeDriver.todaName || 'Bulan TODA'} · License:{' '}
                            {activeDriver.licenseNumber || 'N/A'} · Contact:{' '}
                            {activeDriver.contactNumber || 'N/A'}
                          </p>
                        </div>
                        <span className="text-xs font-bold capitalize text-slate-700">
                          Status: {activeDriver.verificationStatus}
                        </span>
                      </div>

                      <div className="space-y-3">
                        <label
                          htmlFor="drv-verify-note"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Verification Note (Visible to Driver)
                        </label>
                        <textarea
                          id="drv-verify-note"
                          rows={2}
                          value={driverVerificationNote}
                          onChange={(e) => setDriverVerificationNote(e.target.value)}
                          placeholder="Optional note (e.g., TODA membership confirmed)"
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                        />
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={savingUpdate}
                            onClick={() => void handleVerifyDriverDecision(activeDriver.id, 'verified')}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve Driver
                          </button>
                          <button
                            type="button"
                            disabled={savingUpdate}
                            onClick={() => void handleVerifyDriverDecision(activeDriver.id, 'rejected')}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject Driver
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </section>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left List */}
                <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-teal-700" />
                      Student Registrations
                    </h1>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {(['all', 'pending', 'verified', 'rejected'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStudentFilter(status)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                          studentFilter === status
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>

                  {filteredStudents.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">
                      No student registrations match this filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {filteredStudents.map((stu) => {
                        const selected = activeStudent?.id === stu.id;
                        return (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(stu.id);
                              setVerificationNote(stu.verificationNote || '');
                            }}
                            className={`w-full text-left py-3.5 px-3 rounded-xl transition-colors flex items-start justify-between gap-3 ${
                              selected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                {stu.fullName}
                              </p>
                              <p className="text-xs text-slate-600 truncate mt-0.5">{stu.schoolName}</p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {stu.educationLevel} · {stu.gradeOrYear}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-semibold shrink-0 flex items-center gap-1 ${
                                stu.verificationStatus === 'verified'
                                  ? 'text-emerald-700'
                                  : stu.verificationStatus === 'rejected'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {stu.verificationStatus === 'verified' ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : stu.verificationStatus === 'rejected' ? (
                                <XCircle className="w-3.5 h-3.5" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" />
                              )}
                              {stu.verificationStatus}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Right Detail Inspector */}
                <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
                  {!activeStudent ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      Select a student registration to inspect their school ID and details.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                        <div>
                          <h2 className="text-xl font-bold text-slate-900">{activeStudent.fullName}</h2>
                          <p className="text-sm text-slate-600 mt-0.5">{activeStudent.schoolName}</p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                            <span className="font-mono">ID: {activeStudent.studentNumber}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {activeStudent.educationLevel} ({activeStudent.gradeOrYear})
                            </span>
                            {activeStudent.track && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{activeStudent.track}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold capitalize ${
                            activeStudent.verificationStatus === 'verified'
                              ? 'text-emerald-700'
                              : activeStudent.verificationStatus === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          Status: {activeStudent.verificationStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                            <span>Front of School ID</span>
                            {activeStudent.idFrontImage && activeStudent.idFrontImage !== '__idb__' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomImage({
                                    src: activeStudent.idFrontImage,
                                    title: `${activeStudent.fullName} — Front of School ID`,
                                  })
                                }
                                className="text-teal-700 hover:underline"
                              >
                                Enlarge
                              </button>
                            )}
                          </div>
                          <div className="aspect-[16/10] rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                            {activeStudent.idFrontImage && activeStudent.idFrontImage !== '__idb__' ? (
                              <img
                                src={activeStudent.idFrontImage}
                                alt="Student school ID front"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-xs text-slate-500">No front ID image</span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                            <span>Back of School ID</span>
                            {activeStudent.idBackImage && activeStudent.idBackImage !== '__idb__' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomImage({
                                    src: activeStudent.idBackImage,
                                    title: `${activeStudent.fullName} — Back of School ID`,
                                  })
                                }
                                className="text-teal-700 hover:underline"
                              >
                                Enlarge
                              </button>
                            )}
                          </div>
                          <div className="aspect-[16/10] rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                            {activeStudent.idBackImage && activeStudent.idBackImage !== '__idb__' ? (
                              <img
                                src={activeStudent.idBackImage}
                                alt="Student school ID back"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-xs text-slate-500">No back ID image</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div>
                          <label
                            htmlFor="verification-note"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            Verification Note (Visible to Student)
                          </label>
                          <textarea
                            id="verification-note"
                            rows={2}
                            value={verificationNote}
                            onChange={(e) => setVerificationNote(e.target.value)}
                            placeholder="Optional note (e.g., ID verified or reason for rejection)"
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                          />
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={savingUpdate}
                            onClick={() => void handleVerifyDecision(activeStudent.id, 'verified')}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Approve Verification
                          </button>
                          <button
                            type="button"
                            disabled={savingUpdate}
                            onClick={() => void handleVerifyDecision(activeStudent.id, 'rejected')}
                            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject Verification
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: COMPLAINT MANAGEMENT */}
        {activeTab === 'complaints' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Reports List */}
            <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-sm">
              <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-amber-600" />
                Fare Dispute Reports
              </h1>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['all', ...REPORT_STATUSES] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setReportFilter(status)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      reportFilter === status
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status === 'all'
                      ? 'All'
                      : status === 'Rejected due to incomplete or invalid information'
                      ? 'Rejected'
                      : status}
                  </button>
                ))}
              </div>

              {filteredReports.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  No fare dispute reports in this status.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {filteredReports.map((rep) => {
                    const selected = activeReport?.id === rep.id;
                    const over = Math.max(0, rep.amountCharged - rep.expectedStudentFare);
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => {
                          setSelectedReportId(rep.id);
                          setDraftReportStatus(rep.status);
                          setDraftAdminResponse(rep.adminResponse || '');
                        }}
                        className={`w-full text-left py-3.5 px-3 rounded-xl transition-colors space-y-1 ${
                          selected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {rep.plateNumber}
                          </span>
                          <span className="text-xs font-semibold text-teal-700">{rep.status}</span>
                        </div>
                        <p className="text-xs text-slate-700 font-medium truncate">
                          {rep.routeDescription}
                        </p>
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{rep.studentName}</span>
                          <span className="font-mono tabular-nums text-red-700 font-semibold">
                            Charged {formatPhp(rep.amountCharged)} (+{formatPhp(over)})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right Complaint Inspector & Response Form */}
            <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
              {!activeReport ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Select a fare dispute report to examine details and send a response.
                </p>
              ) : (
                <form onSubmit={handleUpdateReport} className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-lg font-bold text-slate-900">
                          {activeReport.plateNumber}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-base font-bold text-slate-900">
                          {activeReport.routeDescription}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Reported by {activeReport.studentName} ({activeReport.studentSchool}) ·
                        Incident {activeReport.incidentDatetime.replace('T', ' ')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Distance</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900">
                        {activeReport.distanceKm.toFixed(2)} km
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Expected Student</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-teal-700">
                        {formatPhp(activeReport.expectedStudentFare)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Amount Charged</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-slate-900">
                        {formatPhp(activeReport.amountCharged)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Overcharge</span>
                      <span className="font-mono tabular-nums font-bold text-sm text-red-700">
                        +
                        {formatPhp(
                          Math.max(0, activeReport.amountCharged - activeReport.expectedStudentFare)
                        )}
                      </span>
                    </div>
                  </div>

                  {activeReport.additionalDetails && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Student Explanation</p>
                      <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                        {activeReport.additionalDetails}
                      </p>
                    </div>
                  )}

                  {activeReport.driverReply && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-blue-900">
                        Driver Reply ({activeReport.plateNumber})
                      </p>
                      <p className="text-sm text-blue-950 bg-blue-50/70 p-3.5 rounded-xl border border-blue-200">
                        {activeReport.driverReply}
                      </p>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-report-status"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Report Status
                    </label>
                    <select
                      id="admin-report-status"
                      value={draftReportStatus}
                      onChange={(e) => setDraftReportStatus(e.target.value as ReportStatus)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                    >
                      {REPORT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-response-text"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Administrator Response (Visible in Student's My Reports)
                    </label>
                    <textarea
                      id="admin-response-text"
                      rows={4}
                      value={draftAdminResponse}
                      onChange={(e) => setDraftAdminResponse(e.target.value)}
                      placeholder="Write official response, action taken, or instructions for the student..."
                      className="w-full px-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingUpdate}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {savingUpdate ? 'Saving Update...' : 'Update Status & Send Response'}
                  </button>
                </form>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: FARE MATRIX & ANONYMIZED ANALYTICS */}
        {activeTab === 'matrix' && (
          <div className="space-y-6">
            {/* KPI Summary Row */}
            {analytics && (
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Total Reports</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {analytics.totalReports}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Avg. Overcharge</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
                    {formatPhp(analytics.averageOvercharge)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Approved Students</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {analytics.verifiedStudents}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Pending Students</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                    {analytics.pendingStudents}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Approved Drivers</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {analytics.verifiedDrivers ?? 0}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-xs text-slate-500">Pending Drivers</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                    {analytics.pendingDrivers ?? 0}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Editable Fare Matrix */}
              {matrixForm && (
                <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-teal-700" />
                    <h2 className="text-lg font-bold text-slate-900">
                      Bulan Fare Matrix Configuration
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600">
                    Updates apply immediately to the student calculator and new ride calculations.
                  </p>

                  <form onSubmit={handleSaveFareMatrix} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="matrix-version"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Matrix Version Name
                        </label>
                        <input
                          id="matrix-version"
                          type="text"
                          required
                          value={matrixForm.versionName}
                          onChange={(e) =>
                            setMatrixForm({ ...matrixForm, versionName: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="matrix-effective"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Effective Date
                        </label>
                        <input
                          id="matrix-effective"
                          type="date"
                          required
                          value={matrixForm.effectiveDate}
                          onChange={(e) =>
                            setMatrixForm({ ...matrixForm, effectiveDate: e.target.value })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="base-dist"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Base Distance (km)
                        </label>
                        <input
                          id="base-dist"
                          type="number"
                          step="0.1"
                          min="0.5"
                          value={matrixForm.baseDistanceKm}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              baseDistanceKm: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="base-reg"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Base Regular (₱)
                        </label>
                        <input
                          id="base-reg"
                          type="number"
                          step="0.5"
                          min="1"
                          value={matrixForm.baseRegularFare}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              baseRegularFare: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="per-km"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Per Extra km (₱)
                        </label>
                        <input
                          id="per-km"
                          type="number"
                          step="0.5"
                          min="0"
                          value={matrixForm.perKmRegularFare}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              perKmRegularFare: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="stu-discount"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Student Discount (%)
                        </label>
                        <input
                          id="stu-discount"
                          type="number"
                          step="1"
                          min="0"
                          max="50"
                          value={matrixForm.studentDiscountPercent}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              studentDiscountPercent: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="min-stu"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Min. Student Fare (₱)
                        </label>
                        <input
                          id="min-stu"
                          type="number"
                          step="0.5"
                          min="1"
                          value={matrixForm.minimumStudentFare}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              minimumStudentFare: Number(e.target.value),
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label
                          htmlFor="gas-tier"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Gasoline Bracket (Ord. 2022-21)
                        </label>
                        <select
                          id="gas-tier"
                          value={matrixForm.gasPriceTier || '60-69'}
                          onChange={(e) =>
                            setMatrixForm({
                              ...matrixForm,
                              gasPriceTier: e.target.value as GasPriceTier,
                            })
                          }
                          className="w-full min-h-[42px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          {GAS_PRICE_TIERS.map((tier) => (
                            <option key={tier.id} value={tier.id}>
                              {tier.shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingUpdate}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                    >
                      Save Fare Matrix Rules
                    </button>
                  </form>
                </section>
              )}

              {/* Anonymized Route Complaint Analytics */}
              <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-teal-700" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Anonymized Route Reports
                  </h2>
                </div>
                <p className="text-xs text-slate-600">
                  Summary of commonly reported routes without exposing personal student or driver
                  identities.
                </p>

                {!analytics || analytics.topReportedRoutes.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No route complaint statistics available yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Route</th>
                          <th className="py-2 px-3 font-semibold">Reports</th>
                          <th className="py-2 px-3 font-semibold">Avg. Charged</th>
                          <th className="py-2 pl-3 font-semibold text-right">Avg. Expected</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.topReportedRoutes.map((row) => (
                          <tr key={row.routeDescription}>
                            <td className="py-3 pr-3 font-medium text-slate-900">
                              {row.routeDescription}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                              {row.reportCount}
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums text-red-700 font-semibold">
                              {formatPhp(row.avgCharged)}
                            </td>
                            <td className="py-3 pl-3 font-mono tabular-nums text-right text-teal-700 font-semibold">
                              {formatPhp(row.avgExpected)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {fareRules && (
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-100">
                    Active Matrix: {fareRules.versionName} (Updated{' '}
                    {new Date(fareRules.updatedAt).toLocaleDateString()})
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Enlarged School ID Inspection Modal */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">{zoomImage.title}</p>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 max-h-[75vh] flex items-center justify-center">
              <img
                src={zoomImage.src}
                alt={zoomImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
