import { useMemo, useState } from 'react';
import { Check, Lock, RefreshCw, ShieldCheck, Unlock } from 'lucide-react';
import {
  CREW_POSITIONS,
  type Assignment,
  type CrewPosition,
  type Programme,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { formatMalayDate, type OverallAnalytics } from '../lib/analytics';
import {
  generateBatchRotation,
  generateFairRotation,
  type RotationSuggestion,
} from '../lib/rotationEngine';
import { ConfirmDialog } from './ConfirmDialog';

interface RotationViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
  isAdmin: boolean;
  onApplyProgrammeRotation: (
    programmeId: string,
    roleMap: Record<CrewPosition, string>,
    confirmFlag: boolean,
    isManualMap: Record<CrewPosition, boolean>
  ) => void;
  onApplyBatchRotation: (
    results: Map<string, RotationSuggestion[]>
  ) => void;
}

export function RotationView({
  state,
  analytics,
  isAdmin,
  onApplyProgrammeRotation,
  onApplyBatchRotation,
}: RotationViewProps) {
  const sortedProgrammes = useMemo(
    () => [...state.programmes].sort((a, b) => a.date.localeCompare(b.date)),
    [state.programmes]
  );

  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>(
    sortedProgrammes.find((p) => !p.assignmentsConfirmed)?.id ?? sortedProgrammes[0]?.id ?? ''
  );
  const [pendingSuggestions, setPendingSuggestions] = useState<RotationSuggestion[] | null>(null);
  const [draftRoleMap, setDraftRoleMap] = useState<Record<CrewPosition, string> | null>(null);
  const [draftManual, setDraftManual] = useState<Record<CrewPosition, boolean>>({
    Jurugambar: false,
    Juruvideo: false,
    Wartawan: false,
    Editor: false,
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);

  const selectedProgramme: Programme | undefined = sortedProgrammes.find(
    (p) => p.id === selectedProgrammeId
  );

  const crewMap = useMemo(
    () => new Map(state.crewMembers.map((c) => [c.id, c])),
    [state.crewMembers]
  );

  const currentAssignments = useMemo(() => {
    if (!selectedProgramme) return [];
    return state.assignments.filter((a) => a.programmeId === selectedProgramme.id);
  }, [selectedProgramme, state.assignments]);

  const selectProgramme = (id: string) => {
    setSelectedProgrammeId(id);
    setPendingSuggestions(null);
    setDraftRoleMap(null);
    setDraftManual({ Jurugambar: false, Juruvideo: false, Wartawan: false, Editor: false });
    setError('');
    setNotice('');
  };

  const runSingleSuggestion = (forceOverwrite = false) => {
    if (!selectedProgramme) return;
    if (selectedProgramme.assignmentsConfirmed && !forceOverwrite) {
      setConfirmOverwriteOpen(true);
      return;
    }
    setError('');
    setNotice('');
    try {
      const suggestions = generateFairRotation(selectedProgramme, {
        programmes: state.programmes,
        assignments: state.assignments,
        crewMembers: state.crewMembers,
      });
      setPendingSuggestions(suggestions);
      const map: Record<CrewPosition, string> = {
        Jurugambar: '',
        Juruvideo: '',
        Wartawan: '',
        Editor: '',
      };
      suggestions.forEach((s) => {
        map[s.position] = s.crewId;
      });
      setDraftRoleMap(map);
      setDraftManual({ Jurugambar: false, Juruvideo: false, Wartawan: false, Editor: false });
      setNotice('Cadangan penggiliran adil berjaya dijana. Semak sebelum mengesahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana penggiliran.');
    }
  };

  const handleConfirmSave = (markConfirmed: boolean) => {
    if (!selectedProgramme || !draftRoleMap) return;
    const picked = CREW_POSITIONS.map((p) => draftRoleMap[p]);
    if (picked.some((id) => !id)) {
      setError('Kesemua 4 jawatan wajib diisi.');
      return;
    }
    if (new Set(picked).size !== CREW_POSITIONS.length) {
      setError('Tiada ahli kru boleh memegang dua jawatan dalam program yang sama.');
      return;
    }
    onApplyProgrammeRotation(selectedProgramme.id, draftRoleMap, markConfirmed, draftManual);
    setPendingSuggestions(null);
    setDraftRoleMap(null);
    setError('');
    setNotice(
      markConfirmed
        ? 'Agihan tugasan telah disimpan dan disahkan.'
        : 'Cadangan agihan tugasan telah disimpan.'
    );
  };

  const handleBatchUnconfirmed = () => {
    const targets = sortedProgrammes.filter((p) => !p.assignmentsConfirmed);
    if (targets.length === 0) {
      setNotice('Semua program sudah disahkan. Tiada program belum disahkan untuk dijana semula.');
      setConfirmBatchOpen(false);
      return;
    }
    try {
      const results = generateBatchRotation(
        targets,
        state.programmes,
        state.assignments,
        state.crewMembers,
        true
      );
      onApplyBatchRotation(results);
      setNotice(
        `Penggiliran pukal selesai untuk ${results.size} program yang belum disahkan. Rekod disahkan tidak disentuh.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana penggiliran pukal.');
    }
    setConfirmBatchOpen(false);
  };

  const getExistingAssignment = (pos: CrewPosition): Assignment | undefined =>
    currentAssignments.find((a) => a.position === pos);

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Algoritma Agihan Adil · {analytics.activeCrew} Ahli Aktif
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Auto Rotation
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Mengagihkan empat jawatan produksi secara saksama berdasarkan sejarah tugasan sebenar.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setConfirmBatchOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            Jana Pukal (Belum Disahkan)
          </button>
        )}
      </div>

      {/* Ringkasan Keadilan Semasa */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-neutral-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-neutral-200">
        <div className="p-5">
          <p className="text-xs text-neutral-500">Indeks Keseimbangan</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
            {analytics.fairness.fairnessScore}%
          </p>
          <p className="text-xs text-[#8B6914] font-medium mt-0.5">
            {analytics.fairness.indicatorLabel}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-neutral-500">Varians Tugasan</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
            {analytics.fairness.variance}
          </p>
          <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
            Sisihan piawai: {analytics.fairness.stdDev}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-neutral-500">Julat Tertinggi – Terendah</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
            {analytics.fairness.rangeDiff}
          </p>
          <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
            Purata: {analytics.fairness.meanAssignments} / ahli
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-neutral-500">Program Disahkan</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
            {state.programmes.filter((p) => p.assignmentsConfirmed).length}
            <span className="text-sm text-neutral-400 font-normal">
              {' '}/ {state.programmes.length}
            </span>
          </p>
          <p className="text-xs text-neutral-500 mt-0.5">Dilindungi daripada tulis ganti</p>
        </div>
      </div>

      {/* Pilihan Program & Cadangan Penggiliran */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-neutral-200 max-h-[540px] flex flex-col">
          <div className="px-4 py-3 border-b border-neutral-200 bg-neutral-50">
            <h3 className="text-xs font-semibold text-neutral-700">Pilih Program</h3>
          </div>
          <div className="divide-y divide-neutral-100 overflow-y-auto">
            {sortedProgrammes.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProgramme(p.id)}
                className={`w-full text-left px-4 py-3 transition-colors ${
                  selectedProgrammeId === p.id
                    ? 'bg-[#0C0C0E] text-white'
                    : 'hover:bg-neutral-50 text-neutral-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold leading-snug">{p.title}</span>
                  {p.assignmentsConfirmed ? (
                    <Lock
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        selectedProgrammeId === p.id ? 'text-[#D4AF37]' : 'text-emerald-700'
                      }`}
                    />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-40" />
                  )}
                </div>
                <p
                  className={`text-[11px] font-mono tabular-nums mt-1 ${
                    selectedProgrammeId === p.id ? 'text-neutral-300' : 'text-neutral-500'
                  }`}
                >
                  {formatMalayDate(p.date)} · {p.status}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-neutral-200">
          {!selectedProgramme ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              Tiada program dipilih.
            </div>
          ) : (
            <div className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-neutral-200 pb-4">
                <div>
                  <p className="text-xs font-medium text-[#8B6914]">
                    {formatMalayDate(selectedProgramme.date)} ·{' '}
                    {selectedProgramme.assignmentsConfirmed
                      ? 'Telah Disahkan'
                      : 'Belum Disahkan'}
                  </p>
                  <h3 className="text-lg font-semibold text-neutral-900 mt-1">
                    {selectedProgramme.title}
                  </h3>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => runSingleSuggestion(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] transition-colors whitespace-nowrap shrink-0 self-start"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Jana Cadangan Adil
                  </button>
                )}
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-3 bg-[#FAF8F1] border border-[#E5D7A3] text-xs text-[#6B500F]">
                  {notice}
                </div>
              )}

              <div className="divide-y divide-neutral-100 border border-neutral-200">
                {CREW_POSITIONS.map((pos) => {
                  const existing = getExistingAssignment(pos);
                  const suggestion = pendingSuggestions?.find((s) => s.position === pos);
                  const displayCrewId = draftRoleMap?.[pos] ?? existing?.crewId ?? '';
                  const member = crewMap.get(displayCrewId);

                  return (
                    <div
                      key={pos}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#8B6914]">{pos}</p>
                        {!draftRoleMap && (
                          <p className="text-sm font-medium text-neutral-900 mt-0.5">
                            {member?.name ?? 'Belum Ditetapkan'}
                          </p>
                        )}
                        {suggestion ? (
                          <p className="text-[11px] text-neutral-500 mt-1">
                            Sebab pemilihan: {suggestion.reason}
                          </p>
                        ) : existing?.isManual ? (
                          <p className="text-[11px] text-neutral-500 mt-1">
                            Ditetapkan secara manual oleh pentadbir
                          </p>
                        ) : null}
                      </div>

                      {draftRoleMap && isAdmin && (
                        <select
                          value={draftRoleMap[pos]}
                          onChange={(e) => {
                            setDraftRoleMap((prev) =>
                              prev ? { ...prev, [pos]: e.target.value } : prev
                            );
                            setDraftManual((prev) => ({ ...prev, [pos]: true }));
                          }}
                          className="w-full sm:w-72 px-3 py-2 text-xs border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E] shrink-0"
                        >
                          {state.crewMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>

              {draftRoleMap && isAdmin && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftRoleMap(null);
                      setPendingSuggestions(null);
                      setNotice('');
                    }}
                    className="px-4 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50"
                  >
                    Batal Cadangan
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSave(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-100"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSave(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Simpan &amp; Sahkan
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Matriks Agihan Semasa Semua Ahli Kru */}
      <div className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200">
          <h3 className="text-base font-semibold text-neutral-900">
            Matriks Taburan Tugasan Mengikut Ahli
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Perbandingan masa nyata jumlah tugasan keseluruhan dan mengikut jawatan
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-500 font-medium">
                <th className="py-3 px-6">Nama Ahli Kru</th>
                <th className="py-3 px-4 text-center">Jurugambar</th>
                <th className="py-3 px-4 text-center">Juruvideo</th>
                <th className="py-3 px-4 text-center">Wartawan</th>
                <th className="py-3 px-4 text-center">Editor</th>
                <th className="py-3 px-6 text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {analytics.crewStats
                .slice()
                .sort((a, b) => b.totalAssignments - a.totalAssignments)
                .map((s) => (
                  <tr key={s.crew.id} className="hover:bg-neutral-50">
                    <td className="py-3 px-6 font-medium text-neutral-900">{s.crew.name}</td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-700">
                      {s.positionCounts.Jurugambar}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-700">
                      {s.positionCounts.Juruvideo}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-700">
                      {s.positionCounts.Wartawan}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-700">
                      {s.positionCounts.Editor}
                    </td>
                    <td className="py-3 px-6 text-right font-mono font-semibold tabular-nums text-neutral-900">
                      {s.totalAssignments}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        title="Tulis Ganti Agihan Disahkan?"
        description={`Tugasan bagi program "${selectedProgramme?.title ?? ''}" telah disahkan secara manual. Adakah anda pasti mahu menjana semula cadangan baharu?`}
        confirmLabel="Ya, Jana Semula"
        variant="warning"
        onCancel={() => setConfirmOverwriteOpen(false)}
        onConfirm={() => {
          setConfirmOverwriteOpen(false);
          runSingleSuggestion(true);
        }}
      />

      <ConfirmDialog
        open={confirmBatchOpen}
        title="Jana Penggiliran Pukal"
        description="Algoritma akan mengagihkan semula semua program yang belum disahkan supaya beban tugasan merata untuk kesemua ahli aktif. Program yang telah disahkan tidak akan diubah."
        confirmLabel="Jalankan Penggiliran"
        variant="warning"
        onCancel={() => setConfirmBatchOpen(false)}
        onConfirm={handleBatchUnconfirmed}
      />
    </div>
  );
}
