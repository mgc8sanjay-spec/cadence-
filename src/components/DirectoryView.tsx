import { FormEvent, useState } from 'react';
import { Plus, QrCode, Search, Trash2, Upload, X } from 'lucide-react';
import { AttendanceRecord, Member, MemberRole, WorkspaceSettings } from '../types';

interface DirectoryViewProps {
  members: Member[];
  records: AttendanceRecord[];
  settings: WorkspaceSettings;
  onAddMember: (member: Omit<Member, 'id' | 'createdAt' | 'active'>) => void;
  onImportMembers: (members: Array<Omit<Member, 'id' | 'createdAt' | 'active'>>) => void;
  onDeleteMember: (memberId: string) => void;
  onViewQrPass: (member: Member) => void;
}

export function DirectoryView({
  members,
  records,
  settings,
  onAddMember,
  onImportMembers,
  onDeleteMember,
  onViewQrPass,
}: DirectoryViewProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const [deptFilter, setDeptFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Add Member form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('student');
  const [department, setDepartment] = useState('Computer Science');
  const [badgeCode, setBadgeCode] = useState('');
  const [pin, setPin] = useState('');

  // CSV Import state
  const [csvText, setCsvText] = useState(
    'Maya Lin,maya.lin@northbridge.edu,student,Computer Science,STU-1048\nJordan Cole,jordan.cole@northbridge.io,employee,Design Systems,EMP-2016'
  );
  const [importError, setImportError] = useState<string | null>(null);

  const departments = Array.from(new Set(members.map((m) => m.department))).sort();

  const filtered = members.filter((m) => {
    const matchesRole = roleFilter === 'all' || m.role === roleFilter;
    const matchesDept = deptFilter === 'All' || m.department === deptFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.fullName.toLowerCase().includes(q) ||
      m.badgeCode.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.department.toLowerCase().includes(q);
    return matchesRole && matchesDept && matchesQuery;
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const prefix = role === 'student' ? 'STU' : 'EMP';
    const randomNum = Math.floor(3000 + Math.random() * 6000);
    const finalBadge = badgeCode.trim().toUpperCase() || `${prefix}-${randomNum}`;
    const finalPin = pin.trim().slice(0, 4) || String(randomNum);

    onAddMember({
      fullName: fullName.trim(),
      email: email.trim() || `${fullName.trim().toLowerCase().replace(/\s+/g, '.')}@northbridge.edu`,
      role,
      department: department.trim() || 'General',
      badgeCode: finalBadge,
      pin: finalPin,
    });

    setFullName('');
    setEmail('');
    setBadgeCode('');
    setPin('');
    setShowAddModal(false);
  };

  const handleImportSubmit = (e: FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: Array<Omit<Member, 'id' | 'createdAt' | 'active'>> = [];
    for (const line of lines) {
      if (line.toLowerCase().startsWith('fullname,')) continue;
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length < 2) {
        setImportError(`Invalid CSV row: "${line}". Expected: Name, Email, Role, Department, BadgeID`);
        return;
      }
      const [name, mail, rawRole, dept, code] = parts;
      const resolvedRole: MemberRole =
        rawRole?.toLowerCase() === 'employee' ? 'employee' : 'student';
      const rand = Math.floor(3000 + Math.random() * 6000);
      parsed.push({
        fullName: name,
        email: mail,
        role: resolvedRole,
        department: dept || 'General',
        badgeCode: (code || `${resolvedRole === 'student' ? 'STU' : 'EMP'}-${rand}`).toUpperCase(),
        pin: String(rand),
      });
    }

    if (parsed.length === 0) {
      setImportError('Enter at least one valid CSV row.');
      return;
    }

    onImportMembers(parsed);
    setShowImportModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, badge ID, email…"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-64 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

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
                {tab === 'all' ? 'All' : tab === 'student' ? 'Students' : 'Employees'}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Name & Email</th>
                <th className="py-2.5 px-4">Badge ID / PIN</th>
                <th className="py-2.5 px-4">Role & Department</th>
                <th className="py-2.5 px-4 text-right">Attendance Rate</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No members match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((member) => {
                  const mRecords = records.filter((r) => r.memberId === member.id);
                  const attended = mRecords.filter(
                    (r) => r.status === 'present' || r.status === 'late' || r.status === 'excused'
                  ).length;
                  const rate =
                    mRecords.length > 0
                      ? Math.round((attended / mRecords.length) * 100)
                      : null;
                  const atRisk = rate !== null && rate < settings.atRiskThresholdPct;

                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{member.fullName}</div>
                        <div className="text-xs text-slate-500">{member.email}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {member.badgeCode} <span className="text-slate-300">·</span> PIN {member.pin}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span>{member.role === 'student' ? 'Student' : 'Employee'}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span>{member.department}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {rate === null ? (
                          <span className="text-xs text-slate-400">No logs</span>
                        ) : (
                          <span
                            className={`text-xs font-mono font-semibold tabular-nums ${
                              atRisk ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {rate}% ({attended}/{mRecords.length})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewQrPass(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>QR Pass</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMember(member.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                            aria-label={`Remove ${member.fullName}`}
                            title="Remove member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Member Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-member-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 id="add-member-title" className="text-sm font-semibold text-slate-900">
                Add Student or Employee
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Sophia Patel"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sophia.patel@northbridge.edu"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as MemberRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="student">Student</option>
                    <option value="employee">Employee</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department / Cohort
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Badge ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={badgeCode}
                    onChange={(e) => setBadgeCode(e.target.value)}
                    placeholder="Auto-generated"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    4-Digit PIN (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Auto-generated"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Add to Roster
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-csv-title"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 id="import-csv-title" className="text-sm font-semibold text-slate-900">
                Bulk Import Members (CSV)
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleImportSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Paste comma-separated lines in the format:{' '}
                <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                  FullName, Email, Role (student/employee), Department, BadgeID
                </code>
              </p>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
              {importError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {importError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Import Roster
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
