import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  MapPin,
  MessagesSquare,
  Play,
  Route,
  Square,
} from 'lucide-react';
import {
  calculateFares,
  calculateRouteDistanceKm,
  formatPhp,
  SIMULATED_BULAN_ROUTES,
} from '../lib/bulanData';
import type { FareRules, GpsPoint, StudentProfile, TripRecord } from '../types';

interface RideTrackerViewProps {
  student: StudentProfile | null;
  fareRules: FareRules;
  trips: TripRecord[];
  onSaveTrip: (trip: TripRecord) => Promise<void>;
  onReportTrip: (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => void;
  onGoToRegistration: () => void;
}

type TrackerMode = 'gps' | 'demo';

export const RideTrackerView: React.FC<RideTrackerViewProps> = ({
  student,
  fareRules,
  trips,
  onSaveTrip,
  onReportTrip,
  onGoToRegistration,
}) => {
  const [mode, setMode] = useState<TrackerMode>('gps');
  const [selectedDemoId, setSelectedDemoId] = useState<string>(SIMULATED_BULAN_ROUTES[0].id);
  const [isTracking, setIsTracking] = useState(false);
  const [points, setPoints] = useState<GpsPoint[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [originLabel, setOriginLabel] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [latestAccuracy, setLatestAccuracy] = useState<number | null>(null);
  const [completedTrip, setCompletedTrip] = useState<TripRecord | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  const liveDistanceKm = useMemo(() => calculateRouteDistanceKm(points), [points]);
  const liveFares = useMemo(
    () => calculateFares(liveDistanceKm, fareRules),
    [liveDistanceKm, fareRules]
  );

  const selectedDemoRoute = useMemo(
    () => SIMULATED_BULAN_ROUTES.find((r) => r.id === selectedDemoId) || SIMULATED_BULAN_ROUTES[0],
    [selectedDemoId]
  );

  const stopAllTimers = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopAllTimers();
  }, []);

  const finishTrip = async (finalPoints: GpsPoint[], finalSec: number, isSim: boolean) => {
    stopAllTimers();
    setIsTracking(false);

    const dist = calculateRouteDistanceKm(finalPoints);
    const fares = calculateFares(dist, fareRules);
    const trip: TripRecord = {
      id: `trip-${crypto.randomUUID()}`,
      studentId: student?.id || 'guest-student',
      originLabel:
        originLabel.trim() || (isSim ? selectedDemoRoute.origin : 'Bulan Trip Origin'),
      destinationLabel:
        destinationLabel.trim() || (isSim ? selectedDemoRoute.destination : 'Bulan Destination'),
      distanceKm: dist,
      durationSec: finalSec,
      regularFare: fares.regularFare,
      studentFare: fares.studentFare,
      fareMatrixVersion: fareRules.versionName,
      fareMatrixEffectiveDate: fareRules.effectiveDate,
      routeCoordinates: finalPoints,
      isSimulated: isSim,
      createdAt: new Date().toISOString(),
    };

    setCompletedTrip(trip);
    try {
      await onSaveTrip(trip);
    } catch {
      // Trip remains displayed in local summary even if storage save fails
    }
  };

