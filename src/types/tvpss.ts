export type UserRole = 'admin' | 'crew';

export type ProgrammeStatus = 'Dirancang' | 'Selesai' | 'Ditangguhkan';

export type CrewPosition = 'Jurugambar' | 'Juruvideo' | 'Wartawan' | 'Editor';

export const CREW_POSITIONS: CrewPosition[] = [
  'Jurugambar',
  'Juruvideo',
  'Wartawan',
  'Editor',
];

export const PROGRAMME_STATUSES: ProgrammeStatus[] = [
  'Dirancang',
  'Selesai',
  'Ditangguhkan',
];

export type AttendanceStatus =
  | 'Hadir'
  | 'Tidak Hadir'
  | 'Pengganti'
  | 'Belum Direkod';

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Hadir',
  'Tidak Hadir',
  'Pengganti',
  'Belum Direkod',
];

export type NavSection =
  | 'dashboard'
  | 'programmes'
  | 'crew'
  | 'rotation'
  | 'attendance'
  | 'analytics'
  | 'reports'
  | 'certificates'
  | 'settings';

export interface CrewMember {
  id: string;
  name: string;
  email?: string;
  className?: string;
  phone?: string;
  active: boolean;
  joinedYear: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Programme {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  location: string;
  description: string;
  status: ProgrammeStatus;
  assignmentsConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Assignment {
  id: string;
  programmeId: string;
  position: CrewPosition;
  crewId: string;
  isManual: boolean;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  programmeId: string;
  crewId: string;
  status: AttendanceStatus;
  replacedByCrewId?: string | null;
  notes?: string;
  updatedAt: string;
}

export interface IssuedCertificate {
  id: string;
  serialNo: string;
  crewId: string;
  crewName: string;
  year: number;
  tierTitle: string;
  customNote: string;
  totalAssignments: number;
  presentCount: number;
  attendanceRate: number;
  issuedDate: string; // YYYY-MM-DD
  signatoryName: string;
  signatoryRole: string;
  createdAt: string;
}

export interface AppSettings {
  schoolName: string;
  tvpssUnitName: string;
  academicYear: number;
  signatoryName: string;
  signatoryRole: string;
  advisorName: string;
  advisorRole: string;
  certificatePrefix: string;
  minAssignmentsForCertificate: number;
}

export interface AuthSession {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  crewId?: string | null;
  mode: 'supabase' | 'local';
}

export interface CrewPerformanceStat {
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
}

export interface FairnessMetrics {
  highestMember: CrewPerformanceStat | null;
  lowestMember: CrewPerformanceStat | null;
  meanAssignments: number;
  variance: number;
  stdDev: number;
  rangeDiff: number;
  fairnessScore: number; // 0-100 objective spread index
  indicatorLabel: 'Sangat Seimbang' | 'Seimbang' | 'Perlu Perhatian' | 'Tidak Seimbang';
  positionVariance: Record<CrewPosition, { min: number; max: number; diff: number }>;
}

export interface TVPSSDatabaseState {
  crewMembers: CrewMember[];
  programmes: Programme[];
  assignments: Assignment[];
  attendance: AttendanceRecord[];
  certificates: IssuedCertificate[];
  settings: AppSettings;
}
