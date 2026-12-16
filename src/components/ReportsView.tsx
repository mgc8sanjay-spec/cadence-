import { useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { AttendanceRecord, AttendanceSession, Member, WorkspaceSettings } from '../types';

interface ReportsViewProps {
  members: Member[];
  sessions: AttendanceSession[];
  records: AttendanceRecord[];
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => void;
  onResetDemoData: () => void;
}

export function ReportsView({
  members,
  sessions,
  records,
  settings,
  onUpdateSettings,
  onResetDemoData,
}: ReportsViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'employee'>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const filteredMembers = members.filter((m) =>
    roleFilter === 'all' ? true : m.role === roleFilter
  );

  // Per-member analytics
  const memberMetrics = filteredMembers.map((member) => {
    const mRecs = records.filter((r) => r.memberId === member.id);
    const present = mRecs.filter((r) => r.status === 'present').length;
    const late = mRecs.filter((r) => r.status === 'late').length;
    const excused = mRecs.filter((r) => r.status === 'excused').length;
    const absent = mRecs.filter((r) => r.status === 'absent').length;
    const total = mRecs.length;
    const rate = total > 0 ? Math.round(((present + late + excused) / total) * 100) : 100;

    const deltas = mRecs
      .map((r) => r.minutesDelta)
      .filter((d): d is number => typeof d === 'number');
    const avgDelta =
      deltas.length > 0
        ? Math.round(deltas.reduce((acc, v) => acc + v, 0) / deltas.length)
        : null;

    return { member, present, late, excused, absent, total, rate, avgDelta };
  });

  // Department breakdown
  const departments = Array.from(new Set(filteredMembers.map((m) => m.department))).sort();
  const deptBreakdown = departments.map((dept) => {
    const deptIds = new Set(
      filteredMembers.filter((m) => m.department === dept).map((m) => m.id)
    );
    const deptRecs = records.filter((r) => deptIds.has(r.memberId));
    const present = deptRecs.filter((r) => r.status === 'present').length;
    const late = deptRecs.filter((r) => r.status === 'late').length;
    const absent = deptRecs.filter((r) => r.status === 'absent').length;
    const total = deptRecs.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 100;
    return { dept, headcount: deptIds.size, present, late, absent, total, rate };
  });

  const handleExportCsv = () => {
    const headers = [
      'BadgeID',
      'FullName',
      'Role',
      'Department',
      'Email',
      'TotalLogs',
      'Present',
      'Late',
      'Excused',
      'Absent',
      'AttendancePct',
      'AvgArrivalDeltaMin',
    ];
    const rows = memberMetrics.map((row) => [
      row.member.badgeCode,
      `"${row.member.fullName.replace(/"/g, '""')}"`,
      row.member.role,
      `"${row.member.department.replace(/"/g, '""')}"`,
      row.member.email,
      row.total,
      row.present,
      row.late,
      row.excused,
      row.absent,
      `${row.rate}%`,
      row.avgDelta === null ? '' : row.avgDelta,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cadence-attendance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'student', 'employee'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setRoleFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? 'All Cohorts' : tab === 'student' ? 'Students' : 'Employees'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export CSV Report</span>
        </button>
      </div>

      {/* Department Compliance Breakdown */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Department & Cohort Compliance
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Aggregated across {sessions.length} sessions and {records.length} attendance records
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {deptBreakdown.map((d) => (
            <div key={d.dept} className="p-4 border border-slate-200 rounded-lg">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{d.dept}</div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {d.headcount} members · {d.total} records
                  </div>
                </div>
                <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums">
                  {d.rate}%
                </div>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden flex">
                {d.total > 0 && (
                  <>
                    <div
                      className="bg-emerald-600 h-full"
                      style={{ width: `${(d.present / d.total) * 100}%` }}
                    />
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${(d.late / d.total) * 100}%` }}
                    />
                    <div
                      className="bg-red-500 h-full"
                      style={{ width: `${(d.absent / d.total) * 100}%` }}
                    />
                  </>
                )}
              </div>
              <div className="mt-2 flex items-center gap-3 text-[11px] font-mono text-slate-500 tabular-nums">
                <span>{d.present} present</span>
                <span>·</span>
                <span>{d.late} late</span>
                <span>·</span>
                <span>{d.absent} absent</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Member Compliance Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Individual Attendance Summary
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Threshold alert triggers below {settings.atRiskThresholdPct}% compliance
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-4">Department</th>
                <th className="py-2.5 px-4 text-right">Present</th>
                <th className="py-2.5 px-4 text-right">Late</th>
                <th className="py-2.5 px-4 text-right">Excused</th>
                <th className="py-2.5 px-4 text-right">Absent</th>
                <th className="py-2.5 px-4 text-right">Avg Delta</th>
                <th className="py-2.5 px-4 text-right">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {memberMetrics.map(
                ({ member, present, late, excused, absent, rate, avgDelta }) => {
                  const isBelow = rate < settings.atRiskThresholdPct;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{member.fullName}</div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums">
                          {member.badgeCode}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{member.department}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {present}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-amber-700 tabular-nums">
                        {late}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {excused}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-red-700 tabular-nums">
                        {absent}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {avgDelta === null
                          ? '—'
                          : avgDelta > 0
                            ? `+${avgDelta}m`
                            : `${avgDelta}m`}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                        <span className={isBelow ? 'text-red-700' : 'text-slate-900'}>
                          {rate}%{isBelow ? ' (Watch)' : ''}
                        </span>
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Automation Rules & Workspace Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Automation Rules & Workspace Preferences
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure automatic late classification, compliance thresholds, and local storage
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-700 font-medium">Restore default sample data?</span>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Organization Name
            </label>
            <input
              type="text"
              value={settings.organizationName}
              onChange={(e) =>
                onUpdateSettings({ ...settings, organizationName: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Grace Window (min)
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={settings.defaultGraceMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultGraceMinutes: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Watchlist Threshold (%)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={settings.atRiskThresholdPct}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  atRiskThresholdPct: Math.min(100, Math.max(10, Number(e.target.value) || 80)),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2.5 px-3 py-2 w-full border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={settings.soundFeedback}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, soundFeedback: e.target.checked })
                }
                className="w-4 h-4 accent-blue-600"
              />
              <span className="text-xs font-medium text-slate-700">
                Kiosk Audio Chime
              </span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
