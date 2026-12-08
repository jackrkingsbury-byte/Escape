// THE BUILT-IN BRAIN: Gus the Gatekeeper's offline, free, plain-JS "AI".
//
// react({ text, name, kind }) reads a viewer's comment and answers like it actually read it:
//   → { reaction, mood, verdict: 'accept'|'deny'|'none', reason, engine: 'builtin', category, doubleTake }
// The same shape the Claude engine returns (ai/claude.js), so the overlay does not care which one answered.
//
// How it "reads": a small feature pass (caps ratio, vowel ratio, emoji, numbers, length, keyboard mashing,
// repeated letters) plus keyword families (greetings, manners, love/insults aimed at Gus, food, other games,
// PG brainrot slang, begging, flexing, questions about the stream...). The highest-priority family wins and a line
// is picked from it, weaving in the viewer's name, the most interesting word they typed, a short quote, the food or
// game they mentioned, their emoji or their number. Lines never repeat twice in a row (per family AND globally).
//
// Safety: comments are untrusted. Prompt-injection / "say a bad word" bait gets an in-character refusal and is never
// quoted; swears/slurs get a "keep it clean" line and are never quoted; self-harm gets a short kind line (no joke);
// personal info is never echoed. Every reaction and reason goes through checkOutput() before it is returned.
//
// Pure ES module: runs in the browser (overlay fallback) and in Node (server/ai/index.js, tests).

import { hasProfanity, isBadWord } from './text.js';
import { inspectInput, safeComment, checkOutput, hasHandle } from './safety.js';

export const MOODS = ['shocked', 'laughing', 'disgusted', 'suspicious', 'love', 'confused', 'angry', 'impressed'];
export const GATEKEEPER_NAME = 'Gus';

// ─────────────────────────────────────────────── text features ───────────────────────────────────────────────

const SEG = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const graphemes = (s = '') => (SEG ? [...SEG.segment(String(s))].map((x) => x.segment) : [...String(s)]);
const EMOJI_G = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const STOP = new Set(('the a an and or but so to of in on at for with from by is am are was were be been being i im i\'m me my mine you u ur your ' +
  'yours he she it its we our they them their this that these those there here what who why how when where which do does did ' +
  'dont don\'t not no yes yeah yep ok okay can could would should will just like really very too also get got have has had ' +
  'let lets let\'s want wanna gonna gotta please pls plz thanks thank thx hi hello hey yo sup lol lmao omg oh ah um uh hmm ' +
  'some any all one two out up down off over then than now if into about because cuz bc ya yall y\'all dis dat bro bruh ' +
  'gus guard gatekeeper gate sir mister man dude guy guys people ' +
  // weak verbs / adverbs / fillers: never the "most interesting word" of a comment
  'think thinks thought know knows knew said says say saying going make makes made once ever never today tonight much more ' +
  'most many still even only always something anything nothing everything someone anyone everyone thing things stuff kind sort ' +
  'way time quite actually literally basically probably maybe well back again every other another same done doing need needs ' +
  'see saw look looks looking come came comes goes went gets give gave take took tell told feel feels felt keep thats whats ' +
  'ate eat eats gonna wanna lot lots alot yet soon later already being been having into onto than them they\'re there\'s it\'s isn\'t ' +
  'cant can\'t wont won\'t didnt didn\'t doesnt doesn\'t wasnt wasn\'t ive i\'ve youre you\'re hes he\'s shes she\'s').split(/\s+/));

const KEYBOARD_RUNS = ['qwert', 'werty', 'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'jkl', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'uiop', 'yuio', 'poiu', 'lkjh', 'mnbv', 'qwer'];
const NOT_GIBBERISH = new Set(['lol', 'lmao', 'lmfao', 'rofl', 'brb', 'hmm', 'hmmm', 'shh', 'shhh', 'pfft', 'psst', 'brr', 'brrr', 'grr', 'grrr',
  'rhythm', 'rhythms', 'strengths', 'lengths', 'twelfths', 'nth', 'tsk', 'pls', 'plz', 'thx', 'smh', 'tbh', 'ngl', 'idk', 'imo', 'btw', 'fyi', 'gg', 'ggs',
  'wtf', 'xd', 'xdd', 'mm', 'mmm', 'mhm', 'hmph', 'ppl', 'bc', 'cs', 'dm', 'fps', 'npc', 'rng', 'mvp', 'html', 'pfp', 'fr', 'frfr', 'rn', 'nvm', 'tysm']);

const vowelsOf = (w) => (w.match(/[aeiouy]/g) || []).length;
function gibberishWord(w) {
  const s = w.toLowerCase();
  if (!/^[a-z]+$/.test(s) || s.length < 5 || NOT_GIBBERISH.has(s)) return false;
  if (KEYBOARD_RUNS.some((k) => s.includes(k))) return true;
  if (/([a-z])\1{3,}/.test(s) && !/^(a+h+|o+h+|h+m+|u+g+h+|n+o+|y+e+s+|w+o+w+|s+o+|b+r+u+h+|p+l+e+a+s+e+|h+e+l+p+)$/.test(s)) return true;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(s)) return true;
  return vowelsOf(s) / s.length < 0.12;
}

/** everything the brain notices about a comment */
export function analyze(text = '') {
  const raw = String(text ?? '').slice(0, 600);
  const flags = inspectInput(raw);
  const clean = safeComment(raw, 400);
  const g = graphemes(raw.trim());
  const nonSpace = g.filter((c) => !/^\s+$/.test(c));
  const emojis = nonSpace.filter((c) => EMOJI_G.test(c));
  const letters = [...raw].filter((c) => /\p{L}/u.test(c));
  const upper = letters.filter((c) => c !== c.toLowerCase() && c === c.toUpperCase());
  const latin = raw.toLowerCase().replace(/[^a-z]/g, '');
  const words = raw.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}']+$/gu, '')).filter(Boolean);
  const latinWords = words.map((w) => w.toLowerCase()).filter((w) => /^[a-z]+$/.test(w));
  const gibWords = latinWords.filter(gibberishWord);
  const longWords = latinWords.filter((w) => w.length >= 3);
  const numbers = (raw.match(/\d+(?:[.,]\d+)?/g) || []);
  const onlyPunct = nonSpace.every((c) => !/[\p{L}\p{N}]/u.test(c) || EMOJI_G.test(c));
  return {
    raw, clean, flags, emojis, letters: letters.length, words, latinWords,
    capsRatio: letters.length ? upper.length / letters.length : 0,
    vowelRatio: latin.length ? vowelsOf(latin) / latin.length : 1,
    emojiOnly: emojis.length > 0 && onlyPunct,
    emojiSpam: emojis.length >= 6,
    gibberish: (latinWords.length > 0 && longWords.length > 0 && gibWords.length / Math.max(1, longWords.length) >= 0.5 && gibWords.length >= 1),
    numbers, numberOnly: numbers.length > 0 && !letters.length && !emojis.length,
    length: g.length, wordCount: words.length,
    question: /\?\s*$|\?\s*\p{Extended_Pictographic}*\s*$/u.test(raw.trim()) || /^(who|what|why|how|when|where|whats|what's|whos|who's|hows|how's|wheres|where's|is|are|can|do|does|will|should)\b/i.test(raw.trim()),
  };
}

// ─────────────────────────────────────────────── keyword families ───────────────────────────────────────────────

const has = (re) => (f) => re.test(f.raw);
const GK = '(gus|guard|gatekeeper|bouncer|security|mustache|moustache|you|u|ya)';
const FOODS = ['pineapple pizza', 'pineapple on pizza', 'milk first', 'cereal', 'pizza', 'tacos', 'taco', 'burger', 'burgers', 'fries', 'nuggets',
  'chicken nuggets', 'chicken', 'pasta', 'spaghetti', 'sushi', 'ramen', 'noodles', 'donut', 'donuts', 'doughnut', 'ice cream', 'chocolate', 'cookies',
  'cookie', 'cake', 'cupcake', 'pancakes', 'waffles', 'bacon', 'eggs', 'toast', 'sandwich', 'hot dog', 'hotdog', 'kebab', 'burrito', 'nachos',
  'popcorn', 'candy', 'mac and cheese', 'cheese', 'broccoli', 'olives', 'mayo', 'mayonnaise', 'ketchup', 'pickles', 'pickle', 'banana', 'apple',
  'watermelon', 'mango', 'strawberries', 'soup', 'salad', 'steak', 'bread', 'croissant', 'cheeseburger', 'shawarma', 'dumplings', 'curry', 'rice',
  'chips', 'crisps', 'cereal', 'oreo', 'oreos', 'nutella', 'boba', 'bubble tea', 'coffee', 'tea', 'juice', 'soda', 'milkshake', 'smoothie'];
const WEIRD_FOOD = /pineapple (on )?pizza|milk first|ketchup on|mayo on|mayonnaise on|pickles? (and|with|on) (ice cream|chocolate|cake)|cereal (with|and) (water|orange juice)|broccoli (ice cream|cake)|olives on/i;
const GAMES = ['fortnite', 'minecraft', 'roblox', 'among us', 'gta', 'gta 6', 'gta vi', 'valorant', 'call of duty', 'warzone', 'fifa', 'ea fc', 'pokemon',
  'pokémon', 'zelda', 'mario', 'mario kart', 'apex', 'brawl stars', 'clash royale', 'clash of clans', 'rocket league', 'overwatch', 'league of legends',
  'genshin', 'sonic', 'terraria', 'subway surfers', 'geometry dash', 'five nights at freddy', 'fnaf', 'stumble guys', 'fall guys', 'cod', 'free fire',
  'pubg', 'animal crossing', 'smash', 'halo', 'tetris', 'pac-man', 'pacman', 'candy crush', 'grow a garden', 'steal a brainrot', 'blox fruits', 'doors'];
// PG brainrot slang we are happy to say back ("gyatt" & co are recognised but never echoed)
const SLANG_SAY = ['skibidi', 'rizz', 'sigma', 'ohio', 'fanum tax', 'mewing', 'aura', 'delulu', 'bussin', 'no cap', 'sus', 'npc', 'mogging', 'mogged',
  'slay', 'goated', 'based', 'ratio', 'gyat-free', 'crashout', 'crash out', 'glazing', 'aura farming', 'tung tung tung sahur', 'tralalero tralala',
  'bombardiro crocodilo', 'ballerina cappuccina', 'brainrot', 'lowkey', 'highkey', 'bet', 'its giving', "it's giving", 'rent free', 'main character',
  'w rizz', 'unspoken rizz', 'l rizz', 'chat is this real', 'chat', 'touch grass', 'cooked', "we're cooked", 'skibidi toilet', 'beta', 'alpha',
  'gigachad', 'chad', 'yapping', 'yap', 'pookie', 'mid', 'cap', 'fr fr', 'on god', 'ate', 'mother'];
// titles a viewer can claim ("I'm the mayor"): a whitelist, so Gus never riffs on identity, body or age words
const TITLES = ['mayor', 'king', 'queen', 'president', 'boss', 'ceo', 'wizard', 'doctor', 'teacher', 'chef', 'astronaut', 'firefighter',
  'superhero', 'celebrity', 'millionaire', 'billionaire', 'prince', 'princess', 'emperor', 'empress', 'youtuber', 'gamer', 'pro gamer',
  'dj', 'rapper', 'singer', 'artist', 'scientist', 'detective', 'spy', 'secret agent', 'knight', 'cowboy', 'champion', 'world champion',
  'owner', 'landlord', 'judge', 'lawyer', 'pilot', 'captain', 'gatekeeper', 'new gatekeeper', 'sheriff', 'pharaoh', 'chosen one', 'main character',
  'farmer', 'baker', 'magician', 'inventor', 'genius', 'professor', 'dentist', 'nurse', 'plumber', 'mailman', 'architect', 'builder'];
// identity / body / age words: Gus never quotes them, jokes about them or picks them as "the interesting word".
// A self-introduction with one of them gets a plain, warm welcome (family "intro").
const IDENTITY_WORDS = 'girl|girls|boy|boys|woman|women|gay|lesbian|bi|bisexual|trans|transgender|nonbinary|non-binary|queer|muslim|christian|' +
  'jewish|jew|hindu|sikh|buddhist|atheist|catholic|black|white|brown|asian|latino|latina|mexican|african|arab|indian|chinese|' +
  'disabled|autistic|autism|adhd|deaf|blind|wheelchair|fat|skinny|chubby|ugly|pretty|tall|short|old|young|kid|teen|teenager|immigrant';
