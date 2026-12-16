import { useState } from 'react';
import { ArrowRight, QrCode, Users } from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSession,
  Member,
  NavTab,
  WorkspaceSettings,
} from '../types';
import { formatDisplayTime, formatReadableDate } from '../store/attendanceStore';
import { StatusLabel, formatMethodLabel } from './StatusLabel';

interface OverviewViewProps {
  members: Member[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: WorkspaceSettings;
  onNavigate: (tab: NavTab) => void;
  onOpenSession: (sessionId: string) => void;
  onLaunchKioskSession: (sessionId: string) => void;
}

export function OverviewView({
  members,
  sessions,
  records,
  settings,
  onNavigate,
  onOpenSession,
  onLaunchKioskSession,
}: OverviewViewProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMembers = members.filter((m) => m.active);
  const activeSessions = sessions.filter((s) => s.status === 'active');

  // Compute today's + overall attendance metrics
  const presentCount = records.filter((r) => r.status === 'present').length;
  const lateCount = records.filter((r) => r.status === 'late').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;
  const totalMarked = records.length;
  const onTimeRate =
    totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 100;
  const attendanceRate =
    totalMarked > 0
      ? Math.round(((presentCount + lateCount) / totalMarked) * 100)
      : 100;

  // Build chart series from up to 7 most recent sessions chronologically
  const recentSessions = [...sessions]
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
    .slice(-7);

  const chartSeries = recentSessions.map((session) => {
    const sesRecords = records.filter((r) => r.sessionId === session.id);
    const present = sesRecords.filter((r) => r.status === 'present').length;
    const late = sesRecords.filter((r) => r.status === 'late').length;
    const excused = sesRecords.filter((r) => r.status === 'excused').length;
    const absent = sesRecords.filter((r) => r.status === 'absent').length;
    const total = Math.max(session.expectedMemberIds.length, sesRecords.length, 1);
    return {
      session,
      present,
      late,
      excused,
      absent,
      total,
      rate: Math.round(((present + late) / total) * 100),
    };
  });

  // Compute at-risk members below settings.atRiskThresholdPct
  const memberStandings = activeMembers
    .map((member) => {
      const mRecords = records.filter((r) => r.memberId === member.id);
      const attended = mRecords.filter(
        (r) => r.status === 'present' || r.status === 'late' || r.status === 'excused'
      ).length;
      const pct =
        mRecords.length > 0 ? Math.round((attended / mRecords.length) * 100) : 100;
      const lateTimes = mRecords.filter((r) => r.status === 'late').length;
      const absentTimes = mRecords.filter((r) => r.status === 'absent').length;
      return { member, pct, total: mRecords.length, lateTimes, absentTimes };
    })
    .filter((item) => item.total > 0 && item.pct < settings.atRiskThresholdPct)
    .sort((a, b) => a.pct - b.pct);

  // Recent check-in activity feed
  const recentActivity = [...records]
    .filter((r) => r.checkInTime !== null)
    .sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''))
    .slice(0, 6)
    .map((record) => ({
      record,
      member: members.find((m) => m.id === record.memberId),
      session: sessions.find((s) => s.id === record.sessionId),
    }));

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Overall Attendance</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {attendanceRate}%
            </span>
            <span className="text-xs text-emerald-700 font-medium">
              {presentCount + lateCount} / {totalMarked} logs
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Includes present & late check-ins
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">On-Time Arrival Rate</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {onTimeRate}%
            </span>
            <span className="text-xs text-slate-600 font-mono tabular-nums">
              {settings.defaultGraceMinutes}m grace
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {presentCount} arrivals within grace window
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Late Arrivals</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-amber-700 font-mono tabular-nums">
              {lateCount}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {absentCount} absent
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Auto-flagged after session grace cutoff
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Active Roster</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {activeMembers.length}
            </span>
            <span className="text-xs text-blue-600 font-medium">
              {activeSessions.length} live sessions
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {activeMembers.filter((m) => m.role === 'student').length} students ·{' '}
            {activeMembers.filter((m) => m.role === 'employee').length} employees
          </div>
        </div>
      </div>

      {/* Main 2-column grid: Trend Chart + Live Active Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Session Attendance Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Last {chartSeries.length} recorded sessions across classes and shifts
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                Late
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" />
                Absent
              </span>
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-500">
              No sessions recorded yet.
            </div>
          ) : (
            <div className="relative">
              <div className="grid grid-cols-7 gap-3 items-end h-52 pt-6 pb-2 border-b border-slate-200">
                {chartSeries.map((item, idx) => {
                  const presentH = Math.round((item.present / item.total) * 100);
                  const lateH = Math.round((item.late / item.total) * 100);
                  const absentH = Math.round((item.absent / item.total) * 100);
                  const isHovered = hoveredIdx === idx;
                  return (
                    <div
                      key={item.session.id}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => onOpenSession(item.session.id)}
                      className="h-full flex flex-col justify-end items-center cursor-pointer group relative"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 z-10 -translate-y-full bg-slate-900 text-white text-xs rounded-lg px-2.5 py-1.5 whitespace-nowrap shadow-md pointer-events-none">
                          <div className="font-medium truncate max-w-[160px]">
                            {item.session.title}
                          </div>
                          <div className="font-mono text-[11px] text-slate-300 tabular-nums mt-0.5">
                            {item.present}P · {item.late}L · {item.absent}A ({item.rate}%)
                          </div>
                        </div>
                      )}
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums mb-1.5">
                        {item.rate}%
                      </div>
                      <div className="w-full max-w-[38px] h-32 bg-slate-100 rounded-md overflow-hidden flex flex-col justify-end">
                        <div
                          style={{ height: `${absentH}%` }}
                          className="w-full bg-red-500 transition-opacity group-hover:opacity-90"
                        />
                        <div
                          style={{ height: `${lateH}%` }}
                          className="w-full bg-amber-500 transition-opacity group-hover:opacity-90"
                        />
                        <div
                          style={{ height: `${presentH}%` }}
                          className="w-full bg-emerald-600 transition-opacity group-hover:opacity-90"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-7 gap-3 pt-2">
                {chartSeries.map((item) => (
                  <div key={item.session.id} className="text-center">
                    <div className="text-[11px] font-medium text-slate-700 truncate">
                      {item.session.title.split(' ')[0]}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {item.session.date.slice(5)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Live Check-In Sessions
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated QR, badge, and PIN terminals
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>All sessions</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {activeSessions.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm text-slate-600">No active sessions right now.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('sessions')}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Start a Session
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {activeSessions.map((session) => {
                  const sesRecords = records.filter((r) => r.sessionId === session.id);
                  const checkedIn = sesRecords.filter(
                    (r) => r.status === 'present' || r.status === 'late'
                  ).length;
                  const expected = session.expectedMemberIds.length;
                  const pct = expected > 0 ? Math.round((checkedIn / expected) * 100) : 0;

                  return (
                    <div key={session.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {session.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                            <span>{session.location}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatDisplayTime(session.startTime)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{session.graceMinutes}m grace</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLaunchKioskSession(session.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Open Kiosk</span>
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {checkedIn} / {expected} checked in
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom 2-column grid: Recent Check-Ins + At-Risk Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Automated Check-Ins
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Timestamped entries verified via QR, Badge ID, or PIN
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('kiosk')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              Launch Kiosk
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Session</th>
                  <th className="py-2.5 px-4">Method</th>
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {recentActivity.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      No check-ins recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentActivity.map(({ record, member, session }) => (
                    <tr key={record.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 truncate max-w-[160px]">
                          {member?.fullName ?? 'Unknown Member'}
                        </div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums">
                          {member?.badgeCode ?? '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-xs font-medium text-slate-700 truncate max-w-[180px]">
                          {session?.title ?? 'Session'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {session ? formatReadableDate(session.date) : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatMethodLabel(record.method)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDisplayTime(record.checkInTime)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <StatusLabel
                          status={record.status}
                          deltaMinutes={record.minutesDelta}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Attendance Watchlist
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Members below {settings.atRiskThresholdPct}% compliance threshold
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              View reports
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {memberStandings.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="w-6 h-6 text-slate-300 mx-auto mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-700">All members on track</p>
                <p className="text-xs text-slate-500 mt-1">
                  Everyone meets the {settings.atRiskThresholdPct}% minimum attendance threshold.
                </p>
              </div>
            ) : (
              memberStandings.slice(0, 6).map(({ member, pct, lateTimes, absentTimes }) => (
                <div
                  key={member.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {member.fullName}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span className="font-mono tabular-nums">{member.badgeCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{member.department}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold font-mono text-red-700 tabular-nums">
                      {pct}%
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {absentTimes} abs · {lateTimes} late
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
