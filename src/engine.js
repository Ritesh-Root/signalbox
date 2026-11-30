// Incident lifecycle: report → triage → dispatch → acknowledge → on scene → resolve,
// with an acknowledgement clock on every alert and an automatic escalation ladder:
//   level 0  nearest free responder with the right skill
//   level 1  next nearest responder (the first one did not acknowledge in time)
//   level 2  the zone supervisor
//   level 3  the control room (call 108 / 112 if needed)
import { triage } from './triage.js';

export const ACK_WINDOW_S = { 1: 60, 2: 180, 3: 600 };
export const SKILLS = {
  medical: ['medic'],
  fire: ['fire', 'security'],
  crowd: ['security', 'volunteer'],
  security: ['security'],
  lost: ['volunteer', 'security'],
  facilities: ['volunteer'],
  other: ['volunteer', 'security'],
};
export const DEDUPE_MS = 3 * 60 * 1000; // same zone + same type within 3 min = same incident
export const CROWD_ALERT = 0.85; // raise a crowd alert when a zone passes 85% of its safe limit

export function createEngine(state, { now = Date.now, ackScale = 1 } = {}) {
  const zone = (id) => state.zones.find((z) => z.id === id);
  const responder = (id) => state.responders.find((r) => r.id === id);
  const isOpen = (inc) => inc.status !== 'resolved';
  const ackMs = (p) => ACK_WINDOW_S[p] * 1000 * ackScale;
  const log = (inc, text) => inc.timeline.push({ t: now(), text });

  function fail(message, status = 400) {
    throw Object.assign(new Error(message), { status });
  }
  function incident(id) {
    return state.incidents.find((i) => i.id === id) ?? fail('Unknown incident', 404);
  }
  function distance(zoneA, zoneB) {
    const a = zone(zoneA), b = zone(zoneB);
    return Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));
  }

  function assign(inc, r, why) {
    r.status = 'assigned';
    r.incidentId = inc.id;
    inc.assigneeId = r.id;
    inc.status = 'assigned';
    inc.ackDeadline = now() + ackMs(inc.priority);
    log(inc, `${why}: ${r.name} (must acknowledge within ${Math.round(ackMs(inc.priority) / 1000)} s)`);
  }

  function release(inc) {
    const r = responder(inc.assigneeId);
    if (r && r.incidentId === inc.id) {
      r.status = 'available';
      r.incidentId = null;
    }
    inc.assigneeId = null;
    inc.ackDeadline = null;
  }

  function dispatch(inc) {
    const skills = SKILLS[inc.type];
    const candidates = state.responders
      .filter((r) => r.status === 'available' && skills.includes(r.role) && !inc.declined.includes(r.id))
      .sort((a, b) => distance(a.zoneId, inc.zoneId) - distance(b.zoneId, inc.zoneId) || skills.indexOf(a.role) - skills.indexOf(b.role));
    if (candidates.length) return assign(inc, candidates[0], `Dispatched to nearest free ${candidates[0].role}`);
    log(inc, 'No matching responder is free');
    escalateTo(inc, 2);
  }

  function escalateTo(inc, level) {
    inc.level = Math.max(inc.level, level);
    if (inc.level === 2) {
      const sup = responder(zone(inc.zoneId).supervisorId);
      if (sup && sup.status === 'available' && !inc.declined.includes(sup.id)) {
        return assign(inc, sup, 'Escalation level 2, zone supervisor');
      }
      inc.level = 3;
    }
    inc.status = 'escalated';
    inc.controlRoom = true;
    inc.ackDeadline = null;
    log(inc, 'Escalation level 3: control room must act (call 108 / 112 if needed)');
  }

  // Called when the assignee does not acknowledge in time, or declines.
  function escalate(inc, reason) {
    const r = responder(inc.assigneeId);
    log(inc, reason ?? `No acknowledgement from ${r?.name ?? 'assignee'} in time`);
    if (r) inc.declined.push(r.id);
    release(inc);
    if (inc.level === 0) {
      inc.level = 1;
      log(inc, 'Escalation level 1, next nearest responder');
      dispatch(inc);
    } else {
      escalateTo(inc, inc.level + 1);
    }
  }

  function report({ zoneId, type, text = '', source = 'QR form' }) {
    if (!zone(zoneId)) fail('Unknown zone');
    text = String(text ?? '').slice(0, 500).trim();
    const t = triage(type, text);
    const dup = state.incidents.find(
      (i) => isOpen(i) && i.zoneId === zoneId && i.type === t.type && now() - i.createdAt < DEDUPE_MS,
    );
    if (dup) {
      dup.reports += 1;
      log(dup, `Duplicate report merged (${source})${text ? `: "${text}"` : ''}`);
      if (t.priority < dup.priority) {
        dup.priority = t.priority;
        log(dup, `Priority raised to P${t.priority}`);
        if (dup.status === 'assigned') dup.ackDeadline = Math.min(dup.ackDeadline, now() + ackMs(t.priority));
      }
      return { incident: dup, merged: true };
    }
    const inc = {
      id: `INC-${String(state.nextId++).padStart(3, '0')}`,
      zoneId, type: t.type, priority: t.priority, text, source,
      reports: 1, status: 'new', assigneeId: null, declined: [], level: 0,
      ackDeadline: null, controlRoom: false,
      createdAt: now(), ackAt: null, onSceneAt: null, resolvedAt: null, timeline: [],
    };
    state.incidents.push(inc);
    log(inc, `Reported via ${source} in ${zone(zoneId).name}${text ? `: "${text}"` : ''}`);
    log(inc, `Auto-triage: ${t.type}, P${t.priority}${t.matched.length ? ` (keywords: ${t.matched.join(', ')})` : ''}`);
    dispatch(inc);
    return { incident: inc, merged: false };
  }

  function requireAssignee(inc, responderId) {
    if (inc.assigneeId !== responderId) fail('This incident is not assigned to you', 403);
    return responder(responderId);
  }

  function ack(id, responderId) {
    const inc = incident(id);
    const r = requireAssignee(inc, responderId);
    if (inc.status !== 'assigned') fail('Already acknowledged');
    inc.status = 'acknowledged';
    inc.ackAt = now();
    inc.ackDeadline = null;
    inc.controlRoom = false;
    r.status = 'enroute';
    log(inc, `${r.name} is on the way (${Math.round((inc.ackAt - inc.createdAt) / 1000)} s after the report)`);
  }

  function decline(id, responderId) {
    const inc = incident(id);
    const r = requireAssignee(inc, responderId);
    if (inc.status !== 'assigned') fail('Only an unacknowledged alert can be declined');
    escalate(inc, `${r.name} cannot take it`);
  }

  function onScene(id, responderId) {
    const inc = incident(id);
    const r = requireAssignee(inc, responderId);
    if (inc.status !== 'acknowledged') fail('Acknowledge the alert first');
    inc.status = 'onscene';
    inc.onSceneAt = now();
    r.status = 'onscene';
    r.zoneId = inc.zoneId;
    log(inc, `${r.name} is on scene`);
  }

  // responderId = null means the control room closes it.
  function resolve(id, responderId, note = '') {
    const inc = incident(id);
    if (!isOpen(inc)) fail('Already resolved');
    const r = responderId ? requireAssignee(inc, responderId) : null;
    if (r) r.zoneId = inc.zoneId;
    release(inc);
    inc.status = 'resolved';
    inc.resolvedAt = now();
    inc.controlRoom = false;
    note = String(note ?? '').slice(0, 300).trim();
    log(inc, `Resolved by ${r ? r.name : 'control room'}${note ? `: "${note}"` : ''}`);
  }

  function manualAssign(id, responderId) {
    const inc = incident(id);
    const r = responder(responderId) ?? fail('Unknown responder', 404);
    if (!isOpen(inc)) fail('Incident already resolved');
    if (r.status !== 'available') fail(`${r.name} is busy`);
    release(inc);
    inc.controlRoom = false;
    assign(inc, r, 'Assigned by control room');
  }

  function setPriority(id, priority) {
    const inc = incident(id);
    const p = Number(priority);
    if (![1, 2, 3].includes(p)) fail('Priority must be 1, 2 or 3');
    if (!isOpen(inc)) fail('Incident already resolved');
    inc.priority = p;
    log(inc, `Control room set priority to P${p}`);
    if (inc.status === 'assigned') inc.ackDeadline = now() + ackMs(p);
  }

  function moveResponder(responderId, zoneId) {
    const r = responder(responderId) ?? fail('Unknown responder', 404);
    if (!zone(zoneId)) fail('Unknown zone');
    r.zoneId = zoneId;
  }

  // Gate scans / volunteer counts. Crossing the alert threshold raises a crowd incident.
  function scan(zoneId, delta) {
    const z = zone(zoneId) ?? fail('Unknown zone');
    const d = Math.trunc(Number(delta));
    if (!Number.isFinite(d) || Math.abs(d) > 5000) fail('Invalid headcount change');
    const before = z.count / z.capacity;
    z.count = Math.max(0, z.count + d);
    const after = z.count / z.capacity;
    if (before < CROWD_ALERT && after >= CROWD_ALERT) {
      report({ zoneId, type: 'crowd', text: `Occupancy at ${Math.round(after * 100)}% of safe limit`, source: 'gate scanners' });
    }
    return z;
  }

  // Run every second: escalate alerts whose acknowledgement clock ran out.
  function tick() {
    let changed = false;
    for (const inc of state.incidents) {
      if (inc.status === 'assigned' && inc.ackDeadline && now() >= inc.ackDeadline) {
        escalate(inc);
        changed = true;
      }
    }
    return changed;
  }

  function summary() {
    const all = state.incidents;
    const avgS = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 1000) : null);
    const countBy = (key) => all.reduce((acc, i) => ({ ...acc, [i[key]]: (acc[i[key]] ?? 0) + 1 }), {});
    return {
      total: all.length,
      open: all.filter(isOpen).length,
      reports: all.reduce((a, i) => a + i.reports, 0),
      escalated: all.filter((i) => i.level > 0).length,
      byType: countBy('type'),
      byPriority: countBy('priority'),
      avgAckS: avgS(all.filter((i) => i.ackAt).map((i) => i.ackAt - i.createdAt)),
      avgResolveS: avgS(all.filter((i) => i.resolvedAt).map((i) => i.resolvedAt - i.createdAt)),
      inside: state.zones.reduce((a, z) => a + z.count, 0),
      onDuty: state.responders.filter((r) => r.status !== 'offline').length,
    };
  }

  return { report, ack, decline, onScene, resolve, manualAssign, setPriority, moveResponder, scan, tick, summary };
}
