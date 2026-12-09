import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  BULAN_SCHOOLS,
  COLLEGE_YEARS,
  createSampleSchoolIdImage,
  HIGH_SCHOOL_GRADES,
  SENIOR_HIGH_TRACKS,
} from '../lib/bulanData';
import { isCloudSyncReady } from '../lib/cloudStore';
import { signInWithGoogle } from '../lib/firebase';
import { compressImageFile } from '../lib/imageUtils';
import {
  getOrCreateDeviceStudentId,
  loginStudentOfflineFirst,
  resetStudentPasswordOfflineFirst,
  type StudentRegistrationPayload,
} from '../lib/offlineStore';
import type { EducationLevel, StudentProfile } from '../types';

interface StudentRegistrationViewProps {
  student: StudentProfile | null;
  onRegister: (
    profile: StudentRegistrationPayload
  ) => Promise<{ student: StudentProfile; synced: boolean }>;
  onRestoreAccount?: (student: StudentProfile) => void;
  onRefreshStatus: () => Promise<void>;
}

export const StudentRegistrationView: React.FC<StudentRegistrationViewProps> = ({
  student,
  onRegister,
  onRestoreAccount,
  onRefreshStatus,
}) => {
  const [accountMode, setAccountMode] = useState<'new' | 'signin'>('new');
  const [loginStudentNumber, setLoginStudentNumber] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginPwdUnlocked, setLoginPwdUnlocked] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [schoolName, setSchoolName] = useState(BULAN_SCHOOLS[0].name);
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('College');
  const [gradeOrYear, setGradeOrYear] = useState('1st Year');
  const [track, setTrack] = useState(SENIOR_HIGH_TRACKS[0]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [regPwdUnlocked, setRegPwdUnlocked] = useState(false);
  const [idFrontImage, setIdFrontImage] = useState('');
  const [idBackImage, setIdBackImage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cloudReady, setCloudReady] = useState(() => isCloudSyncReady());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const frontFileRef = useRef<HTMLInputElement>(null);
  const frontCameraRef = useRef<HTMLInputElement>(null);
  const backFileRef = useRef<HTMLInputElement>(null);
  const backCameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCloudReady(isCloudSyncReady());
  }, [student]);

  useEffect(() => {
    setLoginPwdUnlocked(false);
    setRegPwdUnlocked(false);
  }, [accountMode, showForgotPassword]);

  const isSeniorHigh =
    educationLevel === 'High School' &&
    (gradeOrYear === 'Grade 11' || gradeOrYear === 'Grade 12');

  const selectedSchoolMeta = useMemo(
    () => BULAN_SCHOOLS.find((s) => s.name === schoolName),
    [schoolName]
  );

  const handleEducationLevelChange = (nextLevel: EducationLevel) => {
    setEducationLevel(nextLevel);
    if (nextLevel === 'High School') {
      setGradeOrYear('Grade 7');
    } else {
      setGradeOrYear('1st Year');
    }
  };

  const handleImagePicked = async (file: File | undefined, side: 'front' | 'back') => {
    if (!file) return;
    setFeedback(null);
    try {
      const compressed = await compressImageFile(file);
      if (side === 'front') {
        setIdFrontImage(compressed);
      } else {
        setIdBackImage(compressed);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to process image file.',
      });
    }
  };

  const handleLoadDemoIds = () => {
    const demoName = fullName.trim() || 'Jian Cristine E. Obligado';
    const demoNo = studentNumber.trim() || '2024-0341-BLN';
    const demoLevel = isSeniorHigh
      ? `${educationLevel} · ${gradeOrYear} (${track.split('–')[0].trim()})`
      : `${educationLevel} · ${gradeOrYear}`;
    setIdFrontImage(createSampleSchoolIdImage('front', demoName, schoolName, demoNo, demoLevel));
    setIdBackImage(createSampleSchoolIdImage('back', demoName, schoolName, demoNo, demoLevel));
    setFeedback(null);
  };

  const handleConnectGoogle = async () => {
    setFeedback(null);
    try {
      await signInWithGoogle();
      setCloudReady(true);
      await onRefreshStatus();
      setFeedback({
        type: 'success',
        message: 'Connected Google account for live online cloud sync.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!fullName.trim() || !studentNumber.trim() || !email.trim()) {
      setFeedback({
        type: 'error',
        message: 'Full name, School ID Number, and Email Address are required.',
      });
      return;
    }

    if (!password || password.length < 6) {
      setFeedback({
        type: 'error',
        message: 'Password must be at least 6 characters long.',
      });
      return;
    }

    if (password !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Password and Confirm Password do not match. Please check and try again.',
      });
      return;
    }

    if (!idFrontImage && !idBackImage) {
      setFeedback({
        type: 'error',
        message: 'Please upload or capture both the FRONT and BACK images of your school ID.',
      });
      return;
    }

    if (!idFrontImage) {
      setFeedback({
        type: 'error',
        message: 'Front of school ID image is missing. Please upload the FRONT side of your ID.',
      });
      return;
    }

    if (!idBackImage) {
      setFeedback({
        type: 'error',
        message: 'Back of school ID image is missing. Please upload the BACK side of your ID.',
      });
      return;
    }

    if (!consentAccepted) {
      setFeedback({
        type: 'error',
        message: 'Please accept the Data Privacy Act of 2012 consent notice to register.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const studentId = getOrCreateDeviceStudentId();
      const result = await onRegister({
        id: studentId,
        studentNumber: studentNumber.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        address: address.trim(),
        contactNumber: contactNumber.trim(),
        schoolName,
        educationLevel,
        gradeOrYear,
        track: isSeniorHigh ? track : '',
        idFrontImage,
        idBackImage,
        consentAccepted: true,
        password,
        confirmPassword,
      });

      setPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        message: result.synced
          ? 'Registration submitted! Your account status is Pending Admin Approval.'
          : 'Saved locally offline as Pending. Your registration will sync automatically once online.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit registration.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!loginStudentNumber.trim() || !loginPassword) {
      setFeedback({
        type: 'error',
        message: 'Please enter your School ID Number / Email and password.',
      });
      return;
    }
    setSigningIn(true);
    try {
      const restored = await loginStudentOfflineFirst({
        studentNumber: loginStudentNumber,
        password: loginPassword,
      });
      setLoginPassword('');
      onRestoreAccount?.(restored);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Invalid School ID Number / email or password.',
      });
    } finally {
      setSigningIn(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!resetIdentifier.trim() || !resetEmail.trim()) {
      setFeedback({
        type: 'error',
        message: 'Please enter your School ID Number and registered Email Address.',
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
      const result = await resetStudentPasswordOfflineFirst({
        identifier: resetIdentifier,
        email: resetEmail,
        newPassword: resetNewPassword,
        confirmPassword: resetConfirmPassword,
      });
      setLoginStudentNumber(resetIdentifier.trim());
      setLoginPassword('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowForgotPassword(false);
      setFeedback({
        type: 'success',
        message: result.message,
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
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  // Once registered, show read-only account status overview (per system rules)
  if (student) {
    return (
      <div className="space-y-6">
        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{student.fullName}</h1>
                {student.verificationStatus === 'verified' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified Student
                  </span>
                )}
                {student.verificationStatus === 'pending' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <Clock className="w-4 h-4" />
                    Pending Admin Approval
                  </span>
                )}
                {student.verificationStatus === 'rejected' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <XCircle className="w-4 h-4" />
                    Verification Rejected
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600">
                {student.schoolName} · {student.educationLevel} · {student.gradeOrYear}
                {student.track ? ` · ${student.track}` : ''}
              </p>
              <p className="text-xs text-slate-500 font-mono">
                ID: {student.studentNumber} (Read-only registered account)
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Check Approval Status
            </button>
          </div>

          {student.verificationNote && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
              <p className="text-xs font-semibold text-slate-500 mb-1">Administrator Note</p>
              <p>{student.verificationNote}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600">School ID — Front</p>
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                {student.idFrontImage && student.idFrontImage !== '__idb__' ? (
                  <img
                    src={student.idFrontImage}
                    alt="Front of submitted school ID"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-teal-700 font-medium">School ID on file</span>
                )}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600">School ID — Back</p>
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                {student.idBackImage && student.idBackImage !== '__idb__' ? (
                  <img
                    src={student.idBackImage}
                    alt="Back of submitted school ID"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-teal-700 font-medium">School ID on file</span>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">
            {accountMode === 'new'
              ? 'New Student Registration or Returning Login'
              : showForgotPassword
              ? 'Reset Student Password'
              : 'Sign In to Existing Student Account'}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            {accountMode === 'new'
              ? 'Registered accounts start Pending until verified by Admin and cannot be edited later.'
              : showForgotPassword
              ? 'Verify your School ID Number and registered Email Address to set a new password.'
              : 'Enter your registered School ID Number (or Email) and password.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cloudReady && (
            <button
              type="button"
              onClick={() => void handleConnectGoogle()}
              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100 rounded-xl inline-flex items-center gap-1.5 transition-colors"
            >
              <Cloud className="w-3.5 h-3.5" />
              Google Online Sync
            </button>
          )}
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setAccountMode('new');
                setShowForgotPassword(false);
                setFeedback(null);
              }}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                accountMode === 'new'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountMode('signin');
                setShowForgotPassword(false);
                setLoginPassword('');
                setFeedback(null);
              }}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                accountMode === 'signin'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
          </div>
        </div>
      </div>

      {accountMode === 'signin' ? (
        showForgotPassword ? (
          <form
            onSubmit={handleResetPasswordSubmit}
            autoComplete="off"
            className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
          >
            <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
              <h1 className="text-xl font-bold tracking-tight">Forgot Password</h1>
              <p className="text-xs sm:text-sm text-teal-100 mt-1">
                Confirm your School ID Number and registered Email Address to create a new password.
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
              {feedback && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="reset-student-identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  School ID Number *
                </label>
                <input
                  id="reset-student-identifier"
                  type="text"
                  required
                  autoComplete="off"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  placeholder="e.g., 2024-0341-BLN"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-student-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Registered Email Address *
                </label>
                <input
                  id="reset-student-email"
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
                  htmlFor="reset-new-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  New Password *
                </label>
                <div className="relative">
                  <input
                    id="reset-new-password"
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
                    {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Confirm New Password *
                </label>
                <input
                  id="reset-confirm-password"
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
                Back to Student Sign In
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleLoginSubmit}
            autoComplete="off"
            className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
          >
            <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
              <h1 className="text-xl font-bold tracking-tight">Student Sign In</h1>
              <p className="text-xs sm:text-sm text-teal-100 mt-1">
                Sign in with your School ID Number or Email Address and password.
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
              {feedback && (
                <div
                  role={feedback.type === 'success' ? 'status' : 'alert'}
                  className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-student-number"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  School ID Number or Email Address *
                </label>
                <input
                  id="login-student-number"
                  name="student-login-id"
                  type="text"
                  required
                  autoComplete="off"
                  value={loginStudentNumber}
                  onChange={(e) => setLoginStudentNumber(e.target.value)}
                  placeholder="e.g., 2024-0341-BLN or your@email.com"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="login-student-password"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="login-student-password"
                    name="student-login-secret"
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
                        loginStudentNumber.includes('@') ? '' : loginStudentNumber.trim()
                      );
                      setResetEmail(
                        loginStudentNumber.includes('@') ? loginStudentNumber.trim() : ''
                      );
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
                disabled={signingIn}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {signingIn ? 'Signing In...' : 'Sign In'}
              </button>
            </div>
          </form>
        )
      ) : (
        <form
          onSubmit={handleSubmit}
          autoComplete="off"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
              <h1 className="text-xl font-bold tracking-tight">Student Eligibility Registration</h1>
              <p className="text-xs sm:text-sm text-teal-100 mt-1">
                For high school (Grades 7–12) and college students (1st–5th Year) enrolled in Bulan,
                Sorsogon schools. Saved details are permanent after registration.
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

            <div className="p-5 sm:p-6 pt-3 space-y-4">
              {feedback && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div>
                <label htmlFor="full-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Full Name *
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Juan A. Dela Cruz"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="student-number"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    School ID Number *
                  </label>
                  <input
                    id="student-number"
                    type="text"
                    required
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="e.g., 2024-0341-BLN"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email Address *
                  </label>
                  <input
                    id="student-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="student-address"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Bulan Barangay / Address
                  </label>
                  <input
                    id="student-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g., Brgy. Zone 8, Bulan, Sorsogon"
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-contact"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Contact Number
                  </label>
                  <input
                    id="student-contact"
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="e.g., 09171234567"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="bulan-school"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Recognized School in Bulan, Sorsogon *
                </label>
                <select
                  id="bulan-school"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                >
                  {BULAN_SCHOOLS.map((school) => (
                    <option key={school.name} value={school.name}>
                      {school.name}
                    </option>
                  ))}
                </select>
                {selectedSchoolMeta && (
                  <p className="text-xs text-slate-500 mt-1">{selectedSchoolMeta.barangay}</p>
                )}
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Education Level *
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  {(['High School', 'College'] as EducationLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleEducationLevelChange(lvl)}
                      className={`min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                        educationLevel === lvl
                          ? 'bg-white text-teal-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="grade-year"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {educationLevel === 'High School'
                    ? 'High School Grade Level *'
                    : 'College Year Level *'}
                </label>
                <select
                  id="grade-year"
                  value={gradeOrYear}
                  onChange={(e) => setGradeOrYear(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                >
                  {(educationLevel === 'High School' ? HIGH_SCHOOL_GRADES : COLLEGE_YEARS).map(
                    (item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    )
                  )}
                </select>
              </div>

              {isSeniorHigh && (
                <div>
                  <label
                    htmlFor="shs-track"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Senior High School Track / Strand *
                  </label>
                  <select
                    id="shs-track"
                    value={track}
                    onChange={(e) => setTrack(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  >
                    {SENIOR_HIGH_TRACKS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="student-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Account Password *
                  </label>
                  <input
                    id="student-password"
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
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="student-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Confirm Password *
                  </label>
                  <input
                    id="student-confirm-password"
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
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">School ID Verification</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Upload both FRONT and BACK school ID images for Admin verification.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLoadDemoIds}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg border border-teal-200 transition-colors whitespace-nowrap"
              >
                Load Sample IDs
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">1. Front of School ID *</span>
                {idFrontImage && (
                  <button
                    type="button"
                    onClick={() => setIdFrontImage('')}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              {idFrontImage ? (
                <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200">
                  <img
                    src={idFrontImage}
                    alt="Front of school ID preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Capture a clear photo showing your photo, full name, and Bulan school name.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  ref={frontCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleImagePicked(e.target.files?.[0], 'front')}
                />
                <input
                  ref={frontFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImagePicked(e.target.files?.[0], 'front')}
                />
                <button
                  type="button"
                  onClick={() => frontCameraRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-teal-50 text-slate-800 rounded-xl flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-teal-700" />
                  Use Camera
                </button>
                <button
                  type="button"
                  onClick={() => frontFileRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-teal-50 text-slate-800 rounded-xl flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  Choose File
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">2. Back of School ID *</span>
                {idBackImage && (
                  <button
                    type="button"
                    onClick={() => setIdBackImage('')}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              {idBackImage ? (
                <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200">
                  <img
                    src={idBackImage}
                    alt="Back of school ID preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Capture the back side showing the validation stamp or registrar signature.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  ref={backCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleImagePicked(e.target.files?.[0], 'back')}
                />
                <input
                  ref={backFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImagePicked(e.target.files?.[0], 'back')}
                />
                <button
                  type="button"
                  onClick={() => backCameraRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-teal-50 text-slate-800 rounded-xl flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4 text-teal-700" />
                  Use Camera
                </button>
                <button
                  type="button"
                  onClick={() => backFileRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-teal-50 text-slate-800 rounded-xl flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  Choose File
                </button>
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-teal-50/50 border border-teal-200/80 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-teal-700 rounded"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                I confirm I am currently enrolled in the selected Bulan school (with parent/guardian
                consent if under 18) and consent to the collection of my School ID images strictly
                for student fare verification under the Philippine Data Privacy Act of 2012 (RA
                10173).
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <UserCheck className="w-4 h-4" />
              {submitting ? 'Submitting Registration...' : 'Submit Student Registration'}
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                Your registration starts as Pending until an Administrator approves your School ID.
              </span>
            </div>
          </section>
        </form>
      )}
    </div>
  );
};
