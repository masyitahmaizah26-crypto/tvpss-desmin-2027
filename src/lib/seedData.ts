import {
  CREW_POSITIONS,
  type AppSettings,
  type Assignment,
  type AttendanceRecord,
  type CrewMember,
  type CrewPerformanceStat,
  type CrewPosition,
  type Programme,
  type TVPSSDatabaseState,
} from '../types/tvpss';
import { generateFairRotation } from './rotationEngine';

const NOW = '2027-01-01T08:00:00.000Z';

export const OFFICIAL_CREW_NAMES: string[] = [
  'DAHLIA BINTI AHMAD JOHANIE',
  'NUR SHAFIERA ARISSA BINTI SAIFULISAM',
  'HUDA BATRISYIA BINTI KHAIRUL ANUAR',
  'VETO GLORY THOMAS',
  'DAYANG NUR AINUL MADIAH BINTI ABANG ISWANDI',
  'NAZRIL HILMAN HAQIMI BIN SYAZRIL AMRI',
  'HANNA SAFIA BINTI MOHAMED FAHMIE',
  'NUR IZZATI NADHIRAH BINTI MOHD SAIDI',
  'KU AISYARINA BINTI KU ALIAS',
  'MUHAMMAD RAYYAN DANISH',
  'AKIRA',
];

export const DEFAULT_SETTINGS: AppSettings = {
  schoolName: 'SMK DESMIN',
  tvpssUnitName: 'TVPSS DESMIN 2027',
  academicYear: 2027,
  signatoryName: 'PN. HAJAH ZAINAB BINTI AHMAD',
  signatoryRole: 'Pengetua SMK DESMIN',
  advisorName: 'CIK WAN MASYITAH MAIZAH BINTI HASHIM',
  advisorRole: 'Guru Penyelaras TVPSS DESMIN',
  certificatePrefix: 'TVPSS/DESMIN/2027',
  minAssignmentsForCertificate: 1,
};

function makeSeedCrew(): CrewMember[] {
  const classes = [
    '5 Al-Farabi',
    '5 Ibn Sina',
    '4 Al-Biruni',
    '5 Al-Khawarizmi',
    '4 Ibn Battuta',
    '5 Al-Kindi',
    '4 Al-Farabi',
    '5 Al-Biruni',
    '3 Al-Razi',
    '4 Al-Khawarizmi',
    '3 Ibn Sina',
  ];
  return OFFICIAL_CREW_NAMES.map((name, i) => ({
    id: `crew-${String(i + 1).padStart(2, '0')}`,
    name,
    className: classes[i] || '',
    email: `${name
      .toLowerCase()
      .split(' ')[0]
      .replace(/[^a-z]/g, '')}.tvpss2027@desmin.edu.my`,
    phone: '',
    active: true,
    joinedYear: 2027,
    notes: 'Ahli kru produksi rasmi TVPSS DESMIN sesi 2027.',
    createdAt: NOW,
    updatedAt: NOW,
  }));
}

