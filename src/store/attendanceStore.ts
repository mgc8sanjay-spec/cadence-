import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceState,
  AttendanceStatus,
  CheckInMethod,
  CheckInResult,
  Member,
  WorkspaceSettings,
} from '../types';

const STORAGE_KEY = 'cadence_attendance_v1';

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalTimeHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function shiftDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDate(d);
}

export function shiftTimeFromNow(minutesOffset: number): string {
  const d = new Date(Date.now() + minutesOffset * 60_000);
  return formatLocalTimeHHMM(d);
}

export function formatDisplayTime(isoOrHHMM: string | null): string {
  if (!isoOrHHMM) return '—';
  if (/^\d{2}:\d{2}$/.test(isoOrHHMM)) {
    const [hStr, mStr] = isoOrHHMM.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${mStr} ${suffix}`;
  }
  const dt = new Date(isoOrHHMM);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function createSeedState(): AttendanceState {
  const nowIso = new Date().toISOString();

  const members: Member[] = [
    {
      id: 'mem-1',
      badgeCode: 'STU-1041',
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@northbridge.edu',
      role: 'student',
      department: 'Computer Science',
      pin: '1041',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-2',
      badgeCode: 'STU-1042',
      fullName: 'Elena Rostova',
      email: 'elena.rostova@northbridge.edu',
      role: 'student',
      department: 'Computer Science',
      pin: '1042',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-3',
      badgeCode: 'STU-1043',
      fullName: 'Marcus Vance',
      email: 'marcus.vance@northbridge.edu',
      role: 'student',
      department: 'Data Science',
      pin: '1043',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-4',
      badgeCode: 'STU-1044',
      fullName: 'Priya Nair',
      email: 'priya.nair@northbridge.edu',
      role: 'student',
      department: 'Computer Science',
      pin: '1044',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-5',
      badgeCode: 'STU-1045',
      fullName: 'Liam O’Connor',
      email: 'liam.oconnor@northbridge.edu',
      role: 'student',
      department: 'Data Science',
      pin: '1045',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-6',
      badgeCode: 'STU-1046',
      fullName: 'Sofia Alverez',
      email: 'sofia.alverez@northbridge.edu',
      role: 'student',
      department: 'Computer Science',
      pin: '1046',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-7',
      badgeCode: 'EMP-2011',
      fullName: 'Hannah Kim',
      email: 'hannah.kim@northbridge.io',
      role: 'employee',
      department: 'Platform Engineering',
      pin: '2011',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-8',
      badgeCode: 'EMP-2012',
      fullName: 'David Chen',
      email: 'david.chen@northbridge.io',
      role: 'employee',
      department: 'Platform Engineering',
      pin: '2012',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-9',
      badgeCode: 'EMP-2013',
      fullName: 'Nadia Patel',
      email: 'nadia.patel@northbridge.io',
      role: 'employee',
      department: 'Design Systems',
      pin: '2013',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-10',
      badgeCode: 'EMP-2014',
      fullName: 'Lucas Meyer',
      email: 'lucas.meyer@northbridge.io',
      role: 'employee',
      department: 'Design Systems',
      pin: '2014',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-11',
      badgeCode: 'EMP-2015',
      fullName: 'Tessa Brooks',
      email: 'tessa.brooks@northbridge.io',
      role: 'employee',
      department: 'Platform Engineering',
      pin: '2015',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'mem-12',
      badgeCode: 'STU-1047',
      fullName: 'Noah Takahashi',
      email: 'noah.takahashi@northbridge.edu',
      role: 'student',
      department: 'Data Science',
      pin: '1047',
      active: true,
      createdAt: nowIso,
    },
  ];

  const studentIds = members.filter((m) => m.role === 'student').map((m) => m.id);
  const employeeIds = members.filter((m) => m.role === 'employee').map((m) => m.id);

  const today = shiftDate(0);

  const sessions: AttendanceSession[] = [
    {
      id: 'ses-today-cs',
      title: 'CS-301 Distributed Algorithms',
      category: 'academic',
      department: 'Computer Science',
      location: 'Engineering Hall · B-204',
      date: today,
      startTime: shiftTimeFromNow(-3),
      endTime: shiftTimeFromNow(87),
      graceMinutes: 10,
      status: 'active',
      expectedMemberIds: studentIds,
    },
    {
      id: 'ses-today-eng',
      title: 'Morning Shift · Core Operations',
      category: 'workforce',
      department: 'Platform Engineering',
      location: 'HQ Floor 4 · Studio A',
      date: today,
      startTime: shiftTimeFromNow(-24),
      endTime: shiftTimeFromNow(456),
      graceMinutes: 10,
      status: 'active',
      expectedMemberIds: employeeIds,
    },
    {
      id: 'ses-d1',
      title: 'CS-301 Distributed Algorithms',
      category: 'academic',
      department: 'Computer Science',
      location: 'Engineering Hall · B-204',
      date: shiftDate(-1),
      startTime: '09:00',
      endTime: '10:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: studentIds,
    },
    {
      id: 'ses-d2',
      title: 'Morning Shift · Core Operations',
      category: 'workforce',
      department: 'Platform Engineering',
      location: 'HQ Floor 4 · Studio A',
      date: shiftDate(-1),
      startTime: '09:30',
      endTime: '17:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: employeeIds,
    },
    {
      id: 'ses-d3',
      title: 'DS-210 Statistical Modeling',
      category: 'academic',
      department: 'Data Science',
      location: 'Science Center · 108',
      date: shiftDate(-2),
      startTime: '11:00',
      endTime: '12:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: studentIds,
    },
    {
      id: 'ses-d4',
      title: 'Morning Shift · Core Operations',
      category: 'workforce',
      department: 'Platform Engineering',
      location: 'HQ Floor 4 · Studio A',
      date: shiftDate(-3),
      startTime: '09:30',
      endTime: '17:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: employeeIds,
    },
    {
      id: 'ses-d5',
      title: 'CS-301 Distributed Algorithms',
      category: 'academic',
      department: 'Computer Science',
      location: 'Engineering Hall · B-204',
      date: shiftDate(-4),
      startTime: '09:00',
      endTime: '10:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: studentIds,
    },
    {
      id: 'ses-d6',
      title: 'Design Systems Critique',
      category: 'workforce',
      department: 'Design Systems',
      location: 'HQ Floor 3 · Atrium',
      date: shiftDate(-5),
      startTime: '14:00',
      endTime: '15:30',
      graceMinutes: 10,
      status: 'closed',
      expectedMemberIds: employeeIds,
    },
  ];

  const records: AttendanceRecord[] = [];
  let recCounter = 1;

  const makeRecord = (
    session: AttendanceSession,
    memberId: string,
    status: AttendanceStatus,
    deltaMin: number | null,
    method: CheckInMethod,
    note = ''
  ) => {
    let checkInTime: string | null = null;
    if (status === 'present' || status === 'late') {
      const [y, m, d] = session.date.split('-').map(Number);
      const [hh, mm] = session.startTime.split(':').map(Number);
      const base = new Date(y, m - 1, d, hh, mm, 0);
      const actual = new Date(base.getTime() + (deltaMin ?? 0) * 60_000);
      checkInTime = actual.toISOString();
    }
    records.push({
      id: `rec-${recCounter++}`,
      sessionId: session.id,
      memberId,
      status,
      checkInTime,
      minutesDelta: deltaMin,
      method,
      note,
      recordedAt: checkInTime ?? new Date().toISOString(),
    });
  };

  // Seed partial live check-ins for today's active CS session (leaving a few unchecked to test Kiosk!)
  makeRecord(sessions[0], 'mem-1', 'present', -4, 'qr_scan');
  makeRecord(sessions[0], 'mem-2', 'present', -1, 'qr_scan');
  makeRecord(sessions[0], 'mem-4', 'present', 3, 'pin_kiosk');

  // Seed partial live check-ins for today's active workforce shift
  makeRecord(sessions[1], 'mem-7', 'present', -6, 'badge_id');
  makeRecord(sessions[1], 'mem-8', 'late', 14, 'qr_scan');

  // Deterministic historical patterns across closed sessions
  const closedPatterns: Record<string, AttendanceStatus[]> = {
    'mem-1': ['present', 'present', 'present'],
    'mem-2': ['present', 'present', 'present'],
    'mem-3': ['late', 'absent', 'late'],
    'mem-4': ['present', 'excused', 'present'],
    'mem-5': ['absent', 'late', 'absent'],
    'mem-6': ['present', 'present', 'late'],
    'mem-12': ['present', 'present', 'present'],
    'mem-7': ['present', 'present', 'present'],
    'mem-8': ['present', 'late', 'present'],
    'mem-9': ['present', 'present', 'excused'],
    'mem-10': ['late', 'absent', 'present'],
    'mem-11': ['present', 'present', 'present'],
  };

  const closedSessions = sessions.filter((s) => s.status === 'closed');
  closedSessions.forEach((session, sIdx) => {
    session.expectedMemberIds.forEach((memberId, mIdx) => {
      const pattern = closedPatterns[memberId] ?? ['present', 'present', 'present'];
      const status = pattern[(sIdx + mIdx) % pattern.length];
      if (status === 'present') {
        makeRecord(session, memberId, 'present', ((mIdx % 6) - 4), mIdx % 2 === 0 ? 'qr_scan' : 'badge_id');
      } else if (status === 'late') {
        makeRecord(session, memberId, 'late', 12 + (mIdx % 14), 'qr_scan');
      } else if (status === 'excused') {
        makeRecord(session, memberId, 'excused', null, 'manual', 'Approved leave');
      } else {
        makeRecord(session, memberId, 'absent', null, 'auto_sweep');
      }
    });
  });

  const settings: WorkspaceSettings = {
    organizationName: 'Northbridge Campus & Ops',
    defaultGraceMinutes: 10,
    atRiskThresholdPct: 80,
    soundFeedback: true,
  };

  return { members, sessions, records, settings };
}

export function loadAttendanceState(): AttendanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as AttendanceState;
    if (!Array.isArray(parsed.members) || !Array.isArray(parsed.sessions) || !Array.isArray(parsed.records)) {
      const seed = createSeedState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export function saveAttendanceState(state: AttendanceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures cleanly
  }
}

export function computeMinutesDelta(session: AttendanceSession, checkInDate: Date): number {
  const [y, m, d] = session.date.split('-').map(Number);
  const [hh, mm] = session.startTime.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0);
  return Math.round((checkInDate.getTime() - start.getTime()) / 60_000);
}

export function evaluateAutomatedCheckIn(
  state: AttendanceState,
  sessionId: string,
  identifier: string,
  method: CheckInMethod
): { nextState: AttendanceState; result: CheckInResult } {
  const cleanInput = identifier.trim().replace(/^CADENCE:/i, '').toUpperCase();
  if (!cleanInput) {
    return {
      nextState: state,
      result: { ok: false, message: 'Enter or scan a valid badge ID or PIN.' },
    };
  }

  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) {
    return {
      nextState: state,
      result: { ok: false, message: 'Selected session could not be found.' },
    };
  }
  if (session.status === 'closed') {
    return {
      nextState: state,
      result: { ok: false, message: 'This session is closed. Reopen it to accept check-ins.' },
    };
  }

  const member = state.members.find(
    (m) =>
      m.active &&
      (m.badgeCode.toUpperCase() === cleanInput || (method === 'pin_kiosk' && m.pin === cleanInput))
  );

  if (!member) {
    return {
      nextState: state,
      result: {
        ok: false,
        message:
          method === 'pin_kiosk'
            ? `No active member found with PIN "${cleanInput}".`
            : `No active member found matching ID "${cleanInput}".`,
      },
    };
  }

  const existing = state.records.find(
    (r) => r.sessionId === sessionId && r.memberId === member.id
  );

  if (existing && (existing.status === 'present' || existing.status === 'late')) {
    return {
      nextState: state,
      result: {
        ok: true,
        alreadyCheckedIn: true,
        member,
        record: existing,
        message: `${member.fullName} already checked in at ${formatDisplayTime(existing.checkInTime)}.`,
      },
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const minutesDelta = computeMinutesDelta(session, now);
  const autoStatus: AttendanceStatus =
    minutesDelta <= session.graceMinutes ? 'present' : 'late';

  const newRecord: AttendanceRecord = {
    id: existing?.id ?? `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sessionId,
    memberId: member.id,
    status: autoStatus,
    checkInTime: nowIso,
    minutesDelta,
    method,
    note: '',
    recordedAt: nowIso,
  };

  // Ensure member is in expectedMemberIds if they belong to the roster
  const updatedSessions = state.sessions.map((s) =>
    s.id === sessionId && !s.expectedMemberIds.includes(member.id)
      ? { ...s, expectedMemberIds: [...s.expectedMemberIds, member.id] }
      : s
  );

  const updatedRecords = existing
    ? state.records.map((r) => (r.id === existing.id ? newRecord : r))
    : [newRecord, ...state.records];

  const statusLabel =
    autoStatus === 'present'
      ? minutesDelta <= 0
        ? 'On time'
        : `Present (within ${session.graceMinutes}m grace)`
      : `Late (+${minutesDelta}m after start)`;

  return {
    nextState: {
      ...state,
      sessions: updatedSessions,
      records: updatedRecords,
    },
    result: {
      ok: true,
      member,
      record: newRecord,
      message: `${member.fullName} recorded as ${statusLabel}.`,
    },
  };
}

export function playCheckInTone(status: 'present' | 'late' | 'error'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (status === 'present') {
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
    } else if (status === 'late') {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.setValueAtTime(440, ctx.currentTime + 0.1);
    } else {
      osc.frequency.setValueAtTime(240, ctx.currentTime);
    }

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch {
    // ignore audio restrictions
  }
}
