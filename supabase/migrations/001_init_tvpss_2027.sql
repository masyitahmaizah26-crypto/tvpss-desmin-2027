-- =============================================================================
-- TVPSS DESMIN 2027 – CREW MANAGEMENT SYSTEM
-- Skema Pangkalan Data PostgreSQL & Polisi Keselamatan (Supabase RLS)
-- Fail Migrasi: 001_init_tvpss_2027.sql
-- =============================================================================

-- Aktifkan sambungan UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. JENIS ENUM
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'crew');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.programme_status AS ENUM ('Dirancang', 'Selesai', 'Ditangguhkan');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.crew_position AS ENUM ('Jurugambar', 'Juruvideo', 'Wartawan', 'Editor');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.attendance_status AS ENUM ('Hadir', 'Tidak Hadir', 'Pengganti', 'Belum Direkod');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 2. JADUAL: crew_members (11 Ahli Kru + Tambahan)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 120),
  email TEXT UNIQUE,
  class_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  joined_year INTEGER NOT NULL DEFAULT 2027,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crew_members_name ON public.crew_members (name);
CREATE INDEX IF NOT EXISTS idx_crew_members_active ON public.crew_members (active);

-- -----------------------------------------------------------------------------
-- 3. JADUAL: profiles (Pautan Pengguna Auth dengan Peranan RBAC)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role public.user_role NOT NULL DEFAULT 'crew',
  crew_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 4. JADUAL: programmes (Program TVPSS Sepanjang 2027)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.programmes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2 AND char_length(title) <= 160),
  programme_date DATE NOT NULL,
  location TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status public.programme_status NOT NULL DEFAULT 'Dirancang',
  assignments_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_programmes_date ON public.programmes (programme_date);
CREATE INDEX IF NOT EXISTS idx_programmes_status ON public.programmes (status);