function makeSeedProgrammes(): Programme[] {
  const items: Array<{
    title: string;
    date: string;
    location: string;
    description: string;
    status: Programme['status'];
    confirmed: boolean;
  }> = [
    {
      title: 'Perhimpunan Rasmi Pembukaan Sesi 2027',
      date: '2027-01-04',
      location: 'Dataran Perhimpunan',
      description: 'Liputan fotografi, rakaman video dan laporan berita hari pertama persekolahan sesi 2027.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Program Orientasi Tingkatan 1 & 4',
      date: '2027-01-14',
      location: 'Dewan Gemilang',
      description: 'Dokumentasi sesi suai kenal, ceramah motivasi dan temu bual pelajar baharu.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Kejohanan Merentas Desa Peringkat Sekolah',
      date: '2027-01-29',
      location: 'Padang Utama & Laluan Luar',
      description: 'Rakaman aksi larian, majlis penyampaian pingat serta liputan sorotan khas.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Majlis Watikah Pelantikan Pemimpin Pelajar',
      date: '2027-02-12',
      location: 'Dewan Gemilang',
      description: 'Liputan pelantikan pengawas sekolah, pengawas PSS dan kru TVPSS DESMIN 2027.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Minggu Bahasa & Nilam Kebangsaan',
      date: '2027-03-08',
      location: 'Pusat Sumber Sekolah',
      description: 'Rakaman pertandingan deklamasi sajak, resensi buku dan segmen bual bicara Nilam.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Mesyuarat Agung PIBG Kali Ke-24',
      date: '2027-03-20',
      location: 'Dewan Gemilang',
      description: 'Dokumentasi rasmi ucapan perasmian, pembentangan laporan tahunan dan sesi bergambar.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Karnival Kokurikulum & Hari Usahawan',
      date: '2027-04-17',
      location: 'Dataran Kejat & Foyer',
      description: 'Liputan gerai jualan, pameran kelab persatuan dan temu bual pengunjung.',
      status: 'Selesai',
      confirmed: true,
    },
    {
      title: 'Sambutan Hari Guru Peringkat Sekolah',
      date: '2027-05-16',
      location: 'Dewan Gemilang',
      description: 'Produksi video montaj penghargaan guru, persembahan pentas dan liputan penuh.',
      status: 'Dirancang',
      confirmed: true,
    },
    {
      title: 'Pesta Buku & Kem Membaca 1Malaysia',
      date: '2027-06-15',
      location: 'Pusat Sumber Sekolah',
      description: 'Liputan aktiviti galakan membaca dan sesi ulasan buku oleh wartawan muda.',
      status: 'Dirancang',
      confirmed: false,
    },
    {
      title: 'Sukan Tahunan Sekolah Kali Ke-19',
      date: '2027-07-10',
      location: 'Stadium Mini Daerah',
      description: 'Liputan acara padang dan balapan, perbarisan rumah sukan serta upacara penutup.',
      status: 'Dirancang',
      confirmed: false,
    },
    {
      title: 'Pelancaran Bulan Kebangsaan 2027',
      date: '2027-08-09',
      location: 'Dataran Perhimpunan',
      description: 'Rakaman nyanyian lagu patriotik, gimik pelancaran dan dokumentasi khas merdeka.',
      status: 'Dirancang',
      confirmed: false,
    },
    {
      title: 'Majlis Penutupan Bulan Kebangsaan & Hari Malaysia',
      date: '2027-09-17',
      location: 'Dewan Gemilang',
      description: 'Liputan persembahan kebudayaan, penyampaian hadiah dan video rangkuman bulanan.',
      status: 'Dirancang',
      confirmed: false,
    },
    {
      title: 'Hari Anugerah Cemerlang & Kokurikulum',
      date: '2027-10-22',
      location: 'Dewan Gemilang',
      description: 'Dokumentasi penyampaian anugerah akademik serta temu bual penerima anugerah utama.',
      status: 'Dirancang',
      confirmed: false,
    },
    {
      title: 'Buletin Akhir Tahun & Majlis Apresiasi TVPSS',
      date: '2027-11-18',
      location: 'Studio TVPSS DESMIN',
      description: 'Rakaman episod penutup 2027 dan penyampaian e-sijil penghargaan kru produksi.',
      status: 'Dirancang',
      confirmed: false,
    },
  ];

  return items.map((item, i) => ({
    id: `prog-${String(i + 1).padStart(2, '0')}`,
    title: item.title,
    date: item.date,
    location: item.location,
    description: item.description,
    status: item.status,
    assignmentsConfirmed: item.confirmed,
    createdAt: NOW,
    updatedAt: NOW,
  }));
}

