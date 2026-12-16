import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Delete,
  KeyRound,
  QrCode,
  ScanLine,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSession,
  CheckInMethod,
  CheckInResult,
  Member,
} from '../types';
import { formatDisplayTime } from '../store/attendanceStore';
import { StatusLabel, formatMethodLabel } from './StatusLabel';

interface KioskViewProps {
  sessions: AttendanceSession[];
  members: Member[];
  records: AttendanceRecord[];
  selectedSessionId: string;
  onSelectSession: (id: string) => void;
  onCheckIn: (sessionId: string, identifier: string, method: CheckInMethod) => CheckInResult;
  onViewQrPass: (member: Member) => void;
}

type KioskMode = 'badge' | 'camera' | 'pin';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

export function KioskView({
  sessions,
  members,
  records,
  selectedSessionId,
  onSelectSession,
  onCheckIn,
  onViewQrPass,
}: KioskViewProps) {
  const [mode, setMode] = useState<KioskMode>('badge');
  const [badgeInput, setBadgeInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [lastResult, setLastResult] = useState<CheckInResult | null>(null);
  const [nowTime, setNowTime] = useState(() => new Date());
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const badgeRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const openSessions = sessions.filter((s) => s.status !== 'closed');
  const activeSession =
    sessions.find((s) => s.id === selectedSessionId) ?? openSessions[0] ?? sessions[0];

  useEffect(() => {
    const id = window.setInterval(() => setNowTime(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (mode === 'badge') {
      badgeRef.current?.focus();
    }
  }, [mode, activeSession?.id]);

  // Manage camera lifecycle when in camera mode
  useEffect(() => {
    if (mode !== 'camera') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastScanAt = 0;

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported in this browser context. Use Badge ID or PIN mode.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;

        if (!BarcodeDetectorCtor) {
          setCameraError(
            'Camera preview is active, but native QR decoding (BarcodeDetector) is unavailable in this browser. Use Quick Badge Scan below or Badge ID mode.'
          );
          return;
        }

        const detector = new BarcodeDetectorCtor({ formats: ['qr_code', 'code_128'] });

        const tick = async () => {
          if (cancelled) return;
          const now = Date.now();
          if (videoRef.current && videoRef.current.readyState >= 2 && now - lastScanAt > 1200) {
            try {
              const codes = await detector.detect(videoRef.current);
              const hit = codes.find((c) => c.rawValue);
              if (hit?.rawValue && activeSession) {
                lastScanAt = now;
                const res = onCheckIn(activeSession.id, hit.rawValue, 'qr_scan');
                setLastResult(res);
              }
            } catch {
              // ignore transient frame decode error
            }
          }
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      } catch {
        setCameraError(
          'Camera permission was denied or no webcam was found. Use Badge ID, PIN Keypad, or click a member pass below.'
        );
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
    };
  }, [mode, activeSession?.id]);

  if (!activeSession) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-slate-900">No attendance sessions available.</p>
        <p className="text-xs text-slate-500 mt-1">
          Create a session first to start automated check-ins.
        </p>
      </div>
    );
  }

  const sessionRecords = records.filter((r) => r.sessionId === activeSession.id);
  const checkedInMap = new Map(sessionRecords.map((r) => [r.memberId, r]));

  const expectedMembers = members.filter((m) =>
    activeSession.expectedMemberIds.includes(m.id)
  );
  const uncheckedMembers = expectedMembers.filter((m) => {
    const rec = checkedInMap.get(m.id);
    return !rec || (rec.status !== 'present' && rec.status !== 'late');
  });

  const handleBadgeSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!badgeInput.trim()) return;
    const res = onCheckIn(activeSession.id, badgeInput, 'badge_id');
    setLastResult(res);
    setBadgeInput('');
  };

  const handlePinKey = (digit: string) => {
    if (pinInput.length >= 6) return;
    setPinInput((prev) => prev + digit);
  };

  const handlePinSubmit = () => {
    if (!pinInput.trim()) return;
    const res = onCheckIn(activeSession.id, pinInput, 'pin_kiosk');
    setLastResult(res);
    setPinInput('');
  };

  const handleQuickScan = (member: Member) => {
    const res = onCheckIn(activeSession.id, `CADENCE:${member.badgeCode}`, 'qr_scan');
    setLastResult(res);
  };

  const presentCount = sessionRecords.filter((r) => r.status === 'present').length;
  const lateCount = sessionRecords.filter((r) => r.status === 'late').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Automated Check-In Terminal */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          {/* Session Picker & Clock */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="kiosk-session-select"
                className="block text-xs font-medium text-slate-500 mb-1"
              >
                Active Terminal Session
              </label>
              <select
                id="kiosk-session-select"
                value={activeSession.id}
                onChange={(e) => {
                  onSelectSession(e.target.value);
                  setLastResult(null);
                }}
                className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {formatDisplayTime(s.startTime)} ({s.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:text-right shrink-0">
              <div className="text-xs text-slate-500">Current Terminal Clock</div>
              <div className="text-xl font-semibold font-mono text-slate-900 tabular-nums mt-0.5">
                {nowTime.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            </div>
          </div>

          {/* Rule strip */}
          <div className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 border-b border-slate-200">
            <span>
              Scheduled Start:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {formatDisplayTime(activeSession.startTime)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Auto-Late Threshold:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                +{activeSession.graceMinutes} min
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeSession.location}</span>
          </div>

          {/* Mode Tabs */}
          <div className="mt-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setMode('badge')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'badge'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Badge / QR Input</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('camera')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'camera'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Camera Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('pin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'pin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PIN Keypad</span>
            </button>
          </div>

          {/* Mode Viewport */}
          <div className="mt-5">
            {mode === 'badge' && (
              <form onSubmit={handleBadgeSubmit} className="space-y-3">
                <label
                  htmlFor="badge-scan-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Scan QR / Barcode or Enter Member Badge ID
                </label>
                <div className="flex gap-2">
                  <input
                    ref={badgeRef}
                    id="badge-scan-input"
                    type="text"
                    value={badgeInput}
                    onChange={(e) => setBadgeInput(e.target.value)}
                    placeholder="e.g. STU-1043 or EMP-2013"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Record Check-In
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  USB and Bluetooth QR scanners type directly into this field and submit on Enter.
                </p>
              </form>
            )}

            {mode === 'camera' && (
              <div className="space-y-3">
                <div className="relative aspect-video w-full max-h-64 bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                  />
                  {!cameraActive && !cameraError && (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-300">
                      Initializing camera stream…
                    </div>
                  )}
                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-40 h-40 border-2 border-white/80 rounded-xl" />
                    </div>
                  )}
                </div>
                {cameraError && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                    {cameraError}
                  </div>
                )}
              </div>
            )}

            {mode === 'pin' && (
              <div className="max-w-xs mx-auto space-y-3">
                <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[11px] text-slate-500 mb-1">Enter 4-Digit Member PIN</div>
                  <div className="h-7 text-xl font-mono font-semibold tracking-[0.35em] text-slate-900 tabular-nums">
                    {pinInput ? pinInput.replace(/./g, '•') : '—'}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handlePinKey(d)}
                      className="py-3 text-base font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPinInput('')}
                    className="py-3 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinKey('0')}
                    className="py-3 text-base font-mono font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition-colors"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinInput((p) => p.slice(0, -1))}
                    className="py-3 flex items-center justify-center text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
                    aria-label="Backspace"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handlePinSubmit}
                  disabled={!pinInput}
                  className="w-full py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors"
                >
                  Verify PIN & Check In
                </button>
              </div>
            )}
          </div>

          {/* Live Check-In Result Banner */}
          {lastResult && (
            <div
              className={`mt-5 p-4 rounded-lg border flex items-start gap-3 ${
                !lastResult.ok
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : lastResult.record?.status === 'late'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
              role="status"
            >
              {!lastResult.ok ? (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              ) : lastResult.record?.status === 'late' ? (
                <Clock className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              ) : (
                <CheckCircle2
                  className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{lastResult.message}</div>
                {lastResult.member && lastResult.record && (
                  <div className="text-xs opacity-80 mt-0.5 font-mono tabular-nums">
                    {lastResult.member.badgeCode} · {formatDisplayTime(lastResult.record.checkInTime)} ·{' '}
                    {formatMethodLabel(lastResult.record.method)}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Quick Pass Simulator for remaining members */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Awaiting Check-In ({uncheckedMembers.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Click a pass to simulate an instant QR badge scan or inspect their QR code
              </p>
            </div>
          </div>

          {uncheckedMembers.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg">
              All expected members for this session have checked in.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {uncheckedMembers.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-2 p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {member.fullName}
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      {member.badgeCode} · PIN {member.pin}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewQrPass(member)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md bg-white"
                      title="View QR Pass"
                      aria-label={`View QR pass for ${member.fullName}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickScan(member)}
                      className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                    >
                      Scan Pass
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Live Session Feed */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Session Attendance Log</h3>
            <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {presentCount} present · {lateCount} late · {uncheckedMembers.length} pending
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
          {expectedMembers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No expected roster assigned to this session.
            </div>
          ) : (
            expectedMembers.map((member) => {
              const rec = checkedInMap.get(member.id);
              return (
                <div
                  key={member.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {member.fullName}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span className="font-mono tabular-nums">{member.badgeCode}</span>
                      {rec?.checkInTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDisplayTime(rec.checkInTime)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatMethodLabel(rec.method)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusLabel
                      status={rec ? rec.status : 'unmarked'}
                      deltaMinutes={rec?.minutesDelta}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
