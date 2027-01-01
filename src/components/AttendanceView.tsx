import { useMemo, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import {
  ATTENDANCE_STATUSES,
  type AttendanceRecord,
  type AttendanceStatus,
  type AuthSession,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { formatMalayDate, type OverallAnalytics } from '../lib/analytics';

interface AttendanceViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
  session: AuthSession;
  onSaveProgrammeAttendance: (
    programmeId: string,
    records: Array<{
      crewId: string;
      status: AttendanceStatus;
      replacedByCrewId: string | null;
      notes: string;
    }>
  ) => void;
}

export function AttendanceView({
  state,
  analytics,
  session,
  onSaveProgrammeAttendance,
}: AttendanceViewProps) {
  const isAdmin = session.role === 'admin';
  const sortedProgrammes = useMemo(
    () => [...state.programmes].sort((a, b) => a.date.localeCompare(b.date)),
    [state.programmes]
  );

  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>(
    sortedProgrammes[0]?.id ?? ''
  );
  const [drafts, setDrafts] = useState<
    Record<string, { status: AttendanceStatus; replacedByCrewId: string; notes: string }>
  >({});
  const [savedNotice, setSavedNotice] = useState('');

  const selectedProgramme = sortedProgrammes.find((p) => p.id === selectedProgrammeId);

  const assignedCrewIds = useMemo(() => {
    const map = new Map<string, string>();
    state.assignments
      .filter((a) => a.programmeId === selectedProgrammeId)
      .forEach((a) => map.set(a.crewId, a.position));
    return map;
  }, [state.assignments, selectedProgrammeId]);

  const getRecordFor = (
    crewId: string
  ): { status: AttendanceStatus; replacedByCrewId: string; notes: string } => {
    if (drafts[crewId]) return drafts[crewId];
    const existing: AttendanceRecord | undefined = state.attendance.find(
      (r) => r.programmeId === selectedProgrammeId && r.crewId === crewId
    );
    return {
      status: existing?.status ?? 'Belum Direkod',
      replacedByCrewId: existing?.replacedByCrewId ?? '',
      notes: existing?.notes ?? '',
    };
  };

  const handleProgrammeChange = (id: string) => {
    setSelectedProgrammeId(id);
    setDrafts({});
    setSavedNotice('');
  };

  const updateField = (
    crewId: string,
    patch: Partial<{ status: AttendanceStatus; replacedByCrewId: string; notes: string }>
  ) => {
    const current = getRecordFor(crewId);
    setDrafts((prev) => ({
      ...prev,
      [crewId]: { ...current, ...patch },
    }));
    setSavedNotice('');
  };

  const handleMarkAllPresent = () => {
    const next: typeof drafts = {};
    for (const member of state.crewMembers) {
      const current = getRecordFor(member.id);
      next[member.id] = {
        ...current,
        status: 'Hadir',
        replacedByCrewId: '',
      };
    }
    setDrafts(next);
    setSavedNotice('');
  };

  const handleSave = () => {
    if (!selectedProgramme) return;
    const payload = state.crewMembers.map((member) => {
      const rec = getRecordFor(member.id);
      return {
        crewId: member.id,
        status: rec.status,
        replacedByCrewId: rec.status === 'Pengganti' && rec.replacedByCrewId ? rec.replacedByCrewId : null,
        notes: rec.notes.trim(),
      };
    });
    onSaveProgrammeAttendance(selectedProgramme.id, payload);
    setDrafts({});
    setSavedNotice('Rekod kehadiran berjaya disimpan ke pangkalan data.');
  };

  const summary = useMemo(() => {
    let hadir = 0;
    let tidakHadir = 0;
    let pengganti = 0;
    let belum = 0;
    for (const member of state.crewMembers) {
      const s = getRecordFor(member.id).status;
      if (s === 'Hadir') hadir++;
      else if (s === 'Tidak Hadir') tidakHadir++;
      else if (s === 'Pengganti') pengganti++;
      else belum++;
    }
    return { hadir, tidakHadir, pengganti, belum };
  }, [state.crewMembers, state.attendance, selectedProgrammeId, drafts]);

  // Paparan Ahli Kru (rekod sendiri sahaja)
  if (!isAdmin) {
    const myRecords = state.programmes
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((prog) => {
        const rec = state.attendance.find(
          (r) => r.programmeId === prog.id && r.crewId === session.crewId
        );
        return { prog, rec };
      });
    return (
      <div className="space-y-6 view-enter">
        <div className="border-b border-neutral-200 pb-6">
          <p className="text-xs font-medium text-[#8B6914] mb-1">Rekod Peribadi</p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Kehadiran Saya
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Status kehadiran bagi semua program TVPSS DESMIN 2027.
          </p>
        </div>
        <div className="bg-white border border-neutral-200 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
              <tr>
                <th className="py-3 px-6">Program</th>
                <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                <th className="py-3 px-4">Status Kehadiran</th>
                <th className="py-3 px-6">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {myRecords.map(({ prog, rec }) => (
                <tr key={prog.id}>
                  <td className="py-3.5 px-6 font-medium text-neutral-900">{prog.title}</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                    {formatMalayDate(prog.date)}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-neutral-800">
                    {rec?.status ?? 'Belum Direkod'}
                  </td>
                  <td className="py-3.5 px-6 text-neutral-500">{rec?.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Rekod Berasingan daripada Tugasan
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Kehadiran
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Rekod kehadiran kesemua {state.crewMembers.length} ahli kru bagi setiap program 2027.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleMarkAllPresent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Tandakan Semua Hadir
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
            Simpan Kehadiran
          </button>
        </div>
      </div>

      {/* Pilihan Program & Ringkasan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center bg-white border border-neutral-200 p-4">
        <div className="lg:col-span-6">
          <label className="block text-[11px] font-medium text-neutral-500 mb-1">
            Pilih Program
          </label>
          <select
            value={selectedProgrammeId}
            onChange={(e) => handleProgrammeChange(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
          >
            {sortedProgrammes.map((p) => (
              <option key={p.id} value={p.id}>
                {formatMalayDate(p.date)} — {p.title} ({p.status})
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-6 grid grid-cols-4 divide-x divide-neutral-200 text-center">
          <div>
            <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
              {summary.hadir}
            </p>
            <p className="text-[11px] text-neutral-500">Hadir</p>
          </div>
          <div>
            <p className="text-lg font-semibold font-mono tabular-nums text-red-700">
              {summary.tidakHadir}
            </p>
            <p className="text-[11px] text-neutral-500">Tidak Hadir</p>
          </div>
          <div>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#8B6914]">
              {summary.pengganti}
            </p>
            <p className="text-[11px] text-neutral-500">Pengganti</p>
          </div>
          <div>
            <p className="text-lg font-semibold font-mono tabular-nums text-neutral-500">
              {summary.belum}
            </p>
            <p className="text-[11px] text-neutral-500">Belum Direkod</p>
          </div>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3 bg-[#FAF8F1] border border-[#E5D7A3] text-xs text-[#6B500F]">
          {savedNotice}
        </div>
      )}

      {/* Jadual Rekod Kehadiran Program */}
      <div className="bg-white border border-neutral-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 font-medium">
              <th className="py-3 px-4 w-10 text-center">#</th>
              <th className="py-3 px-4">Nama Ahli Kru</th>
              <th className="py-3 px-4 whitespace-nowrap">Peranan Program</th>
              <th className="py-3 px-4">Status Kehadiran</th>
              <th className="py-3 px-4">Digantikan Oleh</th>
              <th className="py-3 px-4">Catatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {state.crewMembers.map((member, idx) => {
              const rec = getRecordFor(member.id);
              const assignedPos = assignedCrewIds.get(member.id);
              return (
                <tr key={member.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-400">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-3 px-4 font-medium text-neutral-900 min-w-[230px]">
                    {member.name}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#8B6914] font-medium">
                    {assignedPos ?? <span className="text-neutral-400 font-normal">Kru Umum</span>}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={rec.status}
                      onChange={(e) =>
                        updateField(member.id, {
                          status: e.target.value as AttendanceStatus,
                          replacedByCrewId:
                            e.target.value === 'Pengganti' ? rec.replacedByCrewId : '',
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
                    >
                      {ATTENDANCE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    {rec.status === 'Pengganti' ? (
                      <select
                        value={rec.replacedByCrewId}
                        onChange={(e) =>
                          updateField(member.id, { replacedByCrewId: e.target.value })
                        }
                        className="w-48 px-2.5 py-1.5 text-xs border border-[#D4AF37] bg-[#FAF8F1] focus:outline-none"
                      >
                        <option value="">-- Pilih Pengganti --</option>
                        {state.crewMembers
                          .filter((c) => c.id !== member.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <span className="text-neutral-300">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="text"
                      value={rec.notes}
                      onChange={(e) => updateField(member.id, { notes: e.target.value })}
                      placeholder="Catatan ringkas..."
                      className="w-full min-w-[160px] px-2.5 py-1.5 text-xs border border-neutral-200 focus:outline-none focus:border-[#0C0C0E]"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Ringkasan Kehadiran Individu Keseluruhan */}
      <div className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200">
          <h3 className="text-base font-semibold text-neutral-900">
            Ringkasan Kehadiran Keseluruhan 2027
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Dikira daripada semua program yang telah direkodkan kehadirannya
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
              <tr>
                <th className="py-3 px-6">Ahli Kru</th>
                <th className="py-3 px-3 text-center">Hadir</th>
                <th className="py-3 px-3 text-center">Tidak Hadir</th>
                <th className="py-3 px-3 text-center">Digantikan</th>
                <th className="py-3 px-3 text-center">Tugas Pengganti</th>
                <th className="py-3 px-6 text-right">Peratus Hadir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {analytics.crewStats.map((s) => (
                <tr key={s.crew.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-6 font-medium text-neutral-900">{s.crew.name}</td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-emerald-700">
                    {s.presentCount}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-red-700">
                    {s.absentCount}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-[#8B6914]">
                    {s.replacementCount}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-neutral-700">
                    {s.replacementDutyCount}
                  </td>
                  <td className="py-3 px-6 text-right font-mono font-semibold tabular-nums text-neutral-900">
                    {s.attendanceRecorded > 0 ? `${s.attendanceRate}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
