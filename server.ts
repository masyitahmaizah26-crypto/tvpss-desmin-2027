import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Rahsia tandatangan token sesi: guna env atau fallback rawak dalam memori
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Lokasi storan pusat pelayan (merentas peranti dalam satu instance pelayan; tiada kata laluan disimpan di sini)
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'tvpss-db.json');

interface PasscodeRecord {
  salt: string;
  hash: string;
}

// Rekod hash kata laluan dalam memori (tidak pernah disimpan sebagai teks biasa)
let claimedAdminPasscode: PasscodeRecord | null = null;
let claimedCrewPasscode: PasscodeRecord | null = null;

function hashSecret(secret: string): PasscodeRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyAgainstRecord(input: string, record: PasscodeRecord): boolean {
  const derived = crypto.scryptSync(input, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyAgainstPlainEnv(input: string, envValue: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envValue).digest();
  return crypto.timingSafeEqual(a, b);
}

function getEnvAdminPasscode(): string {
  return (process.env.TVPSS_ADMIN_PASSCODE || '').trim();
}

function getEnvCrewPasscode(): string {
  return (process.env.TVPSS_CREW_PASSCODE || '').trim();
}

function isAdminConfigured(): boolean {
  return getEnvAdminPasscode().length > 0 || claimedAdminPasscode !== null;
}

function isCrewConfigured(): boolean {
  return getEnvCrewPasscode().length > 0 || claimedCrewPasscode !== null;
}

function verifyAdminPasscode(input: string): boolean {
  const envVal = getEnvAdminPasscode();
  if (envVal.length > 0) {
    return verifyAgainstPlainEnv(input, envVal);
  }
  if (claimedAdminPasscode) {
    return verifyAgainstRecord(input, claimedAdminPasscode);
  }
  return false;
}

function verifyCrewPasscode(input: string): boolean {
  const envVal = getEnvCrewPasscode();
  if (envVal.length > 0) {
    return verifyAgainstPlainEnv(input, envVal);
  }
  if (claimedCrewPasscode) {
    return verifyAgainstRecord(input, claimedCrewPasscode);
  }
  return false;
}

interface SessionPayload {
  userId: string;
  email: string;
  displayName: string;
  role: 'admin' | 'crew';
  crewId: string | null;
  exp: number;
}

interface SharedDatabaseShape {
  crewMembers: Array<Record<string, unknown>>;
  programmes: Array<Record<string, unknown>>;
  assignments: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  certificates: Array<Record<string, unknown>>;
  settings: Record<string, unknown>;
  updatedAt: string;
}

function readSharedDb(): SharedDatabaseShape | null {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SharedDatabaseShape>;
    if (
      !Array.isArray(parsed.crewMembers) ||
      !Array.isArray(parsed.programmes) ||
      !Array.isArray(parsed.assignments) ||
      !Array.isArray(parsed.attendance)
    ) {
      return null;
    }
    return {
      crewMembers: parsed.crewMembers,
      programmes: parsed.programmes,
      assignments: parsed.assignments,
      attendance: parsed.attendance,
      certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
      settings:
        parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch (err) {
    console.error('Gagal membaca storan pusat:', err);
    return null;
  }
}

function writeSharedDb(data: Omit<SharedDatabaseShape, 'updatedAt'>): SharedDatabaseShape {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const record: SharedDatabaseShape = {
    crewMembers: data.crewMembers,
    programmes: data.programmes,
    assignments: data.assignments,
    attendance: data.attendance,
    certificates: data.certificates,
    settings: data.settings,
    updatedAt: new Date().toISOString(),
  };
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  return record;
}

function isValidSharedPayload(raw: unknown): raw is Omit<SharedDatabaseShape, 'updatedAt'> {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    Array.isArray(obj.crewMembers) &&
    Array.isArray(obj.programmes) &&
    Array.isArray(obj.assignments) &&
    Array.isArray(obj.attendance) &&
    Array.isArray(obj.certificates) &&
    Boolean(obj.settings) &&
    typeof obj.settings === 'object'
  );
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    userId: payload.userId,
    email: payload.email,
    displayName: payload.displayName,
    role: payload.role,
    crewId: payload.crewId,
    exp: Date.now() + 1000 * 60 * 60 * 12, // Sah 12 jam
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'admin' && parsed.role !== 'crew') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

interface AuthedRequest extends Request {
  authSession?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Pengesahan diperlukan.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Token sesi tidak sah atau telah tamat tempoh.' });
    return;
  }
  req.authSession = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authSession?.role !== 'admin') {
      res.status(403).json({ error: 'Hanya pentadbir dibenarkan melakukan tindakan ini.' });
      return;
    }
    next();
  });
}

