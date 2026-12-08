import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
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
import { compressImageFile } from '../lib/imageUtils';
import { getOrCreateDeviceStudentId, lookupVerifiedStudentByNumber } from '../lib/offlineStore';
import type { EducationLevel, StudentProfile } from '../types';

interface StudentRegistrationViewProps {
  student: StudentProfile | null;
  onRegister: (
    profile: Omit<StudentProfile, 'verificationStatus' | 'createdAt' | 'updatedAt'>
  ) => Promise<{ student: StudentProfile; synced: boolean }>;
  onRestoreAccount?: (student: StudentProfile) => void;
  onRefreshStatus: () => Promise<void>;
  startInEditMode?: boolean;
  onCancelEdit?: () => void;
}

export const StudentRegistrationView: React.FC<StudentRegistrationViewProps> = ({
  student,
  onRegister,
  onRestoreAccount,
  onRefreshStatus,
  startInEditMode = false,
  onCancelEdit,
}) => {
  const isAlreadyVerified = student?.verificationStatus === 'verified';
  const [accountMode, setAccountMode] = useState<'new' | 'signin'>('new');
  const [lookupIdNumber, setLookupIdNumber] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [replaceIdImages, setReplaceIdImages] = useState(!isAlreadyVerified);

  const [isEditing, setIsEditing] = useState(!student || startInEditMode);
  const [fullName, setFullName] = useState(student?.fullName || '');
  const [email, setEmail] = useState(student?.email || '');
  const [address, setAddress] = useState(student?.address || '');
  const [contactNumber, setContactNumber] = useState(student?.contactNumber || '');
  const [studentNumber, setStudentNumber] = useState(student?.studentNumber || '');
  const [schoolName, setSchoolName] = useState(
    student?.schoolName || BULAN_SCHOOLS[0].name
  );
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    student?.educationLevel || 'College'
  );
  const [gradeOrYear, setGradeOrYear] = useState(
    student?.gradeOrYear || (student?.educationLevel === 'High School' ? 'Grade 11' : '3rd Year')
  );
  const [track, setTrack] = useState(student?.track || SENIOR_HIGH_TRACKS[0]);
  const [idFrontImage, setIdFrontImage] = useState(student?.idFrontImage || '');
  const [idBackImage, setIdBackImage] = useState(student?.idBackImage || '');
  const [consentAccepted, setConsentAccepted] = useState(student?.consentAccepted ?? false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const frontFileRef = useRef<HTMLInputElement>(null);
  const frontCameraRef = useRef<HTMLInputElement>(null);
  const backFileRef = useRef<HTMLInputElement>(null);
  const backCameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!student) return;
    setFullName(student.fullName || '');
    setEmail(student.email || '');
    setAddress(student.address || '');
    setContactNumber(student.contactNumber || '');
    setStudentNumber(student.studentNumber || '');
    setSchoolName(student.schoolName || BULAN_SCHOOLS[0].name);
    setEducationLevel(student.educationLevel || 'College');
    setGradeOrYear(
      student.gradeOrYear || (student.educationLevel === 'High School' ? 'Grade 11' : '3rd Year')
    );
    setTrack(student.track || SENIOR_HIGH_TRACKS[0]);
    if (student.idFrontImage && student.idFrontImage !== '__idb__') {
      setIdFrontImage(student.idFrontImage);
    }
    if (student.idBackImage && student.idBackImage !== '__idb__') {
      setIdBackImage(student.idBackImage);
    }
    setConsentAccepted(student.consentAccepted ?? true);
    setReplaceIdImages(student.verificationStatus !== 'verified');
    if (!startInEditMode) {
      setIsEditing(false);
    }
  }, [student, startInEditMode]);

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

  const handleImagePicked = async (
    file: File | undefined,
    side: 'front' | 'back'
  ) => {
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
    setIdFrontImage(
      createSampleSchoolIdImage('front', demoName, schoolName, demoNo, demoLevel)
    );
    setIdBackImage(
      createSampleSchoolIdImage('back', demoName, schoolName, demoNo, demoLevel)
    );
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!fullName.trim() || !studentNumber.trim()) {
      setFeedback({
        type: 'error',
        message: 'Full name and student ID number are required.',
      });
      return;
    }

    if (!idFrontImage && !idBackImage) {
      setFeedback({
        type: 'error',
        message: 'Please upload or capture both the front and back images of your school ID.',
      });
      return;
    }

    if (!idFrontImage) {
      setFeedback({
        type: 'error',
        message: 'Front of school ID image is missing. Please upload or capture the front image.',
      });
      return;
    }

    if (!idBackImage) {
      setFeedback({
        type: 'error',
        message:
          'Back of school ID image is required. Please upload or capture the back of your school ID before submitting.',
      });
      return;
    }

    if (!consentAccepted) {
      setFeedback({
        type: 'error',
        message: 'Please accept the data privacy consent notice to submit verification.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const studentId = student?.id || getOrCreateDeviceStudentId();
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
      });

      setIsEditing(false);
      onCancelEdit?.();
      setFeedback({
        type: 'success',
        message: result.synced
          ? 'School ID verified! Your student profile is now active and verified.'
          : 'School ID verified locally offline! Your registration will sync automatically once online.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save registration.',
      });
    } finally {
      setSubmitting(false);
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

  const handleRestoreExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!lookupIdNumber.trim()) {
      setFeedback({ type: 'error', message: 'Please enter your verified School ID Number.' });
      return;
    }
    setLookingUp(true);
    try {
      const restored = await lookupVerifiedStudentByNumber(lookupIdNumber);
      onRestoreAccount?.(restored);
      setIsEditing(false);
      onCancelEdit?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No verified account found with that School ID Number.',
      });
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && !isEditing && (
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

      {/* Verification Status Overview if Student Exists */}
      {student && !isEditing && (
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {student.fullName}
                </h1>
                {student.verificationStatus === 'verified' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified Student
                  </span>
                )}
                {student.verificationStatus === 'pending' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <Clock className="w-4 h-4" />
                    Pending Verification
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
                ID: {student.studentNumber}
                {student.pendingSync ? ' · Pending offline sync' : ''}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Check Status
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl transition-colors whitespace-nowrap"
              >
                Update ID / Info
              </button>
            </div>
          </div>

          {student.verificationNote && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
              <p className="text-xs font-semibold text-slate-500 mb-1">Administrator Note</p>
              <p>{student.verificationNote}</p>
            </div>
          )}

          {/* Uploaded Front and Back Preview */}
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
                  <span className="text-xs text-teal-700 font-medium">Verified ID on file</span>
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
                  <span className="text-xs text-teal-700 font-medium">Verified ID on file</span>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Returning Verified Student Quick Sign-In Option (Only when no student is loaded on device) */}
      {!student && isEditing && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">
              {accountMode === 'new'
                ? 'Already verified your School ID before?'
                : 'Sign in with your verified School ID Number'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {accountMode === 'new'
                ? 'Restore your verified student account immediately without verifying again.'
                : 'Enter your School ID Number to restore your verified profile, trips, and reports.'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={() => {
                setAccountMode('new');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                accountMode === 'new'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountMode('signin');
                setFeedback(null);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                accountMode === 'signin'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Already Verified
            </button>
          </div>
        </div>
      )}

      {!student && isEditing && accountMode === 'signin' && (
        <form
          onSubmit={handleRestoreExisting}
          className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm"
        >
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-6 text-white">
            <h1 className="text-xl font-bold tracking-tight">Restore Verified Account</h1>
            <p className="text-xs sm:text-sm text-teal-100 mt-1">
              No re-verification needed. Enter the School ID Number from your verified account.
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
                className="p-3.5 rounded-xl border bg-red-50 border-red-200 text-red-900 text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{feedback.message}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="lookup-student-number"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                School ID Number *
              </label>
              <input
                id="lookup-student-number"
                type="text"
                required
                value={lookupIdNumber}
                onChange={(e) => setLookupIdNumber(e.target.value)}
                placeholder="e.g., 2024-0341-BLN"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={lookingUp}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <UserCheck className="w-4 h-4" />
              {lookingUp ? 'Checking Account...' : 'Sign In Without Re-Verifying'}
            </button>
          </div>
        </form>
      )}

      {/* Registration / ID Upload Form */}
      {isEditing && (student || accountMode === 'new') && (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Left: Student & Bulan School Info */}
          <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold tracking-tight">
                    {isAlreadyVerified ? 'Edit Student Profile' : 'Student Eligibility Registration'}
                  </h1>
                  <p className="text-xs sm:text-sm text-teal-100 mt-1">
                    {isAlreadyVerified
                      ? 'Your School ID is already verified. Update your profile details without verifying again.'
                      : 'Restricted to high school (Grades 7–12) and college students (1st–5th Year) enrolled in recognized Bulan, Sorsogon schools.'}
                  </p>
                </div>
                {student && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      onCancelEdit?.();
                    }}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-teal-50 bg-teal-950/35 hover:bg-teal-950/55 rounded-xl whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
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
                <label htmlFor="student-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address (Optional)
                </label>
                <input
                  id="student-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@school.edu.ph"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="student-address" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bulan Barangay / Address
                </label>
                <input
                  id="student-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., Brgy. Beguin, Bulan, Sorsogon"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="student-contact" className="block text-xs font-semibold text-slate-700 mb-1">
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
              <label htmlFor="bulan-school" className="block text-xs font-semibold text-slate-700 mb-1">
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
              <label htmlFor="grade-year" className="block text-xs font-semibold text-slate-700 mb-1">
                {educationLevel === 'High School' ? 'High School Grade Level *' : 'College Year Level *'}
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
                <label htmlFor="shs-track" className="block text-xs font-semibold text-slate-700 mb-1">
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
            </div>
          </section>

          {/* Right: Front & Back School ID Upload (Skipped when already verified unless user chooses to replace) */}
          <section className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
            {isAlreadyVerified && (
              <div className="rounded-2xl p-4 bg-gradient-to-r from-[#0D9488] to-[#14B8A6] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-6 h-6 text-white shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">School ID Already Verified</p>
                    <p className="text-xs text-white/90">
                      No need to verify again. Your student rate remains active.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplaceIdImages((prev) => !prev)}
                  className="px-3 py-1.5 text-xs font-semibold bg-white/20 hover:bg-white/30 rounded-xl whitespace-nowrap shrink-0 transition-colors"
                >
                  {replaceIdImages ? 'Hide Upload' : 'Replace ID'}
                </button>
              </div>
            )}

            {(!isAlreadyVerified || replaceIdImages) ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {isAlreadyVerified ? 'Replace School ID Images (Optional)' : 'School ID Verification'}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Upload both front and back school ID images to verify your student status immediately.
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

                {/* Front ID Slot */}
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
                      Choose Gallery / File
                    </button>
                  </div>
                </div>

                {/* Back ID Slot */}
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
                      Choose Gallery / File
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">Verified Front ID</p>
                  <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                    {idFrontImage && idFrontImage !== '__idb__' ? (
                      <img
                        src={idFrontImage}
                        alt="Verified front of school ID"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-teal-700 font-medium">Verified ID on file</span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">Verified Back ID</p>
                  <div className="aspect-[16/10] w-full rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                    {idBackImage && idBackImage !== '__idb__' ? (
                      <img
                        src={idBackImage}
                        alt="Verified back of school ID"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-teal-700 font-medium">Verified ID on file</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Data Privacy Consent (Appendix C) */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-teal-50/50 border border-teal-200/80 cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-teal-700 rounded"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                I confirm I am currently enrolled in the selected Bulan school and consent to the
                collection of my school ID images strictly for student fare eligibility
                verification under the Philippine Data Privacy Act of 2012.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <UserCheck className="w-4 h-4" />
              {submitting
                ? isAlreadyVerified
                  ? 'Saving Profile...'
                  : 'Verifying School ID...'
                : isAlreadyVerified
                ? 'Save Profile Changes'
                : 'Verify School ID & Save Registration'}
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>ID documents are accessible only to authorized verification reviewers.</span>
            </div>
          </section>
        </form>
      )}
    </div>
  );
};