export function createInitialSeedState(): TVPSSDatabaseState {
  const crewMembers = makeSeedCrew();
  const programmes = makeSeedProgrammes();
  const assignments: Assignment[] = [];
  const attendance: AttendanceRecord[] = [];

  // Jana tugasan awal secara adil menggunakan algoritma penggiliran sebenar
  for (const programme of programmes) {
    const suggestions = generateFairRotation(programme, {
      programmes,
      assignments,
      crewMembers,
    });
    for (const s of suggestions) {
      assignments.push({
        id: `asg-${programme.id}-${s.position}`,
        programmeId: programme.id,
        position: s.position,
        crewId: s.crewId,
        isManual: false,
        updatedAt: NOW,
      });
    }
  }

  // Rekod kehadiran realistik berasingan daripada tugasan untuk program Selesai sahaja
  const completedProgrammes = programmes.filter((p) => p.status === 'Selesai');
  completedProgrammes.forEach((prog, pIdx) => {
    crewMembers.forEach((member, cIdx) => {
      // Majoriti hadir, beberapa kes tidak hadir/pengganti realistik
      let status: AttendanceRecord['status'] = 'Hadir';
      let replacedByCrewId: string | null = null;
      let notes = '';

      if ((pIdx === 1 && cIdx === 4) || (pIdx === 3 && cIdx === 7) || (pIdx === 5 && cIdx === 2)) {
        status = 'Tidak Hadir';
        notes = 'Urusan keluarga / kenyataan guru kelas.';
      } else if ((pIdx === 2 && cIdx === 9) || (pIdx === 4 && cIdx === 6)) {
        status = 'Pengganti';
        const subMember = crewMembers[(cIdx + 2) % crewMembers.length];
        replacedByCrewId = subMember.id;
        notes = `Digantikan sementara oleh ${subMember.name}.`;
      } else if (pIdx === 6 && cIdx === 10) {
        status = 'Belum Direkod';
      }

      attendance.push({
        id: `att-${prog.id}-${member.id}`,
        programmeId: prog.id,
        crewId: member.id,
        status,
        replacedByCrewId,
        notes,
        updatedAt: NOW,
      });
    });
  });

  // Program dirancang mempunyai status Belum Direkod secara lalai
  const plannedProgrammes = programmes.filter((p) => p.status !== 'Selesai');
  plannedProgrammes.forEach((prog) => {
    crewMembers.forEach((member) => {
      attendance.push({
        id: `att-${prog.id}-${member.id}`,
        programmeId: prog.id,
        crewId: member.id,
        status: 'Belum Direkod',
        replacedByCrewId: null,
        notes: '',
        updatedAt: NOW,
      });
    });
  });

  return {
    crewMembers,
    programmes,
    assignments,
    attendance,
    certificates: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/**
 * Helper untuk mengira semula statistik bagi setiap kru dengan cepat (digunakan dalam laporan & sijil).
 */
export function computeCrewStats(state: TVPSSDatabaseState): CrewPerformanceStat[] {
  const positionTotals = (crewId: string): Record<CrewPosition, number> => {
    const counts: Record<CrewPosition, number> = {
      Jurugambar: 0,
      Juruvideo: 0,
      Wartawan: 0,
      Editor: 0,
    };
    for (const a of state.assignments) {
      if (a.crewId === crewId) {
        counts[a.position] += 1;
      }
    }
    return counts;
  };

  return state.crewMembers.map((crew) => {
    const posCounts = positionTotals(crew.id);
    const totalAssignments = CREW_POSITIONS.reduce((sum, pos) => sum + posCounts[pos], 0);
    const crewAttendance = state.attendance.filter((r) => r.crewId === crew.id);
    const presentCount = crewAttendance.filter((r) => r.status === 'Hadir').length;
    const absentCount = crewAttendance.filter((r) => r.status === 'Tidak Hadir').length;
    const replacementCount = crewAttendance.filter((r) => r.status === 'Pengganti').length;
    const unrecordedCount = crewAttendance.filter((r) => r.status === 'Belum Direkod').length;
    const attendanceRecorded = presentCount + absentCount + replacementCount;
    const attendanceRate =
      attendanceRecorded > 0 ? Math.round((presentCount / attendanceRecorded) * 100) : 0;

    // Bilangan kali kru ini bertindak sebagai pengganti kepada ahli lain
    const replacementDutyCount = state.attendance.filter(
      (r) => r.status === 'Pengganti' && r.replacedByCrewId === crew.id
    ).length;

    return {
      crew,
      totalAssignments,
      positionCounts: posCounts,
      attendanceRecorded,
      presentCount,
      absentCount,
      replacementCount,
      unrecordedCount,
      attendanceRate,
      replacementDutyCount,
    };
  });
}