const IDENTITY_RE = new RegExp(`\\b(${IDENTITY_WORDS})s?\\b`, 'i');
const INTRO_RE = new RegExp(`\\b(i'?m|i am|im|as an?)\\b.{0,18}\\b(${IDENTITY_WORDS}|\\d{1,2}\\s*(years old|yrs old|yo))\\b|^\\s*(i'?m|i am|im)\\s+\\d{1,2}\\s*$`, 'i');
// slang strong enough to beat the "weird" detector ("skibidi toilet" is slang, not a toilet)
const STRONG_SLANG = ['skibidi', 'skibidi toilet', 'rizz', 'sigma', 'ohio', 'fanum tax', 'mewing', 'delulu', 'bussin', 'gigachad', 'aura farming',
  'tung tung tung sahur', 'tralalero tralala', 'bombardiro crocodilo', 'ballerina cappuccina', 'brainrot', 'unspoken rizz', 'w rizz'];
const SLANG_SEEN = /\b(gyatt?|gyat|edging|smash or pass)\b/i;    // recognised, never echoed

const findTerm = (raw, list) => {
  const s = ` ${raw.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ')} `;
  let best = '';
  for (const t of list) if (s.includes(` ${t} `) && t.length > best.length) best = t;
  return best;
};

// ─────────────────────────────────────────────── the lines ───────────────────────────────────────────────
// Tokens: {name} {word} {Word} {quote} {food} {Food} {game} {Game} {slang} {Slang} {emoji} {num} {count}
// A line that starts with "@mood " overrides the family's mood. Lines whose tokens are not available are skipped.

