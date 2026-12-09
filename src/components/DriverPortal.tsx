import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  EyeOff,
  FileWarning,
  KeyRound,
  Lock,
  LogOut,
  MessagesSquare,
  RefreshCw,
  Send,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatPhp } from '../lib/bulanData';
import { isCloudSyncReady } from '../lib/cloudStore';
import { signInWithGoogle } from '../lib/firebase';
import {
  clearLocalDriver,
  createWallPostOfflineFirst,
  deleteWallPostRemote,
  deleteWallReplyRemote,
  fetchAndCacheFareRules,
  fetchAndCacheFreedomWall,
  fetchDriverReportsOfflineFirst,
  getLocalDriver,
  getLocalDriverReports,
  getLocalFareRules,
  getLocalFreedomWall,
  getOrCreateDeviceDriverId,
  loginDriverOfflineFirst,
  refreshDriverProfile,
  registerDriverOfflineFirst,
  replyToReportAsDriverOfflineFirst,
  replyWallPostOfflineFirst,
  resetDriverPasswordOfflineFirst,
} from '../lib/offlineStore';
import type {
  DriverProfile,
  FareDisputeReport,
  FareRules,
  FreedomWallPost,
  FreedomWallTopic,
} from '../types';
import { FareMatrixView } from './FareMatrixView';
import { FreedomWallView } from './FreedomWallView';

interface DriverPortalProps {
  onBackHome: () => void;
}

type DriverTab = 'reports' | 'matrix' | 'wall' | 'account';

