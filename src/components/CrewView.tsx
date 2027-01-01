import { useMemo, useState } from 'react';
import {
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CREW_POSITIONS,
  type CrewMember,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { formatMalayDate, type OverallAnalytics } from '../lib/analytics';
import { ConfirmDialog } from './ConfirmDialog';

interface CrewViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
  isAdmin: boolean;
  onSaveCrew: (member: Omit<CrewMember, 'createdAt' | 'updatedAt'>) => void;
  onDeleteCrew: (crewId: string) => void;
}

export function CrewView({
  state,
  analytics,
  isAdmin,
  onSaveCrew,
  onDeleteCrew,
}: CrewViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CrewMember | null>(null);
  const [profileMember, setProfileMember] = useState<CrewMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrewMember | null>(null);
  const [blockedDeleteMsg, setBlockedDeleteMsg] = useState<string>('');

  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');

  const statByCrew = useMemo(
    () => new Map(analytics.crewStats.map((s) => [s.crew.id, s])),
    [analytics.crewStats]
  );

  const filteredCrew = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.crewMembers.filter((m) => {
      if (statusFilter === 'active' && !m.active) return false;
      if (statusFilter === 'inactive' && m.active) return false;
      if (q) {
        const hay = `${m.name} ${m.className ?? ''} ${m.email ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.crewMembers, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setFormName('');
    setFormClass('');
    setFormEmail('');
    setFormPhone('');
    setFormActive(true);
    setFormNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (member: CrewMember) => {
    setEditing(member);
    setFormName(member.name);
    setFormClass(member.className ?? '');
    setFormEmail(member.email ?? '');
    setFormPhone(member.phone ?? '');
    setFormActive(member.active);
    setFormNotes(member.notes ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formName.trim().length < 2) {
      setFormError('Nama penuh ahli kru mestilah sekurang-kurangnya 2 aksara.');
      return;
    }
    onSaveCrew({
      id: editing?.id ?? `crew-${Date.now()}`,
      name: formName.trim().toUpperCase(),
      className: formClass.trim(),
      email: formEmail.trim(),
      phone: formPhone.trim(),
      active: formActive,
      joinedYear: editing?.joinedYear ?? state.settings.academicYear,
      notes: formNotes.trim(),
    });
    setModalOpen(false);
  };

  const attemptDelete = (member: CrewMember) => {
    const hasAssignments = state.assignments.some((a) => a.crewId === member.id);
    const hasRecordedAttendance = state.attendance.some(
      (r) =>
        (r.crewId === member.id && r.status !== 'Belum Direkod') ||
        r.replacedByCrewId === member.id
    );
    if (hasAssignments || hasRecordedAttendance) {
      setBlockedDeleteMsg(
        `"${member.name}" tidak boleh dipadam kerana masih mempunyai rekod tugasan atau kehadiran sedia ada. Anda boleh menandakan statusnya sebagai Tidak Aktif untuk mengekalkan integriti sejarah.`
      );
      return;
    }
    setDeleteTarget(member);
  };

  const profileStat = profileMember ? statByCrew.get(profileMember.id) : null;
  const profileHistory = useMemo(() => {
    if (!profileMember) return [];
    return state.assignments
      .filter((a) => a.crewId === profileMember.id)
      .map((a) => ({
        assignment: a,
        programme: state.programmes.find((p) => p.id === a.programmeId),
      }))
      .filter((x) => Boolean(x.programme))
      .sort((a, b) => a.programme!.date.localeCompare(b.programme!.date));
  }, [profileMember, state.assignments, state.programmes]);

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Pangkalan Data Kru · {state.crewMembers.length} Ahli
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Pengurusan Kru
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Senarai rasmi ahli kru TVPSS DESMIN 2027 berserta sejarah tugasan individu.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Tambah Kru
          </button>
        )}
      </div>

      {/* Penapis */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama ahli kru atau kelas..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
          />
        </div>
        <div className="inline-flex border border-neutral-300 bg-white self-start">
          {(
            [
              ['all', 'Semua'],
              ['active', 'Aktif'],
              ['inactive', 'Tidak Aktif'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-[#0C0C0E] text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Jadual Ahli Kru */}
      <div className="bg-white border border-neutral-200 overflow-hidden">
        {filteredCrew.length === 0 ? (
          <div className="p-12 text-center text-sm text-neutral-500">
            Tiada ahli kru sepadan dengan carian anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">Nama Penuh</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Jumlah</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Foto</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Video</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Wartawan</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Editor</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Kehadiran</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {filteredCrew.map((member, index) => {
                  const s = statByCrew.get(member.id);
                  return (
                    <tr key={member.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3.5 px-4 text-center font-mono tabular-nums text-neutral-400">
                        {String(index + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4 min-w-[240px]">
                        <p className="font-semibold text-neutral-900">{member.name}</p>
                        {member.className && (
                          <p className="text-neutral-500 mt-0.5">{member.className}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono font-semibold tabular-nums text-neutral-900">
                        {s?.totalAssignments ?? 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-neutral-600">
                        {s?.positionCounts.Jurugambar ?? 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-neutral-600">
                        {s?.positionCounts.Juruvideo ?? 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-neutral-600">
                        {s?.positionCounts.Wartawan ?? 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-neutral-600">
                        {s?.positionCounts.Editor ?? 0}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono tabular-nums text-neutral-800">
                        {s && s.attendanceRecorded > 0 ? `${s.attendanceRate}%` : '—'}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            member.active ? 'text-emerald-700' : 'text-neutral-400'
                          }`}
                        >
                          {member.active ? 'Aktif' : 'Tidak Aktif'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setProfileMember(member)}
                            title="Lihat profil"
                            className="p-1.5 text-neutral-500 hover:text-[#8B6914] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(member)}
                                title="Sunting kru"
                                className="p-1.5 text-neutral-500 hover:text-neutral-900 transition-colors"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => attemptDelete(member)}
                                title="Padam kru"
                                className="p-1.5 text-neutral-400 hover:text-red-700 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Sunting Kru */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-neutral-200 shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0C0C0E] text-white">
              <h3 className="text-base font-semibold">
                {editing ? 'Sunting Maklumat Kru' : 'Daftar Ahli Kru Baharu'}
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
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Penuh *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: AHMAD BIN ALI"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Tingkatan / Kelas
                  </label>
                  <input
                    type="text"
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value)}
                    placeholder="Contoh: 5 Al-Farabi"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    E-mel
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="nama@moe-dl.edu.my"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Kemahiran tambahan atau maklumat penyelarasan..."
                  className="w-full px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="accent-[#0C0C0E]"
                />
                Ahli aktif (disertakan dalam algoritma penggiliran automatik)
              </label>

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
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Profil & Sejarah Tugasan Kru */}
      {profileMember && profileStat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-neutral-200 shadow-2xl my-8">
            <div className="flex items-start justify-between px-6 py-5 bg-[#0C0C0E] text-white">
              <div>
                <p className="text-xs text-[#D4AF37] mb-1">Profil Ahli Kru · {profileMember.joinedYear}</p>
                <h3 className="text-lg font-semibold leading-snug">{profileMember.name}</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  {profileMember.className || 'Kelas belum ditetapkan'} ·{' '}
                  {profileMember.active ? 'Aktif' : 'Tidak Aktif'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileMember(null)}
                aria-label="Tutup"
                className="p-1 text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-5 border border-neutral-200 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200">
                <div className="p-3 text-center">
                  <p className="text-xl font-semibold font-mono tabular-nums text-neutral-900">
                    {profileStat.totalAssignments}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Jumlah</p>
                </div>
                {CREW_POSITIONS.map((pos) => (
                  <div key={pos} className="p-3 text-center">
                    <p className="text-xl font-semibold font-mono tabular-nums text-neutral-900">
                      {profileStat.positionCounts[pos]}
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">{pos}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs text-neutral-600 pb-4 border-b border-neutral-200 tabular-nums">
                <span>Hadir: <strong className="text-neutral-900">{profileStat.presentCount}</strong></span>
                <span>Tidak Hadir: <strong className="text-neutral-900">{profileStat.absentCount}</strong></span>
                <span>Digantikan: <strong className="text-neutral-900">{profileStat.replacementCount}</strong></span>
                <span>Tugas Pengganti: <strong className="text-neutral-900">{profileStat.replacementDutyCount}</strong></span>
                <span>
                  Peratus Kehadiran:{' '}
                  <strong className="text-[#8B6914]">
                    {profileStat.attendanceRecorded > 0 ? `${profileStat.attendanceRate}%` : '—'}
                  </strong>
                </span>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-neutral-900 mb-3">
                  Sejarah Tugasan ({profileHistory.length})
                </h4>
                {profileHistory.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-4">
                    Belum ada sejarah tugasan bagi ahli ini.
                  </p>
                ) : (
                  <div className="border border-neutral-200 max-h-60 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-4">Program</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Tarikh</th>
                          <th className="py-2.5 px-3">Jawatan</th>
                          <th className="py-2.5 px-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {profileHistory.map(({ assignment, programme }) => (
                          <tr key={assignment.id}>
                            <td className="py-2.5 px-4 font-medium text-neutral-900">
                              {programme!.title}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                              {formatMalayDate(programme!.date)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#8B6914]">
                              {assignment.position}
                            </td>
                            <td className="py-2.5 px-4 text-right text-neutral-600">
                              {programme!.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Halangan Padam (Lindungi Integriti Data) */}
      <ConfirmDialog
        open={Boolean(blockedDeleteMsg)}
        title="Pemadaman Disekat"
        description={blockedDeleteMsg}
        confirmLabel="Faham"
        cancelLabel="Tutup"
        variant="warning"
        onCancel={() => setBlockedDeleteMsg('')}
        onConfirm={() => setBlockedDeleteMsg('')}
      />

      {/* Dialog Pengesahan Padam */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Padam Ahli Kru"
        description={`Adakah anda pasti mahu memadam rekod "${deleteTarget?.name ?? ''}" secara kekal?`}
        confirmLabel="Padam"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteCrew(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
