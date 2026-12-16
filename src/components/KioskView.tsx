import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import * as QRCodeLib from 'qrcode';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Delete,
  ImageUp,
  KeyRound,
  QrCode,
  ScanLine,
  X,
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

const qrApi = ((QRCodeLib as unknown as { default?: typeof QRCodeLib }).default ??
  QRCodeLib) as typeof QRCodeLib;

interface KioskViewProps {
  sessions: AttendanceSession[];
  members: Member[];
  records: AttendanceRecord[];
  selectedSessionId: string;
  lastResult: CheckInResult | null;
  onClearResult: () => void;
  onSelectSession: (id: string) => void;
  onCheckIn: (sessionId: string, identifier: string, method: CheckInMethod) => CheckInResult;
  onViewQrPass: (member: Member) => void;
}

type KioskMode = 'badge' | 'camera' | 'pin';

export function KioskView({
  sessions,
  members,
  records,
  selectedSessionId,
  lastResult,
  onClearResult,
  onSelectSession,
  onCheckIn,
  onViewQrPass,
}: KioskViewProps) {
  const [mode, setMode] = useState<KioskMode>('badge');
  const [badgeInput, setBadgeInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [nowTime, setNowTime] = useState(() => new Date());
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [showSessionQr, setShowSessionQr] = useState(false);
  const [sessionQrUrl, setSessionQrUrl] = useState('');

  const badgeRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // Generate Session Check-In QR URL when toggled
  useEffect(() => {
    if (!showSessionQr || !activeSession) return;
    const url = `${window.location.origin}${window.location.pathname}?kiosk=${encodeURIComponent(activeSession.id)}`;
    qrApi
      .toDataURL(url, {
        width: 220,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      .then(setSessionQrUrl)
      .catch(() => setSessionQrUrl(''));
  }, [showSessionQr, activeSession?.id]);

  // Cross-browser live camera QR scanner using jsQR on offscreen canvas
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
    let lastDecodeAttempt = 0;
    let lastHitValue = '';
    let lastHitAt = 0;

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live webcam access is unavailable in this context. You can upload a QR pass image below, enter a Badge ID, or use the PIN Keypad.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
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

        if (!scanCanvasRef.current) {
          scanCanvasRef.current = document.createElement('canvas');
        }
        const canvas = scanCanvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const tick = () => {
          if (cancelled) return;
          const now = Date.now();
          const video = videoRef.current;
          if (
            video &&
            ctx &&
            video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0 &&
            now - lastDecodeAttempt >= 140
          ) {
            lastDecodeAttempt = now;
            // Scale down large frames for fast, reliable jsQR decoding
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
            const w = Math.max(1, Math.floor(video.videoWidth * scale));
            const h = Math.max(1, Math.floor(video.videoHeight * scale));
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const decoded = jsQR(imgData.data, w, h, {
              inversionAttempts: 'attemptBoth',
            });

            if (decoded?.data && activeSession) {
              const value = decoded.data.trim();
              // Cooldown of 2.5s for the exact same QR code so it doesn't spam tones
              if (value !== lastHitValue || now - lastHitAt > 2500) {
                lastHitValue = value;
                lastHitAt = now;
                setLastScannedCode(value);
                onCheckIn(activeSession.id, value, 'qr_scan');
              }
            }
          }
          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch {
        setCameraError(
          'Camera permission was denied or no camera device was found. Upload a QR pass image below, or use Badge ID / PIN mode.'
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

  // Decode an uploaded QR PNG/JPG file using jsQR
  const handleQrImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeSession) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          setLastScannedCode(decoded.data);
          onCheckIn(activeSession.id, decoded.data, 'qr_scan');
        } else {
          onCheckIn(activeSession.id, '', 'qr_scan');
          setLastScannedCode('No QR code detected in uploaded image');
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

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
    onCheckIn(activeSession.id, badgeInput, 'badge_id');
    setBadgeInput('');
  };

  const handlePinKey = (digit: string) => {
    if (pinInput.length >= 6) return;
    setPinInput((prev) => prev + digit);
  };

  const handlePinSubmit = () => {
    if (!pinInput.trim()) return;
    onCheckIn(activeSession.id, pinInput, 'pin_kiosk');
    setPinInput('');
  };

  const handleQuickScan = (member: Member) => {
    onCheckIn(activeSession.id, `CADENCE:${member.badgeCode}`, 'qr_scan');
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
                  onClearResult();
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

          {/* Rule strip + Session QR button */}
          <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Start:{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {formatDisplayTime(activeSession.startTime)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Grace:{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  +{activeSession.graceMinutes}m
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeSession.location}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSessionQr((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showSessionQr ? 'Hide Session QR' : 'Show Session QR'}</span>
            </button>
          </div>

          {showSessionQr && (
            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row items-center gap-4">
              {sessionQrUrl ? (
                <img
                  src={sessionQrUrl}
                  alt={`QR code to open kiosk for ${activeSession.title}`}
                  className="w-28 h-28 bg-white p-1.5 rounded-lg border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-28 h-28 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-400">
                  Loading…
                </div>
              )}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="text-sm font-semibold text-slate-900">
                  Session Check-In Link QR
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Display at the classroom or entrance so members can open this session kiosk on their device and enter their Badge ID or PIN.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSessionQr(false)}
                className="p-1 text-slate-400 hover:text-slate-700 self-start"
                aria-label="Hide session QR"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Hidden file input for QR image scanning */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleQrImageUpload}
            className="hidden"
          />

          {/* Mode Tabs & Upload QR Image action */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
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

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ImageUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Scan QR Image</span>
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
                    placeholder="e.g. STU-1043 or CADENCE:STU-1043"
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
                  Works with USB/Bluetooth QR scanners, pasted QR payloads, or saved QR PNG files via Scan QR Image.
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
                      Initializing camera QR scanner…
                    </div>
                  )}
                  {cameraActive && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-44 h-44 border-2 border-white/80 rounded-xl" />
                    </div>
                  )}
                </div>
                {cameraActive && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Point a member QR pass inside the frame to check in automatically.</span>
                    {lastScannedCode && (
                      <span className="font-mono text-slate-700">Last: {lastScannedCode}</span>
                    )}
                  </div>
                )}
                {cameraError && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-center justify-between gap-3">
                    <span>{cameraError}</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white border border-amber-300 rounded-md font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
                    >
                      Upload QR PNG
                    </button>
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
                View or download a member’s QR pass, or click Scan Pass to check them in immediately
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
                  <div className="shrink-0 flex items-center gap-2">
                    <StatusLabel
                      status={rec ? rec.status : 'unmarked'}
                      deltaMinutes={rec?.minutesDelta}
                    />
                    <button
                      type="button"
                      onClick={() => onViewQrPass(member)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded"
                      title="Open QR Pass"
                      aria-label={`Open QR pass for ${member.fullName}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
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
