import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  FileWarning,
  Keyboard,
  Lock,
  MapPin,
  MessagesSquare,
  Play,
  Route,
  Square,
  Trash2,
} from 'lucide-react';
import {
  calculateFares,
  calculateRouteDistanceKm,
  formatPhp,
  SIMULATED_BULAN_ROUTES,
} from '../lib/bulanData';
import {
  BULAN_ORDINANCE_ROUTES,
  computeOrdinanceDiscountedFare,
} from '../lib/bulanOrdinance';
import type { FareRules, GpsPoint, StudentProfile, TripRecord } from '../types';

interface RideTrackerViewProps {
  student: StudentProfile | null;
  fareRules: FareRules;
  trips: TripRecord[];
  onSaveTrip: (trip: TripRecord) => Promise<void>;
  onDeleteTrip: (tripId: string) => Promise<void>;
  onFileReport: (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => void;
  onShareWall: (prefill: {
    routeDescription: string;
    distanceKm: number;
    expectedStudentFare: number;
  }) => void;
  onGoToRegistration: () => void;
}

type TrackerMode = 'gps' | 'manual' | 'demo';

const BULAN_CENTER = { lat: 12.6697, lng: 123.875 };
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

interface PolylineHandle {
  setPath: (path: Array<{ lat: number; lng: number }>) => void;
  setMap: (map: unknown | null) => void;
}

const RoutePolylineOverlay: React.FC<{ points: GpsPoint[] }> = ({ points }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const polylineRef = useRef<PolylineHandle | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;

    if (!polylineRef.current) {
      const PolylineCtor = mapsLib.Polyline as unknown as new (
        opts: Record<string, unknown>
      ) => PolylineHandle;
      polylineRef.current = new PolylineCtor({
        strokeColor: '#0F766E',
        strokeOpacity: 0.92,
        strokeWeight: 4,
        map,
      });
    }

    polylineRef.current.setPath(points.map((p) => ({ lat: p.lat, lng: p.lng })));

    if (points.length > 0) {
      const latest = points[points.length - 1];
      map.panTo({ lat: latest.lat, lng: latest.lng });
    }
  }, [map, mapsLib, points]);

  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, []);

  return null;
};

