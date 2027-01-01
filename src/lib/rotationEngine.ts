import {
  CREW_POSITIONS,
  type Assignment,
  type CrewMember,
  type CrewPosition,
  type FairnessMetrics,
  type Programme,
} from '../types/tvpss';

export interface RotationSuggestion {
  position: CrewPosition;
  crewId: string;
  crewName: string;
  previousTotal: number;
  previousPositionCount: number;
  reason: string;
}

export interface RotationContext {
  programmes: Programme[];
  assignments: Assignment[];
  crewMembers: CrewMember[];
}

/**
 * Mengira bilangan tugasan keseluruhan dan mengikut jawatan bagi setiap ahli kru.
 * Tidak termasuk program yang sedang dijana semula (excludeProgrammeId).
 */
export function buildAssignmentTallies(
  crewMembers: CrewMember[],
  assignments: Assignment[],
  excludeProgrammeId?: string
): {
  totalByCrew: Map<string, number>;
  byCrewAndPosition: Map<string, Record<CrewPosition, number>>;
} {
  const totalByCrew = new Map<string, number>();
  const byCrewAndPosition = new Map<string, Record<CrewPosition, number>>();

  for (const member of crewMembers) {
    totalByCrew.set(member.id, 0);
    byCrewAndPosition.set(member.id, {
      Jurugambar: 0,
      Juruvideo: 0,
      Wartawan: 0,
      Editor: 0,
    });
  }

  for (const assignment of assignments) {
    if (excludeProgrammeId && assignment.programmeId === excludeProgrammeId) {
      continue;
    }
    if (!totalByCrew.has(assignment.crewId)) continue;
    totalByCrew.set(assignment.crewId, (totalByCrew.get(assignment.crewId) ?? 0) + 1);
    const posMap = byCrewAndPosition.get(assignment.crewId);
    if (posMap) {
      posMap[assignment.position] = (posMap[assignment.position] ?? 0) + 1;
    }
  }

  return { totalByCrew, byCrewAndPosition };
}

/**
 * Mendapatkan tugasan program paling hampir sebelum tarikh program sasaran
 * untuk mengelakkan ahli yang sama memegang jawatan sama secara berturut-turut.
 */
function findLastPositionForCrew(
  crewId: string,
  targetDate: string,
  excludeProgrammeId: string,
  programmes: Programme[],
  assignments: Assignment[]
): CrewPosition | null {
  const programmeById = new Map(programmes.map((p) => [p.id, p]));
  let latestDate = '';
  let lastPos: CrewPosition | null = null;

  for (const a of assignments) {
    if (a.crewId !== crewId || a.programmeId === excludeProgrammeId) continue;
    const prog = programmeById.get(a.programmeId);
    if (!prog) continue;
    if (prog.date <= targetDate && prog.date >= latestDate) {
      latestDate = prog.date;
      lastPos = a.position;
    }
  }

  return lastPos;
}

/**
 * Algoritma Penggiliran Kru Automatik Adil (TVPSS DESMIN 2027)
 * Peraturan utama:
 * 1. Tepat 4 ahli kru berbeza untuk setiap program.
 * 2. Tiada ahli memegang 2 jawatan dalam program yang sama.
 * 3. Mengutamakan ahli dengan jumlah tugasan keseluruhan paling rendah.
 * 4. Mengambil kira sejarah jawatan khusus untuk menggalakkan pusingan peranan.
 * 5. Mengelakkan ulangan jawatan yang sama secara berturut-turut.
 */
