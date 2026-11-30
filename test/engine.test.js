import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed } from '../src/seed.js';
import { triage } from '../src/triage.js';
import { createEngine, DEDUPE_MS } from '../src/engine.js';

function setup() {
  const state = seed();
  let t = 1_000_000;
  const clock = { now: () => t, advance: (ms) => (t += ms) };
  const engine = createEngine(state, { now: clock.now });
  const byId = (id) => state.responders.find((r) => r.id === id);
  return { state, clock, engine, byId };
}

test('triage: category sets base priority, keywords raise it', () => {
  assert.deepEqual(triage('medical', 'twisted ankle'), { type: 'medical', priority: 2, matched: [] });
  assert.equal(triage('medical', 'Person FAINTED near exit').priority, 1);
  assert.equal(triage('fire').priority, 1);
  assert.equal(triage('lost', 'lost child near parking').priority, 2);
  assert.equal(triage('lost', 'lost wallet').priority, 3);
  // a life-threatening keyword overrides the chosen category
  assert.deepEqual(triage('facilities', 'smoke from the kitchen'), { type: 'fire', priority: 1, matched: ['smoke'] });
  // Hindi / Odia words
  assert.equal(triage('other', 'yahan aag lagi hai').type, 'fire');
  assert.equal(triage('medical', 'वह बेहोश है').priority, 1);
  assert.equal(triage('lost', 'ପିଲା ହଜିଗଲା').priority, 2);
  // "kid" must not match inside other words
  assert.equal(triage('lost', 'lost kidney donor card').priority, 3);
  assert.equal(triage('nonsense').type, 'other');
});

test('report dispatches the nearest free responder with the right skill', () => {
  const { engine, byId } = setup();
  const { incident } = engine.report({ zoneId: 'Z1', type: 'medical', text: 'person fainted' });
  assert.equal(incident.priority, 1);
  assert.equal(incident.status, 'assigned');
  assert.equal(incident.assigneeId, 'M2'); // Med team 2 is in Main Hall; Med team 1 is far away
  assert.equal(byId('M2').status, 'assigned');
  assert.equal(incident.ackDeadline, 1_000_000 + 60_000);
});

test('duplicate reports in the same zone are merged and can raise priority', () => {
  const { engine, clock, state } = setup();
  const first = engine.report({ zoneId: 'Z2', type: 'medical', text: 'feeling dizzy' }).incident;
  assert.equal(first.priority, 2);
  clock.advance(30_000);
  const second = engine.report({ zoneId: 'Z2', type: 'medical', text: 'now unconscious' });
  assert.equal(second.merged, true);
  assert.equal(state.incidents.length, 1);
  assert.equal(first.reports, 2);
  assert.equal(first.priority, 1);
  clock.advance(DEDUPE_MS);
  assert.equal(engine.report({ zoneId: 'Z2', type: 'medical' }).merged, false);
});

test('full lifecycle records times and frees the responder', () => {
  const { engine, clock, byId } = setup();
  const inc = engine.report({ zoneId: 'Z3', type: 'lost', text: 'lost child' }).incident;
  assert.equal(inc.assigneeId, 'V2');
  assert.throws(() => engine.ack(inc.id, 'V1'), /not assigned to you/);
  clock.advance(20_000);
  engine.ack(inc.id, 'V2');
  assert.equal(inc.status, 'acknowledged');
  assert.equal(byId('V2').status, 'enroute');
  clock.advance(60_000);
  engine.onScene(inc.id, 'V2');
  clock.advance(120_000);
  engine.resolve(inc.id, 'V2', 'Reunited with family');
  assert.equal(inc.status, 'resolved');
  assert.equal(byId('V2').status, 'available');
  const s = engine.summary();
  assert.equal(s.avgAckS, 20);
  assert.equal(s.avgResolveS, 200);
  assert.equal(s.open, 0);
});

test('escalation ladder: next responder, then supervisor, then control room', () => {
  const { engine, clock, byId } = setup();
  const inc = engine.report({ zoneId: 'Z1', type: 'medical', text: 'collapsed' }).incident;
  assert.equal(inc.assigneeId, 'M2');

  clock.advance(60_000);
  assert.equal(engine.tick(), true);
  assert.equal(inc.level, 1);
  assert.equal(inc.assigneeId, 'M1'); // the only other medic
  assert.equal(byId('M2').status, 'available');

  clock.advance(60_000);
  engine.tick();
  assert.equal(inc.level, 2);
  assert.equal(inc.assigneeId, 'S1'); // Main Hall's supervisor

  clock.advance(60_000);
  engine.tick();
  assert.equal(inc.level, 3);
  assert.equal(inc.status, 'escalated');
  assert.equal(inc.controlRoom, true);
  assert.equal(inc.assigneeId, null);

  // the control room can still assign someone by hand
  engine.manualAssign(inc.id, 'M2');
  assert.equal(inc.status, 'assigned');
  assert.equal(inc.controlRoom, false);
});

test('declining hands the alert to the next responder at once', () => {
  const { engine } = setup();
  const inc = engine.report({ zoneId: 'Z4', type: 'fire' }).incident;
  assert.equal(inc.assigneeId, 'F1');
  engine.decline(inc.id, 'F1');
  assert.equal(inc.level, 1);
  assert.equal(inc.assigneeId, 'G2'); // nearest security guard to Stage Lawn
});

test('no free responder goes straight to the supervisor', () => {
  const { engine, state } = setup();
  for (const r of state.responders) if (r.role === 'medic') r.status = 'offline';
  const inc = engine.report({ zoneId: 'Z3', type: 'medical' }).incident;
  assert.equal(inc.level, 2);
  assert.equal(inc.assigneeId, 'S2');
});

test('crossing 85% occupancy raises one crowd alert', () => {
  const { engine, state } = setup();
  engine.scan('Z2', 100); // 1000 / 1200 = 83%
  assert.equal(state.incidents.length, 0);
  engine.scan('Z2', 40); // 1040 / 1200 = 87%
  assert.equal(state.incidents.length, 1);
  assert.equal(state.incidents[0].type, 'crowd');
  assert.equal(state.incidents[0].source, 'gate scanners');
  engine.scan('Z2', 50); // still above: no second alert
  assert.equal(state.incidents.length, 1);
  assert.throws(() => engine.scan('Z9', 1), /Unknown zone/);
});

test('control room can change priority, which restarts the clock', () => {
  const { engine, clock } = setup();
  const inc = engine.report({ zoneId: 'Z2', type: 'facilities', text: 'washroom needs cleaning' }).incident;
  assert.equal(inc.priority, 3);
  clock.advance(5_000);
  engine.setPriority(inc.id, 1);
  assert.equal(inc.ackDeadline, clock.now() + 60_000);
  assert.throws(() => engine.setPriority(inc.id, 7), /Priority must be/);
});
