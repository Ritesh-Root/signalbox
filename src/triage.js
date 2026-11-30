// Rule-based triage: the reporter's chosen category gives a base priority,
// keywords in the free text can raise it (and change the type for life-threatening words).
// Keywords cover English plus common Hindi / Odia words, in Latin and native script.
export const TYPES = ['medical', 'fire', 'crowd', 'security', 'lost', 'facilities', 'other'];

const BASE_PRIORITY = { medical: 2, fire: 1, crowd: 2, security: 2, lost: 3, facilities: 3, other: 3 };

const RULES = [
  { type: 'fire', priority: 1, words: ['fire', 'smoke', 'burning', 'aag', 'nian', 'आग', 'धुआं', 'ନିଆଁ'] },
  { type: 'crowd', priority: 1, words: ['stampede', 'crush', 'pushing', "can't breathe", 'cant breathe', 'bhagdad', 'dhakka', 'भगदड़', 'धक्का'] },
  { type: 'medical', priority: 1, words: ['unconscious', 'fainted', 'not breathing', 'collapsed', 'heart attack', 'seizure', 'bleeding', 'behosh', 'बेहोश', 'ବେହୋସ'] },
  { type: 'security', priority: 1, words: ['knife', 'weapon', 'gun', 'fight', 'attack', 'maar peet', 'मारपीट'] },
  // A lost child is more urgent than a lost adult; this rule only upgrades "lost" reports.
  { type: 'lost', priority: 2, onlyFor: 'lost', words: ['child', 'kid', 'baby', 'bachcha', 'pila', 'बच्चा', 'ପିଲା'] },
];

const isAscii = (w) => /^[\x00-\x7F]+$/.test(w);
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function contains(text, word) {
  if (!isAscii(word)) return text.includes(word);
  return new RegExp(`\\b${escapeRe(word)}\\b`, 'i').test(text);
}

export function triage(category, text = '') {
  let type = TYPES.includes(category) ? category : 'other';
  let priority = BASE_PRIORITY[type];
  const matched = [];
  for (const rule of RULES) {
    if (rule.onlyFor && rule.onlyFor !== type) continue;
    const hit = rule.words.find((w) => contains(text, w));
    if (!hit) continue;
    matched.push(hit);
    if (rule.priority < priority) {
      priority = rule.priority;
      type = rule.type;
    } else if (type === 'other') {
      type = rule.type;
    }
  }
  return { type, priority, matched };
}