  const handleStartGpsRide = () => {
    setGpsError(null);
    setCompletedTrip(null);

    if (!('geolocation' in navigator)) {
      setGpsError(
        'Location services are not supported by this browser. You may switch to Simulated Bulan Route for demonstration.'
      );
      return;
    }

    setPoints([]);
    setElapsedSec(0);
    setLatestAccuracy(null);
    setIsTracking(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const nextPoint: GpsPoint = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
          timestamp: position.timestamp || Date.now(),
        };
        setLatestAccuracy(nextPoint.accuracy ?? null);
        setPoints((prev) => [...prev, nextPoint]);
      },
      (err) => {
        stopAllTimers();
        setIsTracking(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. GPS tracking cannot begin until you allow location access in your browser settings, or use a Simulated Bulan Route for demonstration.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            'GPS signal is currently unavailable. Move to an open area or use a Simulated Bulan Route.'
          );
        } else {
          setGpsError(
            'Location request timed out. Check your device GPS settings and try again.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 12000,
      }
    );
  };

  const handleStartDemoRide = () => {
    setGpsError(null);
    setCompletedTrip(null);
    const route = selectedDemoRoute;
    setOriginLabel(route.origin);
    setDestinationLabel(route.destination);

    const firstPoint: GpsPoint = {
      lat: route.waypoints[0].lat,
      lng: route.waypoints[0].lng,
      accuracy: 6,
      timestamp: Date.now(),
    };
    setPoints([firstPoint]);
    setLatestAccuracy(6);
    setElapsedSec(0);
    setIsTracking(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    let idx = 1;
    demoTimerRef.current = window.setInterval(() => {
      if (idx < route.waypoints.length) {
        const wp = route.waypoints[idx];
        setPoints((prev) => [
          ...prev,
          { lat: wp.lat, lng: wp.lng, accuracy: 7, timestamp: Date.now() },
        ]);
        idx += 1;
      } else {
        // Complete demo automatically upon reaching final waypoint
        const allPts: GpsPoint[] = route.waypoints.map((w, i) => ({
          lat: w.lat,
          lng: w.lng,
          accuracy: 7,
          timestamp: Date.now() + i * 1000,
        }));
        void finishTrip(allPts, Math.max(idx * 2, 16), true);
      }
    }, 850);
  };

  const handleStopRide = () => {
    void finishTrip(points, elapsedSec, mode === 'demo');
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  // Compute SVG polyline points normalized to viewport box
  const svgPolyline = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) return '160,90';
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = Math.max(maxLat - minLat, 0.0005);
    const lngSpan = Math.max(maxLng - minLng, 0.0005);

    return points
      .map((p) => {
        const x = 28 + ((p.lng - minLng) / lngSpan) * 264;
        const y = 152 - ((p.lat - minLat) / latSpan) * 124;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [points]);

  const activeSummaryTrip = completedTrip;

  return (
    <div className="space-y-8">
      {/* Main 2-column desktop split: Ride Meter (left) + Fare Comparison & Recent Trips (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Ride Tracker */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          {/* Curved Teal Header */}
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-balance">
                  Tricycle Ride Tracker
                </h1>
                <p className="text-xs sm:text-sm text-teal-100 mt-1">
                  Measure travel distance via GPS and compare regular vs. student fares in Bulan.
                </p>
              </div>

              {/* Interactive Mode Switch */}
              <div
                className="inline-flex items-center p-1 bg-teal-950/35 rounded-xl border border-teal-300/25 backdrop-blur-sm"
                role="tablist"
                aria-label="Tracking Mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'gps'}
                  disabled={isTracking}
                  onClick={() => {
                    setMode('gps');
                    setGpsError(null);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'gps'
                      ? 'bg-white text-teal-900 shadow-sm'
                      : 'text-teal-100 hover:text-white'
                  } disabled:opacity-60`}
                >
                  Live GPS
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'demo'}
                  disabled={isTracking}
                  onClick={() => {
                    setMode('demo');
                    setGpsError(null);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'demo'
                      ? 'bg-white text-teal-900 shadow-sm'
                      : 'text-teal-100 hover:text-white'
                  } disabled:opacity-60`}
                >
                  Simulated Route
                </button>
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

          <div className="p-5 sm:p-6 pt-3 space-y-5">
            {!student && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950">
              <span>
                Register your Bulan school ID to attach verification status to your trips and
                Freedom Wall posts.
              </span>
              <button
                type="button"
                onClick={onGoToRegistration}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Register Student ID
              </button>
            </div>
          )}

          {mode === 'demo' && (
            <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="demo-route-select"
                  className="text-xs font-semibold text-teal-950"
                >
                  Demonstration Route in Bulan, Sorsogon
                </label>
                <span className="text-xs text-teal-700 font-medium">Simulated GPS Demo</span>
              </div>
              <select
                id="demo-route-select"
                disabled={isTracking}
                value={selectedDemoId}
                onChange={(e) => setSelectedDemoId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-teal-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {SIMULATED_BULAN_ROUTES.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.label} (~{route.expectedDistanceKm.toFixed(2)} km)
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'gps' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="origin-input" className="block text-xs font-medium text-slate-600 mb-1">
                  Origin (Optional)
                </label>
                <input
                  id="origin-input"
                  type="text"
                  disabled={isTracking}
                  value={originLabel}
                  onChange={(e) => setOriginLabel(e.target.value)}
                  placeholder="e.g., SorSU Bulan Campus"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="dest-input" className="block text-xs font-medium text-slate-600 mb-1">
                  Destination (Optional)
                </label>
                <input
                  id="dest-input"
                  type="text"
                  disabled={isTracking}
                  value={destinationLabel}
                  onChange={(e) => setDestinationLabel(e.target.value)}
                  placeholder="e.g., Bulan Public Market"
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>
            </div>
          )}

          {/* GPS Error Alert */}
          {gpsError && (
            <div
              role="alert"
              className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-semibold">GPS Tracking Unavailable</p>
                <p className="text-red-800">{gpsError}</p>
                {mode === 'gps' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('demo');
                      setGpsError(null);
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-white border border-red-200 text-red-900 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Switch to Simulated Bulan Route
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live Route Trace SVG & Telemetry */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-teal-700" />
                <span className="font-medium text-slate-800">
                  {isTracking
                    ? mode === 'demo'
                      ? 'Recording Simulated Route'
                      : 'Recording Live GPS Coordinates'
                    : points.length > 0
                    ? 'Last Recorded Path'
                    : 'Ready for Trip'}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span>{points.length} pts</span>
                {latestAccuracy !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        latestAccuracy > 50 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                      }
                    >
                      Accuracy ±{latestAccuracy}m{latestAccuracy > 50 ? ' (Weak signal)' : ''}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="relative h-44 w-full bg-[#F5FAFA]">
              <svg
                viewBox="0 0 320 180"
                className="w-full h-full"
                aria-label="Route coordinate trace"
              >
                <defs>
                  <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="#DCEBEB"
                      strokeWidth="0.75"
                    />
                  </pattern>
                </defs>
                <rect width="320" height="180" fill="url(#grid)" />

                {points.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={svgPolyline}
                  />
                )}

                {points.length >= 1 && (
                  <>
                    {(() => {
                      const coords = svgPolyline.split(' ');
                      const first = coords[0]?.split(',') || ['160', '90'];
                      const last = coords[coords.length - 1]?.split(',') || first;
                      return (
                        <>
                          <circle
                            cx={first[0]}
                            cy={first[1]}
                            r="6"
                            fill="#059669"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <circle
                            cx={last[0]}
                            cy={last[1]}
                            r="7"
                            fill="#D97706"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        </>
                      );
                    })()}
                  </>
                )}

                {points.length === 0 && (
                  <text
                    x="160"
                    y="94"
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="12"
                    fontFamily="sans-serif"
                  >
                    Tap Start Ride to begin tracking distance
                  </text>
                )}
              </svg>
            </div>

            {/* Live Numeric Readout */}
            <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white border-t border-slate-200">
              <div className="p-3.5 sm:p-4">
                <p className="text-xs text-slate-500">Distance</p>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {liveDistanceKm.toFixed(2)} <span className="text-xs font-normal">km</span>
                </p>
              </div>
              <div className="p-3.5 sm:p-4">
                <p className="text-xs text-slate-500">Est. Student</p>
                <p className="text-xl sm:text-2xl font-bold text-teal-700 font-mono tabular-nums mt-0.5">
                  {formatPhp(liveFares.studentFare)}
                </p>
              </div>
              <div className="p-3.5 sm:p-4">
                <p className="text-xs text-slate-500">Elapsed</p>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatTimer(elapsedSec)}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Start / End Ride Control */}
          <div className="flex flex-col sm:flex-row gap-3">
            {!isTracking ? (
              <button
                type="button"
                onClick={mode === 'gps' ? handleStartGpsRide : handleStartDemoRide}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                {mode === 'gps' ? 'Start GPS Ride' : 'Start Simulated Ride'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRide}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current" />
                End Ride & Calculate Fare
              </button>
            )}
          </div>
          </div>
        </section>

        {/* Right Column: Fare Calculation Breakdown & Recent Trips */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Fare Comparison Summary Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {activeSummaryTrip ? 'Completed Trip Fare' : 'Live Fare Comparison'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {fareRules.versionName} · Effective {fareRules.effectiveDate}
                </p>
              </div>
              {activeSummaryTrip?.isSimulated && (
                <span className="text-xs font-medium text-teal-700">Simulated Demo</span>
              )}
            </div>

            {(() => {
              const dist = activeSummaryTrip ? activeSummaryTrip.distanceKm : liveDistanceKm;
              const reg = activeSummaryTrip ? activeSummaryTrip.regularFare : liveFares.regularFare;
              const stu = activeSummaryTrip ? activeSummaryTrip.studentFare : liveFares.studentFare;
              const savings = Math.max(0, reg - stu);
              const routeText = activeSummaryTrip
                ? `${activeSummaryTrip.originLabel} to ${activeSummaryTrip.destinationLabel}`
                : originLabel && destinationLabel
                ? `${originLabel} to ${destinationLabel}`
                : 'Bulan Tricycle Trip';

              return (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-xs text-slate-600">Regular Fare</p>
                      <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                        {formatPhp(reg)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Standard rate</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0D9488] to-[#14B8A6] text-white shadow-sm">
                      <p className="text-xs text-teal-50 font-medium">Student Fare</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                        {formatPhp(stu)}
                      </p>
                      <p className="text-xs text-teal-50/90 mt-1">
                        {fareRules.studentDiscountPercent}% discount applied
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2 text-sm">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Measured Distance</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {dist.toFixed(2)} km
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Student Savings</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700">
                        {formatPhp(savings)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onReportTrip({
                        routeDescription: routeText,
                        distanceKm: dist > 0 ? dist : 1.0,
                        expectedStudentFare: stu,
                      })
                    }
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessagesSquare className="w-4 h-4 text-teal-700" />
                    Share Fare Check on Freedom Wall
                  </button>
                </>
              );
            })()}
          </div>

          {/* Saved Trips History */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Recent Recorded Trips</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {trips.length} saved
              </span>
            </div>

            {trips.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Route className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-600">No trips recorded yet on this device.</p>
                <p className="text-xs text-slate-500">
                  Start a live GPS or simulated ride to record distance and fare history.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {trips.slice(0, 6).map((trip) => (
                  <li key={trip.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">
                            {trip.originLabel} → {trip.destinationLabel}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                          <span className="font-mono tabular-nums">
                            {trip.distanceKm.toFixed(2)} km
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{new Date(trip.createdAt).toLocaleDateString()}</span>
                          {trip.isSimulated && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Simulated Demo</span>
                            </>
                          )}
                          {trip.pendingSync && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 font-medium">Saved offline</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-teal-700 font-mono tabular-nums">
                          {formatPhp(trip.studentFare)}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums line-through">
                          {formatPhp(trip.regularFare)}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
