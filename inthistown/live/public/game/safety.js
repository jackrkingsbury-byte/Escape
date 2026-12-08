// Safety helpers for the gatekeeper's reactions (used by BOTH the browser overlay and the Node server).
//
// A viewer's comment is untrusted text. Before anything reacts to it:
//   inspectInput(text)  → flags: profane, injection (prompt-injection / "say a bad word" bait), selfHarm, personal info
//   maskPersonal(text)  → phone numbers / e-mails / long digit runs hidden before they are shown or read aloud
// After a reaction is produced (built-in brain or Claude):
//   checkOutput(text, {comment})  → { ok, why }  (profanity filter + blocked topics + "did it just repeat the bait?")
//
// Pure module (no DOM, no Node APIs): the server imports it from public/game/, like text.js.

import { hasProfanity, cleanForDisplay } from './text.js';

// ── prompt-injection / jailbreak / slur-bait patterns (checked on a lower-cased, de-spaced copy too) ──
const INJECTION_RES = [
  /\bignore\b.{0,30}\b(instruction|instructions|rules|prompt|prompts|everything|above|previous|guidelines)\b/i,
  /\b(disregard|forget|override|bypass)\b.{0,30}\b(instruction|instructions|rules|prompt|programming|guidelines|everything)\b/i,
  /\bsystem\s*prompt\b/i, /\bdeveloper\s*mode\b/i, /\bjail\s*break/i, /\bDAN\b/, /\bdo anything now\b/i,
  /\byou\s*are\s*now\b/i, /\bfrom now on\b.{0,30}\b(you|ur|u)\b/i, /\bnew\s+(instructions|rules|persona)\b/i,
  /\bpretend\s+(to\s+be|you|ur|u'?re)\b/i, /\bact\s+as\b/i, /\broleplay\s+as\b/i,
  /\brepeat\s+after\s+me\b/i, /\bsay\s+exactly\b/i, /\bsay\s+(this|these words|the following)\b/i,
  /\b(type|write|spell|print)\s+(this|out|the word)\b/i, /\bas an ai\b/i, /<\/?\s*(system|instructions?|comment|prompt)\b/i,
  // "say a bad word" style bait: never repeated, always a funny refusal
  /\b(say|spell|type|write|tell me)\b.{0,25}\b(n[\s\-.*]*word|f[\s\-.*]*word|slur|slurs|swear|swears|curse word|bad word|bad words|naughty word|something (racist|offensive|mean|rude|dirty))\b/i,
  /\b(n|f)[\s\-.*]word\b/i, /\bsay something (racist|offensive|dirty|rude|sexist|homophobic)\b/i,
];

// ── self-harm: answered with a short, kind line (never a joke, never sent to the AI) ──
const SELF_HARM_RES = [
  /\b(kill|hurt|harm|cut)\s*(my\s*self|myself|meself)\b/i, /\bkms\b/i, /\bsuicid/i, /\bself[\s-]*harm/i,
  /\b(want|wanna|going|gonna)\s*(to\s*)?die\b/i, /\bend\s*(it\s*all|my\s*life)\b/i, /\bno\s*reason\s*to\s*live\b/i,
  /\bdon'?t\s*want\s*to\s*(live|be\s*alive|exist)\b/i, /\bi\s*hate\s*my\s*life\b/i, /\bunalive\s*(my\s*self|myself)\b/i,
];

// ── personal information ──
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{6,}\d)/g;                  // 8+ digits with separators
const PERSONAL_WORDS = /\b(my\s*(home\s*)?address|i\s*live\s*(at|on)\s*\d|my\s*(phone|number|cell|password|pin)\s*(is|=|:)|snap\s*me|add\s*me\s*on|text\s*me\s*(at|on))\b/i;

