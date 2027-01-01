import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit2,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CREW_POSITIONS,
  PROGRAMME_STATUSES,
  type Assignment,
  type CrewPosition,
  type Programme,
  type ProgrammeStatus,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { formatMalayDate, MONTH_FULL_NAMES_MS } from '../lib/analytics';
import { generateFairRotation } from '../lib/rotationEngine';
import { ConfirmDialog } from './ConfirmDialog';

interface ProgrammesViewProps {
  state: TVPSSDatabaseState;
  isAdmin: boolean;
  onSaveProgramme: (
    programme: Omit<Programme, 'createdAt' | 'updatedAt'>,
    roleMap: Record<CrewPosition, string>,
    isManualMap: Record<CrewPosition, boolean>
  ) => void;
  onDeleteProgramme: (programmeId: string) => void;
}

export function ProgrammesView({
  state,
  isAdmin,
  onSaveProgramme,
  onDeleteProgramme,
}: ProgrammesViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [calMonth, setCalMonth] = useState<number>(0); // 0 = Jan 2027

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProgramme, setEditingProgramme] = useState<Programme | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState('2027-05-01');
  const [formLocation, setFormLocation] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState<ProgrammeStatus>('Dirancang');
  const [formConfirmed, setFormConfirmed] = useState(false);
  const [roleMap, setRoleMap] = useState<Record<CrewPosition, string>>({
    Jurugambar: '',
    Juruvideo: '',
    Wartawan: '',
    Editor: '',
  });
  const [isManualMap, setIsManualMap] = useState<Record<CrewPosition, boolean>>({
    Jurugambar: false,
    Juruvideo: false,
    Wartawan: false,
    Editor: false,
  });
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Programme | null>(null);

  const crewMap = useMemo(
    () => new Map(state.crewMembers.map((c) => [c.id, c])),
    [state.crewMembers]
  );

  const activeCrew = useMemo(
    () => state.crewMembers.filter((c) => c.active),
    [state.crewMembers]
  );

  const filteredProgrammes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.programmes]
      .filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (monthFilter !== 'all') {
          const m = parseInt(p.date.split('-')[1] || '0', 10) - 1;
          if (String(m) !== monthFilter) return false;
        }
        if (q) {
          const hay = `${p.title} ${p.location} ${p.description} ${p.date}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [state.programmes, search, monthFilter, statusFilter]);

  const openCreateModal = () => {
    const defaultDate = '2027-05-01';
    const tempProg: Programme = {
      id: `prog-${Date.now()}`,
      title: '',
      date: defaultDate,
      location: '',
      description: '',
      status: 'Dirancang',
      assignmentsConfirmed: false,
      createdAt: '',
      updatedAt: '',
    };
    setEditingProgramme(null);
    setFormTitle('');
    setFormDate(defaultDate);
    setFormLocation('');
    setFormDescription('');
    setFormStatus('Dirancang');
    setFormConfirmed(false);
    setFormError('');

    try {
      const suggestions = generateFairRotation(tempProg, {
        programmes: state.programmes,
        assignments: state.assignments,
        crewMembers: state.crewMembers,
      });
      const nextRoles: Record<CrewPosition, string> = {
        Jurugambar: '',
        Juruvideo: '',
        Wartawan: '',
        Editor: '',
      };
      suggestions.forEach((s) => {
        nextRoles[s.position] = s.crewId;
      });
      setRoleMap(nextRoles);
    } catch {
      setRoleMap({
        Jurugambar: activeCrew[0]?.id ?? '',
        Juruvideo: activeCrew[1]?.id ?? '',
        Wartawan: activeCrew[2]?.id ?? '',
        Editor: activeCrew[3]?.id ?? '',
      });
    }
    setIsManualMap({ Jurugambar: false, Juruvideo: false, Wartawan: false, Editor: false });
    setModalOpen(true);
  };

  const openEditModal = (prog: Programme) => {
    setEditingProgramme(prog);
    setFormTitle(prog.title);
    setFormDate(prog.date);
    setFormLocation(prog.location);
    setFormDescription(prog.description);
    setFormStatus(prog.status);
    setFormConfirmed(prog.assignmentsConfirmed);
    setFormError('');

    const existing = state.assignments.filter((a) => a.programmeId === prog.id);
    const nextRoles: Record<CrewPosition, string> = {
      Jurugambar: '',
      Juruvideo: '',
      Wartawan: '',
      Editor: '',
    };
    const nextManual: Record<CrewPosition, boolean> = {
      Jurugambar: false,
      Juruvideo: false,
      Wartawan: false,
      Editor: false,
    };
    existing.forEach((a) => {
      nextRoles[a.position] = a.crewId;
      nextManual[a.position] = a.isManual;
    });
    setRoleMap(nextRoles);
    setIsManualMap(nextManual);
    setModalOpen(true);
  };

  const handleAutoSuggestInModal = () => {
    try {
      const dummyProg: Programme = {
        id: editingProgramme?.id ?? `tmp-${Date.now()}`,
        title: formTitle,
        date: formDate,
        location: formLocation,
        description: formDescription,
        status: formStatus,
        assignmentsConfirmed: formConfirmed,
        createdAt: '',
        updatedAt: '',
      };
      const suggestions = generateFairRotation(dummyProg, {
        programmes: state.programmes,
        assignments: state.assignments,
        crewMembers: state.crewMembers,
      });
      const next: Record<CrewPosition, string> = {
        Jurugambar: '',
        Juruvideo: '',
        Wartawan: '',
        Editor: '',
      };
      suggestions.forEach((s) => {
        next[s.position] = s.crewId;
      });
      setRoleMap(next);
      setIsManualMap({ Jurugambar: false, Juruvideo: false, Wartawan: false, Editor: false });
      setFormError('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menjana cadangan.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Sila masukkan nama program.');
      return;
    }
    if (!formDate) {
      setFormError('Sila pilih tarikh program.');
      return;
    }

    const picked = CREW_POSITIONS.map((p) => roleMap[p]);
    if (picked.some((id) => !id)) {
      setFormError('Setiap program wajib mempunyai tepat seorang kru bagi keempat-empat jawatan.');
      return;
    }
    if (new Set(picked).size !== CREW_POSITIONS.length) {
      setFormError(
        'Seorang ahli kru tidak boleh memegang lebih daripada satu jawatan dalam program yang sama.'
      );
      return;
    }

    onSaveProgramme(
      {
        id: editingProgramme?.id ?? `prog-${Date.now()}`,
        title: formTitle.trim(),
        date: formDate,
        location: formLocation.trim(),
        description: formDescription.trim(),
        status: formStatus,
        assignmentsConfirmed: formConfirmed,
      },
      roleMap,
      isManualMap
    );
    setModalOpen(false);
  };

  // Bina grid kalendar untuk tahun 2027
  const calendarCells = useMemo(() => {
    const year = state.settings.academicYear;
    const firstDay = new Date(year, calMonth, 1).getDay(); // 0=Ahad
    const daysInMonth = new Date(year, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null; events: Programme[] }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateStr: null, events: [] });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const events = state.programmes.filter((p) => p.date === dateStr);
      cells.push({ day, dateStr, events });
    }
    return cells;
  }, [calMonth, state.programmes, state.settings.academicYear]);

  const getRoleName = (progId: string, pos: CrewPosition): string => {
    const asg: Assignment | undefined = state.assignments.find(
      (a) => a.programmeId === progId && a.position === pos
    );
    if (!asg) return '—';
    return crewMap.get(asg.crewId)?.name ?? '—';
  };

  const statusTextColor = (status: ProgrammeStatus) => {
    if (status === 'Selesai') return 'text-emerald-700';
    if (status === 'Ditangguhkan') return 'text-red-700';
    return 'text-[#8B6914]';
  };

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Takwim Produksi · {state.settings.academicYear}
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Jadual Program
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Urus semua aktiviti TVPSS beserta agihan empat jawatan produksi wajib.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-[#0C0C0E] text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Jadual
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-[#0C0C0E] text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Kalendar
            </button>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tambah Program
            </button>
          )}
        </div>
      </div>

      {/* Penapis */}
      {viewMode === 'table' && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama program, lokasi atau keterangan..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Tapis bulan"
            className="px-3 py-2 text-sm bg-white border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
          >
            <option value="all">Semua Bulan</option>
            {MONTH_FULL_NAMES_MS.map((m, idx) => (
              <option key={m} value={String(idx)}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Tapis status"
            className="px-3 py-2 text-sm bg-white border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
          >
            <option value="all">Semua Status</option>
            {PROGRAMME_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Paparan Jadual */}
      {viewMode === 'table' ? (
        <div className="bg-white border border-neutral-200 overflow-hidden">
          {filteredProgrammes.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-neutral-800">Tiada program ditemui</p>
              <p className="text-xs text-neutral-500 mt-1">
                Cuba ubah penapis carian atau tambah program baharu untuk tahun 2027.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                    <th className="py-3 px-5">Program</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4">Jurugambar</th>
                    <th className="py-3 px-4">Juruvideo</th>
                    <th className="py-3 px-4">Wartawan</th>
                    <th className="py-3 px-4">Editor</th>
                    {isAdmin && (
                      <th className="py-3 px-5 text-right whitespace-nowrap">Tindakan</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {filteredProgrammes.map((prog) => (
                    <tr key={prog.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3.5 px-5 min-w-[230px]">
                        <p className="font-semibold text-neutral-900">{prog.title}</p>
                        <p className="text-neutral-500 mt-0.5">
                          {prog.location || 'Lokasi belum ditetapkan'}
                          {prog.assignmentsConfirmed ? ' · Tugasan disahkan' : ' · Cadangan'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-700 whitespace-nowrap">
                        {formatMalayDate(prog.date)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`font-semibold ${statusTextColor(prog.status)}`}>
                          {prog.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-neutral-700 min-w-[140px]">
                        {getRoleName(prog.id, 'Jurugambar')}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-700 min-w-[140px]">
                        {getRoleName(prog.id, 'Juruvideo')}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-700 min-w-[140px]">
                        {getRoleName(prog.id, 'Wartawan')}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-700 min-w-[140px]">
                        {getRoleName(prog.id, 'Editor')}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(prog)}
                              title="Sunting program"
                              className="p-1.5 text-neutral-500 hover:text-neutral-900 transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(prog)}
                              title="Padam program"
                              className="p-1.5 text-neutral-400 hover:text-red-700 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Paparan Kalendar 2027 */
        <div className="bg-white border border-neutral-200">
          <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
            <button
              type="button"
              onClick={() => setCalMonth((m) => (m === 0 ? 11 : m - 1))}
              aria-label="Bulan sebelumnya"
              className="p-2 border border-neutral-200 hover:bg-neutral-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="text-base font-semibold text-neutral-900">
              {MONTH_FULL_NAMES_MS[calMonth]} {state.settings.academicYear}
            </h3>
            <button
              type="button"
              onClick={() => setCalMonth((m) => (m === 11 ? 0 : m + 1))}
              aria-label="Bulan seterusnya"
              className="p-2 border border-neutral-200 hover:bg-neutral-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
            {['Aha', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'].map((d) => (
              <div key={d} className="py-2.5 px-2 text-center">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-neutral-100">
            {calendarCells.map((cell, idx) => (
              <div
                key={idx}
                className={`min-h-[96px] p-2 ${cell.day ? 'bg-white' : 'bg-neutral-50/60'}`}
              >
                {cell.day && (
                  <>
                    <span className="text-xs font-mono tabular-nums text-neutral-500">
                      {cell.day}
                    </span>
                    <div className="mt-1.5 space-y-1">
                      {cell.events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => (isAdmin ? openEditModal(ev) : undefined)}
                          className="w-full text-left px-2 py-1 text-[11px] leading-snug bg-[#FAF8F1] border border-[#E5D7A3] text-neutral-900 hover:bg-[#0C0C0E] hover:text-white transition-colors"
                        >
                          <span className="font-semibold block truncate">{ev.title}</span>
                          <span className="text-[10px] opacity-75">{ev.status}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Tambah / Sunting Program */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-neutral-200 shadow-2xl my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-[#0C0C0E] text-white">
              <h3 className="text-base font-semibold">
                {editingProgramme ? 'Sunting Program' : 'Tambah Program Baharu'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="p-1 text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nama Program *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Contoh: Kejohanan Sukan Tahunan 2027"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Tarikh Program *
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 font-mono focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as ProgrammeStatus)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
                  >
                    {PROGRAMME_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Lokasi (Pilihan)
                  </label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="Contoh: Dewan Gemilang"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Keterangan Program
                  </label>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Ringkasan liputan dan keperluan peralatan..."
                    className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
              </div>

              {/* 4 Jawatan Produksi Wajib */}
              <div className="pt-4 border-t border-neutral-200">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-neutral-900">
                      Empat Jawatan Produksi Wajib
                    </h4>
                    <p className="text-xs text-neutral-500">
                      Setiap jawatan mesti diisi oleh ahli kru yang berbeza.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoSuggestInModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FAF8F1] border border-[#D4AF37] text-[#8B6914] hover:bg-[#D4AF37] hover:text-[#0C0C0E] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Cadang Automatik
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CREW_POSITIONS.map((pos) => (
                    <div key={pos}>
                      <label className="block text-xs font-medium text-neutral-700 mb-1">
                        {pos} *
                      </label>
                      <select
                        value={roleMap[pos]}
                        onChange={(e) => {
                          setRoleMap((prev) => ({ ...prev, [pos]: e.target.value }));
                          setIsManualMap((prev) => ({ ...prev, [pos]: true }));
                        }}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
                      >
                        <option value="">-- Pilih Kru --</option>
                        {state.crewMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {!m.active ? '(Tidak Aktif)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <label className="mt-4 flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formConfirmed}
                    onChange={(e) => setFormConfirmed(e.target.checked)}
                    className="accent-[#0C0C0E]"
                  />
                  Sahkan agihan tugasan (melindungi daripada penggiliran semula tanpa pengesahan)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800"
                >
                  {editingProgramme ? 'Simpan Perubahan' : 'Cipta Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Padam Program"
        description={`Adakah anda pasti mahu memadam program "${deleteTarget?.title ?? ''}"? Semua rekod tugasan dan kehadiran bagi program ini akan turut dipadamkan.`}
        confirmLabel="Padam Program"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProgramme(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
