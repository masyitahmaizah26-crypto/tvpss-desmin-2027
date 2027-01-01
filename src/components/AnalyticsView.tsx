import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CREW_POSITIONS } from '../types/tvpss';
import { getShortCrewName, type OverallAnalytics } from '../lib/analytics';

interface AnalyticsViewProps {
  analytics: OverallAnalytics;
}

const PIE_COLORS = ['#0C0C0E', '#D4AF37', '#525252', '#A88B2E'];

export function AnalyticsView({ analytics }: AnalyticsViewProps) {
  const assignmentChartData = analytics.crewStats.map((s) => ({
    name: getShortCrewName(s.crew.name),
    fullName: s.crew.name,
    jumlah: s.totalAssignments,
    Jurugambar: s.positionCounts.Jurugambar,
    Juruvideo: s.positionCounts.Juruvideo,
    Wartawan: s.positionCounts.Wartawan,
    Editor: s.positionCounts.Editor,
  }));

  return (
    <div className="space-y-8 view-enter">
      {/* Header */}
      <div className="border-b border-neutral-200 pb-6">
        <p className="text-xs font-medium text-[#8B6914] mb-1">
          Statistik Objektif · Data Masa Nyata
        </p>
        <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
          Analisis Prestasi
        </h2>
        <p className="text-sm text-neutral-500 mt-1">
          Pembentangan data penglibatan, taburan tugasan dan kehadiran secara objektif tanpa penilaian tunggal.
        </p>
      </div>

      {/* Statistik Keseluruhan */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border border-neutral-200 bg-white divide-y md:divide-y-0 md:divide-x divide-neutral-200">
        {[
          { label: 'Jumlah Kru', val: analytics.totalCrew },
          { label: 'Jumlah Program', val: analytics.totalProgrammes },
          { label: 'Jumlah Tugasan', val: analytics.totalAssignments },
          { label: 'Program Selesai', val: analytics.completedProgrammes },
          { label: 'Rekod Kehadiran', val: analytics.recordedAttendanceCount },
          {
            label: 'Kadar Kehadiran',
            val:
              analytics.recordedAttendanceCount > 0
                ? `${analytics.overallAttendanceRate}%`
                : '—',
          },
        ].map((item) => (
          <div key={item.label} className="p-4 sm:p-5">
            <p className="text-[11px] font-medium text-neutral-500">{item.label}</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-neutral-900 mt-1">
              {item.val}
            </p>
          </div>
        ))}
      </div>

      {/* Analisis Keadilan Agihan */}
      <div className="bg-[#0C0C0E] text-white p-6 border border-[#1E1E24]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/10">
          <div>
            <p className="text-xs font-medium text-[#D4AF37] mb-1">Analisis Keadilan Agihan</p>
            <h3 className="text-xl font-semibold">
              Penunjuk Keseimbangan: {analytics.fairness.indicatorLabel}
            </h3>
            <p className="text-xs text-neutral-400 mt-1">
              Varians dikira berdasarkan perbezaan bilangan tugasan antara semua ahli kru aktif.
            </p>
          </div>
          <div className="flex items-center gap-8 shrink-0">
            <div>
              <p className="text-[11px] text-neutral-400">Skor Keseimbangan</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#D4AF37]">
                {analytics.fairness.fairnessScore}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-neutral-400">Varians</p>
              <p className="text-3xl font-semibold font-mono tabular-nums text-white">
                {analytics.fairness.variance}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-5 text-xs">
          <div>
            <p className="text-neutral-400 mb-1">Tugasan Tertinggi</p>
            <p className="font-semibold text-white">
              {analytics.fairness.highestMember?.crew.name ?? '—'}
            </p>
            <p className="font-mono tabular-nums text-[#D4AF37] mt-0.5">
              {analytics.fairness.highestMember?.totalAssignments ?? 0} tugasan
            </p>
          </div>
          <div>
            <p className="text-neutral-400 mb-1">Tugasan Terendah</p>
            <p className="font-semibold text-white">
              {analytics.fairness.lowestMember?.crew.name ?? '—'}
            </p>
            <p className="font-mono tabular-nums text-[#D4AF37] mt-0.5">
              {analytics.fairness.lowestMember?.totalAssignments ?? 0} tugasan
            </p>
          </div>
          <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CREW_POSITIONS.map((pos) => {
              const pv = analytics.fairness.positionVariance[pos];
              return (
                <div key={pos} className="border border-white/10 p-2.5">
                  <p className="text-neutral-400 text-[11px]">{pos}</p>
                  <p className="font-mono tabular-nums text-white text-sm font-semibold mt-0.5">
                    Beza: {pv.diff}
                  </p>
                  <p className="font-mono tabular-nums text-[10px] text-neutral-400">
                    Min {pv.min} · Maks {pv.max}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Carta Bar & Carta Pai */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-neutral-200 p-6">
          <h3 className="text-base font-semibold text-neutral-900">
            Perbandingan Jumlah Tugasan Mengikut Kru
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-6">
            Pecahan jawatan Jurugambar, Juruvideo, Wartawan dan Editor bagi setiap ahli
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={assignmentChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 28 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis
                  dataKey="name"
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                  tick={{ fontSize: 10, fill: '#525252' }}
                  height={56}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#525252' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0C0E',
                    border: '1px solid #D4AF37',
                    borderRadius: 0,
                    color: '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Jurugambar" stackId="pos" fill="#0C0C0E" />
                <Bar dataKey="Juruvideo" stackId="pos" fill="#D4AF37" />
                <Bar dataKey="Wartawan" stackId="pos" fill="#525252" />
                <Bar dataKey="Editor" stackId="pos" fill="#B89B3C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-neutral-200 p-6 flex flex-col">
          <h3 className="text-base font-semibold text-neutral-900">
            Taburan Empat Jawatan
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-4">
            Jumlah pengagihan mengikut peranan produksi
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.positionDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {analytics.positionDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0C0E',
                    border: '1px solid #D4AF37',
                    borderRadius: 0,
                    color: '#FFFFFF',
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 pt-3 border-t border-neutral-100 text-xs mt-auto">
            {analytics.positionDistribution.map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-neutral-700">
                  <span
                    className="w-2.5 h-2.5"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {item.name}
                </span>
                <span className="font-mono tabular-nums font-semibold text-neutral-900">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Carta Aktiviti Bulanan & Perbandingan Kehadiran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-neutral-200 p-6">
          <h3 className="text-base font-semibold text-neutral-900">
            Aktiviti Program Bulanan 2027
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-5">
            Bilangan program dirancang, selesai dan ditangguhkan
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.monthlyActivity}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#525252' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#525252' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0C0E',
                    border: '1px solid #D4AF37',
                    borderRadius: 0,
                    color: '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="selesai" name="Selesai" fill="#0C0C0E" />
                <Bar dataKey="dirancang" name="Dirancang" fill="#D4AF37" />
                <Bar dataKey="ditangguhkan" name="Ditangguhkan" fill="#A3A3A3" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 p-6">
          <h3 className="text-base font-semibold text-neutral-900">
            Perbandingan Kehadiran Kru
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5 mb-5">
            Bilangan Hadir, Tidak Hadir dan Pengganti bagi setiap ahli
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.attendanceComparison}
                margin={{ top: 8, right: 8, left: -20, bottom: 28 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                  tick={{ fontSize: 10, fill: '#525252' }}
                  height={56}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#525252' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C0C0E',
                    border: '1px solid #D4AF37',
                    borderRadius: 0,
                    color: '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="hadir" name="Hadir" fill="#0C0C0E" />
                <Bar dataKey="pengganti" name="Pengganti" fill="#D4AF37" />
                <Bar dataKey="tidakHadir" name="Tidak Hadir" fill="#B91C1C" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Pecahan Prestasi Individu */}
      <div className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200">
          <h3 className="text-base font-semibold text-neutral-900">
            Pecahan Rekod Individu Kru 2027
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
              <tr>
                <th className="py-3 px-5">Nama Ahli Kru</th>
                <th className="py-3 px-3 text-center">Jumlah</th>
                <th className="py-3 px-3 text-center">Foto</th>
                <th className="py-3 px-3 text-center">Video</th>
                <th className="py-3 px-3 text-center">Wartawan</th>
                <th className="py-3 px-3 text-center">Editor</th>
                <th className="py-3 px-3 text-center">Hadir</th>
                <th className="py-3 px-3 text-center">Tidak Hadir</th>
                <th className="py-3 px-3 text-center">Pengganti</th>
                <th className="py-3 px-5 text-right">% Kehadiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {analytics.crewStats.map((s) => (
                <tr key={s.crew.id} className="hover:bg-neutral-50">
                  <td className="py-3 px-5 font-medium text-neutral-900 min-w-[230px]">
                    {s.crew.name}
                  </td>
                  <td className="py-3 px-3 text-center font-mono font-semibold tabular-nums text-neutral-900">
                    {s.totalAssignments}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-neutral-600">
                    {s.positionCounts.Jurugambar}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-neutral-600">
                    {s.positionCounts.Juruvideo}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-neutral-600">
                    {s.positionCounts.Wartawan}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-neutral-600">
                    {s.positionCounts.Editor}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-emerald-700">
                    {s.presentCount}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-red-700">
                    {s.absentCount}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums text-[#8B6914]">
                    {s.replacementDutyCount}
                  </td>
                  <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-neutral-900">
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