export const DriverPortal: React.FC<DriverPortalProps> = ({ onBackHome }) => {
  const [driver, setDriver] = useState<DriverProfile | null>(() => getLocalDriver());
  const [activeTab, setActiveTab] = useState<DriverTab>('reports');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [reports, setReports] = useState<FareDisputeReport[]>(() => getLocalDriverReports());
  const [fareRules, setFareRules] = useState<FareRules>(() => getLocalFareRules());
  const [freedomWall, setFreedomWall] = useState<FreedomWallPost[]>(() => getLocalFreedomWall());
  const [cloudReady, setCloudReady] = useState(() => isCloudSyncReady());

  // Registration form
  const [fullName, setFullName] = useState('');
  const [driverEmail, setDriverEmail] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [todaName, setTodaName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [regPwdUnlocked, setRegPwdUnlocked] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Login form
  const [loginPlate, setLoginPlate] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginPwdUnlocked, setLoginPwdUnlocked] = useState(false);

  // Forgot password form
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Reply drafts per report
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReportId, setSendingReportId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const syncDriverData = useCallback(async (currentDriver: DriverProfile | null) => {
    const rules = await fetchAndCacheFareRules();
    setFareRules(rules);
    const posts = await fetchAndCacheFreedomWall();
    setFreedomWall(posts);
    if (currentDriver) {
      const latestDriver = await refreshDriverProfile(currentDriver);
      setDriver(latestDriver);
      const reps = await fetchDriverReportsOfflineFirst(latestDriver);
      setReports(reps);
    }
  }, []);

  useEffect(() => {
    void syncDriverData(driver);
  }, [syncDriverData]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLoginPwdUnlocked(false);
    setRegPwdUnlocked(false);
  }, [authMode, showForgotPassword]);

  const handleConnectGoogle = async () => {
    setFeedback(null);
    try {
      await signInWithGoogle();
      setCloudReady(true);
      await syncDriverData(driver);
      setFeedback({ type: 'success', message: 'Connected Google online sync.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Google sign-in cancelled.',
      });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!fullName.trim() || !plateNumber.trim() || !driverEmail.trim()) {
      setFeedback({
        type: 'error',
        message: 'Driver full name, email address, and tricycle plate number are required.',
      });
      return;
    }
    if (!password || password.length < 6) {
      setFeedback({
        type: 'error',
        message: 'Password must be at least 6 characters.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Password and Confirm Password do not match.',
      });
      return;
    }
    if (!consentAccepted) {
      setFeedback({
        type: 'error',
        message: 'Please accept the Data Privacy Act of 2012 consent.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerDriverOfflineFirst({
        id: getOrCreateDeviceDriverId(),
        fullName,
        email: driverEmail,
        plateNumber,
        todaName,
        licenseNumber,
        contactNumber,
        password,
        confirmPassword,
        consentAccepted: true,
      });
      setDriver(res.driver);
      setPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        message: res.synced
          ? 'Driver registration submitted! Status is Pending Admin Approval.'
          : 'Saved offline as Pending. Will sync automatically once online.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not register driver account.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!loginPlate.trim() || !loginPassword) {
      setFeedback({
        type: 'error',
        message: 'Please enter your tricycle plate number / email and password.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const restored = await loginDriverOfflineFirst({
        plateNumber: loginPlate,
        password: loginPassword,
      });
      setDriver(restored);
      setLoginPassword('');
      const reps = await fetchDriverReportsOfflineFirst(restored);
      setReports(reps);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Invalid tricycle plate number / email or password.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetDriverPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!resetIdentifier.trim() || !resetEmail.trim()) {
      setFeedback({
        type: 'error',
        message: 'Please enter your Tricycle Plate Number and registered Email Address.',
      });
      return;
    }
    if (!resetNewPassword || resetNewPassword.length < 6) {
      setFeedback({
        type: 'error',
        message: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setFeedback({
        type: 'error',
        message: 'New password and confirm password do not match.',
      });
      return;
    }

    setResettingPassword(true);
    try {
      const res = await resetDriverPasswordOfflineFirst({
        identifier: resetIdentifier,
        email: resetEmail,
        newPassword: resetNewPassword,
        confirmPassword: resetConfirmPassword,
      });
      setLoginPlate(resetIdentifier.trim());
      setLoginPassword('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowForgotPassword(false);
      setFeedback({
        type: 'success',
        message: res.message,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to reset password.',
      });
    } finally {
      setResettingPassword(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await syncDriverData(driver);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSendDriverReply = async (e: React.FormEvent, reportId: string) => {
    e.preventDefault();
    if (!driver) return;
    const text = (replyDrafts[reportId] || '').trim();
    if (!text) return;
    setSendingReportId(reportId);
    setFeedback(null);
    try {
      const next = await replyToReportAsDriverOfflineFirst({
        driver,
        reportId,
        driverReply: text,
      });
      setReports(next);
      setReplyDrafts((prev) => ({ ...prev, [reportId]: '' }));
      setFeedback({
        type: 'success',
        message: 'Your reply has been sent and attached to the report.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not submit driver reply.',
      });
    } finally {
      setSendingReportId(null);
    }
  };

  const handleLogout = () => {
    clearLocalDriver();
    setDriver(null);
    setReports([]);
  };

  const handleCreateWallPost = async (input: {
    topic: FreedomWallTopic;
    content: string;
    isAnonymous: boolean;
  }) => {
    if (!driver) throw new Error('Sign in as a driver to post.');
    const res = await createWallPostOfflineFirst({ student: driver, ...input });
    setFreedomWall(res.posts);
    return { synced: res.synced };
  };

  const handleReplyWallPost = async (
    postId: string,
    input: { content: string; isAnonymous: boolean }
  ) => {
    if (!driver) throw new Error('Sign in as a driver to reply.');
    const res = await replyWallPostOfflineFirst({ student: driver, postId, ...input });
    setFreedomWall(res.posts);
    return { synced: res.synced };
  };

  const handleDeleteWallPost = async (postId: string) => {
    if (!driver) return;
    setFreedomWall(await deleteWallPostRemote(postId, driver.id));
  };

  const handleDeleteWallReply = async (postId: string, replyId: string) => {
    if (!driver) return;
    setFreedomWall(await deleteWallReplyRemote(postId, replyId, driver.id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F8F7] text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Role Home
            </button>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F766E]">
              BiyaheKo Driver
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['reports', 'My Plate Reports'],
                ['matrix', 'Fare Matrix'],
                ['wall', 'Freedom Wall'],
                ['account', 'Driver Account'],
              ] as Array<[DriverTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === id
                    ? 'border-teal-700 text-teal-700 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {!cloudReady && (
              <button
                type="button"
                onClick={() => void handleConnectGoogle()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 text-teal-900 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Cloud className="w-3.5 h-3.5" />
                Google Sync
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-12">
        {!driver ? (
          <div className="max-w-xl mx-auto space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-sm">
              <div>
                <p className="text-sm font-bold text-slate-900">Tricycle Driver Portal</p>
                <p className="text-xs text-slate-600">
                  Register your plate number or sign in to respond to passenger fare reports.
                </p>
              </div>
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setShowForgotPassword(false);
                    setFeedback(null);
                  }}
                  className={`min-h-[34px] px-3 text-xs font-semibold rounded-lg ${
                    authMode === 'register' ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setShowForgotPassword(false);
                    setLoginPassword('');
                    setFeedback(null);
                  }}
                  className={`min-h-[34px] px-3 text-xs font-semibold rounded-lg ${
                    authMode === 'login' ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {feedback && (
              <div
                role={feedback.type === 'success' ? 'status' : 'alert'}
                className={`p-3.5 rounded-xl border text-sm flex items-start gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {authMode === 'login' ? (
              showForgotPassword ? (
                <form
                  onSubmit={handleResetDriverPassword}
                  autoComplete="off"
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
                >
                  <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
                    <h1 className="text-xl font-bold">Driver Forgot Password</h1>
                    <p className="text-xs text-teal-100 mt-1">
                      Confirm your Tricycle Plate Number and registered Email Address to set a new
                      password.
                    </p>
                    <svg
                      viewBox="0 0 400 24"
                      preserveAspectRatio="none"
                      className="absolute bottom-0 left-0 w-full h-5 text-white fill-current"
                      aria-hidden="true"
                    >
                      <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
                    </svg>
                  </div>

                  <div className="p-6 pt-3 space-y-4">
                    <div>
                      <label
                        htmlFor="drv-reset-plate"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Tricycle Plate Number *
                      </label>
                      <input
                        id="drv-reset-plate"
                        type="text"
                        required
                        autoComplete="off"
                        value={resetIdentifier}
                        onChange={(e) => setResetIdentifier(e.target.value.toUpperCase())}
                        placeholder="e.g., BLN 4021"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="drv-reset-email"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Registered Email Address *
                      </label>
                      <input
                        id="drv-reset-email"
                        type="email"
                        required
                        autoComplete="off"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="your@email.com"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="drv-reset-pw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        New Password *
                      </label>
                      <div className="relative">
                        <input
                          id="drv-reset-pw"
                          type={showResetPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full min-h-[44px] px-3 pr-11 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPassword((v) => !v)}
                          aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
                        >
                          {showResetPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="drv-reset-cpw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Confirm New Password *
                      </label>
                      <input
                        id="drv-reset-cpw"
                        type={showResetPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={resettingPassword}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <KeyRound className="w-4 h-4" />
                      {resettingPassword ? 'Updating Password...' : 'Reset Password'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotPassword(false);
                        setLoginPassword('');
                        setFeedback(null);
                      }}
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 hover:text-teal-800 inline-flex items-center justify-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Driver Sign In
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleLogin}
                  autoComplete="off"
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
                >
                  <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
                    <h1 className="text-xl font-bold">Driver Sign In</h1>
                    <p className="text-xs text-teal-100 mt-1">
                      Enter your registered tricycle plate number or email address and password.
                    </p>
                    <svg
                      viewBox="0 0 400 24"
                      preserveAspectRatio="none"
                      className="absolute bottom-0 left-0 w-full h-5 text-white fill-current"
                      aria-hidden="true"
                    >
                      <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
                    </svg>
                  </div>

                  <div className="p-6 pt-3 space-y-4">
                    <div>
                      <label
                        htmlFor="drv-login-plate"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Tricycle Plate Number or Email Address *
                      </label>
                      <input
                        id="drv-login-plate"
                        name="driver-login-id"
                        type="text"
                        required
                        autoComplete="off"
                        value={loginPlate}
                        onChange={(e) => setLoginPlate(e.target.value)}
                        placeholder="e.g., BLN 4021 or your@email.com"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drv-login-pw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Password *
                      </label>
                      <div className="relative">
                        <input
                          id="drv-login-pw"
                          name="driver-login-secret"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          readOnly={!loginPwdUnlocked}
                          onFocus={() => setLoginPwdUnlocked(true)}
                          onPointerDown={() => setLoginPwdUnlocked(true)}
                          autoComplete="new-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full min-h-[44px] px-3 pr-11 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-lg"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <div className="mt-1.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgotPassword(true);
                            setResetIdentifier(
                              loginPlate.includes('@') ? '' : loginPlate.trim().toUpperCase()
                            );
                            setResetEmail(loginPlate.includes('@') ? loginPlate.trim() : '');
                            setResetNewPassword('');
                            setResetConfirmPassword('');
                            setFeedback(null);
                          }}
                          className="text-xs font-semibold text-teal-800 hover:text-teal-950 hover:underline focus:outline-none"
                        >
                          Forgot Password?
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <KeyRound className="w-4 h-4" />
                      {submitting ? 'Signing In...' : 'Sign In as Driver'}
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form
                onSubmit={handleRegister}
                autoComplete="off"
                className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
              >
                <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
                  <h1 className="text-xl font-bold">Driver Registration</h1>
                  <p className="text-xs text-teal-100 mt-1">
                    Register your tricycle plate number in Bulan, Sorsogon. New accounts start as
                    Pending until approved by Admin.
                  </p>
                  <svg
                    viewBox="0 0 400 24"
                    preserveAspectRatio="none"
                    className="absolute bottom-0 left-0 w-full h-5 text-white fill-current"
                    aria-hidden="true"
                  >
                    <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
                  </svg>
                </div>

                <div className="p-6 pt-3 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="drv-name"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Driver Full Name *
                      </label>
                      <input
                        id="drv-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Roberto M. Santos"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drv-email"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Email Address *
                      </label>
                      <input
                        id="drv-email"
                        type="email"
                        required
                        value={driverEmail}
                        onChange={(e) => setDriverEmail(e.target.value)}
                        placeholder="your@email.com"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="drv-plate"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Tricycle Plate Number *
                      </label>
                      <input
                        id="drv-plate"
                        type="text"
                        required
                        value={plateNumber}
                        onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                        placeholder="e.g., BLN 4021"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drv-toda"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        TODA / Route Association
                      </label>
                      <input
                        id="drv-toda"
                        type="text"
                        value={todaName}
                        onChange={(e) => setTodaName(e.target.value)}
                        placeholder="e.g., Bulan Poblacion TODA"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="drv-license"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Driver&apos;s License Number
                      </label>
                      <input
                        id="drv-license"
                        type="text"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="Optional"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drv-contact"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Contact Number
                      </label>
                      <input
                        id="drv-contact"
                        type="tel"
                        value={contactNumber}
                        onChange={(e) => setContactNumber(e.target.value)}
                        placeholder="09171234567"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="drv-pw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Password *
                      </label>
                      <input
                        id="drv-pw"
                        type="password"
                        required
                        minLength={6}
                        readOnly={!regPwdUnlocked}
                        onFocus={() => setRegPwdUnlocked(true)}
                        onPointerDown={() => setRegPwdUnlocked(true)}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drv-cpw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Confirm Password *
                      </label>
                      <input
                        id="drv-cpw"
                        type="password"
                        required
                        minLength={6}
                        readOnly={!regPwdUnlocked}
                        onFocus={() => setRegPwdUnlocked(true)}
                        onPointerDown={() => setRegPwdUnlocked(true)}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-teal-700 rounded"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">
                      I consent to the processing of my driver and plate registration under the
                      Philippine Data Privacy Act of 2012 (RA 10173).
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <Truck className="w-4 h-4" />
                    {submitting ? 'Submitting Registration...' : 'Submit Driver Registration'}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {feedback && (
              <div
                role="status"
                className={`p-3.5 rounded-xl border text-sm flex items-start gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{feedback.message}</span>
              </div>
            )}

            {activeTab === 'reports' && (
              <div className="space-y-6">
                <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h1 className="text-xl font-bold text-slate-900">{driver.fullName}</h1>
                      <span className="font-mono text-xs font-bold bg-slate-100 px-2.5 py-1 rounded-lg">
                        {driver.plateNumber}
                      </span>
                      {driver.verificationStatus === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          Approved Driver
                        </span>
                      ) : driver.verificationStatus === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <XCircle className="w-4 h-4" />
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Clock className="w-4 h-4" />
                          Pending Admin Approval
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {driver.todaName || 'Bulan Tricycle Operator'} · Viewing fare dispute reports
                      matching plate {driver.plateNumber}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRefresh()}
                    disabled={refreshing}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Refresh Reports &amp; Status
                  </button>
                </section>

                {driver.verificationStatus !== 'verified' ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 text-center space-y-2">
                    <Lock className="w-7 h-7 text-amber-700 mx-auto" />
                    <h2 className="text-base font-bold text-slate-900">
                      {driver.verificationStatus === 'rejected'
                        ? 'Driver Verification Declined'
                        : 'Driver Account Awaiting Approval'}
                    </h2>
                    <p className="text-xs text-slate-700 max-w-md mx-auto">
                      {driver.verificationNote ||
                        'Once an Administrator approves your driver registration, you can inspect and reply to fare dispute reports targeting your plate number.'}
                    </p>
                  </div>
                ) : reports.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-900">No Reports for {driver.plateNumber}</p>
                    <p className="text-xs text-slate-500">
                      There are currently no fare dispute reports matching your tricycle plate number.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {reports.map((rep) => (
                      <article
                        key={rep.id}
                        className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-sm text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                                {rep.plateNumber}
                              </span>
                              <span className="text-xs font-semibold text-teal-700">{rep.status}</span>
                            </div>
                            <p className="text-base font-bold text-slate-900 mt-1.5">
                              {rep.routeDescription}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {rep.distanceKm.toFixed(2)} km · Charged {formatPhp(rep.amountCharged)} vs.
                              Expected Student Fare {formatPhp(rep.expectedStudentFare)} · Incident{' '}
                              {rep.incidentDatetime.replace('T', ' ')}
                            </p>
                          </div>
                        </div>

                        {rep.additionalDetails && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">Commuter Note: </span>
                            {rep.additionalDetails}
                          </div>
                        )}

                        {rep.driverReply && (
                          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 space-y-1">
                            <p className="font-bold">Your Reply Sent:</p>
                            <p>{rep.driverReply}</p>
                          </div>
                        )}

                        {rep.adminResponse && (
                          <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-1">
                            <p className="font-bold">Administrator Response:</p>
                            <p>{rep.adminResponse}</p>
                          </div>
                        )}

                        <form
                          onSubmit={(e) => void handleSendDriverReply(e, rep.id)}
                          className="space-y-2.5 pt-2 border-t border-slate-100"
                        >
                          <label
                            htmlFor={`reply-${rep.id}`}
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {rep.driverReply ? 'Update Driver Reply' : 'Write Reply / Explanation'}
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              id={`reply-${rep.id}`}
                              type="text"
                              maxLength={1000}
                              value={replyDrafts[rep.id] ?? rep.driverReply ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))
                              }
                              placeholder="Explain fare charged, route detour, or waiting time..."
                              className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                            />
                            <button
                              type="submit"
                              disabled={sendingReportId === rep.id}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {sendingReportId === rep.id ? 'Sending...' : 'Send Reply'}
                            </button>
                          </div>
                        </form>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'matrix' && (
              <FareMatrixView
                fareRules={fareRules}
                onReportWithEstimate={() => setActiveTab('wall')}
              />
            )}

            {activeTab === 'wall' && (
              <FreedomWallView
                student={driver}
                posts={freedomWall}
                onCreatePost={handleCreateWallPost}
                onReplyPost={handleReplyWallPost}
                onDeletePost={handleDeleteWallPost}
                onDeleteReply={handleDeleteWallReply}
                onRefreshWall={() => syncDriverData(driver)}
                onGoToAccount={() => setActiveTab('account')}
              />
            )}

            {activeTab === 'account' && (
              <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">{driver.fullName}</h1>
                    <p className="text-sm font-mono text-teal-800 mt-0.5">{driver.plateNumber}</p>
                  </div>
                  <span className="text-xs font-semibold capitalize text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
                    {driver.verificationStatus}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500">TODA / Route</span>
                    <span className="font-semibold text-slate-900">
                      {driver.todaName || 'Bulan TODA'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500">License Number</span>
                    <span className="font-mono text-slate-900">
                      {driver.licenseNumber || 'Not provided'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span className="text-slate-500">Contact</span>
                    <span className="font-mono text-slate-900">
                      {driver.contactNumber || 'Not provided'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-900 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out Driver Account
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        aria-label="Driver Mobile Navigation"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          {(
            [
              ['reports', 'Reports', FileWarning],
              ['matrix', 'Matrix', Calculator],
              ['wall', 'Wall', MessagesSquare],
              ['account', 'Account', Truck],
            ] as Array<[DriverTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-teal-700 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
