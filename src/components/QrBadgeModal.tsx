import { useEffect, useState } from 'react';
import * as QRCodeLib from 'qrcode';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { Member } from '../types';

interface QrBadgeModalProps {
  member: Member | null;
  organizationName: string;
  onClose: () => void;
  onSimulateScan?: (badgeCode: string) => void;
}

const qrApi = ((QRCodeLib as unknown as { default?: typeof QRCodeLib }).default ??
  QRCodeLib) as typeof QRCodeLib;

export function QrBadgeModal({
  member,
  organizationName,
  onClose,
  onSimulateScan,
}: QrBadgeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const payload = member ? `CADENCE:${member.badgeCode}` : '';

  useEffect(() => {
    if (!member) return;
    let active = true;
    setQrError(null);
    setQrDataUrl('');

    qrApi
      .toDataURL(`CADENCE:${member.badgeCode}`, {
        width: 260,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError('Unable to render QR image.');
      });

    return () => {
      active = false;
    };
  }, [member]);

  if (!member) return null;

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${member.badgeCode.toLowerCase()}-qr-pass.png`;
    link.click();
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2 id="qr-modal-title" className="text-sm font-semibold text-slate-900">
              Digital Attendance Pass
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close pass modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center">
          <div className="text-xs text-slate-500 mb-1">{organizationName}</div>
          <h3 className="text-lg font-semibold text-slate-900">{member.fullName}</h3>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 mb-5">
            <span>{member.role === 'student' ? 'Student' : 'Employee'}</span>
            <span aria-hidden="true">·</span>
            <span>{member.department}</span>
          </div>

          <div className="p-3 bg-white border border-slate-200 rounded-xl mb-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR attendance pass for ${member.fullName}`}
                className="w-44 h-44 object-contain"
              />
            ) : qrError ? (
              <div className="w-44 h-44 flex items-center justify-center bg-red-50 text-xs text-red-700 px-3">
                {qrError}
              </div>
            ) : (
              <div className="w-44 h-44 flex items-center justify-center bg-slate-50 text-xs text-slate-400">
                Generating QR…
              </div>
            )}
          </div>

          <div className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs mb-5">
            <span className="text-slate-500">Badge</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {member.badgeCode}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-500">PIN</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {member.pin}
            </span>
            <button
              type="button"
              onClick={handleCopyPayload}
              className="ml-1 p-1 text-slate-500 hover:text-slate-900 rounded"
              title="Copy QR payload"
              aria-label="Copy QR payload"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 w-full">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!qrDataUrl}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save QR PNG</span>
            </button>
            {onSimulateScan && (
              <button
                type="button"
                onClick={() => {
                  onSimulateScan(member.badgeCode);
                  onClose();
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Scan in Kiosk</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
