import { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  Menu,
  QrCode,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSession,
  AttendanceState,
  AttendanceStatus,
  CheckInMethod,
  CheckInResult,
  Member,
  NavTab,
  WorkspaceSettings,
} from './types';
import {
  createSeedState,
  evaluateAutomatedCheckIn,
  loadAttendanceState,
  playCheckInTone,
  saveAttendanceState,
} from './store/attendanceStore';
import { OverviewView } from './components/OverviewView';
import { KioskView } from './components/KioskView';
import { SessionsView } from './components/SessionsView';
import { DirectoryView } from './components/DirectoryView';
import { ReportsView } from './components/ReportsView';
import { QrBadgeModal } from './components/QrBadgeModal';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'kiosk', label: 'Check-In Kiosk', icon: QrCode },
  { id: 'sessions', label: 'Sessions', icon: CalendarClock },
  { id: 'directory', label: 'Directory', icon: Users },
  { id: 'reports', label: 'Reports & Rules', icon: BarChart3 },
];

export default function App() {
  const [state, setState] = useState<AttendanceState>(() => loadAttendanceState());
  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('kiosk') ? 'kiosk' : 'overview';
  });
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const paramSession = params.get('kiosk');
    if (paramSession && state.sessions.some((s) => s.id === paramSession)) {
      return paramSession;
    }
    const active = state.sessions.find((s) => s.status === 'active');
    return active?.id ?? state.sessions[0]?.id ?? '';
  });
  const [lastCheckInResult, setLastCheckInResult] = useState<CheckInResult | null>(null);
  const [qrModalMember, setQrModalMember] = useState<Member | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    saveAttendanceState(state);
  }, [state]);

  const handleCheckIn = (
    sessionId: string,
    identifier: string,
    method: CheckInMethod
  ): CheckInResult => {
    const { nextState, result } = evaluateAutomatedCheckIn(
      state,
      sessionId,
      identifier,
      method
    );
    if (nextState !== state) {
      setState(nextState);
    }
    setLastCheckInResult(result);
    if (state.settings.soundFeedback) {
      if (!result.ok) {
        playCheckInTone('error');
      } else if (result.record?.status === 'late') {
        playCheckInTone('late');
      } else {
        playCheckInTone('present');
      }
    }
    return result;
  };

  const handleCreateSession = (sessionData: Omit<AttendanceSession, 'id'>) => {
    const newId = `ses-${Date.now()}`;
    const newSession: AttendanceSession = { ...sessionData, id: newId };
    setState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
    }));
    setSelectedSessionId(newId);
  };

  const handleOverrideStatus = (
    sessionId: string,
    memberId: string,
    status: AttendanceStatus,
    note = ''
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existing = prev.records.find(
        (r) => r.sessionId === sessionId && r.memberId === memberId
      );
      const updatedRecord: AttendanceRecord = existing
        ? {
            ...existing,
            status,
            method: 'manual',
            note: note || existing.note,
            recordedAt: nowIso,
            checkInTime:
              status === 'present' || status === 'late'
                ? existing.checkInTime ?? nowIso
                : null,
          }
        : {
            id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sessionId,
            memberId,
            status,
            checkInTime: status === 'present' || status === 'late' ? nowIso : null,
            minutesDelta: null,
            method: 'manual',
            note,
            recordedAt: nowIso,
          };

      const nextRecords = existing
        ? prev.records.map((r) => (r.id === existing.id ? updatedRecord : r))
        : [updatedRecord, ...prev.records];

      return { ...prev, records: nextRecords };
    });
  };

  const handleCloseAndSweepSession = (sessionId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const session = prev.sessions.find((s) => s.id === sessionId);
      if (!session) return prev;

      const recordedIds = new Set(
        prev.records.filter((r) => r.sessionId === sessionId).map((r) => r.memberId)
      );

      const sweepRecords: AttendanceRecord[] = session.expectedMemberIds
        .filter((mid) => !recordedIds.has(mid))
        .map((mid, idx) => ({
          id: `rec-sweep-${Date.now()}-${idx}`,
          sessionId,
          memberId: mid,
          status: 'absent',
          checkInTime: null,
          minutesDelta: null,
          method: 'auto_sweep',
          note: 'Auto-marked absent at session close',
          recordedAt: nowIso,
        }));

      return {
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? { ...s, status: 'closed' } : s
        ),
        records: [...sweepRecords, ...prev.records],
      };
    });
  };

  const handleReopenSession = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, status: 'active' } : s
      ),
    }));
  };

  const handleAddMember = (memberData: Omit<Member, 'id' | 'createdAt' | 'active'>) => {
    const newMember: Member = {
      ...memberData,
      id: `mem-${Date.now()}`,
      active: true,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      members: [newMember, ...prev.members],
      // Include newly added member in currently active matching sessions
      sessions: prev.sessions.map((s) => {
        if (s.status !== 'active') return s;
        const roleMatch =
          (s.category === 'academic' && newMember.role === 'student') ||
          (s.category === 'workforce' && newMember.role === 'employee');
        const deptMatch = s.department === 'All' || s.department === newMember.department;
        if (roleMatch && deptMatch) {
          return { ...s, expectedMemberIds: [...s.expectedMemberIds, newMember.id] };
        }
        return s;
      }),
    }));
  };

  const handleImportMembers = (
    imported: Array<Omit<Member, 'id' | 'createdAt' | 'active'>>
  ) => {
    const nowIso = new Date().toISOString();
    const created: Member[] = imported.map((item, idx) => ({
      ...item,
      id: `mem-imp-${Date.now()}-${idx}`,
      active: true,
      createdAt: nowIso,
    }));
    setState((prev) => ({
      ...prev,
      members: [...created, ...prev.members],
    }));
  };

  const handleDeleteMember = (memberId: string) => {
    setState((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== memberId),
      records: prev.records.filter((r) => r.memberId !== memberId),
      sessions: prev.sessions.map((s) => ({
        ...s,
        expectedMemberIds: s.expectedMemberIds.filter((id) => id !== memberId),
      })),
    }));
  };

  const handleUpdateSettings = (settings: WorkspaceSettings) => {
    setState((prev) => ({ ...prev, settings }));
  };

  const handleResetDemoData = () => {
    const fresh = createSeedState();
    setState(fresh);
    setSelectedSessionId(fresh.sessions[0]?.id ?? '');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const launchKioskForSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setActiveTab('kiosk');
  };

  const openSessionDetail = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setActiveTab('sessions');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Cadence
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="text-xs font-medium text-slate-900 truncate">
            {state.settings.organizationName}
          </div>
          <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {state.members.length} members · {state.sessions.filter((s) => s.status === 'active').length} live
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900">
                Cadence
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 hidden sm:inline">{state.settings.organizationName}</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNavMeta.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeTab !== 'kiosk' ? (
              <button
                type="button"
                onClick={() => setActiveTab('kiosk')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Launch Check-In Kiosk</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('sessions')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Manage Sessions</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              members={state.members}
              sessions={state.sessions}
              records={state.records}
              settings={state.settings}
              onNavigate={setActiveTab}
              onOpenSession={openSessionDetail}
              onLaunchKioskSession={launchKioskForSession}
            />
          )}

          {activeTab === 'kiosk' && (
            <KioskView
              sessions={state.sessions}
              members={state.members}
              records={state.records}
              selectedSessionId={selectedSessionId}
              lastResult={lastCheckInResult}
              onClearResult={() => setLastCheckInResult(null)}
              onSelectSession={setSelectedSessionId}
              onCheckIn={handleCheckIn}
              onViewQrPass={setQrModalMember}
            />
          )}

          {activeTab === 'sessions' && (
            <SessionsView
              sessions={state.sessions}
              members={state.members}
              records={state.records}
              selectedSessionId={selectedSessionId}
              defaultGraceMinutes={state.settings.defaultGraceMinutes}
              onSelectSession={setSelectedSessionId}
              onCreateSession={handleCreateSession}
              onOverrideStatus={handleOverrideStatus}
              onCloseAndSweepSession={handleCloseAndSweepSession}
              onReopenSession={handleReopenSession}
              onLaunchKiosk={launchKioskForSession}
            />
          )}

          {activeTab === 'directory' && (
            <DirectoryView
              members={state.members}
              records={state.records}
              settings={state.settings}
              onAddMember={handleAddMember}
              onImportMembers={handleImportMembers}
              onDeleteMember={handleDeleteMember}
              onViewQrPass={setQrModalMember}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              members={state.members}
              sessions={state.sessions}
              records={state.records}
              settings={state.settings}
              onUpdateSettings={handleUpdateSettings}
              onResetDemoData={handleResetDemoData}
            />
          )}
        </main>
      </div>

      {/* Digital QR Attendance Pass Modal */}
      <QrBadgeModal
        member={qrModalMember}
        organizationName={state.settings.organizationName}
        onClose={() => setQrModalMember(null)}
        onSimulateScan={(badgeCode) => {
          const targetSession =
            state.sessions.find((s) => s.id === selectedSessionId && s.status !== 'closed') ??
            state.sessions.find((s) => s.status === 'active') ??
            state.sessions[0];
          if (targetSession) {
            setSelectedSessionId(targetSession.id);
            setActiveTab('kiosk');
            handleCheckIn(targetSession.id, badgeCode, 'qr_scan');
          }
        }}
      />
    </div>
  );
}