export function generateFairRotation(
  programme: Programme,
  ctx: RotationContext,
  lockedAssignments: Partial<Record<CrewPosition, string>> = {}
): RotationSuggestion[] {
  const activeCrew = ctx.crewMembers.filter((m) => m.active);
  if (activeCrew.length < CREW_POSITIONS.length) {
    throw new Error(
      `Sekurang-kurangnya ${CREW_POSITIONS.length} ahli kru aktif diperlukan untuk penggiliran automatik.`
    );
  }

  const { totalByCrew, byCrewAndPosition } = buildAssignmentTallies(
    activeCrew,
    ctx.assignments,
    programme.id
  );

  // Cari tarikh terakhir setiap ahli bertugas untuk tie-breaking adil
  const programmeById = new Map(ctx.programmes.map((p) => [p.id, p]));
  const lastDateByCrew = new Map<string, string>();
  for (const a of ctx.assignments) {
    if (a.programmeId === programme.id) continue;
    const prog = programmeById.get(a.programmeId);
    if (!prog || prog.date > programme.date) continue;
    const prev = lastDateByCrew.get(a.crewId) ?? '';
    if (prog.date > prev) {
      lastDateByCrew.set(a.crewId, prog.date);
    }
  }

  const chosenCrewIds = new Set<string>();
  const suggestions: RotationSuggestion[] = [];

  // Pertama: kekalkan jawatan yang dikunci manual jika sah dan unik
  const lockedPositions = new Map<CrewPosition, string>();
  for (const position of CREW_POSITIONS) {
    const lockedId = lockedAssignments[position];
    if (lockedId && activeCrew.some((c) => c.id === lockedId) && !chosenCrewIds.has(lockedId)) {
      lockedPositions.set(position, lockedId);
      chosenCrewIds.add(lockedId);
    }
  }

  // Kedua: agihkan baki jawatan secara adil mengikut skor keutamaan
  for (const position of CREW_POSITIONS) {
    const lockedId = lockedPositions.get(position);
    if (lockedId) {
      const member = activeCrew.find((c) => c.id === lockedId)!;
      const total = totalByCrew.get(lockedId) ?? 0;
      const posCount = byCrewAndPosition.get(lockedId)?.[position] ?? 0;
      suggestions.push({
        position,
        crewId: member.id,
        crewName: member.name,
        previousTotal: total,
        previousPositionCount: posCount,
        reason: 'Dikekalkan (penetapan manual pentadbir).',
      });
      continue;
    }

    const candidates = activeCrew
      .filter((member) => !chosenCrewIds.has(member.id))
      .map((member, index) => {
        const total = totalByCrew.get(member.id) ?? 0;
        const posCount = byCrewAndPosition.get(member.id)?.[position] ?? 0;
        const lastPos = findLastPositionForCrew(
          member.id,
          programme.date,
          programme.id,
          ctx.programmes,
          ctx.assignments
        );
        const consecutivePenalty = lastPos === position ? 1 : 0;
        const lastDate = lastDateByCrew.get(member.id) ?? '0000-00-00';

        // Skor lebih rendah = keutamaan lebih tinggi
        // Pemberat utama: jumlah tugasan keseluruhan > kekerapan jawatan ini > penalti ulangan berturut-turut
        const score = total * 100 + posCount * 35 + consecutivePenalty * 18;

        return {
          member,
          total,
          posCount,
          consecutivePenalty,
          lastDate,
          index,
          score,
        };
      });

    candidates.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.total !== b.total) return a.total - b.total;
      if (a.posCount !== b.posCount) return a.posCount - b.posCount;
      if (a.lastDate !== b.lastDate) return a.lastDate.localeCompare(b.lastDate);
      return a.index - b.index;
    });

    const winner = candidates[0];
    chosenCrewIds.add(winner.member.id);

    const reasonParts = [
      `Jumlah tugasan semasa: ${winner.total}`,
      `${position}: ${winner.posCount} kali`,
    ];
    if (winner.consecutivePenalty === 0) {
      reasonParts.push('elak ulangan berturut-turut');
    }

    suggestions.push({
      position,
      crewId: winner.member.id,
      crewName: winner.member.name,
      previousTotal: winner.total,
      previousPositionCount: winner.posCount,
      reason: reasonParts.join(' · '),
    });
  }

  return suggestions;
}

/**
 * Mengira penggiliran semula secara berurutan bagi semua program yang dipilih
 * (berguna untuk penjanaan jadual tahunan yang seimbang).
 */
