import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import type { TVPSSDatabaseState } from '../types/tvpss';
import {
  formatMalayDate,
  MONTH_FULL_NAMES_MS,
  type OverallAnalytics,
} from '../lib/analytics';
import { exportToCsv, exportToExcel } from '../lib/exportUtils';

interface ReportsViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
}

type ReportType = 'annual' | 'monthly' | 'individual' | 'assignments' | 'attendance';

const REPORT_OPTIONS: Array<{ id: ReportType; label: string; desc: string }> = [
  { id: 'annual', label: 'Laporan Tahunan Kru', desc: 'Ringkasan penuh aktiviti & kehadiran 2027' },
  { id: 'monthly', label: 'Laporan Bulanan', desc: 'Program & tugasan mengikut bulan pilihan' },
  { id: 'individual', label: 'Laporan Individu Kru', desc: 'Rekod terperinci tugasan & kehadiran ahli' },
  { id: 'assignments', label: 'Laporan Tugasan Program', desc: 'Senarai 4 jawatan setiap program 2027' },
  { id: 'attendance', label: 'Laporan Kehadiran', desc: 'Pecahan hadir, tidak hadir & pengganti' },
];

export function ReportsView({ state, analytics }: ReportsViewProps) {
  const [reportType, setReportType] = useState<ReportType>('annual');
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [selectedCrewId, setSelectedCrewId] = useState<string>(
    state.crewMembers[0]?.id ?? ''
  );

  const crewMap = useMemo(
    () => new Map(state.crewMembers.map((c) => [c.id, c])),
    [state.crewMembers]
  );

  const reportData = useMemo((): {
    title: string;
    subtitle: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  } => {
    if (reportType === 'annual') {
      return {
        title: `Laporan Tahunan Aktiviti Kru ${state.settings.academicYear}`,
        subtitle: `${state.settings.schoolName} · ${state.settings.tvpssUnitName}`,
        headers: [
          'Bil',
          'Nama Ahli Kru',
          'Kelas',
          'Jumlah Tugasan',
          'Jurugambar',
          'Juruvideo',
          'Wartawan',
          'Editor',
          'Hadir',
          'Tidak Hadir',
          'Tugas Pengganti',
          'Peratus Kehadiran',
        ],
        rows: analytics.crewStats.map((s, i) => [
          i + 1,
          s.crew.name,
          s.crew.className || '-',
          s.totalAssignments,
          s.positionCounts.Jurugambar,
          s.positionCounts.Juruvideo,
          s.positionCounts.Wartawan,
          s.positionCounts.Editor,
          s.presentCount,
          s.absentCount,
          s.replacementDutyCount,
          s.attendanceRecorded > 0 ? `${s.attendanceRate}%` : '-',
        ]),
      };
    }

    if (reportType === 'monthly') {
      const monthName = MONTH_FULL_NAMES_MS[selectedMonth];
      const progs = state.programmes
        .filter((p) => parseInt(p.date.split('-')[1] || '0', 10) - 1 === selectedMonth)
        .sort((a, b) => a.date.localeCompare(b.date));
      const findRole = (progId: string, pos: string) => {
        const a = state.assignments.find(
          (x) => x.programmeId === progId && x.position === pos
        );
        return a ? crewMap.get(a.crewId)?.name ?? '-' : '-';
      };
      return {
        title: `Laporan Bulanan – ${monthName} ${state.settings.academicYear}`,
        subtitle: `${progs.length} program dijadualkan dalam bulan ${monthName}`,
        headers: [
          'Tarikh',
          'Nama Program',
          'Lokasi',
          'Status',
          'Jurugambar',
          'Juruvideo',
          'Wartawan',
          'Editor',
        ],
        rows: progs.map((p) => [
          formatMalayDate(p.date),
          p.title,
          p.location || '-',
          p.status,
          findRole(p.id, 'Jurugambar'),
          findRole(p.id, 'Juruvideo'),
          findRole(p.id, 'Wartawan'),
          findRole(p.id, 'Editor'),
        ]),
      };
    }

    if (reportType === 'individual') {
      const member = crewMap.get(selectedCrewId) ?? state.crewMembers[0];
      const rows = state.assignments
        .filter((a) => a.crewId === member?.id)
        .map((a) => ({
          a,
          prog: state.programmes.find((p) => p.id === a.programmeId),
        }))
        .filter((x) => Boolean(x.prog))
        .sort((a, b) => a.prog!.date.localeCompare(b.prog!.date))
        .map(({ a, prog }, idx) => {
          const att = state.attendance.find(
            (r) => r.programmeId === prog!.id && r.crewId === member?.id
          );
          return [
            idx + 1,
            formatMalayDate(prog!.date),
            prog!.title,
            a.position,
            prog!.status,
            att?.status ?? 'Belum Direkod',
            att?.notes || '-',
          ];
        });
      return {
        title: `Laporan Individu – ${member?.name ?? '-'}`,
        subtitle: `Kelas: ${member?.className || '-'} · Jumlah Tugasan: ${rows.length}`,
        headers: [
          'Bil',
          'Tarikh',
          'Nama Program',
          'Jawatan',
          'Status Program',
          'Kehadiran',
          'Catatan',
        ],
        rows,
      };
    }

    if (reportType === 'assignments') {
      const progs = [...state.programmes].sort((a, b) => a.date.localeCompare(b.date));
      const findRole = (progId: string, pos: string) => {
        const a = state.assignments.find(
          (x) => x.programmeId === progId && x.position === pos
        );
        return a ? crewMap.get(a.crewId)?.name ?? '-' : '-';
      };
      return {
        title: `Laporan Tugasan Program ${state.settings.academicYear}`,
        subtitle: `${progs.length} program · ${state.assignments.length} rekod tugasan`,
        headers: [
          'Bil',
          'Tarikh',
          'Program',
          'Status',
          'Pengesahan',
          'Jurugambar',
          'Juruvideo',
          'Wartawan',
          'Editor',
        ],
        rows: progs.map((p, idx) => [
          idx + 1,
          formatMalayDate(p.date),
          p.title,
          p.status,
          p.assignmentsConfirmed ? 'Disahkan' : 'Cadangan',
          findRole(p.id, 'Jurugambar'),
          findRole(p.id, 'Juruvideo'),
          findRole(p.id, 'Wartawan'),
          findRole(p.id, 'Editor'),
        ]),
      };
    }

    return {
      title: `Laporan Kehadiran Kru ${state.settings.academicYear}`,
      subtitle: `Kadar kehadiran keseluruhan: ${
        analytics.recordedAttendanceCount > 0 ? `${analytics.overallAttendanceRate}%` : '-'
      }`,
      headers: [
        'Bil',
        'Nama Ahli Kru',
        'Hadir',
        'Tidak Hadir',
        'Digantikan',
        'Belum Direkod',
        'Tugas Pengganti',
        'Peratus Kehadiran',
      ],
      rows: analytics.crewStats.map((s, idx) => [
        idx + 1,
        s.crew.name,
        s.presentCount,
        s.absentCount,
        s.replacementCount,
        s.unrecordedCount,
        s.replacementDutyCount,
        s.attendanceRecorded > 0 ? `${s.attendanceRate}%` : '-',
      ]),
    };
  }, [reportType, selectedMonth, selectedCrewId, state, analytics, crewMap]);

  const handleExportCsv = () => {
    const safeName = reportData.title.replace(/[^a-zA-Z0-9]+/g, '_');
    exportToCsv(`TVPSS_${safeName}`, reportData.headers, reportData.rows);
  };

  const handleExportExcel = () => {
    const safeName = reportData.title.replace(/[^a-zA-Z0-9]+/g, '_');
    exportToExcel(`TVPSS_${safeName}`, [
      {
        sheetName: 'Laporan TVPSS',
        headers: reportData.headers,
        rows: reportData.rows,
      },
    ]);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6 view-enter">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6 no-print">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Dokumentasi Rasmi · Bahasa Melayu
          </p>
          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            Laporan
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            Jana dan eksport laporan rasmi ke format CSV, Excel (.xls) atau PDF boleh cetak.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-900 bg-white border border-neutral-300 hover:bg-neutral-50 whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Eksport CSV
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-900 bg-white border border-neutral-300 hover:bg-neutral-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Eksport Excel
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
            Cetak / PDF
          </button>
        </div>
      </div>

      {/* Pilihan Jenis Laporan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-neutral-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 no-print">
        {REPORT_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setReportType(opt.id)}
            className={`p-4 text-left transition-colors ${
              reportType === opt.id
                ? 'bg-[#0C0C0E] text-white'
                : 'hover:bg-neutral-50 text-neutral-900'
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                reportType === opt.id ? 'text-[#D4AF37]' : 'text-neutral-900'
              }`}
            >
              {opt.label}
            </p>
            <p
              className={`text-[11px] mt-1 leading-snug ${
                reportType === opt.id ? 'text-neutral-300' : 'text-neutral-500'
              }`}
            >
              {opt.desc}
            </p>
          </button>
        ))}
      </div>

      {/* Penapis Kontekstual */}
      {(reportType === 'monthly' || reportType === 'individual') && (
        <div className="bg-white border border-neutral-200 p-4 flex flex-wrap items-center gap-4 no-print">
          {reportType === 'monthly' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                Pilih Bulan
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-3 py-2 text-sm border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
              >
                {MONTH_FULL_NAMES_MS.map((m, i) => (
                  <option key={m} value={i}>
                    {m} {state.settings.academicYear}
                  </option>
                ))}
              </select>
            </div>
          )}
          {reportType === 'individual' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                Pilih Ahli Kru
              </label>
              <select
                value={selectedCrewId}
                onChange={(e) => setSelectedCrewId(e.target.value)}
                className="px-3 py-2 text-sm border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
              >
                {state.crewMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Pratonton Laporan Boleh Cetak */}
      <div className="bg-white border border-neutral-200 print-area">
        <div className="px-6 py-5 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#8B6914] uppercase tracking-wider">
              {state.settings.schoolName} · {state.settings.tvpssUnitName}
            </p>
            <h3 className="text-lg font-semibold text-neutral-900 mt-0.5">
              {reportData.title}
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">{reportData.subtitle}</p>
          </div>
          <p className="text-[11px] font-mono text-neutral-500 shrink-0">
            Dijana pada {formatMalayDate(new Date().toISOString().slice(0, 10))}
          </p>
        </div>

        <div className="overflow-x-auto">
          {reportData.rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              Tiada rekod untuk kriteria laporan ini.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-3 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {reportData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-neutral-50">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`py-2.5 px-4 ${
                          typeof cell === 'number'
                            ? 'font-mono tabular-nums text-neutral-800'
                            : 'text-neutral-700'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Ruang Pengesahan pada Cetakan */}
        <div className="print-only px-6 pt-12 pb-6">
          <div className="grid grid-cols-2 gap-16 text-xs">
            <div>
              <p className="mb-12 text-neutral-600">Disediakan oleh,</p>
              <div className="border-t border-neutral-900 pt-2">
                <p className="font-semibold text-neutral-900">{state.settings.advisorName}</p>
                <p className="text-neutral-500">{state.settings.advisorRole}</p>
              </div>
            </div>
            <div>
              <p className="mb-12 text-neutral-600">Disahkan oleh,</p>
              <div className="border-t border-neutral-900 pt-2">
                <p className="font-semibold text-neutral-900">{state.settings.signatoryName}</p>
                <p className="text-neutral-500">{state.settings.signatoryRole}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
