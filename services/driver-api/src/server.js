// driver-api: drivers, admin approval, fare rates and one-time ride QR codes.
import Fastify from 'fastify';
import pg from 'pg';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import client from 'prom-client';

const PORT = Number(process.env.PORT || 3001);
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://fairride:fairride@localhost:5432/driver_db';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'change-me-admin';
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN || 'change-me-internal';
const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:8080').replace(/\/$/, '');
const CODE_TTL_SECONDS = Number(process.env.CODE_TTL_SECONDS || 120);

const pool = new pg.Pool({ connectionString: DATABASE_URL });

// ---- metrics ----
client.collectDefaultMetrics({ prefix: 'driver_api_' });
const httpRequests = new client.Counter({
  name: 'driver_api_http_requests_total',
  help: 'HTTP requests',
  labelNames: ['method', 'route', 'status'],
});
const codesIssued = new client.Counter({ name: 'driver_api_ride_codes_issued_total', help: 'One-time ride QR codes issued' });
const driversRegistered = new client.Counter({ name: 'driver_api_drivers_registered_total', help: 'Driver sign-ups' });

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS drivers (
      id          UUID PRIMARY KEY,
      secret_hash TEXT NOT NULL,
      name        TEXT NOT NULL,
      phone       TEXT NOT NULL,
      plate_no    TEXT NOT NULL,
      province    TEXT NOT NULL DEFAULT 'Western',
      status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended')),
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS fare_rates (
      province       TEXT PRIMARY KEY,
      first_km_rs    INTEGER NOT NULL,
      per_km_rs      INTEGER NOT NULL,
      effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
      updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS ride_codes (
      code        TEXT PRIMARY KEY,
      driver_id   UUID NOT NULL REFERENCES drivers(id),
      expires_at  TIMESTAMPTZ NOT NULL,
      used_at     TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id      BIGSERIAL PRIMARY KEY,
      actor   TEXT NOT NULL,
      action  TEXT NOT NULL,
      detail  JSONB,
      at      TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    -- Western Province RPTA rate effective 24 Mar 2026: Rs.110 first km, Rs.90 each extra km.
    INSERT INTO fare_rates (province, first_km_rs, per_km_rs, effective_from)
    VALUES ('Western', 110, 90, '2026-03-24')
    ON CONFLICT (province) DO NOTHING;
  `);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const publicDriver = (d) => d && ({ id: d.id, name: d.name, plate: d.plate_no, province: d.province, status: d.status });

async function audit(actor, action, detail) {
  await pool.query('INSERT INTO audit_log (actor, action, detail) VALUES ($1,$2,$3)', [actor, action, detail]);
}

async function driverFromSecret(req) {
  const secret = req.headers['x-driver-secret'];
  if (!secret) return null;
  const { rows } = await pool.query('SELECT * FROM drivers WHERE secret_hash = $1', [sha(String(secret))]);
  return rows[0] || null;
}

async function rateFor(province) {
  const { rows } = await pool.query(
    `SELECT * FROM fare_rates WHERE province IN ($1, 'Western')
     ORDER BY (province = $1) DESC LIMIT 1`,
    [province || 'Western'],
  );
  const r = rows[0];
  return r && { province: r.province, firstKmRs: r.first_km_rs, perKmRs: r.per_km_rs, effectiveFrom: r.effective_from };
}

const app = Fastify({ logger: true });

app.addHook('onResponse', async (req, reply) => {
  httpRequests.inc({ method: req.method, route: req.routeOptions?.url || 'unknown', status: reply.statusCode });
});

const requireAdmin = async (req, reply) => {
  if (req.headers['x-admin-token'] !== ADMIN_TOKEN) return reply.code(401).send({ error: 'admin token required' });
};
const requireInternal = async (req, reply) => {
  if (req.headers['x-internal-token'] !== INTERNAL_TOKEN) return reply.code(401).send({ error: 'internal only' });
};

app.get('/healthz', async () => {
  await pool.query('SELECT 1');
  return { ok: true };
});
app.get('/metrics', async (req, reply) => {
  reply.header('Content-Type', client.register.contentType);
  return client.register.metrics();
});

// ---- drivers ----
app.post('/drivers', async (req, reply) => {
  const { name, phone, plate, province } = req.body || {};
  if (!name || !phone || !plate) return reply.code(400).send({ error: 'name, phone and plate are required' });
  const id = crypto.randomUUID();
  const secret = crypto.randomBytes(24).toString('base64url');
  const { rows } = await pool.query(
    `INSERT INTO drivers (id, secret_hash, name, phone, plate_no, province)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [id, sha(secret), String(name).trim(), String(phone).trim(), String(plate).trim().toUpperCase(), province || 'Western'],
  );
  driversRegistered.inc();
  await audit(`driver:${id}`, 'driver.register', { plate: rows[0].plate_no });
  return reply.code(201).send({ ...publicDriver(rows[0]), secret });
});

