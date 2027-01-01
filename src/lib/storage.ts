import type {
  AppSettings,
  Assignment,
  AttendanceRecord,
  CrewMember,
  IssuedCertificate,
  Programme,
  TVPSSDatabaseState,
} from '../types/tvpss';
import { createInitialSeedState, DEFAULT_SETTINGS } from './seedData';
import { isSupabaseConfigured, supabase } from './supabase';

const STORAGE_KEY = 'tvpss_desmin_2027_store_v1';

export function loadLocalState(): TVPSSDatabaseState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedState();
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<TVPSSDatabaseState>;
    if (!Array.isArray(parsed.crewMembers) || parsed.crewMembers.length === 0) {
      const seed = createInitialSeedState();
      saveLocalState(seed);
      return seed;
    }
    return {
      crewMembers: parsed.crewMembers,
      programmes: Array.isArray(parsed.programmes) ? parsed.programmes : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    const seed = createInitialSeedState();
    saveLocalState(seed);
    return seed;
  }
}

export function saveLocalState(state: TVPSSDatabaseState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Gagal menyimpan data tempatan:', err);
  }
}

/**
 * Muat turun semua jadual daripada Supabase PostgreSQL apabila dikonfigurasi.
 * Jika gagal atau belum dikonfigurasi, lemparkan ralat jelas untuk pengendalian UI.
 */
export async function loadSupabaseState(): Promise<TVPSSDatabaseState> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const [crewRes, progRes, asgRes, attRes, certRes, setRes] = await Promise.all([
    supabase.from('crew_members').select('*').order('name', { ascending: true }),
    supabase.from('programmes').select('*').order('programme_date', { ascending: true }),
    supabase.from('assignments').select('*'),
    supabase.from('attendance').select('*'),
    supabase.from('certificates').select('*').order('created_at', { ascending: false }),
    supabase.from('app_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  const firstError =
    crewRes.error || progRes.error || asgRes.error || attRes.error || certRes.error || setRes.error;
  if (firstError) {
    throw new Error(`Ralat membaca pangkalan data Supabase: ${firstError.message}`);
  }

  const crewMembers: CrewMember[] = (crewRes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email ?? '',
    className: r.class_name ?? '',
    phone: r.phone ?? '',
    active: Boolean(r.active),
    joinedYear: r.joined_year ?? 2027,
    notes: r.notes ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const programmes: Programme[] = (progRes.data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    date: r.programme_date,
    location: r.location ?? '',
    description: r.description ?? '',
    status: r.status,
    assignmentsConfirmed: Boolean(r.assignments_confirmed),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const assignments: Assignment[] = (asgRes.data ?? []).map((r) => ({
    id: r.id,
    programmeId: r.programme_id,
    position: r.position,
    crewId: r.crew_id,
    isManual: Boolean(r.is_manual),
    updatedAt: r.updated_at,
  }));

  const attendance: AttendanceRecord[] = (attRes.data ?? []).map((r) => ({
    id: r.id,
    programmeId: r.programme_id,
    crewId: r.crew_id,
    status: r.status,
    replacedByCrewId: r.replaced_by_crew_id,
    notes: r.notes ?? '',
    updatedAt: r.updated_at,
  }));

  const crewNameMap = new Map(crewMembers.map((c) => [c.id, c.name]));
  const certificates: IssuedCertificate[] = (certRes.data ?? []).map((r) => ({
    id: r.id,
    serialNo: r.serial_no,
    crewId: r.crew_id,
    crewName: crewNameMap.get(r.crew_id) ?? 'Ahli Kru',
    year: r.year,
    tierTitle: r.tier_title,
    customNote: '',
    totalAssignments: r.total_assignments,
    presentCount: 0,
    attendanceRate: Number(r.attendance_rate ?? 0),
    issuedDate: r.issued_date,
    signatoryName: r.signatory_name,
    signatoryRole: r.signatory_role,
    createdAt: r.created_at,
  }));

  const s = setRes.data;
  const settings: AppSettings = s
    ? {
        ...DEFAULT_SETTINGS,
        schoolName: s.school_name ?? DEFAULT_SETTINGS.schoolName,
        tvpssUnitName: s.tvpss_unit_name ?? DEFAULT_SETTINGS.tvpssUnitName,
        academicYear: s.academic_year ?? 2027,
        signatoryName: s.signatory_name ?? DEFAULT_SETTINGS.signatoryName,
        signatoryRole: s.signatory_role ?? DEFAULT_SETTINGS.signatoryRole,
        advisorName: s.advisor_name ?? DEFAULT_SETTINGS.advisorName,
      }
    : { ...DEFAULT_SETTINGS };

  return {
    crewMembers,
    programmes,
    assignments,
    attendance,
    certificates,
    settings,
  };
}

export function validateBackupPayload(raw: unknown): TVPSSDatabaseState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate =
    'data' in raw && raw.data && typeof raw.data === 'object'
      ? (raw.data as Record<string, unknown>)
      : (raw as Record<string, unknown>);

  if (
    !Array.isArray(candidate.crewMembers) ||
    !Array.isArray(candidate.programmes) ||
    !Array.isArray(candidate.assignments) ||
    !Array.isArray(candidate.attendance)
  ) {
    return null;
  }

  return {
    crewMembers: candidate.crewMembers as CrewMember[],
    programmes: candidate.programmes as Programme[],
    assignments: candidate.assignments as Assignment[],
    attendance: candidate.attendance as AttendanceRecord[],
    certificates: Array.isArray(candidate.certificates)
      ? (candidate.certificates as IssuedCertificate[])
      : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...((candidate.settings as Partial<AppSettings>) ?? {}),
    },
  };
}

// -----------------------------------------------------------------------------
// SUPABASE CLOUD CRUD SYNC HELPERS (Aktif apabila VITE_SUPABASE_* ditetapkan)
// -----------------------------------------------------------------------------
export async function syncProgrammeToSupabase(
  prog: Omit<Programme, 'createdAt' | 'updatedAt'>,
  roleMap: Record<string, string>,
  isManualMap: Record<string, boolean>
): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const { error: progErr } = await supabase.from('programmes').upsert({
    id: prog.id,
    title: prog.title,
    programme_date: prog.date,
    location: prog.location,
    description: prog.description,
    status: prog.status,
    assignments_confirmed: prog.assignmentsConfirmed,
  });
  if (progErr) throw new Error(progErr.message);

  const { error: delErr } = await supabase
    .from('assignments')
    .delete()
    .eq('programme_id', prog.id);
  if (delErr) throw new Error(delErr.message);

  const rows = Object.entries(roleMap).map(([position, crewId]) => ({
    programme_id: prog.id,
    position,
    crew_id: crewId,
    is_manual: Boolean(isManualMap[position]),
  }));
  const { error: asgErr } = await supabase.from('assignments').insert(rows);
  if (asgErr) throw new Error(asgErr.message);
}

export async function deleteProgrammeFromSupabase(programmeId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const { error } = await supabase.from('programmes').delete().eq('id', programmeId);
  if (error) throw new Error(error.message);
}

export async function syncCrewToSupabase(
  member: Omit<CrewMember, 'createdAt' | 'updatedAt'>
): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const { error } = await supabase.from('crew_members').upsert({
    id: member.id,
    name: member.name,
    email: member.email || null,
    class_name: member.className || '',
    phone: member.phone || '',
    active: member.active,
    joined_year: member.joinedYear,
    notes: member.notes || '',
  });
  if (error) throw new Error(error.message);
}

