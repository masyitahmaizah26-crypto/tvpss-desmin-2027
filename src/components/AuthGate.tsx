import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, Shield, User } from 'lucide-react';
import type { AuthSession, CrewMember } from '../types/tvpss';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AuthGateProps {
  crewMembers: CrewMember[];
  onSignIn: (session: AuthSession, token?: string) => void;
}

interface AuthStatusResponse {
  configured: boolean;
  adminConfigured: boolean;
  crewConfigured: boolean;
  managedByEnv: boolean;
}

const BANNER_URL = '/src/assets/images/tvpss_studio_banner_1798815209071.jpg';
const EMBLEM_URL = '/src/assets/images/tvpss_emblem_1798815208028.jpg';

export function AuthGate({ crewMembers, onSignIn }: AuthGateProps) {
  const [roleTab, setRoleTab] = useState<'admin' | 'crew'>('admin');
  const [selectedCrewId, setSelectedCrewId] = useState<string>(crewMembers[0]?.id ?? '');
  const [passcode, setPasscode] = useState('');
  const [setupAdminPasscode, setSetupAdminPasscode] = useState('');
  const [setupCrewPasscode, setSetupCrewPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(!isSupabaseConfigured);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [crewOptions, setCrewOptions] = useState<Array<{ id: string; name: string }>>(
    crewMembers.map((c) => ({ id: c.id, name: c.name }))
  );

  useEffect(() => {
    if (isSupabaseConfigured) return;
    let active = true;
    Promise.all([
      fetch('/api/auth/status').then((res) => (res.ok ? res.json() : null)),
      fetch('/api/public/crew-names').then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([statusData, crewData]: [AuthStatusResponse | null, { crew?: Array<{ id: string; name: string }> } | null]) => {
        if (!active) return;
        setAuthStatus(statusData);
        if (crewData?.crew && crewData.crew.length > 0) {
          setCrewOptions(crewData.crew);
          setSelectedCrewId((prev) =>
            crewData.crew!.some((c) => c.id === prev) ? prev : crewData.crew![0].id
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Gagal menyemak status pengesahan pelayan.');
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setLoading(true);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr || !data.user) {
        setError(authErr?.message || 'E-mel atau kata laluan tidak sah.');
        return;
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('role, display_name, crew_id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profErr) {
        setError('Berjaya log masuk tetapi gagal memuatkan profil pengguna.');
        return;
      }

      onSignIn({
        userId: data.user.id,
        email: data.user.email ?? email.trim(),
        displayName: profile?.display_name || data.user.email || 'Pengguna TVPSS',
        role: profile?.role === 'admin' ? 'admin' : 'crew',
        crewId: profile?.crew_id ?? null,
        mode: 'supabase',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ralat log masuk tidak dijangka.');
    } finally {
      setLoading(false);
    }
  };

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPasscode: setupAdminPasscode,
          crewPasscode: setupCrewPasscode,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; configured?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Gagal menetapkan kata laluan.');
        return;
      }
      setAuthStatus({
        configured: true,
        adminConfigured: true,
        crewConfigured: true,
        managedByEnv: false,
      });
      setSetupAdminPasscode('');
      setSetupCrewPasscode('');
      setNotice('Kata laluan pentadbir dan kata laluan bersama 11 ahli kru berjaya disimpan.');
    } catch {
      setError('Gagal menghubungi pelayan pengesahan.');
    } finally {
      setLoading(false);
    }
  };

  const handleLocalAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const optionMatch = crewOptions.find((m) => m.id === selectedCrewId) ?? crewOptions[0];
      const member = crewMembers.find((m) => m.id === (optionMatch?.id ?? selectedCrewId));
      if (roleTab === 'crew' && !optionMatch) {
        setError('Tiada ahli kru berdaftar.');
        return;
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: roleTab,
          passcode,
          crewId: roleTab === 'crew' ? optionMatch?.id : undefined,
          crewName: roleTab === 'crew' ? optionMatch?.name : undefined,
          crewEmail: roleTab === 'crew' ? member?.email : undefined,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        session?: AuthSession;
        error?: string;
      };
      if (!res.ok || !data.session || !data.token) {
        setError(data.error || 'Kata laluan tidak tepat.');
        return;
      }
      setPasscode('');
      onSignIn(data.session, data.token);
    } catch {
      setError('Gagal menghubungi pelayan pengesahan.');
    } finally {
      setLoading(false);
    }
  };

  const needsSetup = !isSupabaseConfigured && !checkingStatus && authStatus && !authStatus.configured;

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#0C0C0E]">
      {/* Panel Visual Kiri */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 overflow-hidden bg-[#0C0C0E]">
        <img
          src={BANNER_URL}
          alt="Studio produksi TVPSS DESMIN"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0E] via-[#0C0C0E]/55 to-[#0C0C0E]/65" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 overflow-hidden border border-[#D4AF37]/40 bg-[#0C0C0E] shrink-0">
            <img
              src={EMBLEM_URL}
              alt="Logo TVPSS DESMIN"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <p className="text-base font-semibold tracking-wide text-white">
              TVPSS DESMIN 2027
            </p>
            <p className="text-xs text-[#D4AF37]">Crew Management System</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="text-xs font-medium text-[#D4AF37] mb-4">
            Pusat Sumber Sekolah · Sesi Persekolahan 2027
          </p>
          <h1
            className="text-4xl font-semibold text-white leading-[1.15] tracking-tight mb-5"
            style={{ textWrap: 'balance' }}
          >
            Pengurusan kru produksi yang telus, adil dan tersusun sepanjang tahun 2027.
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed mb-8">
            Urus jadual program sekolah, penggiliran automatik empat jawatan utama,
            rekod kehadiran, analisis prestasi objektif, laporan rasmi dan e-sijil
            penghargaan PDF dalam satu sistem bersepadu.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <p className="text-2xl font-semibold text-[#D4AF37] font-mono tabular-nums">
                {crewMembers.length}
              </p>
              <p className="text-xs text-neutral-400 mt-1">Ahli kru berdaftar</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-white font-mono tabular-nums">4</p>
              <p className="text-xs text-neutral-400 mt-1">Jawatan produksi</p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-white font-mono tabular-nums">
                2027
              </p>
              <p className="text-xs text-neutral-400 mt-1">Takwim penuh tahunan</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-neutral-500">
          TVPSS DESMIN 2027 · Hak Cipta Terpelihara
        </p>
      </div>

      {/* Panel Log Masuk Kanan */}
      <div className="lg:col-span-5 flex flex-col justify-center bg-white px-6 py-12 sm:px-12">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <div className="w-10 h-10 overflow-hidden bg-[#0C0C0E] shrink-0">
              <img
                src={EMBLEM_URL}
                alt="Logo TVPSS DESMIN"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="text-base font-semibold text-neutral-900">TVPSS DESMIN 2027</p>
              <p className="text-xs text-[#8B6914]">Crew Management System</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold text-neutral-900 tracking-tight">
            {needsSetup ? 'Persediaan Kata Laluan Awal' : 'Log Masuk Sistem'}
          </h2>
          <p className="text-sm text-neutral-500 mt-2 mb-6">
            {isSupabaseConfigured
              ? 'Masukkan e-mel dan kata laluan akaun Supabase berdaftar anda.'
              : needsSetup
                ? 'Tetapkan kata laluan pentadbir dan kata laluan bersama untuk pendaftaran kesemua 11 ahli kru. Kedua-duanya disimpan sebagai hash selamat di pelayan.'
                : 'Pilih peranan akses dan masukkan kata laluan yang telah ditetapkan.'}
          </p>

          {notice && (
            <div className="mb-5 p-3 bg-[#FAF8F1] border border-[#E5D7A3] text-xs text-[#6B500F]">
              {notice}
            </div>
          )}

          {error && (
            <div className="mb-5 p-3 bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {isSupabaseConfigured ? (
            <form onSubmit={handleSupabaseLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  Alamat E-mel
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@moe-dl.edu.my"
                  className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E] transition-colors"
                />
              </div>
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  Kata Laluan
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata laluan"
                  className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E] transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold bg-[#0C0C0E] text-white hover:bg-neutral-800 disabled:opacity-60 transition-colors"
              >
                <Lock className="w-4 h-4 text-[#D4AF37]" />
                {loading ? 'Mengesahkan...' : 'Log Masuk'}
              </button>
            </form>
          ) : checkingStatus ? (
            <div className="p-6 border border-neutral-200 bg-neutral-50 text-xs text-neutral-600 text-center">
              Menyemak status keselamatan pelayan...
            </div>
          ) : needsSetup ? (
            <form onSubmit={handleFirstRunSetup} className="space-y-4">
              {!authStatus.adminConfigured && (
                <div>
                  <label
                    htmlFor="setup-admin-passcode"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    Kata Laluan Pentadbir (Minimum 6 aksara)
                  </label>
                  <input
                    id="setup-admin-passcode"
                    type="password"
                    required
                    minLength={6}
                    maxLength={64}
                    value={setupAdminPasscode}
                    onChange={(e) => setSetupAdminPasscode(e.target.value)}
                    placeholder="Cipta kata laluan pentadbir"
                    className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                </div>
              )}
              {!authStatus.crewConfigured && (
                <div>
                  <label
                    htmlFor="setup-crew-passcode"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    Kata Laluan Bersama 11 Ahli Kru (Minimum 6 aksara)
                  </label>
                  <input
                    id="setup-crew-passcode"
                    type="password"
                    required
                    minLength={6}
                    maxLength={64}
                    value={setupCrewPasscode}
                    onChange={(e) => setSetupCrewPasscode(e.target.value)}
                    placeholder="Masukkan kata laluan pendaftaran kru"
                    className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                  />
                  <p className="text-[11px] text-neutral-500 mt-1.5">
                    Digunakan oleh semua {crewMembers.length} ahli kru untuk mendaftar masuk dengan memilih nama masing-masing.
                  </p>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] disabled:opacity-60 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                {loading ? 'Menyimpan...' : 'Simpan & Aktifkan Sistem'}
              </button>
              <p className="text-[11px] text-neutral-500 leading-relaxed pt-1">
                Tip produksi: Untuk kekalkan kata laluan selepas pelayan dimulakan semula, tetapkan{' '}
                <code className="font-mono">TVPSS_ADMIN_PASSCODE</code> dan{' '}
                <code className="font-mono">TVPSS_CREW_PASSCODE</code> dalam panel Secrets.
              </p>
            </form>
          ) : (
            <form onSubmit={handleLocalAccess} className="space-y-5">
              {/* Segmented Role Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 border border-neutral-200">
                <button
                  type="button"
                  onClick={() => {
                    setRoleTab('admin');
                    setError('');
                    setPasscode('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    roleTab === 'admin'
                      ? 'bg-[#0C0C0E] text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <Shield className={`w-3.5 h-3.5 ${roleTab === 'admin' ? 'text-[#D4AF37]' : ''}`} />
                  Pentadbir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleTab('crew');
                    setError('');
                    setPasscode('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    roleTab === 'crew'
                      ? 'bg-[#0C0C0E] text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <User className={`w-3.5 h-3.5 ${roleTab === 'crew' ? 'text-[#D4AF37]' : ''}`} />
                  Ahli Kru
                </button>
              </div>

              {roleTab === 'crew' && (
                <div>
                  <label
                    htmlFor="crew-select"
                    className="block text-xs font-medium text-neutral-700 mb-1.5"
                  >
                    Pilih Nama Ahli Kru ({crewOptions.length} Berdaftar)
                  </label>
                  <select
                    id="crew-select"
                    value={selectedCrewId}
                    onChange={(e) => setSelectedCrewId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-neutral-300 bg-white focus:outline-none focus:border-[#0C0C0E]"
                  >
                    {crewOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="local-passcode"
                  className="block text-xs font-medium text-neutral-700 mb-1.5"
                >
                  {roleTab === 'admin'
                    ? 'Kata Laluan Pentadbir'
                    : 'Kata Laluan Pendaftaran Kru'}
                </label>
                <input
                  id="local-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={
                    roleTab === 'admin'
                      ? 'Masukkan kata laluan pentadbir'
                      : 'Masukkan kata laluan bersama kru'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-neutral-300 focus:outline-none focus:border-[#0C0C0E]"
                />
                {roleTab === 'crew' && (
                  <p className="text-[11px] text-neutral-500 mt-1.5">
                    Ahli kru hanya boleh melihat jadual program, tugasan, kehadiran dan e-sijil sendiri.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold bg-[#D4AF37] text-[#0C0C0E] hover:bg-[#C9A227] disabled:opacity-60 transition-colors"
              >
                {loading
                  ? 'Mengesahkan...'
                  : roleTab === 'admin'
                    ? 'Masuk sebagai Pentadbir'
                    : 'Masuk sebagai Ahli Kru'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
