// Keeps shared spaces kind. Used by the server (which has the final say) and
// by the app (so people get a gentle heads-up before sending).
//
// - Hateful slurs, sexual content and "kill yourself" style messages are blocked.
// - Everyday swear words are softened with dots.
// - Links, emails and phone numbers are blocked in community worlds.
// It looks past tricks like spacing letters out, symbols and look-alike numbers.

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '£': 'l' };

// Blocked outright. Matched even when letters are spaced or hidden with symbols.
const SEVERE = [
  'nigger', 'nigga', 'niggr', 'nlgger', 'faggot', 'fagot', 'faggit', 'retard', 'tranny', 'chink', 'gook', 'spic', 'kike', 'wetback',
  'coon', 'raghead', 'towelhead', 'beaner', 'paki', 'dyke', 'shemale', 'sandnigger',
  'rape', 'rapist', 'raping', 'molest', 'pedo', 'pedophile', 'paedo', 'childporn', 'cp4', 'loli',
  'porn', 'pornhub', 'onlyfans', 'xvideos', 'nudes', 'sendnudes', 'blowjob', 'handjob', 'cumshot', 'creampie', 'gangbang', 'hentai',
  'killyourself', 'killurself', 'kys', 'gokillyourself', 'hangyourself', 'slityourwrists', 'neckyourself', 'unaliveyourself',
  'heilhitler', 'siegheil', 'whitepower', 'gasthejews',
  'iwillkillyou', 'illkillyou', 'gonnakillyou', 'imgonnakillyou', 'youshoulddie', 'hopeyoudie', 'iwillfindyou', 'illfindyou', 'iknowwhereyoulive',
];
// Names nobody should be able to take, so people can't pose as staff.
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'mod', 'mods', 'staff', 'official', 'bloomodoro', 'support', 'system', 'anthropic', 'claude', 'owner']);
// Put-downs aimed at someone ("you're a loser"): turned away, but not counted as a strike.
const INSULT_RE = /\b(?:you|u|ur|youre|you're|ya)\s*(?:are|r|re|is)?\s*(?:a|an|so|such\s+a|really|literally)?\s*(?:idiot|stupid|loser|ugly|fat|worthless|pathetic|dumb|moron|trash|garbage|useless|disgusting|cringe)\b|\b(?:nobody|no\s*one)\s+(?:likes|loves|cares\s+about)\s+(?:you|u)\b/i;
// Cyrillic and Greek look-alikes used to sneak words past filters.
const CONFUSE = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ӏ': 'l', 'к': 'k', 'м': 'm', 'н': 'h', 'т': 't', 'в': 'b', 'ɡ': 'g', 'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x' };
// Short severe words that would hit innocent words if matched inside others
// (like "coon" in "raccoon"), so they only count as whole words.
const SEVERE_WHOLE = new Set(['coon', 'coons', 'spic', 'spics', 'gook', 'paki', 'dyke', 'kys', 'rape', 'raping', 'rapist', 'pedo', 'paedo', 'loli', 'porn', 'cp4', 'nudes', 'chink', 'kike', 'tranny', 'beaner', 'retard', 'retarded', 'coon']);

// Softened with dots, only as whole words (so "class" and "Scunthorpe" are fine).
const MILD = [
  'fuck', 'fucking', 'fucked', 'fucker', 'fuckin', 'fucks', 'fck', 'fuk', 'motherfucker', 'stfu',
  'shit', 'shitty', 'bullshit', 'shite', 'bitch', 'bitches', 'bitchy', 'bastard', 'asshole', 'ass', 'arse', 'arsehole',
  'dick', 'dickhead', 'cock', 'pussy', 'cunt', 'twat', 'wanker', 'prick', 'slut', 'whore', 'hoe', 'douche', 'douchebag', 'piss', 'pissed', 'jackass', 'dumbass',
  'tits', 'boobs', 'horny',
];

const mildSet = new Set(MILD);
// Strong roots that shouldn't hide inside names, like "Shithead" or "xXfuckXx".
const NAME_ROOTS = ['fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'wank', 'twat', 'pussy', 'asshole', 'motherf', 'dickhead', 'nazi', 'hitler'];
const severeLong = SEVERE.filter(w => !SEVERE_WHOLE.has(w));

function deLeet(s) {
  return s.normalize('NFKD').replace(/[\u0300-\u036f\u0483-\u0489]/g, '').replace(/[а-яёіјѕԁӏɡα-ω]/gi, c => CONFUSE[c.toLowerCase()] || c).replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .toLowerCase().replace(/[0-9@$!|+€£]/g, c => LEET[c] || c);
}
// "fuuuuck" → "fuck", "f.u.c.k" → "fuck"
const squeeze = s => s.replace(/(.)\1{2,}/g, '$1$1');
const lettersOnly = s => s.replace(/[^a-z]/g, '');
const dedupe = s => s.replace(/(.)\1+/g, '$1');

function tokens(text) {
  return deLeet(text).split(/[^a-z0-9]+/).filter(Boolean).map(squeeze);
}

const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(?:com|net|org|io|co|me|gg|ly|xyz|app|dev|tv|ru|cn|info|biz|link|site|online|club|shop|store|live|to|be|us|uk|ca|in)\b(?:\/\S*)?/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\s().-]?){9,}/;
const HANDLE_RE = /(?:^|\s)@[a-z0-9_.]{3,}|\b(?:snap(?:chat)?|insta(?:gram)?|discord|telegram|whatsapp|kik|tiktok)\s*[:@-]?\s*[a-z0-9_.]{3,}/i;

