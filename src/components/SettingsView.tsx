import { useRef, useState } from 'react';
import { Database, Download, KeyRound, RotateCcw, Save, Upload } from 'lucide-react';
import type { AppSettings, TVPSSDatabaseState } from '../types/tvpss';
import { exportDatabaseBackupJson } from '../lib/exportUtils';
import { isSupabaseConfigured, supabaseConfigSummary } from '../lib/supabase';
import { validateBackupPayload } from '../lib/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  state: TVPSSDatabaseState;
  isAdmin: boolean;
  authToken?: string | null;
  lastSyncedAt?: string | null;
  onSaveSettings: (settings: AppSettings) => void;
  onRestoreBackup: (newState: TVPSSDatabaseState) => void;
  onResetSeedData: () => void;
}

export function SettingsView({
  state,
  isAdmin,
  authToken,
  lastSyncedAt,
  onSaveSettings,
  onRestoreBackup,
  onResetSeedData,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>({ ...state.settings });
  const [newCrewPasscode, setNewCrewPasscode] = useState('');
  const [updatingPasscode, setUpdatingPasscode] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      academicYear: Number(draft.academicYear) || 2027,
      minAssignmentsForCertificate: Math.max(0, Number(draft.minAssignmentsForCertificate) || 0),
    });
    setNotice('Tetapan sistem dan penandatangan e-sijil berjaya disimpan.');
    setError('');
  };

  const handleUpdateCrewPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      setError('Sesi pentadbir tidak ditemui.');
      return;
    }
    setError('');
    setNotice('');
    setUpdatingPasscode(true);
    try {
      const res = await fetch('/api/auth/update-crew-passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ crewPasscode: newCrewPasscode }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Gagal mengemas kini kata laluan kru.');
        return;
      }
      setNewCrewPasscode('');
      setNotice('Kata laluan pendaftaran bersama bagi kesemua 11 kru berjaya dikemas kini.');
    } catch {
      setError('Gagal menghubungi pelayan.');
    } finally {
      setUpdatingPasscode(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = validateBackupPayload(parsed);
      if (!valid) {
        setError('Format fail sandaran JSON tidak sah.');
        return;
      }
      onRestoreBackup(valid);
      setDraft(valid.settings);
      setNotice('Data sandaran berjaya dipulihkan sepenuhnya.');
    } catch {
      setError('Gagal membaca fail sandaran JSON.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 view-enter">
      <div className="border-b border-neutral-200 pb-6">
        <p className="text-xs font-medium text-[#8B6914] mb-1">
          Konfigurasi &amp; Sandaran Data
        </p>
        <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
          Tetapan
        </h2>
        <p className="text-sm text-neutral-500 mt-1">
          Urus maklumat sekolah, tandatangan rasmi e-sijil, sandaran pangkalan data dan panduan Supabase.
        </p>
      </div>

      {notice && (
        <div className="p-3 bg-[#FAF8F1] border border-[#E5D7A3] text-xs text-[#6B500F]">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Borang Maklumat Sekolah & E-Sijil */}
      <form
        onSubmit={handleSave}
        className="bg-white border border-neutral-200 p-6 space-y-5"
      >
        <div>
          <h3 className="text-base font-semibold text-neutral-900">
            Maklumat Rasmi Sekolah &amp; E-Sijil
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Digunakan secara automatik pada tajuk laporan dan cetakan e-sijil PDF.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nama Sekolah
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.schoolName}
              onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nama Unit TVPSS
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.tvpssUnitName}
              onChange={(e) => setDraft({ ...draft, tvpssUnitName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nama Guru Penyelaras (Tandatangan Kiri)
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.advisorName}
              onChange={(e) => setDraft({ ...draft, advisorName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Jawatan Guru Penyelaras
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.advisorRole}
              onChange={(e) => setDraft({ ...draft, advisorRole: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nama Pengesah / Pengetua (Tandatangan Kanan)
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.signatoryName}
              onChange={(e) => setDraft({ ...draft, signatoryName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Jawatan Pengesah
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.signatoryRole}
              onChange={(e) => setDraft({ ...draft, signatoryRole: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Awalan No. Siri E-Sijil
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={draft.certificatePrefix}
              onChange={(e) => setDraft({ ...draft, certificatePrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Minimum Tugasan untuk Kelayakan Pukal E-Sijil
            </label>
            <input
              type="number"
              min={0}
              disabled={!isAdmin}
              value={draft.minAssignmentsForCertificate}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  minAssignmentsForCertificate: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 disabled:bg-neutral-50 focus:outline-none focus:border-[#0C0C0E]"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="pt-4 border-t border-neutral-100 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800"
            >
              <Save className="w-4 h-4 text-[#D4AF37]" />
              Simpan Tetapan
            </button>
          </div>
        )}
      </form>

      {/* Kata Laluan Pendaftaran Bersama 11 Kru */}
      {isAdmin && !isSupabaseConfigured && (
        <form
          onSubmit={handleUpdateCrewPasscode}
          className="bg-white border border-neutral-200 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-[#8B6914] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-neutral-900">
                Kata Laluan Pendaftaran 11 Ahli Kru
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Tukar kata laluan bersama yang digunakan oleh semua ahli kru untuk log masuk. Nilai baharu di-hash di pelayan.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              required
              minLength={6}
              maxLength={64}
              value={newCrewPasscode}
              onChange={(e) => setNewCrewPasscode(e.target.value)}
              placeholder="Kata laluan bersama baharu (min 6 aksara)"
              className="flex-1 px-3 py-2 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
            />
            <button
              type="submit"
              disabled={updatingPasscode}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              {updatingPasscode ? 'Mengemas kini...' : 'Kemas Kini Kata Laluan Kru'}
            </button>
          </div>
        </form>
      )}

      {/* Sandaran & Pemulihan Pangkalan Data */}
      {isAdmin && (
        <div className="bg-white border border-neutral-200 p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-neutral-900">
              Sandaran &amp; Pemulihan Data
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Muat turun keseluruhan pangkalan data sebagai fail JSON untuk simpanan luar talian atau pemindahan peranti.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => exportDatabaseBackupJson(state)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227]"
            >
              <Download className="w-4 h-4" />
              Eksport Sandaran JSON
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-neutral-900 bg-white border border-neutral-300 hover:bg-neutral-50"
            >
              <Upload className="w-4 h-4" />
              Pulihkan daripada JSON
            </button>

            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50"
            >
              <RotateCcw className="w-4 h-4" />
              Set Semula Data Contoh 2027
            </button>
          </div>
        </div>
      )}

      {/* Panduan Konfigurasi Supabase PostgreSQL */}
      <div className="bg-[#0C0C0E] text-white p-6 space-y-4 border border-[#1E1E24]">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-semibold">
              Storan Merentas Peranti &amp; Supabase PostgreSQL
            </h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {isSupabaseConfigured
                ? `Sambungan Supabase awan kekal aktif ke projek "${supabaseConfigSummary.urlPreview}".`
                : 'Data kini disegerakkan melalui pelayan pusat supaya semua 11 kru pada telefon atau komputer berbeza melihat jadual terkini yang sama. Untuk simpanan kekal merentas restart/deploy semula pelayan, sambungkan projek Supabase percuma menggunakan dua fail SQL di bawah.'}
            </p>
            {lastSyncedAt && !isSupabaseConfigured && (
              <p className="text-[11px] font-mono text-[#D4AF37] mt-1.5">
                Segerakan pelayan terakhir: {new Date(lastSyncedAt).toLocaleString('ms-MY')}
              </p>
            )}
          </div>
        </div>

        {isAdmin && authToken && !isSupabaseConfigured && (
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/sql/init', {
                  headers: { Authorization: `Bearer ${authToken}` },
                });
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = '001_init_tvpss_2027.sql';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227]"
            >
              <Download className="w-3.5 h-3.5" />
              Muat Turun 001_init_tvpss_2027.sql
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await fetch('/api/sql/crew', {
                  headers: { Authorization: `Bearer ${authToken}` },
                });
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'seed_11_kru_registration.sql';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white border border-white/25 hover:border-[#D4AF37]"
            >
              <Download className="w-3.5 h-3.5" />
              Muat Turun seed_11_kru_registration.sql
            </button>
          </div>
        )}

        <ol className="space-y-2 text-xs text-neutral-300 list-decimal list-inside leading-relaxed border-t border-white/10 pt-4">
          <li>
            Buka SQL Editor di projek Supabase anda dan jalankan{' '}
            <code className="font-mono text-[#D4AF37]">
              001_init_tvpss_2027.sql
            </code>
            , diikuti{' '}
            <code className="font-mono text-[#D4AF37]">
              seed_11_kru_registration.sql
            </code>{' '}
            (gantikan <code className="font-mono">&lt;KATA_LALUAN_KRU&gt;</code> dengan kata laluan pilihan anda untuk mendaftar kesemua 11 kru sekaligus).
          </li>
          <li>
            Tetapkan pembolehubah persekitaran berikut dalam <strong>Settings &rarr; Secrets</strong> (jangan sekali-kali gunakan{' '}
            <code className="font-mono">service_role</code> key di frontend):
            <pre className="mt-2 p-3 bg-black/50 border border-white/10 font-mono text-[11px] text-[#D4AF37] overflow-x-auto">
{`VITE_SUPABASE_URL="https://<projek-anda>.supabase.co"
VITE_SUPABASE_ANON_KEY="<anon-key-anda>"
TVPSS_ADMIN_PASSCODE="<kata-laluan-admin>"
TVPSS_CREW_PASSCODE="<kata-laluan-kru>"`}
            </pre>
          </li>
          <li>
            Cipta akaun pentadbir di Authentication &rarr; Users, kemudian tetapkan{' '}
            <code className="font-mono text-[#D4AF37]">role = 'admin'</code> dalam jadual{' '}
            <code className="font-mono text-[#D4AF37]">public.profiles</code>. Rujuk{' '}
            <code className="font-mono text-[#D4AF37]">supabase/README.md</code> untuk arahan penuh.
          </li>
        </ol>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Set Semula Data Contoh 2027?"
        description="Tindakan ini akan menggantikan semua rekod semasa dengan data permulaan rasmi 11 ahli kru dan jadual contoh tahun 2027. Pastikan anda telah mengeksport sandaran JSON jika diperlukan."
        confirmLabel="Set Semula"
        variant="danger"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          onResetSeedData();
          setResetOpen(false);
          setNotice('Data telah diset semula kepada senarai rasmi 11 kru dan program 2027.');
        }}
      />
    </div>
  );
}