-- -----------------------------------------------------------------------------
-- 5. JADUAL: assignments (Tepat 4 Jawatan Unik Setiap Program)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id UUID NOT NULL REFERENCES public.programmes(id) ON DELETE CASCADE,
  position public.crew_position NOT NULL,
  crew_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE RESTRICT,
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Kekangan penting: 1 jawatan hanya 1 orang per program
  CONSTRAINT uq_assignment_programme_position UNIQUE (programme_id, position),
  -- Kekangan penting: 1 ahli kru tidak boleh pegang 2 jawatan dalam program sama
  CONSTRAINT uq_assignment_programme_crew UNIQUE (programme_id, crew_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_programme ON public.assignments (programme_id);
CREATE INDEX IF NOT EXISTS idx_assignments_crew ON public.assignments (crew_id);

-- -----------------------------------------------------------------------------
-- 6. JADUAL: attendance (Berasingan daripada Rekod Tugasan)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id UUID NOT NULL REFERENCES public.programmes(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE RESTRICT,
  status public.attendance_status NOT NULL DEFAULT 'Belum Direkod',
  replaced_by_crew_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_programme_crew UNIQUE (programme_id, crew_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_programme ON public.attendance (programme_id);
CREATE INDEX IF NOT EXISTS idx_attendance_crew ON public.attendance (crew_id);

-- -----------------------------------------------------------------------------
-- 7. JADUAL: certificates (Log E-Sijil Penghargaan 2027)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_no TEXT NOT NULL UNIQUE,
  crew_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE RESTRICT,
  year INTEGER NOT NULL DEFAULT 2027,
  tier_title TEXT NOT NULL,
  total_assignments INTEGER NOT NULL DEFAULT 0,
  attendance_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  issued_date DATE NOT NULL DEFAULT CURRENT_DATE,
  signatory_name TEXT NOT NULL,
  signatory_role TEXT NOT NULL,
  issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 8. JADUAL: app_settings (Tetapan Sekolah & E-Sijil)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  school_name TEXT NOT NULL DEFAULT 'SMK DESMIN',
  tvpss_unit_name TEXT NOT NULL DEFAULT 'TVPSS DESMIN 2027',
  academic_year INTEGER NOT NULL DEFAULT 2027,
  signatory_name TEXT NOT NULL DEFAULT 'PENGETUA / GURU PENASIHAT TVPSS',
  signatory_role TEXT NOT NULL DEFAULT 'Pengetua / Penyelaras TVPSS DESMIN',
  advisor_name TEXT NOT NULL DEFAULT 'Guru Penasihat TVPSS',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 9. TRIGGER AUTO updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_crew_updated_at ON public.crew_members;
CREATE TRIGGER trg_crew_updated_at BEFORE UPDATE ON public.crew_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_programmes_updated_at ON public.programmes;
CREATE TRIGGER trg_programmes_updated_at BEFORE UPDATE ON public.programmes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_assignments_updated_at ON public.assignments;
CREATE TRIGGER trg_assignments_updated_at BEFORE UPDATE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_updated_at ON public.attendance;
CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. FUNGSI PEMBANTU RBAC & ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.current_crew_id()
RETURNS UUID AS $$
  SELECT crew_id FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Aktifkan RLS untuk semua jadual
ALTER TABLE public.crew_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Polisi: profiles
CREATE POLICY "profiles_read_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: crew_members (Semua pengguna log masuk boleh lihat nama; hanya admin ubah)
CREATE POLICY "crew_read_authenticated" ON public.crew_members
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "crew_admin_write" ON public.crew_members
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: programmes (Semua pengguna log masuk boleh lihat jadual; hanya admin ubah)
CREATE POLICY "programmes_read_authenticated" ON public.programmes
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "programmes_admin_write" ON public.programmes
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: assignments (Kru boleh lihat tugasan sendiri & jadual umum; hanya admin ubah)
CREATE POLICY "assignments_read_authenticated" ON public.assignments
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "assignments_admin_write" ON public.assignments
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: attendance (Kru boleh lihat kehadiran sendiri; admin akses penuh)
CREATE POLICY "attendance_read_own_or_admin" ON public.attendance
  FOR SELECT TO authenticated USING (public.is_admin() OR crew_id = public.current_crew_id());
CREATE POLICY "attendance_admin_write" ON public.attendance
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: certificates (Kru boleh lihat sijil sendiri; admin akses penuh)
CREATE POLICY "certificates_read_own_or_admin" ON public.certificates
  FOR SELECT TO authenticated USING (public.is_admin() OR crew_id = public.current_crew_id());
CREATE POLICY "certificates_admin_write" ON public.certificates
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Polisi: app_settings
CREATE POLICY "settings_read_authenticated" ON public.app_settings
  FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "settings_admin_write" ON public.app_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 11. DATA AWAL: 11 AHLI KRU RASMI TVPSS DESMIN 2027
-- -----------------------------------------------------------------------------
INSERT INTO public.crew_members (name, active, joined_year) VALUES
  ('DAHLIA BINTI AHMAD JOHANIE', TRUE, 2027),
  ('NUR SHAFIERA ARISSA BINTI SAIFULISAM', TRUE, 2027),
  ('HUDA BATRISYIA BINTI KHAIRUL ANUAR', TRUE, 2027),
  ('VETO GLORY THOMAS', TRUE, 2027),
  ('DAYANG NUR AINUL MADIAH BINTI ABANG ISWANDI', TRUE, 2027),
  ('NAZRIL HILMAN HAQIMI BIN SYAZRIL AMRI', TRUE, 2027),
  ('HANNA SAFIA BINTI MOHAMED FAHMIE', TRUE, 2027),
  ('NUR IZZATI NADHIRAH BINTI MOHD SAIDI', TRUE, 2027),
  ('KU AISYARINA BINTI KU ALIAS', TRUE, 2027),
  ('MUHAMMAD RAYYAN DANISH', TRUE, 2027),
  ('AKIRA', TRUE, 2027)
ON CONFLICT DO NOTHING;