app.get('/me', async (req, reply) => {
  const d = await driverFromSecret(req);
  if (!d) return reply.code(401).send({ error: 'unknown driver' });
  return publicDriver(d);
});

app.get('/drivers/:id', async (req, reply) => {
  const { rows } = await pool.query('SELECT * FROM drivers WHERE id::text = $1', [req.params.id]);
  if (!rows[0]) return reply.code(404).send({ error: 'not found' });
  return publicDriver(rows[0]);
});

// A fresh one-time QR for the passenger standing in front of the driver.
app.post('/ride-codes', async (req, reply) => {
  const d = await driverFromSecret(req);
  if (!d) return reply.code(401).send({ error: 'unknown driver' });
  if (d.status !== 'approved') return reply.code(403).send({ error: `driver is ${d.status}` });
  const code = crypto.randomBytes(5).toString('hex').toUpperCase(); // 10 chars, easy to type as a fallback
  const expiresAt = new Date(Date.now() + CODE_TTL_SECONDS * 1000);
  await pool.query('INSERT INTO ride_codes (code, driver_id, expires_at) VALUES ($1,$2,$3)', [code, d.id, expiresAt]);
  const url = `${PUBLIC_URL}/ride.html?c=${code}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 320 });
  codesIssued.inc();
  return reply.code(201).send({ code, url, qr, expiresAt });
});

// ---- rates ----
app.get('/rates', async () => {
  const { rows } = await pool.query('SELECT * FROM fare_rates ORDER BY province');
  return rows.map((r) => ({ province: r.province, firstKmRs: r.first_km_rs, perKmRs: r.per_km_rs, effectiveFrom: r.effective_from }));
});

// ---- admin (fare authority) ----
app.get('/admin/drivers', { preHandler: requireAdmin }, async () => {
  const { rows } = await pool.query('SELECT * FROM drivers ORDER BY created_at DESC LIMIT 500');
  return rows.map((d) => ({ ...publicDriver(d), phone: d.phone, createdAt: d.created_at }));
});

app.post('/admin/drivers/:id/status', { preHandler: requireAdmin }, async (req, reply) => {
  const { status } = req.body || {};
  if (!['pending', 'approved', 'suspended'].includes(status)) return reply.code(400).send({ error: 'bad status' });
  const { rows } = await pool.query('UPDATE drivers SET status = $1 WHERE id::text = $2 RETURNING *', [status, req.params.id]);
  if (!rows[0]) return reply.code(404).send({ error: 'not found' });
  await audit('admin', 'driver.status', { id: req.params.id, status });
  return publicDriver(rows[0]);
});

app.put('/admin/rates/:province', { preHandler: requireAdmin }, async (req, reply) => {
  const firstKmRs = Number(req.body?.firstKmRs);
  const perKmRs = Number(req.body?.perKmRs);
  if (!(firstKmRs > 0) || !(perKmRs > 0)) return reply.code(400).send({ error: 'firstKmRs and perKmRs must be positive' });
  const before = await rateFor(req.params.province);
  await pool.query(
    `INSERT INTO fare_rates (province, first_km_rs, per_km_rs, effective_from, updated_at)
     VALUES ($1,$2,$3,CURRENT_DATE,now())
     ON CONFLICT (province) DO UPDATE SET first_km_rs = $2, per_km_rs = $3, effective_from = CURRENT_DATE, updated_at = now()`,
    [req.params.province, Math.round(firstKmRs), Math.round(perKmRs)],
  );
  await audit('admin', 'rate.update', { province: req.params.province, before, after: { firstKmRs, perKmRs } });
  return rateFor(req.params.province);
});

// ---- internal (only trip-service calls these) ----
app.get('/internal/rates/:province', { preHandler: requireInternal }, async (req) => rateFor(req.params.province));

app.post('/internal/ride-codes/:code/redeem', { preHandler: requireInternal }, async (req, reply) => {
  const { rows } = await pool.query(
    `UPDATE ride_codes SET used_at = now()
     WHERE code = $1 AND used_at IS NULL AND expires_at > now()
     RETURNING driver_id`,
    [String(req.params.code).toUpperCase()],
  );
  if (!rows[0]) return reply.code(410).send({ error: 'code expired or already used' });
  const { rows: ds } = await pool.query('SELECT * FROM drivers WHERE id = $1', [rows[0].driver_id]);
  const d = ds[0];
  if (d.status !== 'approved') return reply.code(403).send({ error: 'driver not approved' });
  return { driver: publicDriver(d), rate: await rateFor(d.province) };
});

await migrate();
await app.listen({ port: PORT, host: '0.0.0.0' });

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