export const RideTrackerView: React.FC<RideTrackerViewProps> = ({
  student,
  fareRules,
  trips,
  onSaveTrip,
  onDeleteTrip,
  onFileReport,
  onShareWall,
  onGoToRegistration,
}) => {
  const [mode, setMode] = useState<TrackerMode>('gps');
  const [selectedDemoId, setSelectedDemoId] = useState<string>(SIMULATED_BULAN_ROUTES[0].id);
  const [isTracking, setIsTracking] = useState(false);
  const [points, setPoints] = useState<GpsPoint[]>([]);
  const [currentLoc, setCurrentLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [originLabel, setOriginLabel] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [manualDistanceInput, setManualDistanceInput] = useState('2.50');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [latestAccuracy, setLatestAccuracy] = useState<number | null>(null);
  const [completedTrip, setCompletedTrip] = useState<TripRecord | null>(null);
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  const isApprovedStudent = Boolean(student && student.verificationStatus !== 'rejected');

  const parsedManualKm = useMemo(() => {
    const val = Number.parseFloat(manualDistanceInput);
    return Number.isFinite(val) && val > 0 ? Math.min(val, 200) : 0;
  }, [manualDistanceInput]);

  const liveDistanceKm = useMemo(
    () => (mode === 'manual' ? parsedManualKm : calculateRouteDistanceKm(points)),
    [mode, parsedManualKm, points]
  );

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

  const handleLocateMe = () => {
    setGpsError(null);
    if (!('geolocation' in navigator)) {
      setGpsError(
        'Location access is unavailable in this browser. Switch to Manual Distance to enter kilometers directly.'
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCurrentLoc(coords);
        setLatestAccuracy(Math.round(pos.coords.accuracy));
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. You can allow GPS in browser settings or switch to Manual Distance to type your route distance.'
          );
        } else {
          setGpsError(
            'Could not detect GPS location right now. You may type your trip distance manually.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const finishTrip = async (
    finalPoints: GpsPoint[],
    finalSec: number,
    isSim: boolean,
    explicitDistKm?: number
  ) => {
    stopAllTimers();
    setIsTracking(false);

    if (!isApprovedStudent || !student) {
      setGpsError('Please register or sign in with a valid student account before saving trips.');
      return;
    }

    const dist =
      typeof explicitDistKm === 'number'
        ? Math.round(explicitDistKm * 100) / 100
        : calculateRouteDistanceKm(finalPoints);
    const fares = calculateFares(dist, fareRules);
    const trip: TripRecord = {
      id: `trip-${crypto.randomUUID()}`,
      studentId: student.id,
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
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : 'Unable to save trip right now.');
    }
  };

  const handleStartGpsRide = () => {
    if (!isApprovedStudent) {
      setGpsError('Please register or sign in with a valid student account to track rides.');
      return;
    }
    setGpsError(null);
    setCompletedTrip(null);

    if (!('geolocation' in navigator)) {
      setGpsError(
        'Location services are not supported by this browser. Switch to Manual Distance or Simulated Route.'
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
        setCurrentLoc({ lat: nextPoint.lat, lng: nextPoint.lng });
        setLatestAccuracy(nextPoint.accuracy ?? null);
        setPoints((prev) => [...prev, nextPoint]);
      },
      (err) => {
        stopAllTimers();
        setIsTracking(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission was denied. Switch to Manual Distance to type your route distance directly.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            'GPS signal is currently unavailable. Move to an open area or use Manual Distance.'
          );
        } else {
          setGpsError(
            'Location request timed out. Check device GPS settings or use Manual Distance.'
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

  const handleSaveManualTrip = async () => {
    if (!isApprovedStudent) {
      setGpsError('Only approved student accounts can record tricycle trips.');
      return;
    }
    if (parsedManualKm <= 0) {
      setGpsError('Please enter a valid trip distance greater than 0 km.');
      return;
    }
    setGpsError(null);
    await finishTrip([], 0, false, parsedManualKm);
  };

  const handleStartDemoRide = () => {
    if (!isApprovedStudent) {
      setGpsError('Only approved student accounts can track and save tricycle trips.');
      return;
    }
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
    setCurrentLoc({ lat: firstPoint.lat, lng: firstPoint.lng });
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
        setCurrentLoc({ lat: wp.lat, lng: wp.lng });
        setPoints((prev) => [
          ...prev,
          { lat: wp.lat, lng: wp.lng, accuracy: 7, timestamp: Date.now() },
        ]);
        idx += 1;
      } else {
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

  const handleDeleteTripClick = async (tripId: string) => {
    setDeletingTripId(tripId);
    try {
      await onDeleteTrip(tripId);
    } finally {
      setDeletingTripId(null);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const mapCenter = useMemo(() => {
    if (points.length > 0) {
      const latest = points[points.length - 1];
      return { lat: latest.lat, lng: latest.lng };
    }
    return currentLoc || BULAN_CENTER;
  }, [points, currentLoc]);

  const startCoord = useMemo(() => {
    if (points.length === 0) return null;
    return { lat: points[0].lat, lng: points[0].lng };
  }, [points]);

  const activeCoord = useMemo(() => {
    if (points.length > 0) {
      const last = points[points.length - 1];
      return { lat: last.lat, lng: last.lng };
    }
    return currentLoc;
  }, [points, currentLoc]);

  const activeSummaryTrip = completedTrip;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="relative bg-gradient-to-b from-[#0E7490] via-[#0F766E] to-[#115E59] pt-6 pb-9 px-5 sm:px-6 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-balance">
                  Tricycle Ride Tracker
                </h1>
                <p className="text-xs sm:text-sm text-teal-100 mt-1">
                  Track your route on Google Maps or enter distance manually to compute student fares.
                </p>
              </div>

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
                  className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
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
                  aria-selected={mode === 'manual'}
                  disabled={isTracking}
                  onClick={() => {
                    setMode('manual');
                    setGpsError(null);
                  }}
                  className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'manual'
                      ? 'bg-white text-teal-900 shadow-sm'
                      : 'text-teal-100 hover:text-white'
                  } disabled:opacity-60`}
                >
                  Manual Distance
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
                  className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'demo'
                      ? 'bg-white text-teal-900 shadow-sm'
                      : 'text-teal-100 hover:text-white'
                  } disabled:opacity-60`}
                >
                  Demo Route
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
            {!isApprovedStudent && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    {!student
                      ? 'Register or sign in with a Bulan student account to track and save tricycle rides.'
                      : 'Your student verification was declined. Ride tracking and report submission are disabled.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onGoToRegistration}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {student ? 'View Account Status' : 'Register / Sign In'}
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

            {(mode === 'gps' || mode === 'manual') && (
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

            {mode === 'manual' && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <label
                    htmlFor="tracker-ord-preset"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Official Ordinance No. 2022-21 Route Preset (Optional)
                  </label>
                  <select
                    id="tracker-ord-preset"
                    defaultValue=""
                    onChange={(e) => {
                      const found = BULAN_ORDINANCE_ROUTES.find((r) => r.id === e.target.value);
                      if (!found) return;
                      setOriginLabel('Bulan Poblacion');
                      setDestinationLabel(found.route);
                      setManualDistanceInput((found.distanceKm ?? 1.5).toFixed(2));
                    }}
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="">Pick a Bulan Poblacion ↔ Barangay route...</option>
                    {BULAN_ORDINANCE_ROUTES.map((r) => {
                      const reg = r.fares[fareRules.gasPriceTier || '60-69'];
                      const stu = computeOrdinanceDiscountedFare(
                        reg,
                        fareRules.studentDiscountPercent
                      );
                      return (
                        <option key={r.id} value={r.id}>
                          {r.route} ({r.distanceLabel}) — Ord. Student Fare {formatPhp(stu)}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="manual-km-input"
                    className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
                  >
                    <Keyboard className="w-4 h-4 text-teal-700" />
                    Enter Trip Distance Manually (km)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                    <input
                      id="manual-km-input"
                      type="number"
                      min="0.1"
                      max="200"
                      step="0.05"
                      value={manualDistanceInput}
                      onChange={(e) => setManualDistanceInput(e.target.value)}
                      className="w-full sm:w-48 min-h-[44px] px-3.5 py-2 text-base font-mono font-semibold bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <span className="text-xs text-slate-500">
                      Use when GPS permission is denied or checking a known route distance.
                    </span>
                  </div>
                </div>
              </div>
            )}

            {gpsError && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900"
              >
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="font-semibold">Location / Tracking Notice</p>
                  <p className="text-red-800">{gpsError}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('manual');
                        setGpsError(null);
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-red-200 text-red-900 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      Enter Distance Manually
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('demo');
                        setGpsError(null);
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-red-200 text-red-900 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      Switch to Demo Route
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Google Map & Telemetry */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-teal-700" />
                  <span className="font-medium text-slate-800">
                    {isTracking
                      ? mode === 'demo'
                        ? 'Recording Simulated Route'
                        : 'Recording Live GPS Coordinates'
                      : 'Bulan, Sorsogon Live Map'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={locating}
                    onClick={handleLocateMe}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-teal-800 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {locating ? 'Locating...' : 'Locate Me'}
                  </button>
                  {latestAccuracy !== null && (
                    <span className="font-mono tabular-nums text-slate-500">
                      ±{latestAccuracy}m
                    </span>
                  )}
                </div>
              </div>

              <div className="relative h-72 sm:h-80 w-full bg-[#EAF4F3]">
                {MAPS_API_KEY ? (
                  <APIProvider apiKey={MAPS_API_KEY} region="PH" language="en">
                    <GoogleMap
                      mapId="DEMO_MAP_ID"
                      defaultCenter={mapCenter}
                      defaultZoom={15}
                      gestureHandling="greedy"
                      internalUsageAttributionIds={ATTRIBUTION_IDS}
                      className="w-full h-full"
                    >
                      <RoutePolylineOverlay points={points} />
                      {startCoord && (
                        <AdvancedMarker position={startCoord} title="Trip Start">
                          <Pin background="#059669" glyphColor="#FFFFFF" borderColor="#064E3B" />
                        </AdvancedMarker>
                      )}
                      {activeCoord && (
                        <AdvancedMarker position={activeCoord} title="Current Position">
                          <Pin background="#D97706" glyphColor="#FFFFFF" borderColor="#78350F" />
                        </AdvancedMarker>
                      )}
                    </GoogleMap>
                  </APIProvider>
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-slate-600">
                    Google Maps is initializing for Bulan, Sorsogon. You can still record GPS or
                    manual distance trips below.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white border-t border-slate-200">
                <div className="p-3.5 sm:p-4">
                  <p className="text-xs text-slate-500">Distance</p>
                  <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {liveDistanceKm.toFixed(2)} <span className="text-xs font-normal">km</span>
                  </p>
                </div>
                <div className="p-3.5 sm:p-4">
                  <p className="text-xs text-slate-500">Student Fare</p>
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

            {/* Primary Start / End / Save Ride Control */}
            <div className="flex flex-col sm:flex-row gap-3">
              {mode === 'manual' ? (
                <button
                  type="button"
                  disabled={!isApprovedStudent}
                  onClick={() => void handleSaveManualTrip()}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Save Manual Distance Trip
                </button>
              ) : !isTracking ? (
                <button
                  type="button"
                  disabled={!isApprovedStudent}
                  onClick={mode === 'gps' ? handleStartGpsRide : handleStartDemoRide}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {mode === 'gps' ? 'Start GPS Ride' : 'Start Simulated Route'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopRide}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Square className="w-4 h-4 fill-current" />
                  End Ride & Save Fare
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="lg:col-span-5 space-y-6">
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
                      <p className="text-xs text-slate-500 mt-1">
                        ₱{fareRules.baseRegularFare} first {fareRules.baseDistanceKm}km + ₱
                        {fareRules.perKmRegularFare}/km
                      </p>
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={!isApprovedStudent}
                      onClick={() =>
                        onFileReport({
                          routeDescription: routeText,
                          distanceKm: dist > 0 ? dist : 1.0,
                          expectedStudentFare: stu,
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-50 disabled:cursor-not-allowed text-amber-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <FileWarning className="w-4 h-4 text-amber-700" />
                      Report Overcharge
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onShareWall({
                          routeDescription: routeText,
                          distanceKm: dist > 0 ? dist : 1.0,
                          expectedStudentFare: stu,
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessagesSquare className="w-4 h-4 text-teal-700" />
                      Share on Wall
                    </button>
                  </div>
                </>
              );
            })()}
          </div>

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
                <p className="text-sm text-slate-600">No trips recorded yet on this account.</p>
                <p className="text-xs text-slate-500">
                  Start a live GPS, manual distance, or simulated ride once approved.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {trips.slice(0, 8).map((trip) => (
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
                              <span>Demo</span>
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
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <p className="text-sm font-bold text-teal-700 font-mono tabular-nums">
                            {formatPhp(trip.studentFare)}
                          </p>
                          <p className="text-xs text-slate-400 font-mono tabular-nums line-through">
                            {formatPhp(trip.regularFare)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={deletingTripId === trip.id}
                          onClick={() => void handleDeleteTripClick(trip.id)}
                          aria-label={`Delete trip ${trip.originLabel} to ${trip.destinationLabel}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