export async function deleteCrewFromSupabase(crewId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const { error } = await supabase.from('crew_members').delete().eq('id', crewId);
  if (error) throw new Error(error.message);
}

export async function syncAttendanceToSupabase(
  programmeId: string,
  records: Array<{
    crewId: string;
    status: string;
    replacedByCrewId: string | null;
    notes: string;
  }>
): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const rows = records.map((rec) => ({
    programme_id: programmeId,
    crew_id: rec.crewId,
    status: rec.status,
    replaced_by_crew_id: rec.replacedByCrewId,
    notes: rec.notes,
  }));
  const { error } = await supabase
    .from('attendance')
    .upsert(rows, { onConflict: 'programme_id,crew_id' });
  if (error) throw new Error(error.message);
}

export async function syncCertificatesToSupabase(certs: IssuedCertificate[]): Promise<void> {
  if (!supabase || !isSupabaseConfigured || certs.length === 0) return;
  const rows = certs.map((c) => ({
    serial_no: c.serialNo,
    crew_id: c.crewId,
    year: c.year,
    tier_title: c.tierTitle,
    total_assignments: c.totalAssignments,
    attendance_rate: c.attendanceRate,
    issued_date: c.issuedDate,
    signatory_name: c.signatoryName,
    signatory_role: c.signatoryRole,
  }));
  const { error } = await supabase.from('certificates').insert(rows);
  if (error) throw new Error(error.message);
}

export async function syncSettingsToSupabase(settings: AppSettings): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  const { error } = await supabase.from('app_settings').upsert({
    id: 1,
    school_name: settings.schoolName,
    tvpss_unit_name: settings.tvpssUnitName,
    academic_year: settings.academicYear,
    signatory_name: settings.signatoryName,
    signatory_role: settings.signatoryRole,
    advisor_name: settings.advisorName,
  });
  if (error) throw new Error(error.message);
}