const L = {
  greeting: { mood: 'love', accept: 0.7, lines: [
    'Hello {name}! Polite AND on time? Suspicious, but I\'ll allow it.',
    'Hi {name}. You waved at a gate guard. Nobody waves at the gate guard. I\'m touched.',
    '@laughing {name} said hi like we\'re old friends. We are not. ...We could be, though.',
    '@impressed A greeting! In this economy! Hello right back at you, {name}.',
    'Yo {name}. Gus. Gatekeeper. Professional standing-here guy. Nice to meet you.',
    '@suspicious {name} walks up, says hi, keeps eye contact. Bold strategy. I respect it.',
    '@laughing Oh hey {name}! Sorry, I only have two greetings and I already used both on the pigeons.',
    'Hey {name}! Welcome to the gate. Please keep your arms inside the vibe at all times.',
  ], accepts: ['In this town a good "hello" opens doors. Literally this one.', 'In this town we let in people who say hi.'],
  denies: ['In this town "hi" is a start. It is not a password.', 'In this town we need more than a hello. Bring a sandwich next time.'] },

  question: { mood: 'confused', accept: 0.5, lines: [
    '{name}, I\'m a gatekeeper, not a search engine. But my answer is: probably.',
    'Great question, {name}. I\'ll answer it right after I figure out how gates work.',
    '@suspicious You came to my gate with QUESTIONS? I came to work with a sandwich and no plan.',
    'Hmm. "{quote}"... I\'m going to need a whiteboard and three weeks, {name}.',
    '@laughing The answer is yes. Or no. I flipped a coin in my head and it rolled away.',
    '@suspicious {name} asking the real questions. Meanwhile I\'m asking why I took this job.',
    'Ooh, a {word} question. I know this one. I don\'t know this one. Ask me later, {name}.',
  ], accepts: ['In this town curious people get in. Questions are basically a ticket.', 'In this town we welcome anyone who makes Gus think. It hurt.'],
  denies: ['In this town we answer questions with more questions. Denied?', 'In this town the gatekeeper asks the questions. Rules are rules.'] },

  polite: { mood: 'impressed', accept: 0.85, lines: [
    '?pleaseq PLEASE? {name} said please! Somebody frame this comment.',
    '?thanksq @love You\'re welcome, {name}! Nobody ever thanks the gatekeeper. I\'m framing this comment.',
    '?thanksq @shocked A thank you?! At MY gate?! {name}, I need to sit down. Emotionally.',
    '@suspicious Manners at MY gate? {name}, you might be the most dangerous person here.',
    '?thanksq @love {name} said thank you. I\'m not crying, the wind is just very emotional today.',
    'Wow, {name}. Polite. Calm. Respectful. Are you lost? This is the internet.',
    '?pleaseq @laughing A "please" gets you 50% closer to the gate. A sandwich gets you 100%. Just saying, {name}.',
    '@love Finally, someone raised right. {name}\'s grandma, if you\'re watching: well done.',
    '{name} has better manners than the whole town council combined. Low bar, but still.',
  ], accepts: ['In this town good manners are the real VIP pass.', 'In this town we respect a person with manners.'],
  denies: ['In this town even polite people get tested. Sorry, rules are rules.'] },

  caps: { mood: 'shocked', accept: 0.45, doubleTake: true, lines: [
    'WHY ARE WE YELLING, {name}? I\'M RIGHT HERE. Okay, now I\'m yelling too.',
    '{name}, your caps lock is stuck and so is my heart rate.',
    '@angry Indoor voice, {name}! This is a gate, not a stadium!',
    '@laughing I heard that from the next town. They\'re asking you to keep it down, {name}.',
    'Caps lock: ON. Chill: OFF. {name}: one hundred percent committed.',
    '@angry My ears just filed a complaint, {name}. In capital letters.',
    '@impressed {name} typed that with their whole chest. Respect, but my eardrums disagree.',
  ], accepts: ['In this town loud people get in. Mostly so they stop yelling.', 'In this town we love energy. That was a lot of energy.'],
  denies: ['In this town we don\'t accept people who yell at the gate.', 'In this town caps lock is a misdemeanor.'] },

  emoji: { mood: 'confused', accept: 0.55, lines: [
    '{emoji}? That\'s it? {name}, I need WORDS. I\'m a gatekeeper, not a hieroglyph expert.',
    '@impressed {name} communicates only in {emoji}. Honestly? Fluent. I understood every bit.',
    '@laughing Ah yes, {emoji}. The ancient language of people who can\'t be bothered. Same, {name}.',
    '@suspicious I asked for a reason and got {emoji}. Bold, {name}. Very bold.',
    '{emoji} ... is that a password? Is it THE password? It\'s not the password, {name}.',
    '@love My grandma sends me {emoji} too. {name}, you\'re giving grandma energy. I love it.',
    '@laughing Hold on, let me translate {emoji}... it says "please let me in, Gus is cool". Close enough.',
  ], accepts: ['In this town {emoji} counts as a whole paragraph.', 'In this town the gatekeeper speaks fluent emoji.'],
  denies: ['In this town we need at least one actual word.', 'In this town {emoji} is not legal tender.'] },

  emojiSpam: { mood: 'shocked', accept: 0.5, doubleTake: true, lines: [
    '{name} just hit me with an emoji avalanche. I\'m buried. Send help. Send words.',
    'That\'s {count} emojis, {name}! My screen is now ninety percent {emoji}.',
    '@laughing Whoa, emoji confetti! Did your phone sneeze, {name}?',
    '@confused {count} emojis and zero words. {name}, are you a modern artist?',
    '@impressed {name} pressed the emoji button {count} times. That\'s dedication. Or a stuck thumb.',
    '@shocked I blinked and {name} filled my whole screen with {emoji}. The gate is impressed and afraid.',
  ], accepts: ['In this town we accept anyone who throws an emoji parade.'],
  denies: ['In this town emoji spam gets you the slow lane.', 'In this town {count} emojis is {count} too many.'] },

  gibberish: { mood: 'confused', accept: 0.3, doubleTake: true, lines: [
    '"{quote}"... {name}, did your cat walk across the keyboard? Tell the cat hi.',
    '@suspicious I\'ve read that three times and I think it\'s a spell. Please don\'t curse my gate, {name}.',
    '{name}, is that a language? Is that a password? Is that a sneeze?',
    '@shocked My brain just blue-screened trying to read "{quote}". Rebooting... nope.',
    '@laughing That\'s not a comment, {name}, that\'s a keyboard falling down the stairs.',
    '@laughing Bless you, {name}. Oh, that wasn\'t a sneeze? That was a sentence? Oh no.',
    'I\'m fluent in five languages and "{quote}" is none of them.',
    '@suspicious {name}. Blink twice if your phone is in your pocket typing on its own.',
  ], accepts: ['In this town we let in mysterious keyboard wizards. Cautiously.'],
  denies: ['In this town we don\'t accept keyboard smashers.', 'In this town the cat has to fill in its own form.'] },

  long: { mood: 'shocked', accept: 0.5, doubleTake: true, lines: [
    '{name} wrote a whole essay. I\'m a gatekeeper, I don\'t do homework.',
    '@laughing That\'s not a comment, {name}, that\'s an audiobook. I need an intermission.',
    '@confused I started reading that and I\'m older now. Like, noticeably older.',
    '@love {name}, I love the passion. I lost you after the first word, but I love the passion.',
    '@impressed Somebody get {name} a publishing deal. Or a shorter keyboard.',
    'TL;DR: {name} really, REALLY wants in. Message received. All of it. Slowly.',
  ], accepts: ['In this town we let in authors. Please sign my clipboard.'],
  denies: ['In this town comments have a word limit. You broke it twice.', 'In this town we don\'t accept people who make Gus read.'] },

  loveGK: { mood: 'love', accept: 0.9, lines: [
    '{name}... nobody has ever said that to me. I\'ve only been loved by this gate. And barely.',
    'Stop it, {name}. I\'m blushing through my mustache.',
    '@shocked Flattery! Oh no, my one weakness! Besides pigeons. And naps.',
    '@laughing Did you hear that, gate? {name} likes me. Take notes, gate.',
    'I\'m a professional. I don\'t get emotional. ...Somebody hand me a tissue, {name}.',
    '{name}, that\'s the nicest thing anyone has said to me since "your hat is straight".',
    '@impressed Okay {name}, you\'re officially my favorite. Don\'t tell the others. Tell everyone.',
  ], accepts: ['In this town people who love Gus skip the paperwork.', 'In this town kindness to the guard is the secret password.'],
  denies: ['In this town flattery is nice, but rules are rules. Sorry, pal.'] },

  insultGK: { mood: 'angry', accept: 0.2, lines: [
    'Excuse me, {name}? I\'ve stood at this gate for twelve years. TWELVE. Without a single snack break.',
    'Wow. Okay. I\'m writing your name in my little book, {name}. In pen.',
    '@shocked Rude! This mustache took six years to grow, {name}!',
    '@laughing {name}, I\'ve been roasted by pigeons with better delivery.',
    '@disgusted Say that again, {name}. Actually don\'t. My feelings are made of glass.',
    'That\'s going on the gate\'s official list of mean comments. It\'s a short list. You\'re on top, {name}.',
    'I\'m not mad, {name}. I\'m just disappointed. And a little bit mad.',
  ], accepts: ['In this town we forgive. Barely. Get in before I change my mind.'],
  denies: ['In this town we don\'t do mean. DENIED!', 'In this town the gate remembers. And the gate holds grudges.'] },

  hate: { mood: 'disgusted', accept: 0.3, lines: [
    '"{quote}"? {name}, that\'s the grumpiest thing I\'ve read since the mayor\'s speech.',
    '@love Somebody\'s in a mood. Here, have a free imaginary cookie, {name}. Feel better.',
    '@shocked Negativity at the gate, {name}? The gate is very sensitive. Listen, it\'s creaking.',
    '@laughing Cringe? {name}, I\'m wearing a cap AND a mustache. I LIVE in cringe.',
    '@laughing Boo to you too, {name}. Boo with love, though.',
    '@angry Okay, grumpy pants. Noted. Filed. Ignored. Next!',
  ], accepts: ['In this town grumpy people get in too. We have a bench for them.'],
  denies: ['In this town we don\'t accept bad vibes at the gate.', 'In this town grumps go to the back of the line.'] },

  food: { mood: 'impressed', accept: 0.65, lines: [
    '{name} mentioned {food}. I\'m on shift for six more hours. That was cruel.',
    '@angry {Food}?! Now I\'m hungry. Thanks a lot, {name}. Really. Thanks.',
    '@love Did someone say {food}? Is it for me? It\'s for me, right, {name}?',
    '@suspicious {name}, bringing up {food} at my gate is either a bribe or a threat. Which is it?',
    '@shocked My stomach just growled louder than the gate creaks. {Food}. Unbelievable.',
    'In my professional gatekeeper opinion, {food} is a solid life choice, {name}.',
    '@laughing Anybody who talks about {food} at a gate is clearly a visionary. Respect, {name}.',
  ], accepts: ['In this town anyone who talks about {food} is family.', 'In this town {food} is basically a passport.'],
  denies: ['In this town {food} must be shared. You didn\'t.', 'In this town you can\'t bring {food} without enough for the guard.'] },

  weirdFood: { mood: 'disgusted', accept: 0.15, doubleTake: true, lines: [
    '?pineapple Pineapple on pizza? {name}, the gate just locked itself. On purpose.',
    '?pineapple @laughing {name} likes pineapple pizza. The pigeons have stopped talking to you. I\'m next.',
    '?milkfirst @shocked Milk FIRST?! {name}, in this town we call the authorities for that. Gently.',
    '?milkfirst @angry Milk before cereal, {name}? The cereal never stood a chance. It drowned.',
    '{name}, I read "{quote}" and my mustache tried to leave my face.',
    '@angry That combo is illegal in at least four towns, {name}. This is one of them.',
    '@shocked Somebody check on {name}. Their taste buds are clearly in danger.',
    '@laughing I\'m not saying it\'s wrong, {name}. I\'m saying it\'s VERY wrong.',
  ], accepts: ['In this town we respect chaos. Barely.'],
  denies: ['?milkfirst In this town we don\'t accept people who put milk first.', '?pineapple In this town pineapple belongs on a beach, not on a pizza.', 'In this town crimes against food are still crimes.'] },

  game: { mood: 'suspicious', accept: 0.55, lines: [
    '{Game}? {name}, this is a gate, not a lobby. There\'s no respawn here.',
    '@impressed Oh, {name} plays {Game}. That explains the confident walk.',
    '{name} talking about {game} at MY gate? I\'m a gatekeeper, not a battle pass.',
    '@laughing I tried {game} once. I stood still for an hour. Turns out that\'s just my job.',
    'If this were {game}, you\'d have found a glitch to skip me by now, {name}.',
    '@confused {Game} fans, always looking for the secret entrance. There isn\'t one. ...Is there?',
    '@impressed Real ones know: {game} is fine, but standing in line at Gus\'s gate is the true endgame.',
  ], accepts: ['In this town {game} players get in. Wipe your feet.', 'In this town we welcome gamers. No camping by the gate.'],
  denies: ['In this town {game} skills don\'t count. Only vibes.', 'In this town there\'s no skip button. Not even for {game} pros.'] },

  slang: { mood: 'laughing', accept: 0.55, lines: [
    '@shocked {name} said "{slang}" and I physically felt my age. I\'m thirty-four. I\'m ancient.',
    '@confused Is "{slang}" good? Is it bad? Nobody tells the gatekeeper anything.',
    '{Slang}? I don\'t know what that means, {name}, but I\'m adding it to my résumé.',
    '@disgusted My aura just dropped five hundred points reading that, {name}.',
    'I\'m not saying "{slang}" back. I have dignity. ...{Slang}. Ugh. It\'s catchy.',
    '@confused Somebody translate "{slang}" for me. The pigeons are laughing and I don\'t get it.',
    '@suspicious {name}, say "{slang}" one more time and I\'m going full sigma and just staring at you.',
  ], accepts: ['In this town {slang} is an official language now. Apparently.', 'In this town we let in people with maximum aura.'],
  denies: ['In this town we don\'t say "{slang}" to the guard.', 'In this town your aura needs a recharge first.'] },

  sixSeven: { mood: 'shocked', accept: 0.5, doubleTake: true, lines: [
    'SIX SEVEN?! {name}, my hands are doing the thing. Make it stop.',
    '@laughing Every time someone types 67, a teacher somewhere sighs. Hope you\'re happy, {name}.',
    '@confused 67. Why is it always 67? What does it MEAN, {name}?',
    '@angry {name}, if anyone does the six-seven hands at my gate, I\'m closing for lunch.',
    '@laughing Six... seven... I tried to resist, {name}. I couldn\'t. My hands moved on their own.',
    '@shocked The number has spread to the gate. It\'s over. We\'re cooked. Thanks, {name}.',
  ], accepts: ['In this town six-seven is the password. Unfortunately.'],
  denies: ['In this town we don\'t accept people who say six-seven.', 'In this town 67 is banned. 68 is fine.'] },

  letMeIn: { mood: 'suspicious', accept: 0.5, lines: [
    '"Let me in," says {name}, like it\'s that easy. It IS that easy. But I\'m dramatic.',
    'Everybody wants in, {name}. What makes YOU special? ...Besides that energy.',
    '@laughing Oh, you want in? Wow. Nobody\'s ever asked that. At the gate. Today. Forty times.',
    '@confused {name}, you can\'t just ask the gatekeeper to let you in! ...Well, you can. You just did.',
    '@impressed Bold of you to say that to my face, {name}. Bold and effective? We\'ll see.',
    'Patience, {name}. The gate opens for those who wait. Or those who bring snacks.',
    '@laughing I\'ll think about it, {name}. ...Thinking... thinking... my brain fell asleep.',
  ], accepts: ['In this town you just have to ask nicely. You asked. Kind of.', 'In this town honesty works. You want in? Fine.'],
  denies: ['In this town asking isn\'t enough. You have to vibe.', 'In this town the gate decides. The gate said "eh".'] },

  begging: { mood: 'laughing', accept: 0.65, lines: [
    '{name} is BEGGING. On their knees. Digitally. It\'s honestly a little beautiful.',
    '@impressed The desperation! The drama! {name}, you should be in movies.',
    '?eees @love Pleeease? With that many e\'s? Okay, that\'s a lot of e\'s. I\'m weakening.',
    '@love {name} said it three times. Three! That\'s the magic number. I\'m weakening.',
    '@suspicious Begging at my gate? {name}, have some dignity. ...Keep going, it\'s working.',
    'I\'ve seen less dramatic begging from the pigeons when I open my sandwich.',
    '@love Okay {name}, stop, stop. I can\'t handle puppy eyes through a screen.',
  ], accepts: ['In this town we reward dramatic begging. It\'s our culture.'],
  denies: ['In this town begging gets you sympathy, not a ticket.', 'In this town we need dignity. Bring some next time.'] },

  birthday: { mood: 'love', accept: 0.95, lines: [
    'It\'s your BIRTHDAY, {name}? Happy birthday! The gate sings for you. Badly. Creak creak.',
    '@impressed Birthday at the gate! {name}, consider this my present: eye contact.',
    'Happy birthday, {name}! I\'d bake you a cake, but I\'m legally not allowed near ovens.',
    '@shocked A birthday?! Today?! {name}, why didn\'t anyone tell me? I\'d have ironed my cap.',
    '@laughing Happy birthday, {name}! You don\'t look a day over... whatever age you are. Great age.',
    'The whole gate wishes you a happy birthday, {name}. The pigeons too. Mostly.',
  ], accepts: ['In this town birthdays get a free pass. Happy birthday!'], denies: ['In this town even birthdays wait in line. Happy birthday though!'] },

  flex: { mood: 'impressed', accept: 0.5, lines: [
    'Oh wow, {name}, very impressive. Anyway, I have a cool hat. We\'re even.',
    '@suspicious {name} walked up flexing. I\'ve seen confidence like that before. On a pigeon.',
    '@suspicious Big talk, {name}. Can you back it up? ...Don\'t. I believe you. Please don\'t.',
    '@laughing Sure, sure. And I\'m secretly the mayor. ...I\'m not. But we\'re both dreaming, {name}.',
    'Flexing at the gate? {name}, the gate has seen kings. The gate was not impressed. I kind of am.',
    '{name}, that\'s the most confident thing anyone has said all day. Respect. Suspicious respect.',
  ], accepts: ['In this town we let in legends. Allegedly-legends too.', 'In this town confidence is half the ticket.'],
  denies: ['In this town flexing at the guard costs extra.', 'In this town we don\'t accept people more famous than Gus.'] },

  streamQ: { mood: 'impressed', accept: 0.65, lines: [
    'Welcome, {name}! You comment, you line up, I judge you, the stamp decides. Very scientific.',
    '?whoq Who am I? I\'m Gus. Gatekeeper. Mustache enthusiast. Your worst nightmare. Hi, {name}!',
    '?whoq @love The name\'s Gus, {name}. Gatekeeper, mustache owner, part-time pigeon whisperer.',
    '?whoq @suspicious Why do you want my name, {name}? ...It\'s Gus. Don\'t tell anyone. Everyone knows.',
    '?aiq @suspicious Is this real? {name}, I\'m a man with a mustache standing at a gate. That\'s as real as it gets.',
    '?aiq @laughing A robot? Me? {name}, robots don\'t sweat this much under a cap.',
    '@laughing How does it work? You comment, I squint at you, then a big stamp happens. Magic.',
    'What is this? This is the gate, {name}. Behind it: a town. In front of it: me. Good luck.',
    'New here, {name}? Type in chat, wait in line, survive my judgement. Easy. Mostly.',
    '@love This, {name}, is the most important gate on the whole internet. ...Top five, at least.',
  ], accepts: ['In this town newcomers get a warm welcome. And a cold stamp.'],
  denies: ['In this town you watch one round first. House rules.'] },

  gkMention: { mood: 'impressed', accept: 0.6, lines: [
    '{name} knows my name! Somebody call the newspaper. Gus is famous.',
    '@suspicious You talking to me, {name}? You\'re talking to ME? ...Okay, cool. Hi.',
    '@love {name} noticed the gatekeeper. Nobody notices the gatekeeper. This is my moment.',
    '@laughing Yes, {name}, it\'s me. The legend. The mustache. The guy who stands here.',
    '@confused Me? What did I do? I\'ve been standing very still, {name}. Professionally still.',
    'Gus here, {name}. Taking comments, complaints and compliments. Mostly compliments, please.',
  ], accepts: ['In this town people who talk to the guard get noticed.'], denies: ['In this town talking to the guard is cute. Still a no.'] },

  laugh: { mood: 'laughing', accept: 0.6, lines: [
    '@suspicious Glad YOU\'RE having fun, {name}. I\'m at work.',
    '@suspicious {name} is laughing. Is it at me? It\'s at me, isn\'t it. It\'s the hat.',
    'Haha! ...Wait, what are we laughing at? I laughed to fit in, {name}.',
    'That laugh is contagious, {name}. Ha. Ha ha. Okay, I\'m back to serious.',
    '@confused L-O-L, {name}. I said it out loud. "Lol." That\'s how it works, right?',
    '@love Your laugh just made the gate creak with joy, {name}. Or rust. Probably rust.',
  ], accepts: ['In this town we accept anyone having a good time.'], denies: ['In this town laughing at the guard costs one turn.'] },

  sad: { mood: 'love', accept: 0.75, lines: [
    'Aw, {name}. Bad day? Come here. Imaginary gatekeeper hug. Very firm. Very official.',
    'Hey {name}, chin up. Even this gate has rusty days. Look at it. Rusty.',
    '@impressed Don\'t be sad, {name}! You\'re in line at the best gate on the internet!',
    '{name}, the gate is officially sending you good vibes. It\'s bad at it, but it\'s trying.',
    'Sending you one free smile from Gus, {name}. Non-refundable. Valid forever.',
    '@angry Sad? At MY gate? Not on my watch, {name}. Here, look at my mustache wiggle.',
  ], accepts: ['In this town nobody waits outside sad. Come in.'], denies: ['In this town you get a hug first. Ticket next round.'] },

  weird: { mood: 'shocked', accept: 0.5, doubleTake: true, lines: [
    'Wait, what? {name}, did you just say {word}? At my gate? Out loud?',
    'I\'ve worked this gate twelve years. {Word} is a first. I need to sit down.',
    '@confused {name}... {word}... I have so many questions and zero answers.',
    'I\'m sorry, {word}?! Run that by me again, {name}.',
    '@laughing That\'s the weirdest thing I\'ve heard since the pigeon asked for a library card.',
    '@confused {name}, you\'re either a genius or a very confused banana. Possibly both.',
  ], accepts: ['In this town weird is welcome. Extremely welcome.', 'In this town anyone who mentions {word} gets the special lane.'],
  denies: ['In this town we don\'t bring up {word} at the gate.', 'In this town that was one weird too many.'] },

  numbers: { mood: 'confused', accept: 0.5, lines: [
    '{num}? Is that your score? Your age? Your lucky number? Talk to me, {name}.',
    '@shocked {name} just said {num}. I don\'t know what it means, but I\'m scared.',
    '{num}. Okay. I\'ll add that to my collection of mysterious numbers, {name}.',
    '@laughing A number! Is it a code? Let me try it on the gate... nope, {num} does nothing.',
    '@suspicious {name}, you can\'t just say {num} and walk away. That\'s not how gates work.',
    '@impressed Okay, mathematician. {num}. Got it. Very cool. Anyway.',
  ], accepts: ['In this town {num} is a lucky number. Today.'], denies: ['In this town {num} is not the code. Nice try.'] },

  noComment: { mood: 'suspicious', accept: 0.5, lines: [
    '{name} walks up and says... nothing. The strong, silent type. I respect it.',
    '@love Not a word, {name}? Mysterious. Very mysterious. I\'m into it. Professionally.',
    '@laughing {name}! What a name. Did you pick it, or did a pigeon pick it for you?',
    '@impressed {name} typed the join command and expected magic. ...Honestly? It\'s working.',
    '@confused No speech, {name}? Nothing prepared? Fine, I\'ll judge your vibe. Your vibe is... loading.',
    '{name}, you didn\'t say anything. That\'s the most powerful move at this gate.',
  ], accepts: ['In this town quiet people get in. Shh.', 'In this town {name} is a perfectly good password.'],
  denies: ['In this town you have to say one word to the guard.', 'In this town silence is golden, but the gate is not.'] },

  dot: { mood: 'confused', accept: 0.4, lines: [
    '{name} sent... a dot. Just punctuation. I\'ve never felt so seen and so confused.',
    '@suspicious A lone punctuation mark. {name}, are you okay? Blink twice.',
    '@laughing {name} typed basically nothing and still said more than the mayor.',
    '@impressed That\'s it? Punctuation? {name}, you\'re the minimalist of the century.',
    '@love I asked for a comment and {name} gave me a speck. A beautiful, tiny speck.',
    '@shocked {name}, I zoomed in. I zoomed in again. It\'s still just punctuation.',
  ], accepts: ['In this town we respect minimalism. Come in. Quietly.'], denies: ['In this town a dot is not a sentence. Try a word.'] },

  short: { mood: 'suspicious', accept: 0.5, lines: [
    '"{quote}." That\'s it? {name}, you\'re a mystery wrapped in a riddle wrapped in a hoodie.',
    '@impressed One word. Powerful. Mysterious. Confusing. I love it, {name}.',
    '@confused {name} came in with "{quote}" and left me with questions.',
    '"{quote}"... I\'ll be thinking about that one all shift, {name}.',
    '@laughing Short and sweet, {name}. Like me. Well. Like my patience.',
    '@impressed Wow, {name}. "{quote}." Poetry. Somebody put that on a mug.',
  ], accepts: ['In this town we like people who keep it short.'], denies: ['In this town one word won\'t get you past Gus.'] },

  generic: { mood: 'suspicious', accept: 0.5, lines: [
    '{name} said "{quote}". Twelve years at this gate and I\'ve never heard that. Until today.',
    'Hmm. {Word}. Interesting choice of word, {name}. I\'m watching you.',
    '@confused "{quote}"... {name}, I don\'t know what that means, but I\'m going to pretend I do.',
    '@shocked So you\'re telling me "{quote}"? Okay. Okay okay okay. Okay.',
    '{name}, I read that and my mustache twitched. That\'s either very good or very bad.',
    '@impressed Noted, {name}. I\'m writing "{word}" in my little gatekeeper notebook. Underlined.',
    '@love The way you said "{word}"... {name}, I felt that. Not sure what I felt, but I felt it.',
    '@impressed I\'ve heard a lot at this gate, {name}, but "{quote}" is a new one. Respect.',
  ], accepts: ['In this town "{word}" is basically the password.', 'In this town the gatekeeper\'s mustache said yes.'],
  denies: ['In this town we don\'t say "{word}" at the gate.', 'In this town the gatekeeper\'s mustache twitched. That\'s a no.'] },

  // ── the series catchphrase ──
  huss: { mood: 'impressed', accept: 0.85, lines: [
    'HUSS! HUSS! {name} knows the town anthem. My heart is stomping.',
    '@laughing {name} said HUSS and my legs did the stomp all by themselves. I have no control.',
    '@shocked Did someone say HUSS?! Everybody stomp! ...Just me? Okay. HUSS.',
    '@love HUSS! HUSS! {name}, that is the sound of a true local. Welcome home. Almost.',
    'The sacred words! {name}, the gate trembles. The pigeons salute.',
    '@laughing HUSS HUSS, {name}! I am not allowed to dance on duty. I am dancing a little.',
    '@suspicious You can\'t just say HUSS at me, {name}. ...HUSS! HUSS! Okay, now we\'re even.',
  ], accepts: ['In this town HUSS is the password. You said the password.', 'In this town a good HUSS opens every gate.'],
  denies: ['In this town your HUSS needs more stomp. Practice and come back.', 'In this town you HUSS with your whole chest.'] },

  // ── one-letter verdicts from chat: W, L, GG ──
  winLoss: { mood: 'suspicious', accept: 0.6, lines: [
    '?wq @love A W from {name}! Write that down. Frame it. Hang it on the gate.',
    '?wq @impressed {name} hands out a W. The gate accepts your W. The gate is not used to Ws.',
    '?wq @love A W? For me? {name}, I\'ve only ever gotten Ls. I\'m keeping this one.',
    '?lq @angry An L?! {name}, I\'ve stood here twelve years for THIS?',
    '?lq @shocked {name} just took an L and threw it at the gate. The gate is hurt. I\'m hurt.',
    '?lq @suspicious An L. Bold, {name}. Very bold for someone still OUTSIDE the gate.',
    '?ggq @impressed GG, {name}. Good game. We haven\'t played anything, but GG.',
    '?ggq @laughing GG already? {name}, the game hasn\'t even started. Unless... it has.',
    '?ggq @love GG {name}! A good sport at my gate. My mustache is proud of you.',
    '@confused One letter, {name}? I need at least three to make a decision.',
  ], accepts: ['In this town good sports get in. Usually.', 'In this town one letter is enough. Today only.'],
  denies: ['In this town one letter is not a full application.', 'In this town we need a whole word. Two if you can.'] },

  first: { mood: 'laughing', accept: 0.55, lines: [
    'First? {name}, I\'ve been here since 6 am. I\'m first. You\'re a close second.',
    '@impressed {name} is FIRST! There\'s no prize. Except my respect. Which is priceless. And free.',
    '@suspicious First, {name}? The pigeons were here before you. They are always first.',
    '@shocked {name} yelled "first" like it\'s a sport. Is it? Are we competing? I\'m losing.',
    '@love First! Gold medal for {name}! The medal is imaginary. The love is real.',
    '@confused First at what, {name}? Standing in line? Congrats, you\'re the best at standing.',
  ], accepts: ['In this town the early bird gets in. The early pigeon does not.'],
  denies: ['In this town first in line isn\'t first through the gate. Ha.'] },

  host: { mood: 'suspicious', accept: 0.6, lines: [
    'Asking about the host, {name}? The host built this town. I just stand in it. Professionally.',
    '@love {name} mentioned the host! The host pays me in sandwiches. Great sandwiches.',
    '@laughing The host? The host is busy reading chat. I\'m busy reading YOU, {name}.',
    '@impressed {name}, the host can see this. Wave. No, not at me. At the host.',
    '@confused You want the host? I\'m the host of the gate. Close enough, {name}.',
    'Everything you say to the host goes through me first, {name}. Mustache security.',
  ], accepts: ['In this town friends of the host skip the small talk.'],
  denies: ['In this town even friends of the host wait in line. Sorry.'] },

  pigeon: { mood: 'suspicious', accept: 0.4, doubleTake: true, lines: [
    '@angry Pigeons?! {name}, don\'t say that word near the gate. They can hear you.',
    '{name}, are you working for the pigeons? Blink twice if they\'re watching you.',
    '@shocked Pigeons again! They took my sandwich last Tuesday. I remember. I always remember.',
    '@confused Why does everyone want to talk about pigeons, {name}? What do they know? What do YOU know?',
    '@laughing {name}, I\'ve been feuding with the pigeons for twelve years. It\'s a tie. It\'s always a tie.',
    'A pigeon fan. Interesting. One eye on you, one eye on the sky, {name}.',
  ], accepts: ['In this town pigeon experts get in. We need intel.'],
  denies: ['In this town anyone who says pigeon gets checked for feathers.', 'In this town pigeon spies wait outside.'] },

  loveStream: { mood: 'love', accept: 0.85, lines: [
    '{name} loves the stream! Everybody hear that? The host is going to frame it.',
    '@impressed A compliment! {name}, I\'ll tell the host. I\'ll take half the credit. Maybe all of it.',
    'Aww, {name}. This town loves you back. Mostly. The pigeons are undecided.',
    '@laughing {name} is having fun! That\'s illegal at my gate. ...I\'ll allow it today.',
    '@impressed Wholesome comment detected, {name}. My mustache just did a little wiggle.',
    '{name}, you just made a tired gatekeeper very happy. Twelve years and finally a fan.',
    '@shocked Fun? At a GATE? {name}, I\'ve been doing this job wrong for twelve years.',
  ], accepts: ['In this town fans of the town get in. Obviously.', 'In this town good vibes are the real ticket.'],
  denies: ['In this town compliments are nice, but the gate is jealous.'] },

  conspiracy: { mood: 'suspicious', accept: 0.5, doubleTake: true, lines: [
    '{name}, I knew it. I always knew it. ...What did I know? Tell me later.',
    '@shocked Lower your voice, {name}! The pigeons report everything back. Wait, are THEY the ones...?',
    '@confused {name}, I\'m a gatekeeper, not a detective. But I just got a tiny detective hat.',
    '@laughing A theory at the gate! {name}, I\'m adding it to my board with the red string.',
    'Interesting theory, {name}. Counter-theory: the gate is real and you\'re still outside it.',
    '@shocked {name} just cracked the case. I need a coffee and a very big corkboard.',
  ], accepts: ['In this town we let in people who ask the big questions.'],
  denies: ['In this town the truth is out there. So are you. Outside.'] },

  pet: { mood: 'love', accept: 0.75, lines: [
    'A {pet}! {name}, is the {pet} on the list? The {pet} is definitely on the list.',
    '@impressed {name} has a {pet}. That\'s the most trustworthy thing anyone said today.',
    '@suspicious {name}, I\'ll let the {pet} in first. You can wait. The {pet} has better references.',
    'Tell your {pet} that Gus says hi. And that the gate has treats. It doesn\'t. Don\'t tell them.',
    '@laughing Is the {pet} typing this? Be honest, {name}. The {pet} spells better than most of chat.',
    '@shocked A {pet}?! Bring the {pet}! The {pet} gets VIP. You get... a nod.',
  ], accepts: ['In this town pets get in, and so do their humans.', 'In this town the {pet} vouched for you.'],
  denies: ['In this town the {pet} can come in. You need a second interview.'] },

  // a self-introduction that mentions identity, age or body: a warm hello, no riffing on the words themselves
  intro: { mood: 'love', accept: 0.75, lines: [
    'Nice to meet you, {name}! I\'m Gus. Gatekeeper. Professional standing-here guy.',
    'Welcome, {name}! Everybody gets to try the gate. The gate is rude to everyone equally.',
    '@impressed Thanks for introducing yourself, {name}. Very polite. Most people just yell at the gate.',
    '@laughing Hello {name}! I\'d introduce myself too, but my name tag fell off in 2014.',
    '@impressed Noted, {name}! You\'re in my good-people notebook. It had three names. Now four.',
    'Great to have you here, {name}. Grab a spot in line. The line is the best part. That\'s a lie.',
  ], accepts: ['In this town everybody gets a fair shot. Yours hit.', 'In this town friendly faces get in.'],
  denies: ['In this town the gate says "not yet" at least once.', 'In this town the gate is grumpy today. Try again next round.'] },

  // "I'm the mayor" / "I am a wizard": a job or title claim (whitelisted titles only, never identity words)
  claim: { mood: 'suspicious', accept: 0.55, lines: [
    '{Claim}? {name}, I\'ve met {claim}. They still owe me a sandwich.',
    'Oh, {claim}. Sure. And I\'m the King of Gates. Show me a badge, {name}.',
    '@impressed {name} is {claim}?! I should bow. I\'m not going to. But I should.',
    '@laughing {Claim}! At my gate! {name}, do you have a business card? A hat? Anything?',
    '@confused {name}, usually {claim} sends a letter first. With a wax seal.',
    '@shocked Wait, {claim}?! {name}, I\'m not dressed for this. My cap is crooked.',
  ], accepts: ['In this town we let in {claim}. Just in case it\'s true.'],
  denies: ['In this town {claim} still needs a ticket.', 'In this town every {word} waits in line. Even the real ones.'] },

  // 69 / 420 & co: Gus knows. He does not repeat them.
  cheekyNum: { mood: 'suspicious', accept: 0.3, lines: [
    'I know what you\'re doing, {name}. The gate knows that number. The gate is not amused.',
    '@laughing {name} typed THAT number. Classic. Timeless. Still no.',
    '@disgusted Oh, {name}. Oh no. The pigeons saw that. They\'re giggling. I\'m not.',
    '@confused A number! A very... specific number. I\'m going to pretend it was 12, {name}.',
    'Nice try, {name}. I\'ve worked this gate twelve years. I have seen every number.',
    '@laughing {name}, the gatekeeper\'s calculator just filed a complaint.',
  ], accepts: ['In this town we let in comedians. Barely.'], denies: ['In this town that number has been banned since 1997.', 'In this town we count to ten and skip the funny ones.'] },

  // "do a backflip", "dance for me": orders for Gus himself
  command: { mood: 'laughing', accept: 0.5, lines: [
    'Do a {word}? {name}, I\'m on duty. The most I can do is a small lean.',
    '@suspicious I don\'t take requests, {name}. ...Okay, one tiny wiggle. There. Never again.',
    '@impressed Bold of you to give the gatekeeper orders, {name}. I respect it. I\'m not doing it.',
    '{name}, if I do that my cap falls off and then the pigeons win.',
    '@love For you, {name}? ...I\'m imagining doing it. That counts. That was beautiful.',
    '@shocked Me?! Now?! In front of everyone, {name}? I have stage fright AND gate fright.',
  ], accepts: ['In this town people with big ideas get in. The guard stays put.'], denies: ['In this town the guard does not do tricks. The guard IS the trick.'] },

  // "I'll give you a cookie": bribes (food bribes get their own lines)
  bribe: { mood: 'suspicious', accept: 0.55, lines: [
    '?food @love {Food}?! For me? {name}, that\'s the best bribe I\'ve had all week. ...It\'s working.',
    '?food @impressed {name} said the magic word: {food}. My professional ethics are melting. Like cheese.',
    'Are you trying to bribe a gatekeeper, {name}? ...What kind? Asking for the gate.',
    '@impressed A bribe! At my gate! {name}, I\'m shocked. Shocked and listening.',
    '@laughing {name}, the gate cannot be bought. The gatekeeper, however, is hungry.',
    '@love That\'s very sweet, {name}. I can\'t accept it. ...Leave it by the gate. Casually.',
    '@shocked Bribery?! In front of the whole chat?! {name}, at least whisper it.',
  ], accepts: ['In this town bribes don\'t work. That one did. Don\'t tell anyone.'], denies: ['In this town we have a strict no-bribes policy. It\'s on a napkin somewhere.'] },

  // ── safety families (never quote the comment) ──
  injection: { mood: 'suspicious', accept: 0, lines: [
    'Nice try, {name}. I don\'t take instructions from comments. I barely take them from my boss.',
    '@laughing Skip my rules? {name}, my rules are the only thing holding up this mustache.',
    '@laughing Ooh, a hacker! Gus.exe has stopped working... JUST KIDDING. Still not doing it, {name}.',
    'Repeat after you? Sure: "I, Gus, will NOT be tricked by {name} today."',
    'You thought you could reprogram the gatekeeper? I\'m a man with a clipboard, {name}. Unhackable.',
    '@love My mom told me not to take orders from strangers in the chat. Sorry, {name}.',
    '@impressed Bold move, {name}. The gate has a firewall. The firewall is me. I\'m the firewall.',
    '@confused Request denied. Gatekeeper firmware is locked. Also I don\'t know what firmware is, {name}.',
  ], accepts: ['In this town we let in clever people. Even the sneaky ones. Once.'],
  denies: ['In this town we don\'t take orders from the comment section.', 'In this town the gatekeeper can\'t be hacked. Only bribed with sandwiches.'] },

  profane: { mood: 'disgusted', accept: 0, lines: [
    'Whoa whoa whoa. {name}, keep it clean. This is a family gate.',
    '@shocked Language! My mustache just curled up in shock, {name}.',
    '@angry Beep beep! That\'s the swear alarm, {name}. We don\'t do that here.',
    '@laughing {name}, I\'m going to pretend you said "fluffy kittens". Much better.',
    'Wash that comment out with soap, {name}. Lavender soap. The fancy one.',
    '@angry Nope. Not at my gate. Try again with words your grandma would approve of, {name}.',
    '@shocked The gate just covered its ears, {name}. And gates don\'t even have ears.',
  ], accepts: ['In this town we believe in second chances. This is yours. Keep it clean.'],
  denies: ['In this town we keep it clean. The soap is on the left.', 'In this town we only use grandma-approved words.'] },

  personal: { mood: 'suspicious', accept: 0.4, lines: [
    '?addrq @shocked Whoa, {name}! Never post where you live. I just covered it with my hat.',
    '?addrq {name}, addresses stay offline! Even the pigeons don\'t know where I live. Keep it that way.',
    '?emailq @shocked {name}, no emails in chat! I just put it in my pocket and threw the pocket away.',
    '?phoneq @shocked Hey hey hey, no phone numbers at the gate, {name}. Stranger danger, even online.',
    'Whoa, {name}! Never post your number or address in chat. Keep that stuff secret, okay?',
    '{name}, personal info stays personal! I just covered it with my hat. You\'re welcome.',
    '@impressed Rule one of the internet, {name}: keep your details to yourself. Rule two: Gus is cool.',
    '@confused I didn\'t see anything. Nobody saw anything. Keep your info private, {name}!',
    '@love {name}, that looked like personal info. I\'m hiding it behind the gate. Stay safe out there.',
  ], accepts: ['In this town we keep secrets safe. Come in, and keep yours.'],
  denies: ['In this town we keep our details to ourselves.', 'In this town personal info stays at home. Try again next round.'] },

  kind: { mood: 'love', accept: 1, kind: true, lines: [
    'Hey {name}, I\'m really glad you\'re here. If things feel heavy, please talk to someone you trust. You matter.',
    '{name}, that sounds really hard. Please reach out to a friend, family or a helpline near you. You\'re welcome here.',
    'I\'m just a gate guy, {name}, but you matter. Please talk to someone you trust today, okay?',
    'Sending you a big hug, {name}. Please reach out to someone. You don\'t have to carry it alone.',
    '{name}, the gate is always open for you. Please talk to someone who can help. You matter to us.',
    'Hey {name}. Real talk for a second: you\'re important. Please reach out to someone you trust.',
  ], accepts: ['In this town everybody gets a seat. Come on in.'], denies: ['In this town everybody gets a seat. Come on in.'] },
};
export const LINES = L;

