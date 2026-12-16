import { AlertCircle, CheckCircle2, Clock, FileCheck2, MinusCircle } from 'lucide-react';
import { AttendanceStatus } from '../types';

interface StatusLabelProps {
  status: AttendanceStatus | 'unmarked';
  deltaMinutes?: number | null;
}

export function StatusLabel({ status, deltaMinutes }: StatusLabelProps) {
  if (status === 'present') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Present</span>
      </span>
    );
  }
  if (status === 'late') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          Late{typeof deltaMinutes === 'number' && deltaMinutes > 0 ? ` (+${deltaMinutes}m)` : ''}
        </span>
      </span>
    );
  }
  if (status === 'excused') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
        <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Excused</span>
      </span>
    );
  }
  if (status === 'absent') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Absent</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
      <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Unmarked</span>
    </span>
  );
}

export function formatMethodLabel(method: string): string {
  switch (method) {
    case 'qr_scan':
      return 'QR Scan';
    case 'badge_id':
      return 'Badge ID';
    case 'pin_kiosk':
      return 'PIN Kiosk';
    case 'auto_sweep':
      return 'Auto-Sweep';
    default:
      return 'Manual';
  }
}
