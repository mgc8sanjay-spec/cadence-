export type MemberRole = 'student' | 'employee';

export type AttendanceStatus = 'present' | 'late' | 'excused' | 'absent';

export type CheckInMethod = 'qr_scan' | 'badge_id' | 'pin_kiosk' | 'manual' | 'auto_sweep';

export type SessionStatus = 'scheduled' | 'active' | 'closed';

export type SessionCategory = 'academic' | 'workforce';

export interface Member {
  id: string;
  badgeCode: string;
  fullName: string;
  email: string;
  role: MemberRole;
  department: string;
  pin: string;
  active: boolean;
  createdAt: string;
}

export interface AttendanceSession {
  id: string;
  title: string;
  category: SessionCategory;
  department: string;
  location: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm (24h)
  graceMinutes: number;
  status: SessionStatus;
  expectedMemberIds: string[];
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  memberId: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  minutesDelta: number | null;
  method: CheckInMethod;
  note: string;
  recordedAt: string;
}

export interface WorkspaceSettings {
  organizationName: string;
  defaultGraceMinutes: number;
  atRiskThresholdPct: number;
  soundFeedback: boolean;
}

export interface AttendanceState {
  members: Member[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: WorkspaceSettings;
}

export type NavTab = 'overview' | 'kiosk' | 'sessions' | 'directory' | 'reports';

export interface CheckInResult {
  ok: boolean;
  alreadyCheckedIn?: boolean;
  message: string;
  member?: Member;
  record?: AttendanceRecord;
}
