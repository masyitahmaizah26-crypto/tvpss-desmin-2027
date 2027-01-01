# Panduan Konfigurasi Supabase – TVPSS DESMIN 2027

Aplikasi ini menyokong dua mod operasi:
1. **Mod Storan Tempatan** (Aktif serta-merta apabila pembolehubah persekitaran Supabase belum ditetapkan) – semua data disimpan di pelayar dan kekal selepas halaman dimuat semula.
2. **Mod Supabase PostgreSQL** (Disyorkan untuk kegunaan produksi sepanjang tahun 2027) – data berpusat dengan pengesahan selamat dan Row Level Security (RLS).

## Langkah Pemasangan Supabase

1. Cipta projek baharu di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** dan jalankan keseluruhan skrip dalam `supabase/migrations/001_init_tvpss_2027.sql`.
3. Pergi ke **Project Settings → API** dan salin:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon / publishable key** (`VITE_SUPABASE_ANON_KEY`) — *jangan* gunakan `service_role` key di frontend.
4. Tetapkan pembolehubah persekitaran dalam `.env` atau panel Secrets hosting:
   ```env
   VITE_SUPABASE_URL="https://<project-ref>.supabase.co"
   VITE_SUPABASE_ANON_KEY="<anon-key>"
   ```
5. Cipta akaun pentadbir di **Authentication → Users** dan jalankan arahan SQL berikut untuk menetapkan peranan `admin`:
   ```sql
   INSERT INTO public.profiles (id, email, display_name, role)
   VALUES ('<AUTH_USER_UUID>', '<EMAIL_PENTADBIR>', 'Pentadbir TVPSS', 'admin')
   ON CONFLICT (id) DO UPDATE SET role = 'admin';
   ```
6. Untuk mendaftarkan **kesemua 11 ahli kru sekaligus** menggunakan satu kata laluan bersama, buka `supabase/seed_11_kru_registration.sql`, gantikan `<KATA_LALUAN_KRU>` dengan kata laluan pilihan anda, dan jalankan di **SQL Editor**.
7. Bina dan terbitkan aplikasi:
   ```bash
   npm run build
   ```
