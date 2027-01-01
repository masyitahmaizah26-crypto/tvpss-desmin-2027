/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AuthSession,
  CrewMember,
  CrewPosition,
  IssuedCertificate,
  NavSection,
  Programme,
  TVPSSDatabaseState,
  AttendanceStatus,
} from './types/tvpss';
import { CREW_POSITIONS } from './types/tvpss';
import { computeOverallAnalytics, formatMalayDate } from './lib/analytics';
import {
  deleteCrewFromSupabase,
  deleteProgrammeFromSupabase,
  loadLocalState,
  loadSupabaseState,
  saveLocalState,
  syncAttendanceToSupabase,
  syncCertificatesToSupabase,
  syncCrewToSupabase,
  syncProgrammeToSupabase,
  syncSettingsToSupabase,
} from './lib/storage';
import { createInitialSeedState } from './lib/seedData';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { RotationSuggestion } from './lib/rotationEngine';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { ProgrammesView } from './components/ProgrammesView';
import { CrewView } from './components/CrewView';
import { RotationView } from './components/RotationView';
import { AttendanceView } from './components/AttendanceView';
import { AnalyticsView } from './components/AnalyticsView';
import { ReportsView } from './components/ReportsView';
import { CertificatesView } from './components/CertificatesView';
import { SettingsView } from './components/SettingsView';

