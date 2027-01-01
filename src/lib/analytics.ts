import {
  CREW_POSITIONS,
  type CrewPerformanceStat,
  type CrewPosition,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { calculateFairnessMetrics } from './rotationEngine';
import { computeCrewStats } from './seedData';

export const MONTH_LABELS_MS = [
  'Jan',
  'Feb',
  'Mac',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ogo',
  'Sep',
  'Okt',
  'Nov',
  'Dis',
];

export const MONTH_FULL_NAMES_MS = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];

export interface OverallAnalytics {
  totalCrew: number;
  activeCrew: number;
  totalProgrammes: number;
  totalAssignments: number;
  completedProgrammes: number;
  plannedProgrammes: number;
  postponedProgrammes: number;
  totalAttendanceRecords: number;
  recordedAttendanceCount: number;
  overallAttendanceRate: number;
  crewStats: CrewPerformanceStat[];
  fairness: ReturnType<typeof calculateFairnessMetrics>;
  positionDistribution: Array<{ name: CrewPosition; value: number }>;
  monthlyActivity: Array<{
    monthIndex: number;
    month: string;
    total: number;
    selesai: number;
    dirancang: number;
    ditangguhkan: number;
  }>;
  attendanceComparison: Array<{
    shortName: string;
    fullName: string;
    hadir: number;
    tidakHadir: number;
    pengganti: number;
    peratus: number;
  }>;
}

export function getShortCrewName(fullName: string): string {
  const cleaned = fullName.trim();
  const stopWords = new Set(['BIN', 'BINTI', 'A/L', 'A/P', 'ANAK']);
  const tokens = cleaned.split(/\s+/);
  const picked: string[] = [];
  for (const token of tokens) {
    if (stopWords.has(token.toUpperCase())) break;
    picked.push(token);
    if (picked.length === 2) break;
  }
  const short = picked.join(' ');
  return short
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatMalayDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  const day = parseInt(parts[2], 10);
  return `${day} ${MONTH_FULL_NAMES_MS[monthIdx]} ${year}`;
}

export function computeOverallAnalytics(state: TVPSSDatabaseState): OverallAnalytics {
  const crewStats = computeCrewStats(state);
  const fairness = calculateFairnessMetrics(crewStats);

  const totalCrew = state.crewMembers.length;
  const activeCrew = state.crewMembers.filter((c) => c.active).length;
  const totalProgrammes = state.programmes.length;
  const totalAssignments = state.assignments.length;
  const completedProgrammes = state.programmes.filter((p) => p.status === 'Selesai').length;
  const plannedProgrammes = state.programmes.filter((p) => p.status === 'Dirancang').length;
  const postponedProgrammes = state.programmes.filter((p) => p.status === 'Ditangguhkan').length;

  const totalAttendanceRecords = state.attendance.length;
  const presentTotal = state.attendance.filter((r) => r.status === 'Hadir').length;
  const recordedAttendanceCount = state.attendance.filter(
    (r) => r.status !== 'Belum Direkod'
  ).length;
  const overallAttendanceRate =
    recordedAttendanceCount > 0 ? Math.round((presentTotal / recordedAttendanceCount) * 100) : 0;

  const positionDistribution = CREW_POSITIONS.map((pos) => ({
    name: pos,
    value: state.assignments.filter((a) => a.position === pos).length,
  }));

  const monthlyActivity = MONTH_LABELS_MS.map((label, monthIndex) => {
    const inMonth = state.programmes.filter((p) => {
      const m = parseInt(p.date.split('-')[1] || '0', 10) - 1;
      return m === monthIndex;
    });
    return {
      monthIndex,
      month: label,
      total: inMonth.length,
      selesai: inMonth.filter((p) => p.status === 'Selesai').length,
      dirancang: inMonth.filter((p) => p.status === 'Dirancang').length,
      ditangguhkan: inMonth.filter((p) => p.status === 'Ditangguhkan').length,
    };
  });

  const attendanceComparison = crewStats.map((s) => ({
    shortName: getShortCrewName(s.crew.name),
    fullName: s.crew.name,
    hadir: s.presentCount,
    tidakHadir: s.absentCount,
    pengganti: s.replacementCount,
    peratus: s.attendanceRate,
  }));

  return {
    totalCrew,
    activeCrew,
    totalProgrammes,
    totalAssignments,
    completedProgrammes,
    plannedProgrammes,
    postponedProgrammes,
    totalAttendanceRecords,
    recordedAttendanceCount,
    overallAttendanceRate,
    crewStats,
    fairness,
    positionDistribution,
    monthlyActivity,
    attendanceComparison,
  };
}

/**
 * Menjana cadangan gelaran pencapaian sijil secara objektif berdasarkan rekod 2027.
 */
export function suggestCertificateTier(stat: CrewPerformanceStat): {
  tierTitle: string;
  citation: string;
} {
  if (stat.totalAssignments >= 5 && stat.attendanceRate >= 90) {
    return {
      tierTitle: 'Anugerah Dedikasi Cemerlang',
      citation:
        'Atas komitmen, kepimpinan produksi dan tahap kehadiran yang cemerlang sepanjang pelaksanaan program TVPSS DESMIN 2027.',
    };
  }
  if (stat.replacementDutyCount >= 1 && stat.attendanceRate >= 80) {
    return {
      tierTitle: 'Anugerah Komitmen & Sokongan Kru',
      citation:
        'Atas semangat kerjasama tinggi termasuk kesediaan menggalas tugas pengganti serta menyumbang secara aktif dalam produksi TVPSS DESMIN 2027.',
    };
  }
  if (stat.totalAssignments >= 3) {
    return {
      tierTitle: 'Sijil Penghargaan Kru Aktif',
      citation:
        'Atas penglibatan aktif dalam pelbagai tugasan produksi merangkumi fotografi, rakaman video, kewartawanan dan penyuntingan sepanjang tahun 2027.',
    };
  }
  return {
    tierTitle: 'Sijil Penghargaan & Penyertaan',
    citation:
      'Atas sumbangan dan penyertaan sebagai ahli kru produksi rasmi TVPSS DESMIN sepanjang sesi persekolahan tahun 2027.',
  };
}
