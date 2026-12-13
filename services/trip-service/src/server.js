// trip-service: fare estimate, scan-to-connect, GPS meter, receipt, rating, live share.
import Fastify from 'fastify';
import pg from 'pg';
import crypto from 'node:crypto';
import client from 'prom-client';
import { fareRs, evaluatePoint } from './fare.js';

const PORT = Number(process.env.PORT || 3002);
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://fairride:fairride@localhost:5432/trip_db';
const DRIVER_API_URL = (process.env.DRIVER_API_URL || 'http://localhost:3001').replace(/\/$/, '');
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN || 'change-me-internal';

const pool = new pg.Pool({ connectionString: DATABASE_URL });

// ---- metrics ----
client.collectDefaultMetrics({ prefix: 'trip_service_' });
const httpRequests = new client.Counter({
  name: 'trip_service_http_requests_total',
  help: 'HTTP requests',
  labelNames: ['method', 'route', 'status'],
});
const tripsCounter = new client.Counter({ name: 'trip_service_trips_total', help: 'Trips by lifecycle event', labelNames: ['event'] });
const pointsCounter = new client.Counter({ name: 'trip_service_gps_points_total', help: 'GPS points', labelNames: ['result'] });
const fareHistogram = new client.Histogram({
  name: 'trip_service_trip_fare_rs',
  help: 'Final fare of ended trips in rupees',
  buckets: [110, 200, 300, 500, 800, 1200, 2000, 4000],
});
const activeTrips = new client.Gauge({
  name: 'trip_service_active_trips',
  help: 'Trips currently running',
  async collect() {
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM trips WHERE status = 'active'");
    this.set(rows[0].n);
  },
});

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trips (
      id             UUID PRIMARY KEY,
      passenger_key  TEXT NOT NULL,
      share_token    TEXT NOT NULL UNIQUE,
      driver_id      UUID NOT NULL,
      driver         JSONB NOT NULL,          -- snapshot of the driver card at scan time
      rate           JSONB NOT NULL,          -- snapshot of the official rate used
      status         TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','active','ended','cancelled')),
      dest_name      TEXT,
      dest_lat       DOUBLE PRECISION,
      dest_lng       DOUBLE PRECISION,
      est_km         DOUBLE PRECISION,
      est_fare_rs    INTEGER,
      distance_m     DOUBLE PRECISION NOT NULL DEFAULT 0,
      fare_rs        INTEGER,
      last_lat       DOUBLE PRECISION,
      last_lng       DOUBLE PRECISION,
      last_ts        BIGINT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
      started_at     TIMESTAMPTZ,
      ended_at       TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS trips_driver_idx ON trips (driver_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS trip_points (
      trip_id   UUID NOT NULL REFERENCES trips(id),
      ts        BIGINT NOT NULL,
      lat       DOUBLE PRECISION NOT NULL,
      lng       DOUBLE PRECISION NOT NULL,
      acc       DOUBLE PRECISION
    );
    CREATE INDEX IF NOT EXISTS trip_points_trip_idx ON trip_points (trip_id, ts);
    CREATE TABLE IF NOT EXISTS ratings (
      trip_id    UUID PRIMARY KEY REFERENCES trips(id),
      stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
      comment    TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

async function driverApi(path, method = 'GET') {
  const res = await fetch(`${DRIVER_API_URL}${path}`, {
    method,
    headers: { 'x-internal-token': INTERNAL_TOKEN },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

/** What anyone with the trip id or share link may see. No passenger data exists to leak. */
function publicTrip(t) {
  const fare = t.status === 'ended' ? t.fare_rs : fareRs(t.distance_m, t.rate);
  return {
    id: t.id,
    status: t.status,
    driver: t.driver,
    rate: t.rate,
    destination: t.dest_name ? { name: t.dest_name, lat: t.dest_lat, lng: t.dest_lng } : null,
    estimate: t.est_km != null ? { km: t.est_km, fareRs: t.est_fare_rs } : null,
    distanceKm: Math.round(t.distance_m) / 1000,
    fareRs: fare,
    last: t.last_lat != null ? { lat: t.last_lat, lng: t.last_lng, ts: Number(t.last_ts) } : null,
    createdAt: t.created_at,
    startedAt: t.started_at,
    endedAt: t.ended_at,
  };
}

const app = Fastify({ logger: true });
app.addHook('onResponse', async (req, reply) => {
  httpRequests.inc({ method: req.method, route: req.routeOptions?.url || 'unknown', status: reply.statusCode });
});

async function loadTrip(req, reply, { needKey = false } = {}) {
  const { rows } = await pool.query('SELECT * FROM trips WHERE id::text = $1', [req.params.id]);
  const t = rows[0];
  if (!t) {
    reply.code(404).send({ error: 'trip not found' });
    return null;
  }
  if (needKey && req.headers['x-trip-key'] !== t.passenger_key) {
    reply.code(403).send({ error: 'not your trip' });
    return null;
  }
  return t;
}

app.get('/healthz', async () => {
  await pool.query('SELECT 1');
  return { ok: true };
});
app.get('/metrics', async (req, reply) => {
  reply.header('Content-Type', client.register.contentType);
  return client.register.metrics();
});

// Estimated fare for a planned route distance (the browser gets the road distance from OSRM).
app.get('/estimate', async (req, reply) => {
  const km = Number(req.query.km);
  if (!(km >= 0)) return reply.code(400).send({ error: 'km required' });
  const { status, body: rate } = await driverApi(`/internal/rates/${encodeURIComponent(req.query.province || 'Western')}`);
  if (status !== 200) return reply.code(502).send({ error: 'rates unavailable' });
  return { km, fareRs: fareRs(km * 1000, rate), rate };
});

// Passenger scanned the driver's one-time QR: connect both phones to one trip.
app.post('/trips', async (req, reply) => {
  const { code, destination, estimateKm } = req.body || {};
  if (!code) return reply.code(400).send({ error: 'code required' });
  const { status, body } = await driverApi(`/internal/ride-codes/${encodeURIComponent(code)}/redeem`, 'POST');
  if (status !== 200) return reply.code(status === 410 ? 410 : 400).send({ error: body.error || 'invalid code' });

  const id = crypto.randomUUID();
  const passengerKey = crypto.randomBytes(24).toString('base64url');
  const shareToken = crypto.randomBytes(12).toString('base64url');
  const estKm = estimateKm != null && Number(estimateKm) >= 0 ? Number(estimateKm) : null;
  const { rows } = await pool.query(
    `INSERT INTO trips (id, passenger_key, share_token, driver_id, driver, rate, dest_name, dest_lat, dest_lng, est_km, est_fare_rs)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [
      id, passengerKey, shareToken, body.driver.id, body.driver, body.rate,
      destination?.name || null, destination?.lat ?? null, destination?.lng ?? null,
      estKm, estKm != null ? fareRs(estKm * 1000, body.rate) : null,
    ],
  );
  tripsCounter.inc({ event: 'connected' });
  return reply.code(201).send({ trip: publicTrip(rows[0]), passengerKey, shareToken });
});

app.get('/trips/:id', async (req, reply) => {
  const t = await loadTrip(req, reply);
  return t && publicTrip(t);
});

// ---- the meter: only the driver's phone starts it, feeds it GPS and ends it ----
async function startTrip(t, reply) {
  if (t.status !== 'ready') return reply.code(409).send({ error: `trip is ${t.status}` });
  const { rows } = await pool.query("UPDATE trips SET status='active', started_at=now() WHERE id=$1 RETURNING *", [t.id]);
  tripsCounter.inc({ event: 'started' });
  return publicTrip(rows[0]);
}

// GPS points from the driver's phone. The server decides what distance counts.
async function addPoints(t0, rawPoints, reply) {
  const points = Array.isArray(rawPoints) ? rawPoints.slice(0, 200) : [];
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const { rows } = await db.query('SELECT * FROM trips WHERE id=$1 FOR UPDATE', [t0.id]);
    const t = rows[0];
    if (t.status !== 'active') {
      await db.query('ROLLBACK');
      return reply.code(409).send({ error: `trip is ${t.status}` });
    }
    let last = t.last_lat != null ? { lat: t.last_lat, lng: t.last_lng, ts: Number(t.last_ts) } : null;
    let distance = t.distance_m;
    for (const raw of points.sort((a, b) => a.ts - b.ts)) {
      const p = { lat: Number(raw.lat), lng: Number(raw.lng), acc: raw.acc == null ? null : Number(raw.acc), ts: Number(raw.ts) };
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || !Number.isFinite(p.ts)) continue;
      const verdict = evaluatePoint(last, p);
      pointsCounter.inc({ result: verdict.accept ? 'accepted' : verdict.reason });
      if (!verdict.accept) continue;
      distance += verdict.addM;
      last = p;
      await db.query('INSERT INTO trip_points (trip_id, ts, lat, lng, acc) VALUES ($1,$2,$3,$4,$5)', [t.id, p.ts, p.lat, p.lng, p.acc]);
    }
    const { rows: updated } = await db.query(
      'UPDATE trips SET distance_m=$2, last_lat=$3, last_lng=$4, last_ts=$5 WHERE id=$1 RETURNING *',
      [t.id, distance, last?.lat ?? null, last?.lng ?? null, last?.ts ?? null],
    );
    await db.query('COMMIT');
    return publicTrip(updated[0]);
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
  }
}

// Ending a running trip fixes the fare; ending one that never started cancels it.
async function endTrip(t) {
  if (t.status === 'ended' || t.status === 'cancelled') return publicTrip(t);
  const status = t.status === 'ready' ? 'cancelled' : 'ended';
  const fare = status === 'ended' ? fareRs(t.distance_m, t.rate) : 0;
  const { rows } = await pool.query(
    'UPDATE trips SET status=$2, fare_rs=$3, ended_at=now() WHERE id=$1 RETURNING *',
    [t.id, status, fare],
  );
  tripsCounter.inc({ event: status });
  if (status === 'ended') fareHistogram.observe(fare);
  return publicTrip(rows[0]);
}

app.post('/trips/:id/rating', async (req, reply) => {
  const t = await loadTrip(req, reply, { needKey: true });
  if (!t) return;
  const stars = Number(req.body?.stars);
  if (!(stars >= 1 && stars <= 5)) return reply.code(400).send({ error: 'stars 1-5' });
  await pool.query(
    `INSERT INTO ratings (trip_id, stars, comment) VALUES ($1,$2,$3)
     ON CONFLICT (trip_id) DO UPDATE SET stars=$2, comment=$3`,
    [t.id, Math.round(stars), (req.body?.comment || '').slice(0, 1000) || null],
  );
  return { ok: true };
});

// Read-only live view for family or friends.
app.get('/share/:token', async (req, reply) => {
  const { rows } = await pool.query('SELECT * FROM trips WHERE share_token=$1', [req.params.token]);
  if (!rows[0]) return reply.code(404).send({ error: 'not found' });
  return publicTrip(rows[0]);
});

// The driver's screen polls this to see the trip a passenger just connected.
app.get('/drivers/:driverId/current', async (req, reply) => {
  const { rows } = await pool.query(
    `SELECT * FROM trips WHERE driver_id::text=$1 AND (status IN ('ready','active') OR ended_at > now() - interval '10 minutes')
     ORDER BY created_at DESC LIMIT 1`,
    [req.params.driverId],
  );
  if (!rows[0]) return reply.code(204).send();
  return publicTrip(rows[0]);
});

// ---- route lines for the maps ----
async function pathFor(tripId) {
  const { rows } = await pool.query(
    'SELECT lat, lng, ts FROM trip_points WHERE trip_id=$1 ORDER BY ts LIMIT 5000',
    [tripId],
  );
  return rows.map((r) => [r.lat, r.lng]);
}

app.get('/trips/:id/path', async (req, reply) => {
  const t = await loadTrip(req, reply, { needKey: true });
  if (!t) return;
  return { path: await pathFor(t.id) };
});

app.get('/share/:token/path', async (req, reply) => {
  const { rows } = await pool.query('SELECT id FROM trips WHERE share_token=$1', [req.params.token]);
  if (!rows[0]) return reply.code(404).send({ error: 'not found' });
  return { path: await pathFor(rows[0].id) };
});

// ---- driver's own history and today's earnings ----
async function verifyDriver(req) {
  const secret = req.headers['x-driver-secret'];
  if (!secret) return null;
  const res = await fetch(`${DRIVER_API_URL}/me`, { headers: { 'x-driver-secret': String(secret) } });
  return res.ok ? res.json() : null;
}

// A trip the signed-in driver owns (x-driver-secret), or a 401/404 reply.
async function loadDriverTrip(req, reply) {
  const d = await verifyDriver(req);
  if (!d) { reply.code(401).send({ error: 'unknown driver' }); return null; }
  const { rows } = await pool.query('SELECT * FROM trips WHERE id::text=$1 AND driver_id=$2', [req.params.id, d.id]);
  if (!rows[0]) { reply.code(404).send({ error: 'trip not found' }); return null; }
  return rows[0];
}

app.get('/driver/trips/:id', async (req, reply) => {
  const t = await loadDriverTrip(req, reply);
  return t && publicTrip(t);
});
app.post('/driver/trips/:id/start', async (req, reply) => {
  const t = await loadDriverTrip(req, reply);
  return t && startTrip(t, reply);
});
app.post('/driver/trips/:id/points', async (req, reply) => {
  const t = await loadDriverTrip(req, reply);
  return t && addPoints(t, req.body?.points, reply);
});
app.post('/driver/trips/:id/end', async (req, reply) => {
  const t = await loadDriverTrip(req, reply);
  return t && endTrip(t);
});
app.get('/driver/trips/:id/path', async (req, reply) => {
  const t = await loadDriverTrip(req, reply);
  return t && { path: await pathFor(t.id) };
});

app.get('/driver/trips', async (req, reply) => {
  const d = await verifyDriver(req);
  if (!d) return reply.code(401).send({ error: 'unknown driver' });
  const { rows: today } = await pool.query(
    `SELECT count(*)::int AS trips, coalesce(sum(fare_rs),0)::int AS earnings, coalesce(sum(distance_m),0)::float AS meters
     FROM trips WHERE driver_id=$1 AND status='ended'
       AND (ended_at AT TIME ZONE 'Asia/Colombo')::date = (now() AT TIME ZONE 'Asia/Colombo')::date`,
    [d.id],
  );
  const { rows } = await pool.query(
    `SELECT t.*, r.stars FROM trips t LEFT JOIN ratings r ON r.trip_id = t.id
     WHERE t.driver_id=$1 AND t.status IN ('ended','cancelled') ORDER BY t.created_at DESC LIMIT 25`,
    [d.id],
  );
  const { rows: rating } = await pool.query(
    `SELECT round(avg(r.stars)::numeric, 1)::float AS avg, count(*)::int AS n
     FROM ratings r JOIN trips t ON t.id = r.trip_id WHERE t.driver_id=$1`,
    [d.id],
  );
  return {
    today: { trips: today[0].trips, earningsRs: today[0].earnings, km: Math.round(today[0].meters) / 1000 },
    rating: rating[0],
    trips: rows.map((t) => ({ ...publicTrip(t), stars: t.stars })),
  };
});

// ---- fare authority overview ----
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'change-me-admin';

app.get('/admin/stats', async (req, reply) => {
  if (req.headers['x-admin-token'] !== ADMIN_TOKEN) return reply.code(401).send({ error: 'admin token required' });
  const { rows: k } = await pool.query(`
    SELECT
      count(*) FILTER (WHERE status='active')::int AS active_now,
      count(*) FILTER (WHERE status='ended' AND (ended_at AT TIME ZONE 'Asia/Colombo')::date = (now() AT TIME ZONE 'Asia/Colombo')::date)::int AS ended_today,
      count(*) FILTER (WHERE status='ended')::int AS ended_total,
      coalesce(round(avg(fare_rs) FILTER (WHERE status='ended')), 0)::int AS avg_fare,
      coalesce(sum(distance_m) FILTER (WHERE status='ended'), 0)::float AS meters
    FROM trips`);
  const { rows: r } = await pool.query('SELECT round(avg(stars)::numeric,1)::float AS avg, count(*)::int AS n FROM ratings');
  const { rows: fb } = await pool.query(`
    SELECT r.stars, r.comment, r.created_at, t.driver, t.fare_rs, t.distance_m, t.id
    FROM ratings r JOIN trips t ON t.id = r.trip_id
    ORDER BY (r.comment IS NULL), r.stars ASC, r.created_at DESC LIMIT 30`);
  const { rows: estimates } = await pool.query(`
    SELECT count(*)::int AS n, coalesce(round(avg(abs(fare_rs - est_fare_rs)::numeric / nullif(est_fare_rs,0) * 100), 1), 0)::float AS avg_gap_pct
    FROM trips WHERE status='ended' AND est_fare_rs IS NOT NULL`);
  return {
    activeNow: k[0].active_now,
    endedToday: k[0].ended_today,
    endedTotal: k[0].ended_total,
    avgFareRs: k[0].avg_fare,
    totalKm: Math.round(k[0].meters) / 1000,
    rating: r[0],
    estimateAccuracy: estimates[0],
    feedback: fb.map((f) => ({
      tripId: f.id, stars: f.stars, comment: f.comment, at: f.created_at,
      driver: f.driver, fareRs: f.fare_rs, distanceKm: Math.round(f.distance_m) / 1000,
    })),
  };
});

// ---- open data: anonymised totals anyone can see ----
app.get('/public/stats', async () => {
  const { rows: k } = await pool.query(`
    SELECT count(*)::int AS trips,
           coalesce(sum(distance_m),0)::float AS meters,
           coalesce(round(avg(fare_rs)),0)::int AS avg_fare,
           coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY distance_m),0)::float AS median_m,
           count(DISTINCT driver_id)::int AS drivers
    FROM trips WHERE status='ended' AND ended_at > now() - interval '30 days'`);
  const { rows: hours } = await pool.query(`
    SELECT extract(hour FROM started_at AT TIME ZONE 'Asia/Colombo')::int AS h, count(*)::int AS n
    FROM trips WHERE status='ended' AND ended_at > now() - interval '30 days' GROUP BY 1`);
  const byHour = Array.from({ length: 24 }, (_, h) => hours.find((x) => x.h === h)?.n || 0);
  const { rows: days } = await pool.query(`
    SELECT to_char((ended_at AT TIME ZONE 'Asia/Colombo')::date, 'YYYY-MM-DD') AS day, count(*)::int AS n, coalesce(round(avg(fare_rs)),0)::int AS avg_fare
    FROM trips WHERE status='ended' AND ended_at > now() - interval '14 days' GROUP BY 1 ORDER BY 1`);
  return {
    windowDays: 30,
    trips: k[0].trips,
    totalKm: Math.round(k[0].meters) / 1000,
    avgFareRs: k[0].avg_fare,
    medianKm: Math.round(k[0].median_m) / 1000,
    activeDrivers: k[0].drivers,
    byHour,
    byDay: days,
  };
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