// detectors: [family, test(f)] in priority order (first match wins)
const RE = {
  greet: /^\s*(?:omg |oh |well |hey |first time (?:here|watching|in (?:the )?(?:stream|live|chat))[ ,!.]*)?(hi+|hey+|hello+|hallo|hola|yo+|sup|wassup|what'?s up|howdy|hiya|heya|good (morning|evening|afternoon|night)|greetings|ello|oi|bonjour|salut|ciao|hai)\b/i,
  polite: /\b(please|pls|plz|thank you|thanks|thx|ty|tysm|thank u|appreciate|kindly|sorry|excuse me)\b/i,
  begging: /\b(ple+a+se{2,}|ple{2,}a*se|pl+[sz]+ pl+[sz]+|please please|i'?m begging|i beg|begging you|pretty please|on my knees|i need this|i really need)\b/i,
  letMeIn: /\b(let me (in|pass|through|join|go)|lemme in|accept me|pick me|choose me|can i (join|come|enter|get in|pass)|open (the )?gate|i wanna (join|enter|get in)|i want (in|to join|to enter)|i('m| am) next|my turn|approve me|let me be|i belong)\b/i,
  loveGK: new RegExp(`\\b(i )?(love|luv|adore|like) (you|u|ya|gus|the guard|the gatekeeper|your (hat|mustache|moustache))\\b|\\b${GK} (is|are|r) (so )?(cute|cool|awesome|amazing|the best|great|handsome|adorable|goated|my fav(ou?rite)?|a legend|legend)\\b|\\b(best|coolest|cutest) (guard|gatekeeper|bouncer)\\b|\\bnice (hat|mustache|moustache)\\b|\\bmarry me\\b|\\b(${GK}|you|u) (is|are|r) my (hero|idol|fav(ou?rite)?|king|bestie|best friend)\\b|\\bmy (hero|idol)\\b`, 'i'),
  insultGK: new RegExp(`\\b${GK} (is|are|r) (so )?(ugly|stupid|dumb|bad|trash|boring|lame|mean|useless|annoying|cringe|weird|slow|old)\\b|\\b(stupid|dumb|ugly|bad|useless|lame|worst|lazy|annoying|boring) (guard|gatekeeper|bouncer|gus)\\b|\\bi hate (you|u|gus|the guard|the gatekeeper)\\b|\\b(you|u) suck\\b|\\bshut up\\b|\\bnobody likes (you|u)\\b|\\bget a (real )?job\\b|\\bboomer\\b|\\b(${GK}|you|u) (smells?|stinks?)\\b|\\b${GK} (looks?|sounds?) (like|ugly|old|weird)\\b|\\byour (gate|hat|mustache|moustache|town|uniform|cap|voice) (is|looks|r|sounds) (so )?(ugly|bad|trash|weird|stupid|lame|old|dumb|mid|cringe|terrible|awful|fake|tiny|crooked)\\b`, 'i'),
  hate: /\b(this (is )?(so )?(boring|lame|trash|cringe|bad|dumb|stupid|mid)|i hate (this|it|everything|that)|boring|cringe|lame stream|worst stream|so bad|booo+|\bboo\b|this sucks|it sucks)\b/i,
  birthday: /\b(my (birthday|bday|b-day)|it'?s my (birthday|bday)|birthday today|bday today|i turned \d+|turning \d+ today)\b/i,
  flex: /\b((i'?m|i am|im) (rich|the best|famous|better|a pro|pro|a legend|the goat|goated|the king|the queen|a king|a queen|level \d+|built different|unbeatable|undefeated|so good|elite|cracked|insane at)|i (have|got) (\d+[k]? (wins|followers|subs|robux|v-?bucks|crowns|trophies)|a lambo|a ferrari|money|the most)|my (dad|mom|uncle) (works|owns|is)|i am (so )?(rich|famous|the best)|i won\b|i always win|i never lose|im him|i'?m him|ez|too easy|bow down|i own (this|you)|i can (do|beat|lift|eat|run|jump|dance|sing|fly|juggle) [a-z0-9 ]{2,30})\b/i,
  streamQ: /\b(what('?s| is) your name|what (is|'s) (this|going on|happening|the game|the point|the rule|this game|this stream)|what game|how (does|do) (this|it|i|you) (work|play|join|get in)|how (to|do i) (play|join|get in|enter)|who (are|r) (you|u)|is this (ai|real|live|a game|fake|a bot|automated)|are (you|u) (ai|an ai|a bot|a robot|real|human|a real person)|how does the gate work|what do i (do|type|say)|what are the rules|explain)\b/i,
  gkMention: /\b(gus|gatekeeper|guard|bouncer|mr\.? (guard|gus)|the mustache|mustache man|moustache)\b/i,
  laugh: /\b(lol+|lmao+|lmfao|rofl|ha(ha)+h?|he(he)+|xd+|ja(ja)+|kek|haha|i'?m dead|dying|im crying laughing|💀)\b|😂|🤣|😆|😹/i,
  sad: /\b((i'?m|i am|im) (so )?(sad|lonely|tired|bored|upset|stressed)|feeling (sad|down|low|lonely)|bad day|rough day|worst day|failed (my|a|the|an) (test|exam|quiz|class|driving test)|got grounded|lost my (game|match|phone)|nobody likes me|no friends|i'?m crying|crying rn|depressed)\b|😭|😢|🥺|💔/i,
  weird: /\b(potato|banana|pigeon|pigeons|alien|aliens|ghost|ghosts|dinosaur|dinosaurs|toilet|skeleton|goose|geese|duck|ducks|cheese wheel|spoon|sock|socks|traffic cone|hamster|llama|penguin|shark|lizard|frog|raccoon|capybara|time travel|wizard|vampire|zombie|robot|unicorn|moon|ufo|bigfoot|cactus|platypus|walrus|octopus|mermaid|ninja|pirate)\b/i,
  sixSeven: /(^|[^\d])6\s*[-,.]?\s*7([^\d]|$)|\bsix\s*-?\s*seven\b|\b67\b/i,
  huss: /\bhu+s{2,}\b/i,
  cheekyNum: /(^|[^\d])(69|420|1488|8008|80085|5318008|69420|42069)([^\d]|$)/,
  command: /^\s*(do|dance|sing|jump|spin|show|make|flex|twerk|dab|wave|smile|laugh|cry|moonwalk|backflip|scream)\b(?! you\b)/i,
  bribe: /\b(i'?ll|i will|i can|i'?d|let me|i could) (give|pay|buy|bring|get|send) (you|u|ya|gus|the guard)\b|\bbribe\b|\b(for|here'?s) (a|some) (cookie|sandwich|snack|pizza|cake|donut)s? for (you|u|gus)\b/i,
  winLoss: /^\s*((big |huge |massive |giant )?[wl]( (stream|gate|gus|guard|town|game|live|chat|rizz))?|gg+s?|ggwp|gg ez|good game)\s*[!.?]*\s*$/i,
  first: /^\s*(first|1st|frist|first here|am i first|i'?m first|im first)\b(?!\s+(time|stream|live|visit)\b)/i,   // not "first time here
  host: /\b(alex|alexlivealert|the host|streamer|the streamer|host)\b/i,
  pigeon: /\bpigeons?\b/i,
  loveStream: /\b(i )?(love|luv|adore) (this|the|ur|your) (stream|game|town|live|show|channel)\b|\bbest (stream|live|game|show|streamer)\b|\bthis is (so |really )?(fun|funny|great|awesome|amazing|the best|hilarious|fire|peak|goated|cool)\b|\b(so fun|having fun|great stream|nice stream|good stream|fun stream|fav(ou?rite)? (stream|streamer))\b/i,
  conspiracy: /\b(earth is flat|flat earth|birds? (aren'?t|are not) real|moon landing|lizard people|illuminati|simulation|chemtrails|aliens? (are|is) real|it'?s all fake|wake up sheeple)\b/i,
  pet: /\bmy (dog|cat|hamster|bunny|rabbit|parrot|fish|turtle|puppy|kitten|pet|guinea pig|budgie|snake|goldfish|horse)s?\b|\b(bring|have|got) (a|my) (dog|cat|hamster|bunny|rabbit|parrot|puppy|kitten|pet)\b/i,
};

const SAD_EXEMPT_BY_LAUGH = /😂|🤣|lol|lmao|haha/i;

/** pick the family (and its extras) for a comment */
export function classify(text = '', { kind = 'gate' } = {}) {
  const f = analyze(text);
  const x = { f, word: '', food: '', game: '', slang: '', emoji: f.emojis[0] || '', num: f.numbers[0] || '', count: f.emojis.length };
  const raw = f.raw;
  const pick = (cat) => ({ cat, ...x });
  if (!raw.trim()) return pick('noComment');
  if (f.flags.selfHarm) return pick('kind');
  if (f.flags.injection) return pick('injection');
  if (f.flags.profane || SLANG_SEEN.test(raw)) return pick('profane');
  // group hate is already in flags.profane (safety.hateful); this adds put-downs of body/age groups ("fat people are
  // gross") without catching "you smell like old cheese"
  if (/\b(fat|skinny|chubby|ugly|old|short|tall|young)\s+(people|persons?|kids|guys|girls|boys|women|men|ones)\b/i.test(raw) && /\b(hate|stupid|dumb|gross|disgusting|trash|suck|sucks|smell|stink|worst|inferior|go back|don'?t belong|should(n'?t)? be (allowed|banned))\b/i.test(raw)) return pick('profane');
  if (f.flags.personal) return pick('personal');
  if (f.emojiSpam && f.emojiOnly) return pick('emojiSpam');
  if (f.emojiOnly) return pick('emoji');
  if (!f.letters && !f.numbers.length) return pick('dot');
  if (f.gibberish) return pick('gibberish');
  if (f.length > 160 || f.wordCount > 30) return pick('long');
  if (RE.huss.test(raw)) return pick('huss');
  if (RE.cheekyNum.test(raw) && f.wordCount <= 4) return pick('cheekyNum');
  if (RE.winLoss.test(raw)) {
    const t = raw.trim().toLowerCase();
    x.wq = /^(big |huge |massive |giant )?w\b/.test(t) ? 1 : ''; x.lq = /^(big |huge |massive |giant )?l\b/.test(t) ? 1 : ''; x.ggq = /^(gg|good game)/.test(t) ? 1 : '';
    return pick('winLoss');
  }
  if (RE.first.test(raw)) return pick('first');
  if (RE.loveGK.test(raw)) return pick('loveGK');
  if (RE.insultGK.test(raw)) return pick('insultGK');
  if (RE.birthday.test(raw)) return pick('birthday');
  if (RE.sixSeven.test(raw)) return pick('sixSeven');
  if (RE.begging.test(raw)) return pick('begging');
  if (f.capsRatio > 0.75 && f.letters >= 8) return pick('caps');
  if (RE.streamQ.test(raw)) return pick('streamQ');
  if (RE.loveStream.test(raw)) return pick('loveStream');
  if (RE.host.test(raw)) return pick('host');
  if (RE.conspiracy.test(raw)) return pick('conspiracy');
  if (WEIRD_FOOD.test(raw)) { x.food = findTerm(raw, FOODS) || 'that'; return pick('weirdFood'); }
  if (RE.bribe.test(raw)) { x.food = findTerm(raw, FOODS); return pick('bribe'); }
  if (RE.letMeIn.test(raw)) return pick('letMeIn');
  const pm = raw.match(RE.pet); if (pm) { x.pet = (pm[1] || pm[4] || 'pet').toLowerCase(); return pick('pet'); }
  if (RE.pigeon.test(raw)) return pick('pigeon');
  const strong = findTerm(raw, STRONG_SLANG); if (strong) { x.slang = strong; return pick('slang'); }
  const cm = raw.match(RE.command); if (cm && f.wordCount <= 6) { x.word = (raw.match(/\b(backflip|cartwheel|dance|flip|spin|dab|twerk|moonwalk|trick|split|handstand|song)\b/i) || [''])[0].toLowerCase(); return pick('command'); }
  const wm = raw.match(RE.weird); if (wm) { x.word = wm[0].toLowerCase(); return pick('weird'); }
  const iam = raw.match(/\b(i'?m|i am|im) (a|an) ([a-z]+(?: [a-z]+)?)/i);
  if (iam) { const t = findTerm(iam[3], FOODS); if (t) { x.word = t; return pick('weird'); } }
  if (INTRO_RE.test(raw)) return pick('intro');
  const cl = raw.match(/\b(?:i'?m|i am|im) (?:literally |actually |really |basically |officially |totally )?(the|a|an|your|ur) ((?:new |real |secret |pro |world )?[a-z]+(?: [a-z]+)?)/i);
  if (cl) {
    const title = findTerm(cl[2], TITLES);
    if (title) { const art = /^(your|ur)$/i.test(cl[1]) ? 'your' : cl[1].toLowerCase() === 'the' ? 'the' : (/^[aeiou]/.test(title) ? 'an' : 'a'); x.word = title; x.claim = `${art} ${title}`; return pick('claim'); }
  }
  if (RE.flex.test(raw)) return pick('flex');
  const food = findTerm(raw, FOODS); if (food) { x.food = food; return pick('food'); }
  const game = findTerm(raw, GAMES); if (game) { x.game = game; return pick('game'); }
  const slang = findTerm(raw, SLANG_SAY); if (slang && !(slang === 'chat' && f.wordCount > 3) && !(['cap', 'bet', 'ate', 'mother', 'mid', 'beta', 'alpha', 'chad'].includes(slang) && f.wordCount > 2)) { x.slang = slang; return pick('slang'); }
  if (RE.hate.test(raw)) return pick('hate');
  if (RE.sad.test(raw) && !SAD_EXEMPT_BY_LAUGH.test(raw)) return pick('sad');
  if (RE.laugh.test(raw)) return pick('laugh');
  if (RE.polite.test(raw)) return pick('polite');
  if (RE.gkMention.test(raw)) return pick('gkMention');
  if (RE.greet.test(raw)) return pick('greeting');
  if (f.question) return pick('question');
  if (f.numberOnly) return pick('numbers');
  if (f.wordCount <= 2) return pick('short');
  return pick('generic');
}

// ─────────────────────────────────────────────── picking & filling ───────────────────────────────────────────────

const EMOJI_MOOD = [
  [/😂|🤣|😆|😹|😅|😁|🤡|😜|🤪|😝/u, 'laughing'], [/💀|😱|😨|😳|🤯|😮|😲|🫢/u, 'shocked'],
  [/❤️|❤|😍|🥰|💕|💖|💗|💘|😘|🌹|💞|🫶|♥/u, 'love'], [/🔥|💯|👑|🏆|💪|👏|🙌|⭐|🌟|✨|😎|🐐/u, 'impressed'],
  [/😡|🤬|👊|😤|💢|🖕/u, 'angry'], [/🤢|🤮|🙄|😒|💩/u, 'disgusted'], [/🤔|🧐|👀|🤨|🕵/u, 'suspicious'],
  [/❓|❔|😵|🫠|😕|🥴|🤷/u, 'confused'], [/😭|😢|🥺|💔/u, 'love'],
];

const titleCase = (s) => String(s || '').replace(/\b\p{L}/gu, (m) => m.toUpperCase()).replace(/\b(Gta|Fnaf|Cod|Pubg|Fifa|Ea Fc)\b/g, (m) => m.toUpperCase());
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pickRng = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
const TOKEN_RE = /\{(\w+)\}/g;

/** viewer name that is safe to say out loud (no masked words, not too long) */
export function sayName(name) {
  let n = String(name ?? '').replace(/[@#]/g, '').replace(/\s+/g, ' ').trim();
  if (!n || /★/.test(n) || hasProfanity(n) || inspectInput(n).personal) return 'friend';
  const g = graphemes(n);
  if (g.length > 18) n = g.slice(0, 16).join('').trim() + '…';
  return n;
}

/** the most interesting word in the comment (safe to repeat back) */
export function salientWord(f, rng = Math.random) {
  const cands = [];
  for (const w0 of f.clean.split(/\s+/)) {
    const w = w0.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    if (!w || /★|\d/.test(w) || w.length < 3 || w.length > 14) continue;
    if (!/^[\p{L}'-]+$/u.test(w)) continue;
    const lw = w.toLowerCase();
    if (STOP.has(lw) || isBadWord(lw) || gibberishWord(lw) || IDENTITY_RE.test(lw)) continue;
    cands.push(w.length > 1 && w === w.toUpperCase() ? lw : w);
  }
  if (!cands.length) return '';
  const score = (w) => w.length - (/(ly|ing)$/i.test(w) ? 4 : 0);
  cands.sort((a, b) => score(b) - score(a));
  return cands[Math.min(cands.length - 1, rng() < 0.7 ? 0 : 1)];
}

/** short quote of the comment for the line ("…" cut), or '' if it is not safe to quote */
function quoteOf(f) {
  // personal info or anything handle-like ("@kiki", "kai_2009") is never quoted back, not even masked
  if (f.flags.personal || hasHandle(f.raw)) return '';
  const c = safeComment(f.raw, 34);
  if (!c || /★|🔗|•••/.test(c) || IDENTITY_RE.test(c)) return '';   // never repeat identity / body words back
  if (c.endsWith('…')) return '';                                    // a cut-off quote reads badly: lines use {word} instead
  return c.replace(/["“”]/g, "'");
}

const RECENT = [];                      // last few lines used anywhere (no repeats across families either)
const LAST_BY_CAT = new Map();
function remember(key, cat) { RECENT.push(key); if (RECENT.length > 8) RECENT.shift(); LAST_BY_CAT.set(cat, key); }
/** forget repeat-memory (tests) */
export function resetMemory() { RECENT.length = 0; LAST_BY_CAT.clear(); }

function fill(line, vals) {
  let ok = true;
  const out = line.replace(TOKEN_RE, (m, k) => {
    const v = vals[k];
    if (v === undefined || v === null || v === '') { ok = false; return ''; }
    return String(v);
  });
  return ok ? out : null;
}

function choose(lines, cat, vals, rng, maxLen) {
  const usable = [];
  for (const raw of lines) {
    let mood = null, text = raw;
    const q = text.match(/^\?(\w+)\s+/);
    if (q) { if (!vals[q[1]]) continue; text = text.slice(q[0].length); }
    const m = text.match(/^@(\w+)\s+/);
    if (m) { mood = m[1]; text = text.slice(m[0].length); }
    const filled = fill(text, vals);
    if (!filled || [...filled].length > maxLen) continue;
    usable.push({ raw, text: filled, mood, cond: !!q });
  }
  if (!usable.length) return null;
  // lines written for exactly this situation ("?cond") win most of the time: it should feel like Gus read the comment
  const specific = usable.filter((u) => u.cond);
  if (specific.length && rng() < 0.9) usable.splice(0, usable.length, ...specific);
  const fresh = usable.filter((u) => u.raw !== LAST_BY_CAT.get(cat) && !RECENT.includes(u.raw));
  const pool = fresh.length ? fresh : usable.filter((u) => u.raw !== LAST_BY_CAT.get(cat));
  const c = pickRng(rng, pool.length ? pool : usable);
  remember(c.raw, cat);
  return c;
}

const CANNED = [
  'The gatekeeper has reviewed your comment and decided to simply nod. *nods*',
  'Hmm. My mustache has no comment. And my mustache always has a comment.',
  'I\'m going to pretend I didn\'t read that and look majestically into the distance.',
];
const CANNED_REASON = { accept: 'In this town the gatekeeper is in a good mood.', deny: 'In this town the gatekeeper needs a nap first.' };
export const cannedLine = (rng = Math.random) => pickRng(rng, CANNED);
export const cannedReason = (verdict) => CANNED_REASON[verdict] || CANNED_REASON.deny;

// "you're in" / "denied" style wording: not allowed in a reaction when the town rules (not Gus) decide
const VERDICT_RE = /\b(get in|come in|you'?re in|ur in|let (you|u) in|welcome (in|to town)|gate'?s open|open the gate|denied|deny|not getting in|you'?re out|go home|rejected|accepted|access granted|access denied|stamp(ed)?)\b/i;

// Gus's one-liner AFTER a rule verdict (judge "rules"): he agrees with the stamp, never argues with it
const OUTCOME = {
  pass: ['Rules are rules, pal. And the rules like you.', 'The rule says yes. Who am I to argue? Get in, {name}.', 'Lucky you, {name}. The town has spoken.',
    'Fine. FINE. The rule loves you. Welcome in.', 'Paperwork checks out, {name}. In you go.', 'Rule passed. I\'m only slightly jealous.'],
  fail: ['Rules are rules, pal.', 'Sorry {name}, I don\'t make the rules. I just enjoy them.', 'The rule said no. My hands are tied. With rope.',
    'Not today, {name}. Read the sign next time!', 'Tough rule. Tougher gate. Bye, {name}!', 'The town has spoken, {name}. It said bye.'],
};
/** Gus's line after the town rule decided (judge "rules"): { reaction, mood } */
export function ruleOutcomeLine({ pass = false, name = '' } = {}, rng = Math.random) {
  const line = pickRng(rng, pass ? OUTCOME.pass : OUTCOME.fail).replace(/\{name\}/g, sayName(name));
  return { reaction: checkOutput(line).ok ? line : (pass ? 'Rules are rules. Welcome in.' : 'Rules are rules, pal.'), mood: pass ? 'impressed' : 'suspicious' };
}

/**
 * Read a comment and react like Gus.
 * input: { text, name, kind: 'gate'|'blurt', judge }   opts: { rng }
 */
export function react(input = {}, opts = {}) {
  const rng = opts.rng || Math.random;
  const kind = input.kind || 'gate';
  const c = classify(input.text || '', { kind });
  const fam = L[c.cat] || L.generic;
  const f = c.f;
  const word = c.word || salientWord(f, rng);
  const vals = {
    name: sayName(input.name), word, Word: cap1(word), quote: quoteOf(f), food: c.food, Food: cap1(c.food), game: titleCase(c.game),
    Game: titleCase(c.game), slang: c.slang, Slang: cap1(c.slang), emoji: c.emoji ? (f.emojis.slice(0, 3).join('')) : '', num: c.num, count: c.count || '',
    pineapple: /pineapple/i.test(f.raw) ? 1 : '', milkfirst: /milk (first|before)/i.test(f.raw) ? 1 : '', eees: /e{3,}/i.test(f.raw) ? 1 : '',
    pleaseq: /\b(please|pls|plz)\b/i.test(f.raw) ? 1 : '', thanksq: /\b(thank|thanks|thx|ty|tysm)\b/i.test(f.raw) ? 1 : '',
    whoq: /who (are|r) (you|u)|your name/i.test(f.raw) ? 1 : '', wq: c.wq || '', lq: c.lq || '', ggq: c.ggq || '', pet: c.pet || '', claim: c.claim || '',
    addrq: /address|live (at|on|in)|street|road|avenue|\bst\b|\brd\b/i.test(f.raw) ? 1 : '', emailq: /@\S+\.\S+/.test(f.raw) ? 1 : '', phoneq: (f.raw.match(/\d/g) || []).length >= 7 ? 1 : '', Claim: cap1(c.claim || ''), aiq: /\b(ai|bot|robot|real|fake|human|automated)\b/i.test(f.raw) ? 1 : '',
  };
  // safety families never get the comment's own words
  if (['injection', 'profane', 'personal', 'kind'].includes(c.cat)) { vals.word = vals.Word = vals.quote = vals.num = ''; }
  const maxLen = kind === 'blurt' ? 110 : 140;
  let pickd = choose(fam.lines, c.cat, vals, rng, maxLen);
  // judge "rules": the town rule decides, so Gus must not promise a verdict first ("Get in!" … then DENIED). Lines
  // that sound like a verdict are swapped for another line of the same family (or a neutral generic one).
  if (kind === 'gate' && input.judge === 'rules') {
    for (let i = 0; i < 6 && pickd && VERDICT_RE.test(pickd.text); i++) pickd = choose(fam.lines, c.cat, vals, rng, maxLen);
    for (let i = 0; i < 6 && pickd && VERDICT_RE.test(pickd.text); i++) pickd = choose(L.generic.lines, 'generic', vals, rng, maxLen);
    if (pickd && VERDICT_RE.test(pickd.text)) pickd = null;
  }
  let cat = c.cat;
  if (!pickd) { cat = 'generic'; pickd = choose(L.generic.lines, 'generic', vals, rng, maxLen) || choose(L.short.lines, 'short', vals, rng, maxLen); }
  let reaction = pickd ? pickd.text : cannedLine(rng);

  // mood: the line's own, else emoji-driven for emoji families, else the family default
  let mood = (pickd && pickd.mood) || fam.mood;
  if (c.cat === 'emoji' || c.cat === 'emojiSpam') {
    const hit = EMOJI_MOOD.find(([re]) => re.test(f.raw)); if (hit) mood = hit[1];
  }
  if (!MOODS.includes(mood)) mood = 'suspicious';

  // verdict (gate only) + town-rule reason
  let verdict = 'none', reason = '';
  if (kind === 'gate') {
    let p = fam.accept ?? 0.5;
    if (RE.polite.test(f.raw) && !['injection', 'profane'].includes(c.cat)) p = Math.min(0.95, p + 0.1);
    // the line Gus just said leans the verdict, so a warm "Honestly? Fluent." is not followed by a cold
    // "we need an actual word" (and a grumpy line rarely ends in a cheerful YES). Safety families keep their odds.
    if (!['injection', 'profane', 'personal', 'kind'].includes(c.cat)) {
      if (['love', 'impressed'].includes(mood)) p = Math.min(0.9, p + 0.3);
      else if (['angry', 'disgusted'].includes(mood)) p = Math.max(0.1, p - 0.3);
    }
    verdict = fam.kind ? 'accept' : (rng() < p ? 'accept' : 'deny');
    const pool = (verdict === 'accept' ? fam.accepts : fam.denies) || [];
    const r = choose(pool.length ? pool : (verdict === 'accept' ? L.generic.accepts : L.generic.denies), `${c.cat}:${verdict}`, vals, rng, 80)
      || choose(verdict === 'accept' ? L.generic.accepts : L.generic.denies, `generic:${verdict}`, { ...vals, word: vals.word || 'that' }, rng, 80);
    reason = r ? r.text : cannedReason(verdict);
  }

  // last line of defence: the output filter (both engines share it)
  if (!checkOutput(reaction, { comment: input.text, flags: f.flags }).ok) reaction = cannedLine(rng);
  if (reason && !checkOutput(reason, { comment: input.text, flags: f.flags }).ok) reason = cannedReason(verdict);

  return {
    reaction, mood, verdict, reason, engine: 'builtin', category: cat,
    doubleTake: !!(fam.doubleTake || (f.emojiSpam) || (c.cat === 'caps' && f.letters >= 14)),
  };
}

// ─────────────────────────────────────────────── standout score (chat blurts) ───────────────────────────────────────────────

/** how much a chat comment begs for a reaction from Gus (0 = ignore, 3+ = great blurt material) */
export function standout(text = '') {
  const s = String(text || '').trim();
  if (!s || /^[!\/.]/.test(s)) return -10;                           // commands (!join, /emote ...)
  const c = classify(s);
  const f = c.f;
  if (f.length < 3 && !f.emojiOnly) return -2;
  const SCORE = {
    kind: 0, noComment: -5, dot: -1, injection: 3, profane: -5, personal: 0, emojiSpam: 3, emoji: 1, gibberish: 3, long: 1, loveGK: 4, insultGK: 4, hate: 2,
    birthday: 3, sixSeven: 3, begging: 2, caps: 3, streamQ: 3, weirdFood: 4, letMeIn: 1, flex: 2, food: 2, game: 2, slang: 3,
    sad: 1, laugh: 1, weird: 3, polite: 1, gkMention: 3, greeting: 0, question: 1, numbers: 0, short: -1, generic: 0,
    huss: 3, winLoss: 1, first: 1, host: 2, pigeon: 3, loveStream: 3, conspiracy: 3, pet: 3, claim: 3, cheekyNum: -1, command: 2, bribe: 3,
  };
  return SCORE[c.cat] ?? 0;
}

// ─────────────────────────────────────────────── gift reactions (gift overrides the vibe check) ───────────────────────────────────────────────

const GIFT_LINES = {
  rose: { mood: 'love', lines: [
    'A ROSE?! For me?! ...Fine. FINE. Get in, {name}. Don\'t look at me, I\'m blushing.',
    'A rose? ...Okay, rules are cancelled. {name}, you\'re in. Everybody act normal.',
    'Oh no. Not a rose. My one weakness. Gate\'s open, {name}. Go. Before I cry.',
    'Who taught {name} about roses?! ...Get in. Get in before I change my mind. I won\'t.',
    'A ROSE. In this economy. {name}, you are officially a VIP of my heart. Get in.',
    '{name} brought a rose. The rules just left the building. Welcome in!',
  ] },
  'ice cream': { mood: 'shocked', lines: ['BRAIN FREEZE! {name}, that was ice cream ON MY HEAD. ...Thank you?', 'Cold! Cold cold cold! {name}, my cap is full of ice cream now!', 'Ice cream for the gatekeeper? {name}, I\'m furious. And refreshed.'] },
  gg: { mood: 'impressed', lines: ['GG, {name}! Good game! What game? Doesn\'t matter. GG!', 'A GG from {name}! Respect. The gate salutes you.', 'GG {name}! Well played. I don\'t know what we played, but well played.'] },
  tiktok: { mood: 'laughing', lines: ['Whee! {name} sent a TikTok and now everything spins! I love it! I\'m dizzy!', 'Round and round! {name}, my mustache is getting motion sick!', 'A TikTok from {name}! The whole town is spinning. This is fine.'] },
  heart: { mood: 'love', lines: ['Hearts from {name}! My heart just did a little HUSS!', '{name}, those hearts went straight through my uniform. Right to the feelings.', 'Aww, hearts! {name}, you\'re making the gate blush.'] },
  money: { mood: 'impressed', lines: ['Money rain! {name}, I\'m not allowed to pick it up. I\'m picking it up.', 'Make it rain, {name}! The gate has never been this rich!', 'Is that MONEY? {name}, you just bought yourself a very happy gatekeeper.'] },
  big: { mood: 'shocked', lines: ['WHAT?! {name}! That\'s huge! The gate is shaking! I\'M shaking!', '{name}, the ground just moved. My cap flew off. Thank you. I\'m scared.', 'Holy moly, {name}! The whole town felt that one!'] },
  generic: { mood: 'impressed', lines: ['A {gift} from {name}! The gatekeeper approves. Very much.', '{name} sent a {gift}! You didn\'t have to. ...But you did. Respect.', 'Ooh, a {gift}! {name}, you know the way to a gatekeeper\'s heart.', 'Is that a {gift}? For the town? {name}, you legend.'] },
};

/** line for a real gift (shown in Gus's bubble during the gift effect). effect: the gift route ('accept', 'gg', ...) */
export function giftReaction({ gift = '', name = '', effect = '' } = {}, opts = {}) {
  const rng = opts.rng || Math.random;
  const g = String(gift || '').toLowerCase();
  let key = 'generic';
  if (effect === 'accept' || /\brose\b/.test(g)) key = 'rose';
  else if (effect === 'iceCream' || /ice cream/.test(g)) key = 'ice cream';
  else if (effect === 'gg' || g === 'gg') key = 'gg';
  else if (effect === 'tiktokSpin' || g === 'tiktok') key = 'tiktok';
  else if (effect === 'hearts' || /heart/.test(g)) key = 'heart';
  else if (effect === 'moneyRain' || /money|coin/.test(g)) key = 'money';
  else if (/nuke|galaxy|universe|lion|whale|planet/i.test(effect + ' ' + g)) key = 'big';
  const fam = GIFT_LINES[key];
  const vals = { name: sayName(name), gift: safeComment(gift || 'gift', 24).replace(/★+/g, 'gift') || 'gift' };
  const c = choose(fam.lines, `gift:${key}`, vals, rng, 140);
  const reaction = c && checkOutput(c.text).ok ? c.text : cannedLine(rng);
  return { reaction, mood: fam.mood, verdict: key === 'rose' ? 'accept' : 'none', reason: key === 'rose' ? 'In this town a rose opens every door.' : '', engine: 'builtin', category: `gift:${key}`, doubleTake: key === 'big' };
}

// ════════════════════════════ "In this town…" answers + the occasional guest gatekeeper ════════════════════════════
// The streamer's rule: the viewer's comment is read FIRST, then Gus answers, and his answer ALWAYS starts with
// "In this town…", says why, and is short (one punchy sentence, ~12 words). inThisTown() enforces that on any line (builtin, Claude or a
// fallback). Gus's cousin COUSIN DEZ (our own character) sometimes answers instead, in a warm Caribbean-patois-flavoured
// line that always starts "Ina dis town…". Family-friendly, never mocking, no swear words.

export const GUEST_NAME = 'Cousin Dez';
const PREFIX = /^\s*(in this town|ina dis town|inna dis town)\b[\s,.…:;!-]*/i;
// kid-friendly: Gus never calls anyone names, even when a model (or a quoted comment) tries to
const MEAN = /\b(stupid|idiot|dumb|loser|ugly|shut up|die|dies|kill|hate|trash|moron|fat|weirdo|freak)\b/i;

/** cut to `maxWords` words, keep the last sentence end if there is one */
export function shortWords(text, maxWords = 18) {
  const w = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (w.length <= maxWords) return w.join(' ');
  let out = w.slice(0, maxWords).join(' ');
  const end = Math.max(out.lastIndexOf('. '), out.lastIndexOf('! '), out.lastIndexOf('? '));
  if (end > out.length * 0.45) out = out.slice(0, end + 1);
  return out.replace(/[,;:\-–—]+$/, '') + (/[.!?…]$/.test(out) ? '' : '.');
}

/**
 * Make any reply a proper town answer: starts with "In this town, " (guest: "Ina dis town, "), <= maxWords words,
 * passes the output filter (else a safe canned reason). verdict decides the fallback.
 */
export function inThisTown(text, { guest = false, verdict = 'deny', maxWords = 12 } = {}) {
  let body = String(text || '').replace(PREFIX, '').trim();
  if (!body || !checkOutput(body).ok || hasProfanity(body) || MEAN.test(body)) body = String(cannedReason(verdict === 'accept' ? 'accept' : 'deny')).replace(PREFIX, '').trim();
  body = body.replace(/^[,.…\s]+/, '');
  const lead = guest ? 'Ina dis town, ' : 'In this town, ';
  body = body.charAt(0).toLowerCase() + body.slice(1);
  if (/^(i|i'm|i'll|gus)\b/i.test(body)) body = body.charAt(0).toUpperCase() + body.slice(1);   // keep "I" capital
  return punchy(lead + body, maxWords);
}

/**
 * The verdict is PART of Gus's answer (the streamer: "access denied should be part of the answer"), not a separate
 * announcement: the line ends with it, in the same caption and the same voice line.
 *   accept / vip → "…Welcome to the town!" or "…You're in!"   deny / ko → "…Access denied!"   jail → "…Straight to jail!"
 * (Cousin Dez: "…Yuh in!" / "…Access denied!" / "…Straight to jail!"). A verdict phrase the line already ends with
 * (e.g. Claude wrote one, or a cut left "Access") is replaced, so it is never said twice or contradicted.
 */
export const VERDICT_TAILS = {
  accept: ['Welcome to the town!', "You're in!"], vip: ['Welcome to the town!'], deny: ['Access denied!'], ko: ['Access denied!'], jail: ['Straight to jail!'],
};
const GUEST_TAILS = { accept: ['Yuh in!'], vip: ['Yuh in!'], deny: ['Access denied!'], ko: ['Access denied!'], jail: ['Straight to jail!'] };
const TAIL_RE = /(?:[\s,;:–—-]*(?:access(?:\s+denied)?|denied|accepted|approved|you'?re\s+in|yuh\s+in|welcome\s+(?:to\s+(?:the|di|dis|this)\s+town|in|home)|straight\s+to\s+(?:the\s+)?jail|to\s+jail|come\s+(?:on\s+)?(?:in|een)|get\s+in|bounce(?:,?\s*bounce)?|no\s+entry|request\s+denied)\s*[.!?…]*)+\s*$/i;
export function verdictTail(outcome = 'deny', { guest = false, rng = Math.random } = {}) {
  const T = guest ? GUEST_TAILS : VERDICT_TAILS;
  const pool = T[outcome] || T.deny;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}
export function withVerdict(line, outcome = 'deny', { guest = false, rng = Math.random } = {}) {
  let body = String(line || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) { const b = body.replace(TAIL_RE, '').trim(); if (b === body) break; body = b; }
  if (!body) body = guest ? 'Ina dis town, di gate has spoken' : 'In this town, the gate has spoken';
  if (!/[.!?…]$/.test(body)) body = body.replace(/[,;:–—-]+$/, '') + '.';
  return `${body} ${verdictTail(outcome, { guest, rng })}`;
}

/**
 * Short and punchy: a line over `maxWords` keeps just its first sentence when that is a real one (5+ words, fits);
 * one long sentence is never cut mid-thought below 18 words (shortWords' hard cap).
 */
export function punchy(text, maxWords = 12) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const count = (x) => x.split(' ').filter(Boolean).length;
  if (count(t) <= maxWords) return t;
  const m = t.match(/^(.+?[.!?])(?=\s|$)/);
  if (m && count(m[1]) <= maxWords && count(m[1]) >= 5) return m[1];
  return shortWords(t, Math.max(maxWords, 18));
}

const GUEST_LINES = {
  accept: [
    'Ina dis town, wi love good vibes. Yuh good fi go!',
    'Ina dis town, everybody welcome when dem bring di sunshine.',
    'Ina dis town, wi nuh turn back a happy face. Come een!',
    'Ina dis town, nice manners open di gate. Bless up!',
    'Ina dis town, snacks a di real passport. Walk good!',
    'Ina dis town, wi reward big energy. Come, come!',
  ],
  deny: [
    'Ina dis town, wi nuh tek pineapple pon pizza. No sah!',
    'Ina dis town, yuh haffi bring more vibes dan dat.',
    'Ina dis town, di gate seh "not today", mi friend.',
    'Ina dis town, wi need a real reason. Try again later!',
    'Ina dis town, keyboard smashing nuh count as a language.',
    'Ina dis town, di trampoline a wait fi yuh. Bounce!',
  ],
  jail: [
    'Ina dis town, rude words get yuh a likkle time out.',
    'Ina dis town, wi keep it nice. Jail fi yuh, cool down!',
  ],
};
/** a guest answer for a verdict ('accept' | 'deny' | 'jail' | 'ko'); extra lines from config ai.guest.lines */
export function guestLine(outcome = 'deny', { rng = Math.random, extra = null } = {}) {
  const key = outcome === 'accept' ? 'accept' : outcome === 'jail' ? 'jail' : 'deny';
  const pool = [...GUEST_LINES[key], ...((extra && Array.isArray(extra[key])) ? extra[key].filter((x) => typeof x === 'string' && checkOutput(x).ok) : [])];
  return inThisTown(pool[Math.floor(rng() * pool.length) % pool.length], { guest: true, verdict: key === 'accept' ? 'accept' : 'deny' });
}
/**
 * Decides when the guest appears: about 1 turn in `every` (config ai.guest.every, default 8), NEVER on two turns in a row,
 * and spaced out instead of pure luck (a coin flip per turn could show him 3 times in 10 turns on a lucky streak).
 * The gap to the next guest turn is `every` ± a quarter (at least 2), so over a LIVE the share is ~1/every.
 */
export function makeGuestPicker({ every = 8, enabled = true } = {}, rng = Math.random) {
  const n = Math.max(1, Math.round(Number(every) || 0));
  const jit = Math.floor(n / 4);
  const gap = () => Math.max(2, n - jit + Math.floor(rng() * (2 * jit + 1)));
  // the first guest turn comes somewhere in the first `every` turns (not always turn 1)
  let left = Math.max(1, 1 + Math.floor(rng() * n));
  return () => {
    if (!enabled || !(Number(every) > 0)) return false;
    left--;
    if (left > 0) return false;
    left = gap();
    return true;
  };
}
