import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileWarning,
  Lock,
  MessageSquare,
  PhoneCall,
  Send,
  ShieldAlert,
  Trash2,
  Truck,
} from 'lucide-react';
import { calculateFares, formatPhp } from '../lib/bulanData';
import {
  BULAN_OFFICIAL_HOTLINES,
  BULAN_ORDINANCE_ROUTES,
  computeOrdinanceDiscountedFare,
} from '../lib/bulanOrdinance';
import type { FareDisputeReport, FareRules, StudentProfile } from '../types';

interface ReportsPortalViewProps {
  student: StudentProfile | null;
  fareRules: FareRules;
  reports: FareDisputeReport[];
  prefill?: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  } | null;
  onClearPrefill?: () => void;
  onSubmitReport: (input: {
    plateNumber: string;
    routeDescription: string;
    distanceKm: number;
    amountCharged: number;
    expectedStudentFare: number;
    incidentDatetime: string;
    additionalDetails: string;
  }) => Promise<{ synced: boolean }>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onGoToAccount: () => void;
}

export const ReportsPortalView: React.FC<ReportsPortalViewProps> = ({
  student,
  fareRules,
  reports,
  prefill,
  onClearPrefill,
  onSubmitReport,
  onDeleteReport,
  onGoToAccount,
}) => {
  const [plateNumber, setPlateNumber] = useState('');
  const [routeDescription, setRouteDescription] = useState('');
  const [distanceInput, setDistanceInput] = useState('2.50');
  const [amountChargedInput, setAmountChargedInput] = useState('');
  const [incidentDatetime, setIncidentDatetime] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [ordinanceFareOverride, setOrdinanceFareOverride] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    if (!prefill) return;
    setRouteDescription(prefill.routeDescription || '');
    setDistanceInput(prefill.distanceKm ? prefill.distanceKm.toFixed(2) : '2.00');
    setOrdinanceFareOverride(
      prefill.expectedStudentFare > 0 ? prefill.expectedStudentFare : null
    );
    onClearPrefill?.();
  }, [prefill, onClearPrefill]);

  const isApproved = Boolean(student && student.verificationStatus !== 'rejected');

  const parsedDistance = useMemo(() => {
    const val = Number.parseFloat(distanceInput);
    return Number.isFinite(val) && val > 0 ? Math.min(val, 200) : 0;
  }, [distanceInput]);

  const parsedCharged = useMemo(() => {
    const val = Number.parseFloat(amountChargedInput);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amountChargedInput]);

  const computedExpected = useMemo(
    () =>
      ordinanceFareOverride !== null
        ? ordinanceFareOverride
        : calculateFares(parsedDistance, fareRules).studentFare,
    [ordinanceFareOverride, parsedDistance, fareRules]
  );

  const handleSelectOrdinanceRoute = (routeId: string) => {
    if (!routeId) return;
    const found = BULAN_ORDINANCE_ROUTES.find((r) => r.id === routeId);
    if (!found) return;
    const tier = fareRules.gasPriceTier || '60-69';
    const regFare = found.fares[tier];
    const stuFare = computeOrdinanceDiscountedFare(regFare, fareRules.studentDiscountPercent);
    setRouteDescription(`Poblacion ↔ ${found.route}`);
    setDistanceInput((found.distanceKm ?? 1.5).toFixed(2));
    setOrdinanceFareOverride(stuFare);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isApproved) {
      setFeedback({
        type: 'error',
        message: 'Please register or sign in with a valid student account before submitting reports.',
      });
      return;
    }
    if (!plateNumber.trim() || !routeDescription.trim() || parsedDistance <= 0 || parsedCharged <= 0) {
      setFeedback({
        type: 'error',
        message: 'Please fill in plate number, route, valid distance, and amount charged.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmitReport({
        plateNumber: plateNumber.trim().toUpperCase(),
        routeDescription: routeDescription.trim(),
        distanceKm: parsedDistance,
        amountCharged: parsedCharged,
        expectedStudentFare: computedExpected,
        incidentDatetime,
        additionalDetails: additionalDetails.trim(),
      });
      setPlateNumber('');
      setAmountChargedInput('');
      setAdditionalDetails('');
      setFeedback({
        type: 'success',
        message: res.synced
          ? 'Fare dispute report submitted online and routed to Admin and the Tricycle Driver.'
          : 'Report saved offline and queued to submit automatically when back online.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit fare dispute report.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reportId: string) => {
    setFeedback(null);
    setDeletingId(reportId);
    try {
      await onDeleteReport(reportId);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not delete report.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
          <div className="flex items-center gap-2.5">
            <FileWarning className="w-5 h-5 text-amber-300 shrink-0" />
            <h1 className="text-xl font-bold tracking-tight">Submit Fare Report</h1>
          </div>
          <p className="text-xs sm:text-sm text-teal-100 mt-1">
            Report tricycle fare overcharges using the driver&apos;s plate number and trip distance.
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
          {!isApproved ? (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 space-y-3 text-center">
              <div className="w-11 h-11 mx-auto rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900">
                  {!student
                    ? 'Student Account Required'
                    : 'Account Verification Rejected'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {!student
                    ? 'Register or sign in with a Bulan student account to submit fare dispute reports.'
                    : 'Your account verification was declined. Check your status in My Account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToAccount}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
              >
                Go to My Account
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {feedback && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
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
                <label htmlFor="report-plate" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tricycle Plate Number *
                </label>
                <input
                  id="report-plate"
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                  placeholder="e.g., BLN 4021"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="report-ord-route" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quick-Fill Official Route (Ord. No. 2022-21, Optional)
                </label>
                <select
                  id="report-ord-route"
                  defaultValue=""
                  onChange={(e) => handleSelectOrdinanceRoute(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs bg-teal-50/60 border border-teal-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="">Select a Bulan Barangay / Poblacion route...</option>
                  {BULAN_ORDINANCE_ROUTES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.route} ({item.distanceLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="report-route" className="block text-xs font-semibold text-slate-700 mb-1">
                  Route Taken *
                </label>
                <input
                  id="report-route"
                  type="text"
                  required
                  value={routeDescription}
                  onChange={(e) => setRouteDescription(e.target.value)}
                  placeholder="e.g., SorSU Bulan Campus to Bulan Public Market"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="report-dist" className="block text-xs font-semibold text-slate-700 mb-1">
                    Distance (km) *
                  </label>
                  <input
                    id="report-dist"
                    type="number"
                    min="0.1"
                    max="200"
                    step="0.05"
                    required
                    value={distanceInput}
                    onChange={(e) => {
                      setOrdinanceFareOverride(null);
                      setDistanceInput(e.target.value);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="report-charged" className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount Charged (₱) *
                  </label>
                  <input
                    id="report-charged"
                    type="number"
                    min="1"
                    max="10000"
                    step="0.5"
                    required
                    value={amountChargedInput}
                    onChange={(e) => setAmountChargedInput(e.target.value)}
                    placeholder="e.g., 30"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex items-center justify-between text-xs">
                <span className="font-medium text-teal-950">Expected Student Fare:</span>
                <span className="font-mono font-bold text-sm text-teal-800">
                  {formatPhp(computedExpected)}
                </span>
              </div>

              <div>
                <label htmlFor="report-dt" className="block text-xs font-semibold text-slate-700 mb-1">
                  Incident Date &amp; Time *
                </label>
                <input
                  id="report-dt"
                  type="datetime-local"
                  required
                  value={incidentDatetime}
                  onChange={(e) => setIncidentDatetime(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="report-details" className="block text-xs font-semibold text-slate-700 mb-1">
                  Additional Details (Optional)
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  maxLength={1000}
                  value={additionalDetails}
                  onChange={(e) => setAdditionalDetails(e.target.value)}
                  placeholder="Describe what happened (e.g., presented student ID, driver declined discount)..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Report...' : 'Submit Fare Dispute Report'}
              </button>
            </form>
          )}
        </div>
      </section>

      <div className="lg:col-span-7 space-y-6">
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">My Fare Reports</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Track report status, driver explanation, and official administrator responses.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">{reports.length} reports</span>
          </div>

          {reports.length === 0 ? (
            <div className="py-12 text-center space-y-2 border-t border-slate-100">
              <ShieldAlert className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No fare dispute reports submitted</p>
              <p className="text-xs text-slate-500">
                Submitted reports will appear here with driver and administrator responses.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {reports.map((rep) => {
                const overcharge = Math.max(0, rep.amountCharged - rep.expectedStudentFare);
                const canDelete = rep.status === 'Submitted';
                return (
                  <article key={rep.id} className="py-5 first:pt-4 last:pb-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                            {rep.plateNumber}
                          </span>
                          <span className="text-xs font-semibold text-teal-800">{rep.status}</span>
                          {rep.pendingSync && (
                            <span className="text-[11px] text-amber-700 font-medium">
                              Queued offline
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900 mt-1.5">
                          {rep.routeDescription}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {rep.distanceKm.toFixed(2)} km · Charged {formatPhp(rep.amountCharged)} vs.
                          Expected {formatPhp(rep.expectedStudentFare)}{' '}
                          {overcharge > 0 && (
                            <span className="text-red-700 font-semibold">
                              (+{formatPhp(overcharge)})
                            </span>
                          )}
                        </p>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingId === rep.id}
                          onClick={() => void handleDelete(rep.id)}
                          className="min-h-[34px] px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200 rounded-lg inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>

                    {rep.additionalDetails && (
                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                        {rep.additionalDetails}
                      </p>
                    )}

                    {rep.driverReply && (
                      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-blue-950">
                          <Truck className="w-3.5 h-3.5 text-blue-700" />
                          <span>Driver Reply ({rep.plateNumber})</span>
                        </div>
                        <p className="text-xs text-blue-900 leading-relaxed">{rep.driverReply}</p>
                      </div>
                    )}

                    {rep.adminResponse && (
                      <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                          <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                          <span>Administrator Response</span>
                        </div>
                        <p className="text-xs text-teal-900 leading-relaxed">{rep.adminResponse}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Official Bulan Reporting Hotlines (Ordinance No. 2022-21)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            For formal complaints, note the tricycle MTOP or plate number, driver details, and the
            date, place, and time of the ride.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {BULAN_OFFICIAL_HOTLINES.map((hotline) => (
              <a
                key={hotline.number}
                href={`tel:${hotline.number}`}
                className="p-3 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-200 transition-colors space-y-0.5"
              >
                <p className="text-[11px] font-medium text-slate-600 line-clamp-1">
                  {hotline.office}
                </p>
                <p className="text-xs font-mono font-bold text-teal-800">{hotline.display}</p>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
