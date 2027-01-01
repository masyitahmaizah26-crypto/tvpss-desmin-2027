import { useMemo, useState } from 'react';
import { Award, Download, Files, Trash2 } from 'lucide-react';
import type {
  AuthSession,
  IssuedCertificate,
  TVPSSDatabaseState,
} from '../types/tvpss';
import {
  formatMalayDate,
  suggestCertificateTier,
  type OverallAnalytics,
} from '../lib/analytics';
import {
  buildSerialNumber,
  createCertificateRecord,
  exportBatchCertificatesPdf,
  exportSingleCertificatePdf,
  type CertificateRenderPayload,
} from '../lib/certificatePdf';

interface CertificatesViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
  session: AuthSession;
  onRecordCertificates: (certs: IssuedCertificate[]) => void;
  onDeleteCertificateLog: (certId: string) => void;
}

const EMBLEM_SRC = '/src/assets/images/tvpss_emblem_1798815208028.jpg';

export function CertificatesView({
  state,
  analytics,
  session,
  onRecordCertificates,
  onDeleteCertificateLog,
}: CertificatesViewProps) {
  const isAdmin = session.role === 'admin';

  const eligibleStats = useMemo(() => {
    const minReq = state.settings.minAssignmentsForCertificate;
    return analytics.crewStats.filter((s) => {
      if (!isAdmin) return s.crew.id === session.crewId;
      return s.totalAssignments >= minReq || state.crewMembers.length > 0;
    });
  }, [analytics.crewStats, state.settings.minAssignmentsForCertificate, isAdmin, session.crewId, state.crewMembers.length]);

  const [selectedCrewId, setSelectedCrewId] = useState<string>(
    isAdmin ? eligibleStats[0]?.crew.id ?? '' : session.crewId ?? ''
  );
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>(() =>
    analytics.crewStats
      .filter((s) => s.totalAssignments >= state.settings.minAssignmentsForCertificate)
      .map((s) => s.crew.id)
  );
  const [issuedDate, setIssuedDate] = useState<string>(
    `${state.settings.academicYear}-11-18`
  );
  const [showBreakdown, setShowBreakdown] = useState(true);
  const [autoTier, setAutoTier] = useState(true);
  const [customTierTitle, setCustomTierTitle] = useState('Anugerah Dedikasi Cemerlang');
  const [customCitation, setCustomCitation] = useState(
    'Atas komitmen, kepimpinan produksi dan sumbangan cemerlang sepanjang pelaksanaan program TVPSS DESMIN 2027.'
  );
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');

  const selectedStat =
    analytics.crewStats.find((s) => s.crew.id === selectedCrewId) ??
    eligibleStats[0] ??
    null;

  const activeTier = useMemo(() => {
    if (!selectedStat) return { tierTitle: customTierTitle, citation: customCitation };
    if (autoTier) return suggestCertificateTier(selectedStat);
    return { tierTitle: customTierTitle, citation: customCitation };
  }, [selectedStat, autoTier, customTierTitle, customCitation]);

  const previewSerialNo = useMemo(() => {
    const seq = state.certificates.length + 1;
    return buildSerialNumber(state.settings.certificatePrefix, seq);
  }, [state.settings.certificatePrefix, state.certificates.length]);

  const toggleBatchId = (crewId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(crewId) ? prev.filter((x) => x !== crewId) : [...prev, crewId]
    );
  };

  const selectAllEligible = () => {
    const ids = analytics.crewStats
      .filter((s) => s.totalAssignments >= state.settings.minAssignmentsForCertificate)
      .map((s) => s.crew.id);
    setSelectedBatchIds(ids);
  };

  const handleExportSingle = async () => {
    if (!selectedStat) return;
    setExporting(true);
    setNotice('');
    try {
      const payload: CertificateRenderPayload = {
        serialNo: previewSerialNo,
        tierTitle: activeTier.tierTitle,
        customCitation: activeTier.citation,
        issuedDate,
        stat: selectedStat,
        settings: state.settings,
        showPerformanceBreakdown: showBreakdown,
      };
      await exportSingleCertificatePdf(payload);
      if (isAdmin) {
        onRecordCertificates([createCertificateRecord(payload)]);
      }
      setNotice(`E-Sijil PDF bagi ${selectedStat.crew.name} berjaya dijana dan dimuat turun.`);
    } catch {
      setNotice('Gagal menjana fail PDF. Sila cuba semula.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportBatch = async () => {
    if (!isAdmin || selectedBatchIds.length === 0) return;
    setExporting(true);
    setNotice('');
    try {
      const startSeq = state.certificates.length + 1;
      const payloads: CertificateRenderPayload[] = [];
      const records: IssuedCertificate[] = [];

      selectedBatchIds.forEach((crewId, idx) => {
        const stat = analytics.crewStats.find((s) => s.crew.id === crewId);
        if (!stat) return;
        const tier = autoTier
          ? suggestCertificateTier(stat)
          : { tierTitle: customTierTitle, citation: customCitation };
        const payload: CertificateRenderPayload = {
          serialNo: buildSerialNumber(state.settings.certificatePrefix, startSeq + idx),
          tierTitle: tier.tierTitle,
          customCitation: tier.citation,
          issuedDate,
          stat,
          settings: state.settings,
          showPerformanceBreakdown: showBreakdown,
        };
        payloads.push(payload);
        records.push(createCertificateRecord(payload));
      });

      await exportBatchCertificatesPdf(payloads);
      onRecordCertificates(records);
      setNotice(
        `${payloads.length} e-sijil penghargaan PDF pukal berjaya dijana dalam satu fail PDF.`
      );
    } catch {
      setNotice('Gagal menjana PDF pukal. Sila cuba semula.');
    } finally {
      setExporting(false);
    }
  };

  const handleRedownloadFromLog = async (cert: IssuedCertificate) => {
    const stat = analytics.crewStats.find((s) => s.crew.id === cert.crewId);
    if (!stat) return;
    setExporting(true);
    try {
      await exportSingleCertificatePdf({
        serialNo: cert.serialNo,
        tierTitle: cert.tierTitle,
        customCitation:
          cert.customNote || suggestCertificateTier(stat).citation,
        issuedDate: cert.issuedDate,
        stat,
        settings: {
          ...state.settings,
          signatoryName: cert.signatoryName,
          signatoryRole: cert.signatoryRole,
        },
        showPerformanceBreakdown: showBreakdown,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 view-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Penghargaan Rasmi · Rekod Prestasi {state.settings.academicYear}
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            E-Sijil Penghargaan
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Jana sijil penghargaan PDF resolusi tinggi (A4 Mendatar) secara automatik berdasarkan pencapaian sebenar kru tahun 2027.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting || !selectedStat}
            onClick={handleExportSingle}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-100 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Muat Turun Sijil PDF
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={exporting || selectedBatchIds.length === 0}
              onClick={handleExportBatch}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] disabled:opacity-50 whitespace-nowrap"
            >
              <Files className="w-3.5 h-3.5" />
              Eksport Pukal ({selectedBatchIds.length})
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-[#FAF8F1] border border-[#E5D7A3] text-xs text-[#6B500F]">
          {notice}
        </div>
      )}

      {/* Susun Atur Kawalan & Pratonton Langsung */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Panel Konfigurasi */}
        <div className="xl:col-span-4 bg-white border border-neutral-200 p-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Pilih Penerima untuk Pratonton
            </label>
            <select
              value={selectedCrewId}
              disabled={!isAdmin}
              onChange={(e) => setSelectedCrewId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
            >
              {eligibleStats.map((s) => (
                <option key={s.crew.id} value={s.crew.id}>
                  {s.crew.name} ({s.totalAssignments} tugasan)
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <>
              <div>
                <label className="block text-xs font-semibold text-neutral-800 mb-1.5">
                  Tarikh Pengeluaran Sijil
                </label>
                <input
                  type="date"
                  value={issuedDate}
                  onChange={(e) => setIssuedDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                />
              </div>

              <div className="space-y-2.5 pt-3 border-t border-neutral-100">
                <label className="flex items-center gap-2 text-xs text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoTier}
                    onChange={(e) => setAutoTier(e.target.checked)}
                    className="accent-[#0C0C0E]"
                  />
                  Auto-cadang kategori anugerah mengikut rekod 2027
                </label>
                <label className="flex items-center gap-2 text-xs text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBreakdown}
                    onChange={(e) => setShowBreakdown(e.target.checked)}
                    className="accent-[#0C0C0E]"
                  />
                  Papar ringkasan statistik tugasan &amp; kehadiran pada sijil
                </label>
              </div>

              {!autoTier && (
                <div className="space-y-3 pt-3 border-t border-neutral-100">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Tajuk Kategori Anugerah
                    </label>
                    <input
                      type="text"
                      value={customTierTitle}
                      onChange={(e) => setCustomTierTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Teks Penghargaan
                    </label>
                    <textarea
                      rows={3}
                      value={customCitation}
                      onChange={(e) => setCustomCitation(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                    />
                  </div>
                </div>
              )}

              {/* Senarai Pilih Pukal */}
              <div className="pt-4 border-t border-neutral-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-neutral-800">
                    Senarai Eksport Pukal
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={selectAllEligible}
                      className="text-[#8B6914] hover:underline font-medium"
                    >
                      Pilih Layak
                    </button>
                    <span className="text-neutral-300">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedBatchIds([])}
                      className="text-neutral-500 hover:underline"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto border border-neutral-200 divide-y divide-neutral-100">
                  {analytics.crewStats.map((s) => {
                    const checked = selectedBatchIds.includes(s.crew.id);
                    const eligible =
                      s.totalAssignments >= state.settings.minAssignmentsForCertificate;
                    return (
                      <label
                        key={s.crew.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-neutral-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBatchId(s.crew.id)}
                            className="accent-[#0C0C0E] shrink-0"
                          />
                          <span className="truncate text-neutral-800">{s.crew.name}</span>
                        </span>
                        <span
                          className={`font-mono text-[10px] shrink-0 tabular-nums ${
                            eligible ? 'text-[#8B6914]' : 'text-neutral-400'
                          }`}
                        >
                          {s.totalAssignments}t · {s.attendanceRecorded > 0 ? `${s.attendanceRate}%` : '-'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Pratonton Visual Sijil A4 Mendatar */}
        <div className="xl:col-span-8">
          <div className="bg-neutral-100 border border-neutral-200 p-4 sm:p-6">
            <div className="aspect-[297/210] w-full bg-white shadow-lg relative p-4 sm:p-6 flex flex-col justify-between text-center select-none overflow-hidden">
              {/* Jidar Obsidian & Emas */}
              <div className="absolute inset-2.5 sm:inset-3.5 border-[3px] border-[#0C0C0E] pointer-events-none" />
              <div className="absolute inset-4 sm:inset-5 border border-[#C9A227] pointer-events-none" />
              <div className="absolute top-2.5 sm:top-3.5 left-1/2 -translate-x-1/2 bg-[#0C0C0E] px-4 py-0.5 text-[8px] sm:text-[9px] font-semibold tracking-[0.2em] text-[#D4AF37]">
                DOKUMEN RASMI · EDISI {state.settings.academicYear}
              </div>

              {/* Bahagian Atas */}
              <div className="pt-4 sm:pt-6 relative z-10">
                <div className="w-10 h-10 sm:w-14 sm:h-14 mx-auto overflow-hidden bg-[#0C0C0E] mb-2 sm:mb-3">
                  <img
                    src={EMBLEM_SRC}
                    alt="Logo TVPSS"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-[9px] sm:text-[11px] font-semibold tracking-[0.16em] text-neutral-600 uppercase">
                  {state.settings.schoolName}
                </p>
                <p className="text-[9px] sm:text-[11px] font-semibold tracking-[0.14em] text-[#8B6914] uppercase mt-0.5">
                  {state.settings.tvpssUnitName}
                </p>
                <h3
                  className="text-xl sm:text-3xl lg:text-4xl font-bold text-[#0C0C0E] mt-2 sm:mt-3 tracking-wide"
                  style={{ fontFamily: 'Georgia, serif' }}
                >
                  SIJIL PENGHARGAAN
                </h3>
                <div className="flex items-center justify-center gap-3 mt-1.5">
                  <span className="w-16 sm:w-24 h-px bg-[#C9A227]" />
                  <Award className="w-3.5 h-3.5 text-[#C9A227]" />
                  <span className="w-16 sm:w-24 h-px bg-[#C9A227]" />
                </div>
              </div>

              {/* Penerima */}
              <div className="px-4 sm:px-10 relative z-10">
                <p className="text-[9px] sm:text-xs text-neutral-500">
                  Dengan sukacitanya sijil ini dianugerahkan kepada
                </p>
                <p className="text-sm sm:text-xl lg:text-2xl font-bold text-[#0C0C0E] mt-1.5 pb-1.5 border-b border-[#C9A227] max-w-lg mx-auto tracking-tight">
                  {selectedStat?.crew.name ?? 'PILIH AHLI KRU'}
                </p>
                {selectedStat?.crew.className && (
                  <p className="text-[9px] sm:text-[11px] text-neutral-500 mt-1">
                    Tingkatan / Kelas: {selectedStat.crew.className}
                  </p>
                )}
                <p className="text-[10px] sm:text-xs font-bold tracking-[0.12em] text-[#8B6914] uppercase mt-2.5 sm:mt-3">
                  {activeTier.tierTitle}
                </p>
                <p className="text-[9px] sm:text-[11px] text-neutral-600 leading-relaxed max-w-xl mx-auto mt-1">
                  {activeTier.citation}
                </p>

                {showBreakdown && selectedStat && (
                  <div className="mt-3 sm:mt-4 max-w-xl mx-auto grid grid-cols-6 bg-[#FAF9F5] border border-[#DECFA0] divide-x divide-[#E4E0D4] py-1.5 sm:py-2">
                    {[
                      { l: 'TUGASAN', v: selectedStat.totalAssignments },
                      { l: 'FOTO', v: selectedStat.positionCounts.Jurugambar },
                      { l: 'VIDEO', v: selectedStat.positionCounts.Juruvideo },
                      { l: 'WARTAWAN', v: selectedStat.positionCounts.Wartawan },
                      { l: 'EDITOR', v: selectedStat.positionCounts.Editor },
                      {
                        l: 'HADIR',
                        v:
                          selectedStat.attendanceRecorded > 0
                            ? `${selectedStat.attendanceRate}%`
                            : '—',
                      },
                    ].map((m) => (
                      <div key={m.l} className="px-1">
                        <p className="text-[11px] sm:text-sm font-bold font-mono tabular-nums text-[#0C0C0E]">
                          {m.v}
                        </p>
                        <p className="text-[6px] sm:text-[8px] font-semibold tracking-wider text-neutral-500">
                          {m.l}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tandatangan */}
              <div className="grid grid-cols-3 items-end gap-2 sm:gap-6 px-4 sm:px-10 pb-4 sm:pb-6 relative z-10">
                <div>
                  <div className="border-t border-[#0C0C0E] pt-1">
                    <p className="text-[7px] sm:text-[9px] font-bold text-[#0C0C0E] truncate">
                      {state.settings.advisorName}
                    </p>
                    <p className="text-[6px] sm:text-[8px] text-neutral-500 truncate">
                      {state.settings.advisorRole}
                    </p>
                  </div>
                </div>
                <div className="text-center pb-0.5">
                  <p className="text-[7px] sm:text-[9px] font-mono font-semibold text-[#8B6914]">
                    {previewSerialNo}
                  </p>
                  <p className="text-[6px] sm:text-[8px] text-neutral-500">
                    {formatMalayDate(issuedDate)}
                  </p>
                </div>
                <div>
                  <div className="border-t border-[#0C0C0E] pt-1">
                    <p className="text-[7px] sm:text-[9px] font-bold text-[#0C0C0E] truncate">
                      {state.settings.signatoryName}
                    </p>
                    <p className="text-[6px] sm:text-[8px] text-neutral-500 truncate">
                      {state.settings.signatoryRole}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 mt-3 text-center">
              Pratonton reka bentuk vektor PDF A4 Mendatar (297 × 210 mm).
            </p>
          </div>
        </div>
      </div>

      {/* Rekod E-Sijil Telah Dikeluarkan */}
      <div className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-neutral-900">
              Log E-Sijil Dikeluarkan ({state.certificates.length})
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Sejarah penjanaan sijil berserta nombor siri rujukan rasmi
            </p>
          </div>
        </div>

        {state.certificates.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">
            Belum ada e-sijil dijana. Klik &ldquo;Muat Turun Sijil PDF&rdquo; atau &ldquo;Eksport Pukal&rdquo; untuk memulakan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
                <tr>
                  <th className="py-3 px-5 whitespace-nowrap">No. Siri</th>
                  <th className="py-3 px-4">Nama Penerima</th>
                  <th className="py-3 px-4">Kategori Anugerah</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Tugasan</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Kehadiran</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tarikh Keluar</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {state.certificates
                  .filter((c) => isAdmin || c.crewId === session.crewId)
                  .map((cert) => (
                    <tr key={cert.id} className="hover:bg-neutral-50">
                      <td className="py-3 px-5 font-mono text-[#8B6914] font-medium whitespace-nowrap">
                        {cert.serialNo}
                      </td>
                      <td className="py-3 px-4 font-semibold text-neutral-900">
                        {cert.crewName}
                      </td>
                      <td className="py-3 px-4 text-neutral-700">{cert.tierTitle}</td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">
                        {cert.totalAssignments}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">
                        {cert.attendanceRate}%
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatMalayDate(cert.issuedDate)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleRedownloadFromLog(cert)}
                            title="Muat turun semula PDF"
                            className="p-1.5 text-neutral-600 hover:text-[#8B6914]"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onDeleteCertificateLog(cert.id)}
                              title="Buang dari log"
                              className="p-1.5 text-neutral-400 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
