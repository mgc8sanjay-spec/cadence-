import { FormEvent, useState } from 'react';
import { CheckCheck, Lock, Plus, QrCode, RotateCcw, X } from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  Member,
  SessionCategory,
} from '../types';
import {
  formatDisplayTime,
  formatLocalDate,
  formatReadableDate,
} from '../store/attendanceStore';
import { StatusLabel, formatMethodLabel } from './StatusLabel';

interface SessionsViewProps {
  sessions: AttendanceSession[];
  members: Member[];
  records: AttendanceRecord[];
  selectedSessionId: string;
  defaultGraceMinutes: number;
  onSelectSession: (id: string) => void;
  onCreateSession: (session: Omit<AttendanceSession, 'id'>) => void;
  onOverrideStatus: (
    sessionId: string,
    memberId: string,
    status: AttendanceStatus,
    note?: string
  ) => void;
  onCloseAndSweepSession: (sessionId: string) => void;
  onReopenSession: (sessionId: string) => void;
  onLaunchKiosk: (sessionId: string) => void;
}

export function SessionsView({
  sessions,
  members,
  records,
  selectedSessionId,
  defaultGraceMinutes,
  onSelectSession,
  onCreateSession,
  onOverrideStatus,
  onCloseAndSweepSession,
  onReopenSession,
  onLaunchKiosk,
}: SessionsViewProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'closed'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New session form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SessionCategory>('academic');
  const [department, setDepartment] = useState('All');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(() => formatLocalDate(new Date()));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [graceMinutes, setGraceMinutes] = useState(defaultGraceMinutes);

  const departments = Array.from(new Set(members.map((m) => m.department)));

  const sortedSessions = [...sessions]
    .filter((s) => (filter === 'all' ? true : s.status === filter))
    .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));

  const activeSession =
    sessions.find((s) => s.id === selectedSessionId) ?? sortedSessions[0] ?? null;

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const matchingMembers = members.filter((m) => {
      if (!m.active) return false;
      const roleMatch =
        category === 'academic' ? m.role === 'student' : m.role === 'employee';
      const deptMatch = department === 'All' || m.department === department;
      return roleMatch && deptMatch;
    });

    const fallbackMembers =
      matchingMembers.length > 0 ? matchingMembers : members.filter((m) => m.active);

    onCreateSession({
      title: title.trim(),
      category,
      department,
      location: location.trim() || 'Main Campus',
      date,
      startTime,
      endTime,
      graceMinutes: Number(graceMinutes) || 10,
      status: 'active',
      expectedMemberIds: fallbackMembers.map((m) => m.id),
    });

    setTitle('');
    setLocation('');
    setShowCreateModal(false);
  };

  const sessionRecords = activeSession
    ? records.filter((r) => r.sessionId === activeSession.id)
    : [];
  const recMap = new Map(sessionRecords.map((r) => [r.memberId, r]));
  const expectedMembers = activeSession
    ? members.filter((m) => activeSession.expectedMemberIds.includes(m.id))
    : [];
  const unmarkedCount = expectedMembers.filter((m) => !recMap.has(m.id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'active', 'closed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? 'All Sessions' : tab}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Session</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Session List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-xs font-medium text-slate-500">
            {sortedSessions.length} Sessions
          </div>
          <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
            {sortedSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No sessions match this filter.
              </div>
            ) : (
              sortedSessions.map((session) => {
                const sRecs = records.filter((r) => r.sessionId === session.id);
                const attended = sRecs.filter(
                  (r) => r.status === 'present' || r.status === 'late'
                ).length;
                const isSelected = activeSession?.id === session.id;

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className={`w-full text-left px-5 py-3.5 transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {session.title}
                      </span>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          session.status === 'active'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {session.status === 'active' ? 'Live' : 'Closed'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-1">
                      <span>{formatReadableDate(session.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDisplayTime(session.startTime)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {attended}/{session.expectedMemberIds.length} present
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Session Roll Call */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!activeSession ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Select a session to inspect or update attendance records.
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {activeSession.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                    <span>{formatReadableDate(activeSession.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDisplayTime(activeSession.startTime)} –{' '}
                      {formatDisplayTime(activeSession.endTime)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeSession.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeSession.graceMinutes}m grace</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSession.status === 'active' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onLaunchKiosk(activeSession.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Kiosk</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCloseAndSweepSession(activeSession.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          Close & Sweep Absent ({unmarkedCount})
                        </span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onReopenSession(activeSession.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reopen Session</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                      <th className="py-2.5 px-4">Member</th>
                      <th className="py-2.5 px-4">Method</th>
                      <th className="py-2.5 px-4">Check-In</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {expectedMembers.map((member) => {
                      const rec = recMap.get(member.id);
                      return (
                        <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{member.fullName}</div>
                            <div className="text-xs font-mono text-slate-500 tabular-nums">
                              {member.badgeCode} · {member.department}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {rec ? formatMethodLabel(rec.method) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {rec?.checkInTime ? formatDisplayTime(rec.checkInTime) : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusLabel
                              status={rec ? rec.status : 'unmarked'}
                              deltaMinutes={rec?.minutesDelta}
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <select
                              aria-label={`Set attendance status for ${member.fullName}`}
                              value={rec?.status ?? ''}
                              onChange={(e) => {
                                const val = e.target.value as AttendanceStatus;
                                if (val) onOverrideStatus(activeSession.id, member.id, val);
                              }}
                              className="px-2 py-1 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                            >
                              <option value="" disabled>
                                Mark…
                              </option>
                              <option value="present">Present</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                              <option value="absent">Absent</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {unmarkedCount > 0 && activeSession.status === 'active' && (
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-600">
                  <span>
                    {unmarkedCount} expected members have not checked in yet.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      expectedMembers.forEach((m) => {
                        if (!recMap.has(m.id)) {
                          onOverrideStatus(activeSession.id, m.id, 'present');
                        }
                      });
                    }}
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mark Remaining Present</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Session Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-session-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 id="create-session-title" className="text-sm font-semibold text-slate-900">
                Create Attendance Session
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Session / Class / Shift Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. CS-410 Machine Learning Lab"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Roster Type
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SessionCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="academic">Students (Academic)</option>
                    <option value="workforce">Employees (Workforce)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department Filter
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="All">All Matching Roster</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Location / Room
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Hall A-102"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Grace (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={graceMinutes}
                    onChange={(e) => setGraceMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Create & Activate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
