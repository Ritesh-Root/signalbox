import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import { seed, SOP } from './seed.js';
import { createEngine, ACK_WINDOW_S } from './engine.js';
import { TYPES } from './triage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data', 'state.json');
const PORT = Number(process.env.PORT || 3000);
const ACK_SCALE = Number(process.env.ACK_SCALE || 1); // 0.25 = demo mode, P1 must be acknowledged in 15 s

// QR codes must point at an address phones on the same Wi-Fi can reach.
function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}`).replace(/\/$/, '');

function load() {
  try {
    return JSON.parse(fs.readFileSync(DATA, 'utf8'));
  } catch {
    return seed();
  }
}
let state = load();
let engine = createEngine(state, { ackScale: ACK_SCALE });

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DATA), { recursive: true });
    fs.writeFileSync(DATA, JSON.stringify(state, null, 2));
  }, 300);
}

const view = () => ({
  ...state,
  summary: engine.summary(),
  sop: SOP,
  types: TYPES,
  ackWindowS: Object.fromEntries(Object.entries(ACK_WINDOW_S).map(([p, s]) => [p, s * ACK_SCALE])),
  reportBase: `${PUBLIC_URL}/r/`,
  serverTime: Date.now(),
});

const app = express();
const http = createServer(app);
const io = new Server(http);

function changed() {
  io.emit('state', view());
  save();
}

// Wrap an engine call: run it, broadcast the new state, return JSON (errors become 4xx).
const act = (fn) => (req, res) => {
  try {
    const out = fn(req);
    changed();
    res.json(out ?? { ok: true });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
};

// Simple anti-spam for the public report form: 5 reports per device per minute.
const recent = new Map();
function rateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= 5) return res.status(429).json({ error: 'Too many reports from this device. Please wait a minute, or call 112 if it is urgent.' });
  hits.push(now);
  recent.set(key, hits);
  next();
}

app.use(express.json({ limit: '20kb' }));
app.use(express.static(PUBLIC, { extensions: ['html'] }));
app.get('/r/:zoneId', (req, res) => res.sendFile(path.join(PUBLIC, 'report.html')));

app.get('/api/state', (req, res) => res.json(view()));
app.get('/api/zones/:id', (req, res) => {
  const z = state.zones.find((x) => x.id === req.params.id);
  if (!z) return res.status(404).json({ error: 'Unknown zone' });
  res.json({ id: z.id, name: z.name, event: state.event.name, types: TYPES });
});
app.get('/api/qr/:zoneId.svg', async (req, res) => {
  if (!state.zones.some((z) => z.id === req.params.zoneId)) return res.status(404).end();
  const svg = await QRCode.toString(`${PUBLIC_URL}/r/${req.params.zoneId}`, { type: 'svg', margin: 1, color: { dark: '#2A0F40' } });
  res.type('image/svg+xml').send(svg);
});
app.get('/api/export', (req, res) => {
  res.attachment('signalbox-event-log.json').json({ exportedAt: new Date().toISOString(), summary: engine.summary(), ...state });
});

app.post('/api/reports', rateLimit, act((req) => {
  const { zoneId, type, text } = req.body ?? {};
  const source = req.body?.source === 'app' ? 'volunteer app' : 'QR form';
  const { incident, merged } = engine.report({ zoneId, type, text, source });
  return { id: incident.id, merged, type: incident.type, priority: incident.priority };
}));
app.post('/api/incidents/:id/ack', act((req) => engine.ack(req.params.id, req.body?.responderId)));
app.post('/api/incidents/:id/decline', act((req) => engine.decline(req.params.id, req.body?.responderId)));
app.post('/api/incidents/:id/onscene', act((req) => engine.onScene(req.params.id, req.body?.responderId)));
app.post('/api/incidents/:id/resolve', act((req) => engine.resolve(req.params.id, req.body?.responderId ?? null, req.body?.note)));
app.post('/api/incidents/:id/assign', act((req) => engine.manualAssign(req.params.id, req.body?.responderId)));
app.post('/api/incidents/:id/priority', act((req) => engine.setPriority(req.params.id, req.body?.priority)));
app.post('/api/responders/:id/location', act((req) => engine.moveResponder(req.params.id, req.body?.zoneId)));
app.post('/api/zones/:id/scan', act((req) => engine.scan(req.params.id, req.body?.delta)));

// Demo helpers for presenting.
app.post('/api/demo/reset', act(() => {
  state = seed();
  engine = createEngine(state, { ackScale: ACK_SCALE });
}));
app.post('/api/demo/scenario', act(() => {
  engine.report({ zoneId: 'Z1', type: 'medical', text: 'Person fainted near exit 3' });
  engine.scan('Z2', 140); // Food Court crosses 85% → automatic crowd alert
  engine.report({ zoneId: 'Z3', type: 'lost', text: 'Lost child, about 6 years old, red shirt' });
  engine.report({ zoneId: 'Z4', type: 'facilities', text: 'Washroom block B needs cleaning' });
}));

setInterval(() => {
  if (engine.tick()) changed();
}, 500);

http.listen(PORT, '0.0.0.0', () => {
  console.log(`SignalBox running`);
  console.log(`  Control room:  http://localhost:${PORT}/control`);
  console.log(`  Responder app: http://localhost:${PORT}/responder`);
  console.log(`  QR posters:    http://localhost:${PORT}/posters  (QR codes point to ${PUBLIC_URL})`);
  if (ACK_SCALE !== 1) console.log(`  Demo mode: acknowledgement windows x${ACK_SCALE} (P1 = ${60 * ACK_SCALE} s)`);
});