export function generateBatchRotation(
  targetProgrammes: Programme[],
  allProgrammes: Programme[],
  existingAssignments: Assignment[],
  crewMembers: CrewMember[],
  respectConfirmed = true
): Map<string, RotationSuggestion[]> {
  const sortedTargets = [...targetProgrammes].sort((a, b) => a.date.localeCompare(b.date));
  const targetIds = new Set(sortedTargets.map((p) => p.id));

  // Mulakan dengan tugasan di luar kumpulan sasaran sahaja
  const workingAssignments: Assignment[] = existingAssignments.filter((a) => {
    if (!targetIds.has(a.programmeId)) return true;
    const prog = allProgrammes.find((p) => p.id === a.programmeId);
    if (respectConfirmed && prog?.assignmentsConfirmed) return true;
    return false;
  });

  const results = new Map<string, RotationSuggestion[]>();
  const now = new Date().toISOString();

  for (const programme of sortedTargets) {
    if (respectConfirmed && programme.assignmentsConfirmed) {
      continue;
    }

    const suggestions = generateFairRotation(programme, {
      programmes: allProgrammes,
      assignments: workingAssignments,
      crewMembers,
    });

    results.set(programme.id, suggestions);

    // Tambah tugasan baharu ke workingAssignments supaya program seterusnya dikira adil
    for (const s of suggestions) {
      workingAssignments.push({
        id: `sim-${programme.id}-${s.position}`,
        programmeId: programme.id,
        position: s.position,
        crewId: s.crewId,
        isManual: false,
        updatedAt: now,
      });
    }
  }

  return results;
}

/**
 * Mengira statistik keadilan agihan tugasan secara objektif.
 */
export function calculateFairnessMetrics(
  stats: Array<{
    crew: CrewMember;
    totalAssignments: number;
    positionCounts: Record<CrewPosition, number>;
    attendanceRecorded: number;
    presentCount: number;
    absentCount: number;
    replacementCount: number;
    unrecordedCount: number;
    attendanceRate: number;
    replacementDutyCount: number;
  }>
): FairnessMetrics {
  const positionVariance: Record<CrewPosition, { min: number; max: number; diff: number }> = {
    Jurugambar: { min: 0, max: 0, diff: 0 },
    Juruvideo: { min: 0, max: 0, diff: 0 },
    Wartawan: { min: 0, max: 0, diff: 0 },
    Editor: { min: 0, max: 0, diff: 0 },
  };

  if (stats.length === 0) {
    return {
      highestMember: null,
      lowestMember: null,
      meanAssignments: 0,
      variance: 0,
      stdDev: 0,
      rangeDiff: 0,
      fairnessScore: 100,
      indicatorLabel: 'Sangat Seimbang',
      positionVariance,
    };
  }

  const activeStats = stats.filter((s) => s.crew.active);
  const pool = activeStats.length > 0 ? activeStats : stats;

  const sorted = [...pool].sort((a, b) => b.totalAssignments - a.totalAssignments);
  const highestMember = sorted[0];
  const lowestMember = sorted[sorted.length - 1];
  const totals = pool.map((s) => s.totalAssignments);
  const meanAssignments = totals.reduce((sum, val) => sum + val, 0) / pool.length;
  const variance =
    totals.reduce((sum, val) => sum + Math.pow(val - meanAssignments, 2), 0) / pool.length;
  const stdDev = Math.sqrt(variance);
  const rangeDiff = highestMember.totalAssignments - lowestMember.totalAssignments;

  for (const pos of CREW_POSITIONS) {
    const counts = pool.map((s) => s.positionCounts[pos]);
    const min = Math.min(...counts);
    const max = Math.max(...counts);
    positionVariance[pos] = { min, max, diff: max - min };
  }

  // Indeks keseimbangan objektif: 100 apabila varians 0; berkurang berdasarkan sisihan piawai
  const fairnessScore =
    meanAssignments === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round((1 - stdDev / Math.max(meanAssignments, 1)) * 100)));

  let indicatorLabel: FairnessMetrics['indicatorLabel'] = 'Sangat Seimbang';
  if (rangeDiff <= 1 && stdDev <= 0.6) {
    indicatorLabel = 'Sangat Seimbang';
  } else if (rangeDiff <= 2 && stdDev <= 1.0) {
    indicatorLabel = 'Seimbang';
  } else if (rangeDiff <= 3 || stdDev <= 1.6) {
    indicatorLabel = 'Perlu Perhatian';
  } else {
    indicatorLabel = 'Tidak Seimbang';
  }

  return {
    highestMember,
    lowestMember,
    meanAssignments: Number(meanAssignments.toFixed(2)),
    variance: Number(variance.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    rangeDiff,
    fairnessScore,
    indicatorLabel,
    positionVariance,
  };
}
