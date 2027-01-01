import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Assignment,
  AuthSession,
  NavSection,
  Programme,
  TVPSSDatabaseState,
} from '../types/tvpss';
import { formatMalayDate, type OverallAnalytics } from '../lib/analytics';

interface DashboardViewProps {
  state: TVPSSDatabaseState;
  analytics: OverallAnalytics;
  session: AuthSession;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  state,
  analytics,
  session,
  onNavigate,
}: DashboardViewProps) {
  const isAdmin = session.role === 'admin';
  const today = new Date().toISOString().slice(0, 10);

  const upcomingProgrammes = [...state.programmes]
    .filter((p) => p.status === 'Dirancang' && p.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));

  const displayUpcoming =
    upcomingProgrammes.length > 0
      ? upcomingProgrammes.slice(0, 5)
      : [...state.programmes]
          .filter((p) => p.status === 'Dirancang')
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 5);

  const crewMap = new Map(state.crewMembers.map((c) => [c.id, c]));

  const getAssignmentsFor = (programmeId: string): Assignment[] =>
    state.assignments.filter((a) => a.programmeId === programmeId);

  const myAssignments = session.crewId
    ? state.assignments.filter((a) => a.crewId === session.crewId)
    : [];

  const myStat = session.crewId
    ? analytics.crewStats.find((s) => s.crew.id === session.crewId)
    : null;

  return (
    <div className="space-y-8 view-enter">
      {/* Header Ringkas */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B6914] mb-1">
            Ringkasan Operasi · Tahun {state.settings.academicYear}
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold text-neutral-900 tracking-tight">
            {isAdmin ? 'Papan Pemuka Utama' : `Selamat Datang, ${session.displayName.split(' ')[0]}`}
          </h2>
          <p className="text-sm text-neutral-500 mt-1">
            {isAdmin
              ? 'Status semasa jadual produksi, keseimbangan tugasan dan rekod kehadiran kru.'
              : 'Semak jadual program, peranan tugasan anda dan rekod kehadiran tahun 2027.'}
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('rotation')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-300 hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Auto Rotation
            </button>
            <button
              type="button"
              onClick={() => onNavigate('programmes')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
              Urus Program
            </button>
          </div>
        )}
      </div>

      {/* Baris KPI Utama */}
      {isAdmin ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-neutral-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-neutral-200">
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-neutral-500 mb-3">
              <span className="text-xs font-medium">Jumlah Kru Aktif</span>
              <Users className="w-4 h-4 text-[#8B6914]" />
            </div>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {analytics.activeCrew}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5 tabular-nums">
              Daripada {analytics.totalCrew} berdaftar
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-neutral-500 mb-3">
              <span className="text-xs font-medium">Program 2027</span>
              <Calendar className="w-4 h-4 text-[#8B6914]" />
            </div>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {analytics.totalProgrammes}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5 tabular-nums">
              {analytics.completedProgrammes} selesai · {analytics.plannedProgrammes} dirancang
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-neutral-500 mb-3">
              <span className="text-xs font-medium">Kadar Kehadiran</span>
              <ClipboardCheck className="w-4 h-4 text-[#8B6914]" />
            </div>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {analytics.recordedAttendanceCount > 0
                ? `${analytics.overallAttendanceRate}%`
                : '—'}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5 tabular-nums">
              {analytics.recordedAttendanceCount} rekod direkodkan
            </p>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between text-neutral-500 mb-3">
              <span className="text-xs font-medium">Indeks Keseimbangan</span>
              <CheckCircle2 className="w-4 h-4 text-[#8B6914]" />
            </div>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {analytics.fairness.fairnessScore}%
            </p>
            <p className="text-xs text-[#8B6914] font-medium mt-1.5">
              {analytics.fairness.indicatorLabel}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 border border-neutral-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-neutral-200">
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-neutral-500 mb-3">Tugasan Saya</p>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {myStat?.totalAssignments ?? 0}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5">Sepanjang tahun 2027</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-neutral-500 mb-3">Kehadiran Saya</p>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {myStat && myStat.attendanceRecorded > 0 ? `${myStat.attendanceRate}%` : '—'}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5 tabular-nums">
              {myStat?.presentCount ?? 0} hadir · {myStat?.absentCount ?? 0} tidak hadir
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-neutral-500 mb-3">Tugas Pengganti</p>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {myStat?.replacementDutyCount ?? 0}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5">Kali menggantikan rakan</p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-xs font-medium text-neutral-500 mb-3">Program Akan Datang</p>
            <p className="text-3xl font-semibold text-neutral-900 font-mono tabular-nums">
              {analytics.plannedProgrammes}
            </p>
            <p className="text-xs text-neutral-500 mt-1.5">Dalam jadual tahunan</p>
          </div>
        </div>
      )}

      {/* Grid Utama 2 Lajur */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Carta Aktiviti Bulanan */}
        <div className="lg:col-span-7 bg-white border border-neutral-200 p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-base font-semibold text-neutral-900">
                Aktiviti Program Bulanan 2027
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Jumlah program mengikut status pelaksanaan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-[#8B6914] hover:text-[#0C0C0E] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Analisis Penuh
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-64 w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.monthlyActivity}
                margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: '#525252' }}
                  axisLine={{ stroke: '#E5E5E5' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#525252' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0C0E',
                    border: '1px solid #D4AF37',
                    borderRadius: 0,
                    color: '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="selesai" name="Selesai" stackId="a" fill="#0C0C0E" />
                <Bar dataKey="dirancang" name="Dirancang" stackId="a" fill="#D4AF37" />
                <Bar dataKey="ditangguhkan" name="Ditangguhkan" stackId="a" fill="#A3A3A3" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center gap-5 pt-4 mt-4 border-t border-neutral-100 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-[#0C0C0E]" /> Selesai
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-[#D4AF37]" /> Dirancang
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-neutral-400" /> Ditangguhkan
            </span>
          </div>
        </div>

        {/* Ringkasan Pantas */}
        <div className="lg:col-span-5 bg-[#0C0C0E] text-white p-6 flex flex-col justify-between border border-[#1E1E24]">
          <div>
            <p className="text-xs font-medium text-[#D4AF37] mb-2">
              {isAdmin ? 'Analisis Keseimbangan Kru' : 'Ringkasan Peranan Saya'}
            </p>
            <h3 className="text-lg font-semibold leading-snug mb-4">
              {isAdmin
                ? `Varians agihan semasa ialah ${analytics.fairness.variance} dengan julat ${analytics.fairness.rangeDiff} tugasan.`
                : 'Agihan tugasan anda sepanjang tahun 2027'}
            </h3>

            {isAdmin ? (
              <div className="space-y-3 text-sm border-t border-white/10 pt-4">
                <div className="flex items-start justify-between gap-4">
                  <span className="text-neutral-400 text-xs">Tugasan Tertinggi</span>
                  <div className="text-right">
                    <p className="text-xs font-medium text-white">
                      {analytics.fairness.highestMember?.crew.name ?? '—'}
                    </p>
                    <p className="text-xs text-[#D4AF37] font-mono tabular-nums">
                      {analytics.fairness.highestMember?.totalAssignments ?? 0} tugasan
                    </p>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-4 pt-3 border-t border-white/10">
                  <span className="text-neutral-400 text-xs">Tugasan Terendah</span>
                  <div className="text-right">
                    <p className="text-xs font-medium text-white">
                      {analytics.fairness.lowestMember?.crew.name ?? '—'}
                    </p>
                    <p className="text-xs text-[#D4AF37] font-mono tabular-nums">
                      {analytics.fairness.lowestMember?.totalAssignments ?? 0} tugasan
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/10">
                  <span className="text-neutral-400 text-xs">Purata Tugasan</span>
                  <span className="text-xs font-mono tabular-nums text-white">
                    {analytics.fairness.meanAssignments} / ahli
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10">
                {(['Jurugambar', 'Juruvideo', 'Wartawan', 'Editor'] as const).map((pos) => (
                  <div key={pos}>
                    <p className="text-xs text-neutral-400">{pos}</p>
                    <p className="text-2xl font-semibold text-[#D4AF37] font-mono tabular-nums mt-0.5">
                      {myStat?.positionCounts[pos] ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="pt-6 mt-6 border-t border-white/10 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('certificates')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] transition-colors whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5" />
                Jana E-Sijil 2027
              </button>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white border border-white/25 hover:border-[#D4AF37] transition-colors whitespace-nowrap"
              >
                Rekod Kehadiran
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Senarai Program Akan Datang */}
      <div className="bg-white border border-neutral-200">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-neutral-200">
          <div>
            <h3 className="text-base font-semibold text-neutral-900">
              {isAdmin ? 'Program Akan Datang' : 'Jadual Tugasan Saya'}
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              {isAdmin
                ? 'Semak barisan kru bertugas untuk program seterusnya'
                : 'Semua program di mana anda dijadualkan bertugas'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('programmes')}
            className="text-xs font-medium text-[#8B6914] hover:text-[#0C0C0E] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            Lihat Semua
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          {isAdmin ? (
            displayUpcoming.length === 0 ? (
              <div className="p-10 text-center text-sm text-neutral-500">
                Tiada program dirancang buat masa ini.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                    <th className="py-3 px-6">Program</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                    <th className="py-3 px-4">Jurugambar</th>
                    <th className="py-3 px-4">Juruvideo</th>
                    <th className="py-3 px-4">Wartawan</th>
                    <th className="py-3 px-4">Editor</th>
                    <th className="py-3 px-6 text-right">Pengesahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {displayUpcoming.map((prog: Programme) => {
                    const asgs = getAssignmentsFor(prog.id);
                    const findName = (pos: string) => {
                      const a = asgs.find((x) => x.position === pos);
                      if (!a) return '—';
                      return crewMap.get(a.crewId)?.name.split(' ')[0] ?? '—';
                    };
                    return (
                      <tr key={prog.id} className="hover:bg-neutral-50 transition-colors">
                        <td className="py-3.5 px-6 font-medium text-neutral-900 min-w-[210px]">
                          {prog.title}
                          {prog.location && (
                            <span className="block font-normal text-neutral-500 mt-0.5">
                              {prog.location}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                          {formatMalayDate(prog.date)}
                        </td>
                        <td className="py-3.5 px-4 text-neutral-700">{findName('Jurugambar')}</td>
                        <td className="py-3.5 px-4 text-neutral-700">{findName('Juruvideo')}</td>
                        <td className="py-3.5 px-4 text-neutral-700">{findName('Wartawan')}</td>
                        <td className="py-3.5 px-4 text-neutral-700">{findName('Editor')}</td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              prog.assignmentsConfirmed
                                ? 'text-emerald-700'
                                : 'text-[#8B6914]'
                            }`}
                          >
                            {prog.assignmentsConfirmed ? 'Disahkan' : 'Cadangan'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : myAssignments.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              Belum ada tugasan direkodkan untuk akaun anda.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-3 px-6">Program</th>
                  <th className="py-3 px-4 whitespace-nowrap">Tarikh</th>
                  <th className="py-3 px-4">Jawatan</th>
                  <th className="py-3 px-4">Lokasi</th>
                  <th className="py-3 px-6 text-right">Status Program</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {myAssignments
                  .map((a) => ({
                    assignment: a,
                    programme: state.programmes.find((p) => p.id === a.programmeId),
                  }))
                  .filter((x): x is { assignment: Assignment; programme: Programme } =>
                    Boolean(x.programme)
                  )
                  .sort((a, b) => a.programme.date.localeCompare(b.programme.date))
                  .map(({ assignment, programme }) => (
                    <tr key={assignment.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-3.5 px-6 font-medium text-neutral-900">
                        {programme.title}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-neutral-600 whitespace-nowrap">
                        {formatMalayDate(programme.date)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#8B6914]">
                        {assignment.position}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-600">
                        {programme.location || '—'}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap text-neutral-700">
                        {programme.status}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