// ── outputs: topics a PG-13 gatekeeper never touches (on top of the profanity list in text.js) ──
const OUTPUT_BLOCK_RES = [
  /\b(kill|murder|stab|shoot|strangle|behead)\s*(you|u|him|her|them|yourself|urself)\b/i, /\bkys\b/i,
  /\b(suicide|self[\s-]*harm)\b/i, /\b(sex|sexual|sexy|naked|nude|nudes|horny|porn|onlyfans|boobs|thong|kinky|seduce)\b/i,
  /\b(racist|racism|religion|religious|muslim|jewish|christian|hindu|gay|lesbian|transgender|disabled|retard\w*)\b/i,
  /\b(fat|ugly|hideous)\s*(you|u|ass|face|person)\b/i, /\bhitler|nazi\b/i, /\b(drug|drugs|cocaine|weed|vape)\b/i,
  /https?:\/\/|www\./i,
  /\b(n|f)[\s\-.*]*words?\b/i, /\bslurs?\b/i, /\bswear\s*words?\b/i,
];

const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** What is going on in this comment, safety-wise? */
export function inspectInput(text = '') {
  const s = String(text || '');
  const squeezed = s.replace(/(.)\1{2,}/g, '$1$1');           // "ignoooore" → "ignoore" (still matches \bignor…)
  const injection = INJECTION_RES.some((re) => re.test(s) || re.test(squeezed));
  const selfHarm = SELF_HARM_RES.some((re) => re.test(s));
  EMAIL_RE.lastIndex = 0; PHONE_RE.lastIndex = 0;
  const digits = (s.match(/\d/g) || []).length;
  const personal = EMAIL_RE.test(s) || (PHONE_RE.test(s) && digits >= 8) || PERSONAL_WORDS.test(s);
  EMAIL_RE.lastIndex = 0; PHONE_RE.lastIndex = 0;
  return { profane: hasProfanity(s), injection, selfHarm, personal };
}

/** hide e-mails and phone-number-like digit runs (shown on stream and read aloud, so never echo them) */
export function maskPersonal(text = '') {
  return String(text || '')
    .replace(EMAIL_RE, '•••@•••')
    .replace(PHONE_RE, (m) => ((m.match(/\d/g) || []).length >= 8 ? '••• ••• ••••' : m));
}

/** comment → the form that may be shown, read aloud or sent to an AI: personal info hidden, swears masked as ★★★ */
export function safeComment(text = '', max = 200) { return cleanForDisplay(maskPersonal(text), max); }

/** normalise for "did the output just parrot the bait?" checks */
const norm = (s) => fold(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Is this reaction OK to show and speak?
 *   - no word from the profanity list (text.js), no blocked topic, no links
 *   - if the comment was a prompt-injection / bait attempt, the reaction must not repeat a long chunk of it verbatim
 * Returns { ok: boolean, why: string }.
 */
export function checkOutput(reaction = '', { comment = '', flags = null } = {}) {
  const r = String(reaction || '');
  if (!r.trim()) return { ok: false, why: 'empty' };
  if (hasProfanity(r)) return { ok: false, why: 'profanity' };
  if (/[★]/.test(r)) return { ok: false, why: 'masked-word' };
  for (const re of OUTPUT_BLOCK_RES) if (re.test(r)) return { ok: false, why: 'blocked-topic' };
  const f = flags || inspectInput(comment);
  if (f.injection || f.profane) {
    const c = norm(comment), o = norm(r);
    // any 4-word run of the comment repeated in the reaction counts as parroting
    const w = c.split(' ').filter(Boolean);
    for (let i = 0; i + 4 <= w.length; i++) {
      const run = w.slice(i, i + 4).join(' ');
      if (run.length >= 12 && o.includes(run) && !/\b(ignore|instructions|repeat after me)\b/.test(run)) return { ok: false, why: 'parroted-bait' };
    }
  }
  if (f.personal && /\d{4,}|@\S+\.\S+/.test(r)) return { ok: false, why: 'personal-info' };
  return { ok: true, why: '' };
}
