import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  FileWarning,
  Fuel,
  Info,
  MessagesSquare,
  Navigation,
  PhoneCall,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { calculateFares, formatPhp } from '../lib/bulanData';
import {
  BULAN_OFFICIAL_HOTLINES,
  BULAN_ORDINANCE_ROUTES,
  computeOrdinanceDiscountedFare,
  GAS_PRICE_TIERS,
  ORDINANCE_RULES_SUMMARY,
  type GasPriceTier,
} from '../lib/bulanOrdinance';
import type { FareRules } from '../types';

interface FareMatrixViewProps {
  fareRules: FareRules;
  onReportWithEstimate: (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => void;
  onFileOverchargeReport?: (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => void;
}

export const FareMatrixView: React.FC<FareMatrixViewProps> = ({
  fareRules,
  onReportWithEstimate,
  onFileOverchargeReport,
}) => {
  const [distanceInput, setDistanceInput] = useState<string>('1.5');
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedTier, setSelectedTier] = useState<GasPriceTier>(
    fareRules.gasPriceTier || '60-69'
  );
  const [routeSearch, setRouteSearch] = useState('');

  useEffect(() => {
    if (fareRules.gasPriceTier) {
      setSelectedTier(fareRules.gasPriceTier);
    }
  }, [fareRules.gasPriceTier]);

  const parsedDistance = useMemo(() => {
    const num = Number.parseFloat(distanceInput);
    return Number.isFinite(num) && num >= 0 ? Math.min(num, 30) : 0;
  }, [distanceInput]);

  const computed = useMemo(
    () => calculateFares(parsedDistance, fareRules),
    [parsedDistance, fareRules]
  );

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return BULAN_ORDINANCE_ROUTES;
    return BULAN_ORDINANCE_ROUTES.filter(
      (item) =>
        item.route.toLowerCase().includes(q) || item.distanceLabel.toLowerCase().includes(q)
    );
  }, [routeSearch]);

  const activeTierMeta = useMemo(
    () => GAS_PRICE_TIERS.find((t) => t.id === selectedTier) || GAS_PRICE_TIERS[1],
    [selectedTier]
  );

  const distanceQuickTable = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0];

  return (
    <div className="space-y-8">
      {/* Hero Visual Card */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[210px] bg-[#0F766E]">
          {!imgFailed ? (
            <img
              src="/assets/aistudio/image_8dcd7043.png"
              alt="Yellow passenger tricycle in Bulan, Sorsogon"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] text-white text-center">
              <Navigation className="w-10 h-10 text-teal-200 mb-2" />
              <p className="font-display font-bold text-lg">Bulan, Sorsogon</p>
              <p className="text-xs text-teal-100 mt-1">Student Tricycle Fare Guide</p>
            </div>
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B3B38]/85 via-[#0F766E]/25 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="text-xs font-medium text-teal-200">
              {fareRules.versionName} · Effective {fareRules.effectiveDate}
            </p>
            <p className="text-base font-bold leading-snug mt-0.5">
              Transparent Student Tricycle Fares in Bulan, Sorsogon
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
              Bulan Tricycle Fare Matrix &amp; Offline Calculator
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Check the estimated distance-based fare and the official{' '}
              <span className="font-semibold text-slate-800">
                Municipal Ordinance No. 2022-21
              </span>{' '}
              route tariff across Bulan barangays even without an internet connection.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Base Distance</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {fareRules.baseDistanceKm.toFixed(1)} km
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Base Regular</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatPhp(fareRules.baseRegularFare)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Per Extra km</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                +{formatPhp(fareRules.perKmRegularFare)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Student Discount</p>
              <p className="text-base font-bold font-mono tabular-nums text-teal-700 mt-0.5">
                {fareRules.studentDiscountPercent}% off
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Offline Calculator + Reference Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-5 pb-8 px-5 sm:px-6 text-white">
            <div className="flex items-center gap-2.5">
              <Calculator className="w-5 h-5 text-teal-100" />
              <h2 className="text-lg font-bold">Quick Distance Estimator</h2>
            </div>
            <svg
              viewBox="0 0 400 24"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 w-full h-4 text-white fill-current"
              aria-hidden="true"
            >
              <path d="M0,24 Q200,0 400,24 L400,24 L0,24 Z" />
            </svg>
          </div>

          <div className="p-5 sm:p-6 pt-3 space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="manual-distance" className="text-sm font-medium text-slate-700">
                  Trip Distance (km)
                </label>
                <input
                  id="manual-distance"
                  type="number"
                  min="0"
                  max="30"
                  step="0.1"
                  value={distanceInput}
                  onChange={(e) => setDistanceInput(e.target.value)}
                  className="w-24 min-h-[40px] px-3 py-1.5 text-right font-mono tabular-nums text-sm font-semibold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <input
                type="range"
                aria-label="Distance slider in kilometers"
                min="0.5"
                max="10"
                step="0.1"
                value={Math.min(10, Math.max(0.5, parsedDistance))}
                onChange={(e) => setDistanceInput(e.target.value)}
                className="w-full accent-teal-700 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-600">Regular Fare</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatPhp(computed.regularFare)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#14B8A6] text-white shadow-sm">
                <p className="text-xs text-teal-50 font-medium">Student Fare</p>
                <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                  {formatPhp(computed.studentFare)}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Minimum student fare is {formatPhp(fareRules.minimumStudentFare)}. GPS-based
              calculations are estimates alongside the official route tariff below.
            </p>

            <button
              type="button"
              onClick={() =>
                onReportWithEstimate({
                  routeDescription: '',
                  distanceKm: parsedDistance || 1.0,
                  expectedStudentFare: computed.studentFare,
                })
              }
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <MessagesSquare className="w-4 h-4" />
              Share {parsedDistance.toFixed(1)} km Fare Check on Freedom Wall
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Distance Reference Table</h2>
            <span className="text-xs text-slate-500">All amounts in PHP (₱)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Distance</th>
                  <th className="py-2.5 px-4 font-semibold">Regular Fare</th>
                  <th className="py-2.5 px-4 font-semibold">Student Fare</th>
                  <th className="py-2.5 pl-4 font-semibold text-right">Discount Saved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {distanceQuickTable.map((km) => {
                  const row = calculateFares(km, fareRules);
                  return (
                    <tr key={km} className="hover:bg-teal-50/40">
                      <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-slate-900">
                        {km.toFixed(1)} km
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                        {formatPhp(row.regularFare)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-bold text-teal-700">
                        {formatPhp(row.studentFare)}
                      </td>
                      <td className="py-3 pl-4 font-mono tabular-nums text-right text-emerald-700">
                        {formatPhp(row.savings)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Community Freedom Wall & Privacy Notice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <MessagesSquare className="w-4 h-4 text-teal-700" />
                <span>Public Student Freedom Wall</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Everyone can read the Freedom Wall to see commute tips and fare checks across Bulan.
                Signed-in users can post thoughts and reply publicly or anonymously.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Data Privacy Notice</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                School IDs and trip records are protected under the Philippine Data Privacy Act of
                2012 (RA 10173) and are never publicly exposed.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              BiyaheKo is developed by Sorsogon State University – CICT Bulan Campus (BSIT 3-4) to
              promote fair, transparent communication between Bulan students and tricycle drivers.
            </span>
          </div>
        </section>
      </div>

      {/* Official Municipal Ordinance No. 2022-21 Route Tariff */}
      <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-700 shrink-0" />
                <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                  Official Fare Tariff — Municipal Ordinance No. 2022-21
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Sangguniang Bayan of Bulan, Sorsogon · Poblacion ↔ Barangay Routes (&ldquo;Hale sa
                bongto pa-baryo o hale sa baryo pa-bongto&rdquo;).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Search Bulan barangay or route"
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                  placeholder="Search barangay or route..."
                  className="w-full sm:w-56 min-h-[40px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>

              <div className="flex items-center gap-2">
                <Fuel className="w-4 h-4 text-teal-700 shrink-0" />
                <select
                  aria-label="Unleaded gasoline price range"
                  value={selectedTier}
                  onChange={(e) => setSelectedTier(e.target.value as GasPriceTier)}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-teal-50 text-teal-950 border border-teal-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {GAS_PRICE_TIERS.map((tier) => (
                    <option key={tier.id} value={tier.id}>
                      {tier.label}
                      {tier.id === (fareRules.gasPriceTier || '60-69') ? ' (Active)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80">
            <span>
              Showing fares for{' '}
              <strong className="text-slate-900">{activeTierMeta.label}</strong> ({filteredRoutes.length}{' '}
              of {BULAN_ORDINANCE_ROUTES.length} routes)
            </span>
            <span className="font-medium text-teal-800">
              {fareRules.studentDiscountPercent}% statutory discount applied for Students, Seniors &amp; PWDs
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[440px] overflow-y-auto">
          <table className="w-full text-xs sm:text-sm text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 z-10">
              <tr>
                <th className="py-3 pl-5 pr-3 font-semibold">Tricycle Route</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Dist. from Poblacion</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Regular Fare</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap text-teal-800">
                  Student / Senior / PWD
                </th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Special Trip (4×)</th>
                <th className="py-3 pl-3 pr-5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRoutes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No matching routes found for &ldquo;{routeSearch}&rdquo;.
                  </td>
                </tr>
              ) : (
                filteredRoutes.map((item) => {
                  const regular = item.fares[selectedTier];
                  const student = computeOrdinanceDiscountedFare(
                    regular,
                    fareRules.studentDiscountPercent
                  );
                  const specialTrip = regular * 4;
                  const distKm = item.distanceKm ?? 1.5;

                  return (
                    <tr key={item.id} className="hover:bg-teal-50/40">
                      <td className="py-3 pl-5 pr-3 font-semibold text-slate-900">{item.route}</td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {item.distanceLabel}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatPhp(regular)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums font-bold text-teal-700 whitespace-nowrap">
                        {formatPhp(student)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatPhp(specialTrip)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onReportWithEstimate({
                                routeDescription: `Poblacion ↔ ${item.route} (${activeTierMeta.shortLabel})`,
                                distanceKm: distKm,
                                expectedStudentFare: student,
                              })
                            }
                            className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
                          >
                            Share
                          </button>
                          {onFileOverchargeReport && (
                            <button
                              type="button"
                              onClick={() =>
                                onFileOverchargeReport({
                                  routeDescription: `Poblacion ↔ ${item.route}`,
                                  distanceKm: distKm,
                                  expectedStudentFare: student,
                                })
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors inline-flex items-center gap-1"
                            >
                              <FileWarning className="w-3 h-3" />
                              Report
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Ordinance Statutory Rules & Hotlines */}
        <div className="p-5 sm:p-6 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Key Rules Under Bulan Municipal Ordinance No. 2022-21
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
              {ORDINANCE_RULES_SUMMARY.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900">Official Bulan Complaint Hotlines</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Note the MTOP or plate number, photo if safe, driver details, and date, place, and
              time before filing a report.
            </p>
            <div className="divide-y divide-slate-100">
              {BULAN_OFFICIAL_HOTLINES.map((hotline) => (
                <div
                  key={hotline.number}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-slate-700">{hotline.office}</span>
                  <a
                    href={`tel:${hotline.number}`}
                    className="font-mono font-bold text-teal-800 hover:underline shrink-0"
                  >
                    {hotline.display}
                  </a>
                </div>
              ))}
            </div>
            <p className="text-[11px] font-semibold italic text-slate-500 pt-1">
              &ldquo;Sa May Prangkisa Nakaseguro Ka, Sa Kolorum Bahala Ka&rdquo;
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
