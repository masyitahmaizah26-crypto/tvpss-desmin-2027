import { jsPDF } from 'jspdf';
import type { AppSettings, CrewPerformanceStat, IssuedCertificate } from '../types/tvpss';
import { formatMalayDate } from './analytics';

export interface CertificateRenderPayload {
  serialNo: string;
  tierTitle: string;
  customCitation: string;
  issuedDate: string;
  stat: CrewPerformanceStat;
  settings: AppSettings;
  showPerformanceBreakdown: boolean;
}

const EMBLEM_SRC = '/src/assets/images/tvpss_emblem_1798815208028.jpg';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawCertificatePage(
  doc: jsPDF,
  payload: CertificateRenderPayload,
  emblemDataUrl: string | null
): void {
  const { stat, settings, serialNo, tierTitle, customCitation, issuedDate, showPerformanceBreakdown } =
    payload;
  const pageW = 297; // A4 Landscape mm
  const pageH = 210;

  // Latar putih bersih premium
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Jidar obsidian luar
  doc.setDrawColor(12, 12, 14);
  doc.setLineWidth(2.4);
  doc.rect(9, 9, pageW - 18, pageH - 18);

  // Jidar emas dalam
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(0.9);
  doc.rect(13, 13, pageW - 26, pageH - 26);

  // Jidar halus dalaman kedua
  doc.setDrawColor(225, 206, 145);
  doc.setLineWidth(0.35);
  doc.rect(15.5, 15.5, pageW - 31, pageH - 31);

  // Ornamen sudut emas & hitam
  const corners: Array<[number, number, number, number]> = [
    [13, 13, 1, 1],
    [pageW - 13, 13, -1, 1],
    [13, pageH - 13, 1, -1],
    [pageW - 13, pageH - 13, -1, -1],
  ];
  doc.setDrawColor(12, 12, 14);
  doc.setLineWidth(1.2);
  for (const [cx, cy, dx, dy] of corners) {
    doc.line(cx, cy, cx + dx * 12, cy);
    doc.line(cx, cy, cx, cy + dy * 12);
    doc.setFillColor(212, 175, 55);
    doc.rect(cx + (dx > 0 ? 1.5 : -4), cy + (dy > 0 ? 1.5 : -4), 2.5, 2.5, 'F');
  }

  // Bar atas hitam nipis sebagai aksen kepala rasmi
  doc.setFillColor(12, 12, 14);
  doc.rect(108, 9, 81, 4.5, 'F');
  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DOKUMEN RASMI • EDISI 2027', pageW / 2, 12.2, { align: 'center' });

  // Logo emblem TVPSS di bahagian atas
  if (emblemDataUrl) {
    doc.addImage(emblemDataUrl, 'JPEG', pageW / 2 - 11, 20, 22, 22);
  } else {
    doc.setFillColor(12, 12, 14);
    doc.circle(pageW / 2, 31, 10, 'F');
    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.8);
    doc.circle(pageW / 2, 31, 8.2, 'S');
  }

  // Nama Sekolah & Unit
  doc.setTextColor(82, 82, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(settings.schoolName.toUpperCase(), pageW / 2, 49, { align: 'center' });

  doc.setTextColor(139, 105, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(settings.tvpssUnitName.toUpperCase(), pageW / 2, 54.5, { align: 'center' });

  // Tajuk utama Sijil
  doc.setTextColor(12, 12, 14);
  doc.setFont('times', 'bold');
  doc.setFontSize(34);
  doc.text('SIJIL PENGHARGAAN', pageW / 2, 70, { align: 'center' });

  // Garisan pemisah emas
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(0.8);
  doc.line(90, 74.5, pageW - 90, 74.5);
  doc.setFillColor(12, 12, 14);
  doc.circle(pageW / 2, 74.5, 1.3, 'F');

  // Pengiktirafan
  doc.setTextColor(82, 82, 82);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('Dengan sukacitanya sijil ini dianugerahkan kepada', pageW / 2, 84, {
    align: 'center',
  });

  // Nama Penuh Penerima
  doc.setTextColor(12, 12, 14);
  doc.setFont('helvetica', 'bold');
  const displayName = stat.crew.name.toUpperCase();
  const nameFontSize = displayName.length > 34 ? 17 : displayName.length > 26 ? 20 : 23;
  doc.setFontSize(nameFontSize);
  doc.text(displayName, pageW / 2, 97, { align: 'center' });

  // Garisan bawah nama
  doc.setDrawColor(201, 162, 39);
  doc.setLineWidth(0.5);
  doc.line(62, 101.5, pageW - 62, 101.5);

  if (stat.crew.className) {
    doc.setTextColor(115, 115, 115);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Tingkatan / Kelas: ${stat.crew.className}`, pageW / 2, 107.5, {
      align: 'center',
    });
  }

  // Kategori Anugerah
  doc.setTextColor(139, 105, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(tierTitle.toUpperCase(), pageW / 2, stat.crew.className ? 116 : 112, {
    align: 'center',
  });

  // Teks penghormatan (wrapped)
  doc.setTextColor(55, 55, 55);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.2);
  const citationLines = doc.splitTextToSize(customCitation, 196);
  doc.text(citationLines, pageW / 2, stat.crew.className ? 123.5 : 119.5, {
    align: 'center',
  });

  // Kotak ringkasan prestasi 2027 (objektif daripada pangkalan data)
  if (showPerformanceBreakdown) {
    const boxX = 36;
    const boxY = 136.5;
    const boxW = pageW - 72;
    const boxH = 21;

    doc.setFillColor(250, 249, 245);
    doc.setDrawColor(222, 207, 160);
    doc.setLineWidth(0.4);
    doc.roundedRect(boxX, boxY, boxW, boxH, 1.5, 1.5, 'FD');

    const metrics = [
      { label: 'JUMLAH TUGASAN', val: String(stat.totalAssignments) },
      { label: 'JURUGAMBAR', val: String(stat.positionCounts.Jurugambar) },
      { label: 'JURUVIDEO', val: String(stat.positionCounts.Juruvideo) },
      { label: 'WARTAWAN', val: String(stat.positionCounts.Wartawan) },
      { label: 'EDITOR', val: String(stat.positionCounts.Editor) },
      {
        label: 'KEHADIRAN',
        val: stat.attendanceRecorded > 0 ? `${stat.attendanceRate}%` : '-',
      },
    ];

    const colW = boxW / metrics.length;
    metrics.forEach((m, idx) => {
      const centerX = boxX + colW * idx + colW / 2;
      if (idx > 0) {
        doc.setDrawColor(228, 224, 212);
        doc.setLineWidth(0.25);
        doc.line(boxX + colW * idx, boxY + 4, boxX + colW * idx, boxY + boxH - 4);
      }
      doc.setTextColor(12, 12, 14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(m.val, centerX, boxY + 10.5, { align: 'center' });

      doc.setTextColor(115, 115, 115);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.text(m.label, centerX, boxY + 16.5, { align: 'center' });
    });
  }

  // Blok tandatangan bawah
  const sigY = 177;
  // Kiri: Guru Penyelaras
  doc.setDrawColor(12, 12, 14);
  doc.setLineWidth(0.45);
  doc.line(38, sigY, 108, sigY);
  doc.setTextColor(12, 12, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(settings.advisorName.toUpperCase(), 73, sigY + 5, { align: 'center' });
  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(settings.advisorRole, 73, sigY + 9.2, { align: 'center' });

  // Tengah: No. Siri & Tarikh Pengeluaran
  doc.setTextColor(139, 105, 20);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.8);
  doc.text(`No. Siri: ${serialNo}`, pageW / 2, sigY + 2, { align: 'center' });
  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(`Dikeluarkan pada ${formatMalayDate(issuedDate)}`, pageW / 2, sigY + 6.8, {
    align: 'center',
  });

  // Kanan: Pengetua / Pengesah
  doc.setDrawColor(12, 12, 14);
  doc.setLineWidth(0.45);
  doc.line(pageW - 108, sigY, pageW - 38, sigY);
  doc.setTextColor(12, 12, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(settings.signatoryName.toUpperCase(), pageW - 73, sigY + 5, { align: 'center' });
  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(settings.signatoryRole, pageW - 73, sigY + 9.2, { align: 'center' });
}

export async function exportSingleCertificatePdf(
  payload: CertificateRenderPayload
): Promise<void> {
  const emblem = await loadImageAsDataUrl(EMBLEM_SRC);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  drawCertificatePage(doc, payload, emblem);
  const safeName = payload.stat.crew.name
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`E_Sijil_TVPSS_2027_${safeName}.pdf`);
}

export async function exportBatchCertificatesPdf(
  payloads: CertificateRenderPayload[]
): Promise<void> {
  if (payloads.length === 0) return;
  const emblem = await loadImageAsDataUrl(EMBLEM_SRC);
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  payloads.forEach((payload, index) => {
    if (index > 0) doc.addPage();
    drawCertificatePage(doc, payload, emblem);
  });
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`E_Sijil_Pukal_TVPSS_DESMIN_2027_${stamp}.pdf`);
}

export function buildSerialNumber(prefix: string, indexNum: number): string {
  const cleanPrefix = prefix.trim() || 'TVPSS/DESMIN/2027';
  return `${cleanPrefix}/${String(indexNum).padStart(3, '0')}`;
}

export function createCertificateRecord(
  payload: CertificateRenderPayload
): IssuedCertificate {
  return {
    id: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    serialNo: payload.serialNo,
    crewId: payload.stat.crew.id,
    crewName: payload.stat.crew.name,
    year: payload.settings.academicYear,
    tierTitle: payload.tierTitle,
    customNote: payload.customCitation,
    totalAssignments: payload.stat.totalAssignments,
    presentCount: payload.stat.presentCount,
    attendanceRate: payload.stat.attendanceRate,
    issuedDate: payload.issuedDate,
    signatoryName: payload.settings.signatoryName,
    signatoryRole: payload.settings.signatoryRole,
    createdAt: new Date().toISOString(),
  };
}