function hasSevere(text) {
  const toks = tokens(text);
  for (const t of toks) { if (SEVERE_WHOLE.has(t) || SEVERE_WHOLE.has(dedupe(t))) return true; }
  const flat = lettersOnly(deLeet(text));
  const flatD = dedupe(flat);
  for (const w of severeLong) { const d = dedupe(w); if (flat.includes(w) || (d.length >= 6 && flatD.includes(d))) return true; }
  // spaced-out short words: "k y s", "p o r n"
  const spaced = deLeet(text).match(/\b(?:[a-z0-9]\W{1,3}){2,}[a-z0-9]\b/g) || [];
  for (const sp of spaced) { const j = lettersOnly(sp); if (SEVERE_WHOLE.has(j) || (mildSet.has(j) && j.length > 3)) return true; }
  return false;
}

function softenMild(text) {
  return text.replace(/[\p{L}\p{N}@$!|+*]+/gu, word => {
    const t = squeeze(lettersOnly(deLeet(word)));
    if (mildSet.has(t) || mildSet.has(dedupe(t))) return word[0] + '•'.repeat(Math.max(2, word.length - 1));
    return word;
  });
}

/**
 * Check a piece of text someone wants to share.
 * @param {string} text
 * @param {{ where?: 'chat'|'name'|'board'|'world', open?: boolean }} opts
 *   open: true in community or public worlds, where strangers can read it.
 * @returns {{ ok: boolean, text: string, reason?: string, severe?: boolean }}
 */
export function moderate(text, { where = 'chat', open = false } = {}) {
  let s = String(text ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/([\u0300-\u036f\u0483-\u0489])[\u0300-\u036f\u0483-\u0489]+/g, '$1').replace(/\s{3,}/g, '  ').trim();
  if (!s) return { ok: false, text: '', reason: '' };
  if (hasSevere(s)) return { ok: false, text: '', severe: true, reason: where === 'name' ? 'Please pick a friendlier name.' : where === 'world' ? 'Please pick a friendlier world name.' : 'That message breaks the kindness rules, so it wasn’t sent.' };
  if (where === 'name' || where === 'world') {
    const soft = softenMild(s), flat = lettersOnly(deLeet(s));
    if (where === 'name' && tokens(s).some(t => RESERVED.has(t)) || where === 'name' && RESERVED.has(lettersOnly(deLeet(s)))) return { ok: false, text: '', reason: 'That name is saved for the Bloomodoro team. Please pick another.' };
    if (soft !== s || NAME_ROOTS.some(r => flat.includes(r))) return { ok: false, text: '', reason: where === 'name' ? 'Please pick a friendlier name.' : 'Please pick a friendlier world name.' };
    if (URL_RE.test(s) || EMAIL_RE.test(s)) return { ok: false, text: '', reason: 'Names can’t include links or emails.' };
    return { ok: true, text: s };
  }
  if (open || where === 'board' || where === 'about') {
    const mine = where === 'about';
    if (URL_RE.test(s)) return { ok: false, text: '', reason: mine ? 'Links can’t go in your profile, to keep everyone safe.' : 'Links are off in community worlds, to keep them safe.' };
    if (EMAIL_RE.test(s) || PHONE_RE.test(s) || HANDLE_RE.test(s)) return { ok: false, text: '', reason: mine ? 'Keep emails, numbers and social handles out of your profile.' : 'Keep emails, numbers and social handles out of community worlds.' };
  }
  if (INSULT_RE.test(deLeet(s).replace(/[’']/g, "'"))) return { ok: false, text: '', reason: 'That reads as a put-down. Please keep it kind.' };
  // shouting: mostly capitals in a longer message
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (letters.length > 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.8) s = s[0] + s.slice(1).toLowerCase();
  // stretched spam like "lolllllllllll" or a wall of emoji
  s = s.replace(/(.)\1{6,}/gu, '$1$1$1');
  return { ok: true, text: softenMild(s) };
}

// Emoji reactions come from a fixed set, so nothing else can be sent as one.
export const REACTIONS = ['🌱', '🔥', '💛', '🍵', '🙌', '✨', '💪', '🌸', '😴', '🥳', '🎧', '📚', '☕', '🎉', '🌷', '💐', '🫶', '👏', '⭐', '🌙', '😂', '🙏', '👋', '💯', '😅', '🧠', '🎯', '🍀', '🌈', '🤗', '😌', '🤯', '💜', '🧡'];