// Fail SQL dibenarkan untuk muat turun dari Tetapan (laluan tetap tanpa input pengguna)
const SQL_DOWNLOADS: Record<string, string> = {
  init: path.resolve(process.cwd(), 'supabase', 'migrations', '001_init_tvpss_2027.sql'),
  crew: path.resolve(process.cwd(), 'supabase', 'seed_11_kru_registration.sql'),
};

async function startServer() {
  const app = express();

  const authJson = express.json({ limit: '16kb' });
  const dataJson = express.json({ limit: '2mb' });

  // Semak status konfigurasi kata laluan (tiada rahsia didedahkan)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    res.json({
      configured: isAdminConfigured() && isCrewConfigured(),
      adminConfigured: isAdminConfigured(),
      crewConfigured: isCrewConfigured(),
      managedByEnv: getEnvAdminPasscode().length > 0 || getEnvCrewPasscode().length > 0,
      hasSharedData: fs.existsSync(DB_FILE),
    });
  });

  // Senarai nama asas kru untuk dropdown log masuk (tanpa PII sensitif)
  app.get('/api/public/crew-names', (_req: Request, res: Response) => {
    const db = readSharedDb();
    if (!db) {
      res.json({ crew: [] });
      return;
    }
    const list = db.crewMembers
      .filter((c) => c.active !== false)
      .map((c) => ({
        id: String(c.id ?? ''),
        name: String(c.name ?? ''),
      }))
      .filter((c) => c.id && c.name);
    res.json({ crew: list });
  });

  // Persediaan awal sekali sahaja jika env vars belum ditetapkan
  app.post('/api/auth/setup', authJson, (req: Request, res: Response) => {
    if (isAdminConfigured() && isCrewConfigured()) {
      res.status(409).json({
        error: 'Kata laluan sudah ditetapkan. Sila log masuk seperti biasa.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const adminPasscode =
      typeof body.adminPasscode === 'string' ? body.adminPasscode.trim() : '';
    const crewPasscode =
      typeof body.crewPasscode === 'string' ? body.crewPasscode.trim() : '';

    if (getEnvAdminPasscode().length === 0 && !claimedAdminPasscode) {
      if (adminPasscode.length < 6 || adminPasscode.length > 64) {
        res.status(400).json({
          error: 'Kata laluan pentadbir mestilah antara 6 hingga 64 aksara.',
        });
        return;
      }
      claimedAdminPasscode = hashSecret(adminPasscode);
    }

    if (getEnvCrewPasscode().length === 0 && !claimedCrewPasscode) {
      if (crewPasscode.length < 6 || crewPasscode.length > 64) {
        res.status(400).json({
          error: 'Kata laluan kru mestilah antara 6 hingga 64 aksara.',
        });
        return;
      }
      claimedCrewPasscode = hashSecret(crewPasscode);
    }

    res.json({
      ok: true,
      configured: isAdminConfigured() && isCrewConfigured(),
    });
  });

  // Log masuk & pendaftaran ringkas untuk Pentadbir atau 11 Ahli Kru
  app.post('/api/auth/login', authJson, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const role = body.role === 'admin' ? 'admin' : body.role === 'crew' ? 'crew' : null;
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

    if (!role) {
      res.status(400).json({ error: 'Peranan pengguna tidak sah.' });
      return;
    }
    if (!passcode || passcode.length > 64) {
      res.status(400).json({ error: 'Sila masukkan kata laluan yang sah.' });
      return;
    }

    if (role === 'admin') {
      if (!isAdminConfigured()) {
        res.status(409).json({ error: 'Sila lengkapkan persediaan kata laluan awal.' });
        return;
      }
      if (!verifyAdminPasscode(passcode)) {
        res.status(401).json({ error: 'Kata laluan pentadbir tidak tepat.' });
        return;
      }
      const user = {
        userId: 'local-admin',
        email: 'pentadbir@tvpss-desmin.edu.my',
        displayName: 'Pentadbir TVPSS DESMIN',
        role: 'admin' as const,
        crewId: null,
      };
      const token = signSessionToken(user);
      res.json({ token, session: { ...user, mode: 'local' as const } });
      return;
    }

    if (!isCrewConfigured()) {
      res.status(409).json({ error: 'Sila lengkapkan persediaan kata laluan awal.' });
      return;
    }
    if (!verifyCrewPasscode(passcode)) {
      res.status(401).json({ error: 'Kata laluan kru tidak tepat.' });
      return;
    }

    const crewId = typeof body.crewId === 'string' ? body.crewId.trim().slice(0, 80) : '';
    const crewName =
      typeof body.crewName === 'string' ? body.crewName.trim().slice(0, 140) : '';
    const crewEmail =
      typeof body.crewEmail === 'string' ? body.crewEmail.trim().slice(0, 140) : '';

    if (!crewId || !crewName) {
      res.status(400).json({ error: 'Sila pilih nama ahli kru daripada senarai.' });
      return;
    }

    const user = {
      userId: `local-${crewId}`,
      email: crewEmail || 'kru@tvpss-desmin.edu.my',
      displayName: crewName,
      role: 'crew' as const,
      crewId,
    };
    const token = signSessionToken(user);
    res.json({ token, session: { ...user, mode: 'local' as const } });
  });

  // Sahkan sesi semasa
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const payload = req.authSession!;
    res.json({
      session: {
        userId: payload.userId,
        email: payload.email,
        displayName: payload.displayName,
        role: payload.role,
        crewId: payload.crewId,
        mode: 'local' as const,
      },
    });
  });

  // Kemas kini kata laluan kru (hanya Pentadbir)
  app.post(
    '/api/auth/update-crew-passcode',
    authJson,
    requireAdmin,
    (req: Request, res: Response) => {
      if (getEnvCrewPasscode().length > 0) {
        res.status(409).json({
          error:
            'Kata laluan kru diuruskan melalui pembolehubah persekitaran TVPSS_CREW_PASSCODE. Sila kemas kini dalam panel Secrets.',
        });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const nextPasscode =
        typeof body.crewPasscode === 'string' ? body.crewPasscode.trim() : '';
      if (nextPasscode.length < 6 || nextPasscode.length > 64) {
        res.status(400).json({
          error: 'Kata laluan kru baharu mestilah antara 6 hingga 64 aksara.',
        });
        return;
      }
      claimedCrewPasscode = hashSecret(nextPasscode);
      res.json({ ok: true });
    }
  );

  // ---- API DATA PUSAT MERENTAS PERANTI ----
  app.get('/api/data', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = readSharedDb();
    if (!db) {
      res.json({ exists: false, data: null, updatedAt: null });
      return;
    }

    const session = req.authSession!;
    if (session.role === 'admin') {
      res.json({ exists: true, data: db, updatedAt: db.updatedAt });
      return;
    }

    // Sekat data peribadi kru lain pada pelayan untuk peranan Ahli Kru
    const scopedCrew = db.crewMembers.map((c) =>
      c.id === session.crewId
        ? c
        : {
            id: c.id,
            name: c.name,
            className: c.className ?? '',
            active: c.active,
            joinedYear: c.joinedYear ?? 2027,
          }
    );
    res.json({
      exists: true,
      updatedAt: db.updatedAt,
      data: {
        crewMembers: scopedCrew,
        programmes: db.programmes,
        assignments: db.assignments,
        attendance: db.attendance.filter((r) => r.crewId === session.crewId),
        certificates: db.certificates.filter((c) => c.crewId === session.crewId),
        settings: db.settings,
      },
    });
  });

  app.put('/api/data', dataJson, requireAdmin, (req: Request, res: Response) => {
    if (!isValidSharedPayload(req.body)) {
      res.status(400).json({ error: 'Struktur data tidak sah.' });
      return;
    }
    try {
      const saved = writeSharedDb(req.body);
      res.json({ ok: true, updatedAt: saved.updatedAt });
    } catch (err) {
      console.error('Gagal menyimpan data pusat:', err);
      res.status(500).json({ error: 'Gagal menyimpan data ke pelayan.' });
    }
  });

  // Muat turun fail skrip SQL Supabase (hanya Pentadbir)
  app.get('/api/sql/:key', requireAdmin, (req: Request, res: Response) => {
    const key = String(req.params.key || '');
    const targetPath = SQL_DOWNLOADS[key];
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Fail SQL tidak ditemui.' });
      return;
    }
    const filename = path.basename(targetPath);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.sendFile(targetPath);
  });

  // Middleware Vite dalam dev atau fail statik dist dalam produksi
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    // Elakkan @vite/client cuba membuka WebSocket HMR yang ditutup dalam persekitaran iframe
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket dimatikan */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build tidak ditemui.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TVPSS DESMIN 2027 server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulakan pelayan:', err);
  process.exit(1);
});