const EMBLEM_URL = '/src/assets/images/tvpss_emblem_1798815208028.jpg';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'programmes', label: 'Jadual Program', icon: Calendar },
  { id: 'crew', label: 'Pengurusan Kru', icon: Users },
  { id: 'rotation', label: 'Auto Rotation', icon: RefreshCw, adminOnly: true },
  { id: 'attendance', label: 'Kehadiran', icon: ClipboardCheck },
  { id: 'analytics', label: 'Analisis Prestasi', icon: BarChart3 },
  { id: 'reports', label: 'Laporan', icon: FileText, adminOnly: true },
  { id: 'certificates', label: 'E-Sijil', icon: Award },
  { id: 'settings', label: 'Tetapan', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<TVPSSDatabaseState>(() => loadLocalState());
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [syncReady, setSyncReady] = useState(false);
  const [syncingLabel, setSyncingLabel] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Simpan salinan tempatan hanya untuk sesi pentadbir atau sebelum log masuk
  useEffect(() => {
    if (!isSupabaseConfigured && (!session || session.role === 'admin')) {
      saveLocalState(state);
    }
  }, [state, session]);

  // Muat turun data pusat pelayan (/api/data) selepas log masuk mod pelayan
  const fetchServerSharedData = async (token: string, currentSession: AuthSession) => {
    setLoadingCloud(true);
    setCloudError('');
    try {
      const res = await fetch('/api/data', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Gagal memuatkan data pusat pelayan.');
      }
      const payload = (await res.json()) as {
        exists: boolean;
        data: TVPSSDatabaseState | null;
        updatedAt: string | null;
      };
      if (payload.exists && payload.data) {
        setState(payload.data);
        setLastSyncedAt(payload.updatedAt);
      } else if (currentSession.role === 'admin') {
        // Mulakan storan pusat pelayan menggunakan data rasmi 11 kru & takwim 2027
        const seedRes = await fetch('/api/data', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(state),
        });
        if (seedRes.ok) {
          const saved = (await seedRes.json()) as { updatedAt?: string };
          setLastSyncedAt(saved.updatedAt ?? new Date().toISOString());
        }
      }
      setSyncReady(true);
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Gagal menyambung ke data pusat pelayan.'
      );
    } finally {
      setLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (!session || session.mode !== 'local' || !authToken) {
      setSyncReady(false);
      return;
    }
    void fetchServerSharedData(authToken, session);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.userId, authToken]);

  // Segerakkan setiap perubahan pentadbir ke storan pusat pelayan secara automatik
  useEffect(() => {
    if (!session || session.mode !== 'local' || session.role !== 'admin' || !authToken || !syncReady) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setSyncingLabel('Menyimpan...');
      try {
        const res = await fetch('/api/data', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(state),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          setCloudError(errBody.error || 'Gagal menyegerakkan data ke pelayan.');
          return;
        }
        const saved = (await res.json()) as { updatedAt?: string };
        setLastSyncedAt(saved.updatedAt ?? new Date().toISOString());
        setCloudError('');
      } catch {
        setCloudError('Sambungan pelayan terganggu semasa menyimpan data.');
      } finally {
        setSyncingLabel('');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [state, session, authToken, syncReady]);

  // Pulihkan sesi Supabase jika dikonfigurasi
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!active || !data.session?.user) return;
      const u = data.session.user;
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, display_name, crew_id')
        .eq('id', u.id)
        .maybeSingle();
      if (!active) return;
      setSession({
        userId: u.id,
        email: u.email ?? '',
        displayName: profile?.display_name || u.email || 'Pengguna TVPSS',
        role: profile?.role === 'admin' ? 'admin' : 'crew',
        crewId: profile?.crew_id ?? null,
        mode: 'supabase',
      });
    })();
    return () => {
      active = false;
    };
  }, []);

  // Muat turun data Supabase selepas log masuk dalam mod awan
  useEffect(() => {
    if (!session || session.mode !== 'supabase') return;
    let cancelled = false;
    setLoadingCloud(true);
    setCloudError('');
    loadSupabaseState()
      .then((cloudState) => {
        if (!cancelled) setState(cloudState);
      })
      .catch((err) => {
        if (!cancelled) {
          setCloudError(
            err instanceof Error
              ? err.message
              : 'Gagal menyambung ke pangkalan data Supabase.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  const analytics = useMemo(() => computeOverallAnalytics(state), [state]);

  // Carian global untuk program dan kru
  const globalResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { programmes: [], crew: [] };
    return {
      programmes: state.programmes
        .filter((p) => `${p.title} ${p.location}`.toLowerCase().includes(q))
        .slice(0, 4),
      crew: state.crewMembers
        .filter((c) => `${c.name} ${c.className ?? ''}`.toLowerCase().includes(q))
        .slice(0, 4),
    };
  }, [globalQuery, state.programmes, state.crewMembers]);

  const upcomingAlerts = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return [...state.programmes]
      .filter((p) => p.status === 'Dirancang' && p.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [state.programmes]);

  const runCloudSync = (task: Promise<void>) => {
    if (session?.mode !== 'supabase') return;
    task.catch((err) => {
      setCloudError(
        err instanceof Error
          ? `Ralat penyegerakan Supabase: ${err.message}`
          : 'Gagal menyegerakkan perubahan ke Supabase.'
      );
    });
  };

  // ---- MUTATION HANDLERS ----
  const handleSaveProgramme = (
    progInput: Omit<Programme, 'createdAt' | 'updatedAt'>,
    roleMap: Record<CrewPosition, string>,
    isManualMap: Record<CrewPosition, boolean>
  ) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const exists = prev.programmes.some((p) => p.id === progInput.id);
      const nextProgrammes = exists
        ? prev.programmes.map((p) =>
            p.id === progInput.id ? { ...p, ...progInput, updatedAt: now } : p
          )
        : [...prev.programmes, { ...progInput, createdAt: now, updatedAt: now }];

      const otherAssignments = prev.assignments.filter(
        (a) => a.programmeId !== progInput.id
      );
      const newAssignments = CREW_POSITIONS.map((pos) => ({
        id: `asg-${progInput.id}-${pos}`,
        programmeId: progInput.id,
        position: pos,
        crewId: roleMap[pos],
        isManual: isManualMap[pos],
        updatedAt: now,
      }));

      // Pastikan setiap ahli kru mempunyai rekod kehadiran lalai "Belum Direkod" untuk program baharu
      const nextAttendance = exists
        ? prev.attendance
        : [
            ...prev.attendance,
            ...prev.crewMembers.map((m) => ({
              id: `att-${progInput.id}-${m.id}`,
              programmeId: progInput.id,
              crewId: m.id,
              status: 'Belum Direkod' as AttendanceStatus,
              replacedByCrewId: null,
              notes: '',
              updatedAt: now,
            })),
          ];

      return {
        ...prev,
        programmes: nextProgrammes,
        assignments: [...otherAssignments, ...newAssignments],
        attendance: nextAttendance,
      };
    });
    runCloudSync(syncProgrammeToSupabase(progInput, roleMap, isManualMap));
  };

  const handleDeleteProgramme = (programmeId: string) => {
    setState((prev) => ({
      ...prev,
      programmes: prev.programmes.filter((p) => p.id !== programmeId),
      assignments: prev.assignments.filter((a) => a.programmeId !== programmeId),
      attendance: prev.attendance.filter((r) => r.programmeId !== programmeId),
    }));
    runCloudSync(deleteProgrammeFromSupabase(programmeId));
  };

  const handleSaveCrew = (memberInput: Omit<CrewMember, 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const exists = prev.crewMembers.some((c) => c.id === memberInput.id);
      const nextCrew = exists
        ? prev.crewMembers.map((c) =>
            c.id === memberInput.id ? { ...c, ...memberInput, updatedAt: now } : c
          )
        : [...prev.crewMembers, { ...memberInput, createdAt: now, updatedAt: now }];

      // Tambah rekod kehadiran lalai bagi program sedia ada untuk ahli baharu
      const nextAttendance = exists
        ? prev.attendance
        : [
            ...prev.attendance,
            ...prev.programmes.map((p) => ({
              id: `att-${p.id}-${memberInput.id}`,
              programmeId: p.id,
              crewId: memberInput.id,
              status: 'Belum Direkod' as AttendanceStatus,
              replacedByCrewId: null,
              notes: '',
              updatedAt: now,
            })),
          ];

      return {
        ...prev,
        crewMembers: nextCrew,
        attendance: nextAttendance,
      };
    });
    runCloudSync(syncCrewToSupabase(memberInput));
  };

  const handleDeleteCrew = (crewId: string) => {
    setState((prev) => ({
      ...prev,
      crewMembers: prev.crewMembers.filter((c) => c.id !== crewId),
      attendance: prev.attendance.filter((r) => r.crewId !== crewId),
    }));
    runCloudSync(deleteCrewFromSupabase(crewId));
  };

  const handleApplyProgrammeRotation = (
    programmeId: string,
    roleMap: Record<CrewPosition, string>,
    confirmFlag: boolean,
    isManualMap: Record<CrewPosition, boolean>
  ) => {
    const now = new Date().toISOString();
    const target = state.programmes.find((p) => p.id === programmeId);
    setState((prev) => ({
      ...prev,
      programmes: prev.programmes.map((p) =>
        p.id === programmeId
          ? { ...p, assignmentsConfirmed: confirmFlag, updatedAt: now }
          : p
      ),
      assignments: [
        ...prev.assignments.filter((a) => a.programmeId !== programmeId),
        ...CREW_POSITIONS.map((pos) => ({
          id: `asg-${programmeId}-${pos}`,
          programmeId,
          position: pos,
          crewId: roleMap[pos],
          isManual: isManualMap[pos],
          updatedAt: now,
        })),
      ],
    }));
    if (target) {
      runCloudSync(
        syncProgrammeToSupabase(
          {
            id: target.id,
            title: target.title,
            date: target.date,
            location: target.location,
            description: target.description,
            status: target.status,
            assignmentsConfirmed: confirmFlag,
          },
          roleMap,
          isManualMap
        )
      );
    }
  };

  const handleApplyBatchRotation = (results: Map<string, RotationSuggestion[]>) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const updatedIds = new Set(results.keys());
      const kept = prev.assignments.filter((a) => !updatedIds.has(a.programmeId));
      const added = [...results.entries()].flatMap(([progId, list]) =>
        list.map((s) => ({
          id: `asg-${progId}-${s.position}`,
          programmeId: progId,
          position: s.position,
          crewId: s.crewId,
          isManual: false,
          updatedAt: now,
        }))
      );
      return {
        ...prev,
        assignments: [...kept, ...added],
      };
    });
    results.forEach((list, progId) => {
      const target = state.programmes.find((p) => p.id === progId);
      if (!target) return;
      const roleMap: Record<string, string> = {};
      const manualMap: Record<string, boolean> = {};
      list.forEach((s) => {
        roleMap[s.position] = s.crewId;
        manualMap[s.position] = false;
      });
      runCloudSync(
        syncProgrammeToSupabase(
          {
            id: target.id,
            title: target.title,
            date: target.date,
            location: target.location,
            description: target.description,
            status: target.status,
            assignmentsConfirmed: target.assignmentsConfirmed,
          },
          roleMap,
          manualMap
        )
      );
    });
  };

  const handleSaveProgrammeAttendance = (
    programmeId: string,
    records: Array<{
      crewId: string;
      status: AttendanceStatus;
      replacedByCrewId: string | null;
      notes: string;
    }>
  ) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const others = prev.attendance.filter((r) => r.programmeId !== programmeId);
      const updated = records.map((rec) => ({
        id: `att-${programmeId}-${rec.crewId}`,
        programmeId,
        crewId: rec.crewId,
        status: rec.status,
        replacedByCrewId: rec.replacedByCrewId,
        notes: rec.notes,
        updatedAt: now,
      }));
      return {
        ...prev,
        attendance: [...others, ...updated],
      };
    });
    runCloudSync(syncAttendanceToSupabase(programmeId, records));
  };

  const handleRecordCertificates = (certs: IssuedCertificate[]) => {
    setState((prev) => ({
      ...prev,
      certificates: [...certs, ...prev.certificates],
    }));
    runCloudSync(syncCertificatesToSupabase(certs));
  };

  const handleDeleteCertificateLog = (certId: string) => {
    setState((prev) => ({
      ...prev,
      certificates: prev.certificates.filter((c) => c.id !== certId),
    }));
  };

  const handleSaveSettings = (settings: AppSettings) => {
    setState((prev) => ({ ...prev, settings }));
    runCloudSync(syncSettingsToSupabase(settings));
  };

  const handleRestoreBackup = (newState: TVPSSDatabaseState) => {
    setState(newState);
  };

  const handleResetSeedData = () => {
    const fresh = createInitialSeedState();
    setState(fresh);
  };

  const handleSignIn = (nextSession: AuthSession, token?: string) => {
    setSession(nextSession);
    setAuthToken(token ?? null);
  };

  const handleSignOut = async () => {
    if (session?.mode === 'supabase' && supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setAuthToken(null);
    setActiveNav('dashboard');
  };

  if (!session) {
    return <AuthGate crewMembers={state.crewMembers} onSignIn={handleSignIn} />;
  }

  const isAdmin = session.role === 'admin';
  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const currentNavLabel = NAV_ITEMS.find((i) => i.id === activeNav)?.label ?? 'Dashboard';

  const selectNav = (id: NavSection) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] text-[#171717]">
      {/* Overlay Mobile Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Hitam Obsidian */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0C0C0E] text-white flex flex-col border-r border-neutral-900 transition-transform duration-200 lg:transition-none shrink-0 ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-[252px]'
        } w-[252px] ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Identiti Jenama */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 overflow-hidden border border-[#D4AF37]/40 bg-black shrink-0">
              <img
                src={EMBLEM_URL}
                alt="TVPSS"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white tracking-wide truncate">
                  TVPSS DESMIN 2027
                </p>
                <p className="text-[10px] text-[#D4AF37] truncate">
                  Crew Management System
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="lg:hidden p-1 text-neutral-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigasi */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectNav(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#19191F] text-[#D4AF37]'
                    : 'text-neutral-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-neutral-400'}`}
                />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Profil & Kawalan Runtuh */}
        <div className="border-t border-white/10 p-3 space-y-2 shrink-0">
          {!sidebarCollapsed && (
            <div className="px-2 py-1.5">
              <p className="text-xs font-medium text-white truncate">{session.displayName}</p>
              <p className="text-[11px] text-[#D4AF37]">
                {isAdmin ? 'Pentadbir' : 'Ahli Kru'}
                {session.mode === 'local' ? ' · Storan Tempatan' : ''}
              </p>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSignOut}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-xs text-neutral-300 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap ${
                sidebarCollapsed ? 'px-2' : ''
              }`}
              title="Log keluar"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Log Keluar</span>}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Togol saiz menu sisi"
              className="hidden lg:flex items-center justify-center p-2 text-neutral-400 hover:text-white hover:bg-white/5"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Kawasan Kandungan Utama */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Bar Atas Bersih */}
        <header className="h-16 bg-white border-b border-neutral-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden p-2 text-neutral-700 hover:text-neutral-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-neutral-900 whitespace-nowrap truncate">
              {currentNavLabel}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Butang Segerak Semula Merentas Peranti */}
            {session.mode === 'local' && authToken && (
              <button
                type="button"
                onClick={() => void fetchServerSharedData(authToken, session)}
                title="Muat semula data terkini daripada pelayan"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-50 border border-neutral-200 hover:bg-white hover:border-[#0C0C0E] transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">
                  {syncingLabel || (loadingCloud ? 'Menyegerak...' : 'Segerak')}
                </span>
              </button>
            )}

            {/* Carian Global */}
            <div className="relative hidden sm:block w-56 md:w-72">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Cari program atau kru..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-neutral-50 border border-neutral-200 focus:outline-none focus:border-[#0C0C0E] focus:bg-white transition-colors"
              />
              {searchFocused && globalQuery.trim() && (
                <div className="absolute right-0 mt-1 w-80 bg-white border border-neutral-200 shadow-lg z-40 max-h-80 overflow-y-auto">
                  {globalResults.programmes.length === 0 &&
                  globalResults.crew.length === 0 ? (
                    <p className="p-4 text-xs text-neutral-500">Tiada hasil carian.</p>
                  ) : (
                    <>
                      {globalResults.programmes.length > 0 && (
                        <div className="p-2 border-b border-neutral-100">
                          <p className="px-2 py-1 text-[10px] font-semibold text-neutral-400 uppercase">
                            Program
                          </p>
                          {globalResults.programmes.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                selectNav('programmes');
                                setGlobalQuery('');
                              }}
                              className="w-full text-left px-2 py-1.5 text-xs hover:bg-neutral-50"
                            >
                              <p className="font-medium text-neutral-900 truncate">{p.title}</p>
                              <p className="text-[11px] text-neutral-500 font-mono">
                                {formatMalayDate(p.date)}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                      {globalResults.crew.length > 0 && (
                        <div className="p-2">
                          <p className="px-2 py-1 text-[10px] font-semibold text-neutral-400 uppercase">
                            Ahli Kru
                          </p>
                          {globalResults.crew.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                selectNav('crew');
                                setGlobalQuery('');
                              }}
                              className="w-full text-left px-2 py-1.5 text-xs hover:bg-neutral-50"
                            >
                              <p className="font-medium text-neutral-900 truncate">{c.name}</p>
                              {c.className && (
                                <p className="text-[11px] text-neutral-500">{c.className}</p>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Pemberitahuan Program Akan Datang */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifikasi program akan datang"
                className="relative p-2 text-neutral-600 hover:text-neutral-900 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {upcomingAlerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#D4AF37] text-[#0C0C0E] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {upcomingAlerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white border border-neutral-200 shadow-lg z-40">
                  <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-900">
                      Program Akan Datang
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-neutral-400 hover:text-neutral-900"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-100 max-h-64 overflow-y-auto">
                    {upcomingAlerts.length === 0 ? (
                      <p className="p-4 text-xs text-neutral-500">
                        Tiada program dirancang akan datang.
                      </p>
                    ) : (
                      upcomingAlerts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectNav('programmes')}
                          className="w-full text-left px-4 py-3 hover:bg-neutral-50 transition-colors"
                        >
                          <p className="text-xs font-medium text-neutral-900">{p.title}</p>
                          <p className="text-[11px] text-[#8B6914] font-mono mt-0.5">
                            {formatMalayDate(p.date)} ·{' '}
                            {p.assignmentsConfirmed ? 'Disahkan' : 'Perlu Pengesahan'}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Kandungan Halaman */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadingCloud && (
            <div className="mb-6 p-4 bg-white border border-neutral-200 text-xs text-neutral-600">
              Memuatkan rekod daripada pangkalan data Supabase...
            </div>
          )}
          {cloudError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 text-xs text-red-700">
              {cloudError}
            </div>
          )}

          {activeNav === 'dashboard' && (
            <DashboardView
              state={state}
              analytics={analytics}
              session={session}
              onNavigate={selectNav}
            />
          )}
          {activeNav === 'programmes' && (
            <ProgrammesView
              state={state}
              isAdmin={isAdmin}
              onSaveProgramme={handleSaveProgramme}
              onDeleteProgramme={handleDeleteProgramme}
            />
          )}
          {activeNav === 'crew' && (
            <CrewView
              state={state}
              analytics={analytics}
              isAdmin={isAdmin}
              onSaveCrew={handleSaveCrew}
              onDeleteCrew={handleDeleteCrew}
            />
          )}
          {activeNav === 'rotation' && isAdmin && (
            <RotationView
              state={state}
              analytics={analytics}
              isAdmin={isAdmin}
              onApplyProgrammeRotation={handleApplyProgrammeRotation}
              onApplyBatchRotation={handleApplyBatchRotation}
            />
          )}
          {activeNav === 'attendance' && (
            <AttendanceView
              state={state}
              analytics={analytics}
              session={session}
              onSaveProgrammeAttendance={handleSaveProgrammeAttendance}
            />
          )}
          {activeNav === 'analytics' && <AnalyticsView analytics={analytics} />}
          {activeNav === 'reports' && isAdmin && (
            <ReportsView state={state} analytics={analytics} />
          )}
          {activeNav === 'certificates' && (
            <CertificatesView
              state={state}
              analytics={analytics}
              session={session}
              onRecordCertificates={handleRecordCertificates}
              onDeleteCertificateLog={handleDeleteCertificateLog}
            />
          )}
          {activeNav === 'settings' && (
            <SettingsView
              state={state}
              isAdmin={isAdmin}
              authToken={authToken}
              lastSyncedAt={lastSyncedAt}
              onSaveSettings={handleSaveSettings}
              onRestoreBackup={handleRestoreBackup}
              onResetSeedData={handleResetSeedData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
