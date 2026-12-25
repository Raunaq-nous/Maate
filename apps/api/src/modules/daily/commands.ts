// ============================================
// Commands — "sugar 142 fasting", "had 2 rotis and dal", "drank a glass of water"
// Read on our own server. Nothing here goes to an AI provider.
// When in doubt it returns null, and the message is treated as a question.
// ============================================

import { FoodItem, quantityOf, readMeal } from './food';

export type SugarWhen = 'BEFORE_FOOD' | 'AFTER_FOOD';

export type Command =
  | { kind: 'sugar'; value: number; when?: SugarWhen }
  | { kind: 'pressure'; high: number; low: number }
  | { kind: 'weight'; kg: number }
  | { kind: 'water'; ml: number }
  | { kind: 'food'; items: FoodItem[] }
  | { kind: 'took'; text: string }
  | { kind: 'order'; text: string }
  | { kind: 'today' }
  | { kind: 'next' }
  | { kind: 'medicines' }
  | { kind: 'plan' }
  | { kind: 'camera' }
  | { kind: 'lab'; name: string }
  | { kind: 'undo' }
  | { kind: 'not_today' };

export interface Read {
  commands: Command[];
  /** Words in the message that were not saved */
  left: string[];
}

export const EMERGENCY =
  /suicide|kill myself|end my life|heart attack|\bstroke\b|dying|chest pain|chest pressure|severe bleeding|(cannot|can'?t|trouble) breath|unconscious|overdose|anaphylaxis|poisoning/i;

const QUESTION =
  /\?\s*$|^(what|how|when|why|which|who|where|can|could|should|shall|is|are|was|were|did|does|do i|am|show|tell|explain|summari[sz]e|compare|any|kya|kitna|kitni|kab)\b/;
const NOT_DONE =
  /\b(not|no|never|forgot|skipp?ed|missed|stop|should|if|want|wants|going to|will|plan|remind|avoid|instead|extra|double|nahi|nahin|mat)\b|n['’]t\b/;
const EARLIER =
  /\b(yesterday|last (night|week|month|year|time)|(days?|weeks?|months?) ago|kal|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/;
const ATE = /\b(had|have had|ate|eaten|eating|drank|drunk|khaya|khayi|khaye|piya|pi li|breakfast|lunch|dinner)\b/;
const NUM = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|half(?: a)?|ek|do|teen|char)';
const WATER = '(?:water|paani|pani)';
const FILLER =
  /\b(i|i've|ive|we|he|she|my|his|her|just|now|have|had|has|ate|eaten|eating|drank|drunk|khaya|khayi|khaye|piya|is|was|came|reading|level|today|for|at|in|the|this|morning|afternoon|evening|tonight|noon|breakfast|lunch|dinner|snacks?|fasting|random|before|after|food|meal|eating|please|took|also|then|mg\/?dl|mmol\/?l|kgs?|mmhg|\d{1,2}(:\d{2})?\s*(am|pm))\b/g;

export function readMessage(message: string, glassMl = 250): Read | null {
  let text = message.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text || text.length > 300 || EMERGENCY.test(text)) return null;

  if (/^(undo|undo that|delete that|remove that|that is wrong|that's wrong|galat)[.!]?$/.test(text))
    return { commands: [{ kind: 'undo' }], left: [] };

  // Questions the records can answer by themselves
  const bare = text.replace(/[?.!]+$/, '').replace(/^(?:please |maate |hey |ok )+/, '');
  if (/^(what(?:'s| is| do i do| should i do)? (?:next|now)|what (?:should|do) i (?:have to )?do (?:now|next)|(?:any|is there) ?(?:thing)? (?:left|pending)(?: today)?|guide me|help me with my day)$/.test(bare))
    return { commands: [{ kind: 'next' }], left: [] };
  if (/^(?:show |tell |list |give )?(?:me )?(?:what are |which are |what |which )?(?:all )?(?:my )?(?:medicines?|medications?|tablets|pills|doses)(?: do i (?:take|have)| am i (?:on|taking))?(?: list)?(?: today| now)?$/.test(bare) && /\b(what|which|my|show|list|tell)\b/.test(bare))
    return { commands: [{ kind: 'medicines' }], left: [] };
  if (/^(?:show |tell |what is |what's |give )?(?:me )?my (?:diet|food|meal|care|calorie) (?:plan|chart|target|limit)$/.test(bare))
    return { commands: [{ kind: 'plan' }], left: [] };
  if (/^(?:open |start |use )(?:the )?camera$|^(?:can you )?(?:check|scan|verify)(?: if)? (?:this|my|the)(?: is(?: the)? right)? (?:medicines?|tablets?|pills?|strips?|pack)$|^is this (?:the )?(?:right|correct) (?:medicine|tablet|pill|strip|one)$/.test(bare))
    return { commands: [{ kind: 'camera' }], left: [] };
  const lab = bare.match(/^(?:what is|what's|what was|show(?: me)?|tell me|how much is) (?:my |the )?(?:last |latest |newest )?([a-z0-9][a-z0-9 ()/-]{1,40}?)(?: level| result| value| reading| report)?$/)?.[1];
  // Whether the papers have it is looked up later. If not, it is a question for the assistant.
  if (lab && !/\b(today|so far|left|sugar|water|eaten|drunk)\b/.test(bare)) return { commands: [{ kind: 'lab', name: lab }], left: [] };

  // "please log 2 rotis" is a request, not a question
  const asked = text.match(/^(?:please |can you |could you |maate )*(?:log|add|save|note|record|write)(?: down)?(?: that)? /);
  if (asked) text = text.slice(asked[0].length).replace(/\?$/, '');

  if (!asked && QUESTION.test(text)) {
    const about = /\b(calories?|kcal|eaten|eat|water|sugar|drunk|drank)\b/.test(text);
    const now = /\b(today|so far|left)\b/.test(text);
    const advice = /\b(should|can i|could i|why|recommend)\b/.test(text);
    const how = /^how (am i|is (he|she|it)) (doing|going)( today)?\W*$/.test(text);
    return how || (about && now && !advice) ? { commands: [{ kind: 'today' }], left: [] } : null;
  }
  if (/\b(order|reorder|buy|refill)\b/.test(text) && !/n['’]t\b|\bnot\b/.test(text))
    return { commands: [{ kind: 'order', text }], left: [] };
  if (NOT_DONE.test(text)) return null;

  const commands: Command[] = [];
  /** Cut a piece out, so the same words are not read twice */
  const take = (re: RegExp, use: (m: RegExpMatchArray) => Command | null) => {
    const m = text.match(re);
    const command = m && use(m);
    if (!command) return;
    commands.push(command);
    text = text.slice(0, m.index) + ' , ' + text.slice(m.index! + m[0].length);
  };

  const when: SugarWhen | undefined =
    /\bfasting\b|\b(before|without) (food|meals?|eating|breakfast|lunch|dinner)\b|khali pet/.test(text)
      ? 'BEFORE_FOOD'
      : /\b(after (food|meals?|eating|breakfast|lunch|dinner)|post.?(meal|prandial|lunch|dinner)|pp)\b/.test(text)
        ? 'AFTER_FOOD'
        : undefined;
  const between =
    '(?:\\s+(?:level|levels|reading|is|was|came|at|of|today|now|this morning|fasting|pp|(?:before|after) (?:food|meals?|eating|breakfast|lunch|dinner)))*\\s*[:=]?\\s*';
  take(new RegExp(`\\b(?:sugar|glucose)${between}(\\d{1,2}(?:\\.\\d+)?)\\s*mmol(?:\\/l)?`), (m) => ({
    kind: 'sugar', value: Math.round(Number(m[1]) * 18), when,
  }));
  take(new RegExp(`\\b(?:sugar|glucose|fbs|rbs|ppbs)${between}(\\d{2,3})\\b(?!\\s*(?:g|gm|grams?|%|\\.|spoons?|k?cal))(?:\\s*mg\\/?dl)?`), (m) => ({
    kind: 'sugar', value: Number(m[1]), when,
  }));
  take(/\b(?:bp|blood pressure|pressure)(?: (?:is|was|reading|today|now|came|of|at))* *[:=]? *(\d{2,3}) *(?:\/|over|by) *(\d{2,3})\b/, (m) => ({
    kind: 'pressure', high: Number(m[1]), low: Number(m[2]),
  }));
  take(/\b(?:my )?weigh(?:t|s|ed)?(?: (?:is|was|today|now|in at|of))* *[:=]? *(\d{2,3}(?:\.\d+)?)\b(?: *kgs?)?/, (m) => ({
    kind: 'weight', kg: Number(m[1]),
  }));

  const count = (word: string) => quantityOf(word.replace(/ a$/, '')) ?? 1;
  take(new RegExp(`\\b(\\d{2,4}) ?ml (?:of )?${WATER}\\b`), (m) => ({ kind: 'water', ml: Number(m[1]) }));
  take(new RegExp(`\\b${NUM} ?(?:litres?|liters?|l) (?:of )?${WATER}\\b`), (m) => ({ kind: 'water', ml: Math.round(count(m[1]!) * 1000) }));
  take(new RegExp(`\\b${NUM} (?:glass(?:es)?|cups?) (?:of )?${WATER}\\b`), (m) => ({ kind: 'water', ml: Math.round(count(m[1]!) * glassMl) }));
  if (!/\bcoconut\b/.test(text) && /\b(drank|drunk|had|piya|pi liya)\b/.test(text))
    take(new RegExp(`(?:^|\\b(?:drank|drunk|had|some)) ?(?:some )?${WATER}\\b(?! ?melon)`), () => ({ kind: 'water', ml: glassMl }));

  const tookSomething = /\b(took|taken|kha li|le li|li hai)\b/.test(text);
  if (tookSomething) {
    commands.push({ kind: 'took', text });
    // A medicine name is matched against the person's own list later on
    return finish(commands, [], message);
  }

  const left: string[] = [];
  const rest = text.replace(FILLER, ' ').replace(/\s+/g, ' ').replace(/^[\s,.]+|[\s,.]+$/g, '');
  if (rest) {
    const { items, unknown } = readMeal(rest);
    if (items.length && (asked || ATE.test(text) || ATE.test(message.toLowerCase()) || !unknown.length)) {
      commands.push({ kind: 'food', items });
      left.push(...unknown);
    } else if (commands.length) left.push(rest);
    else if (/\b(ate|eaten|for (breakfast|lunch|dinner))\b/.test(text)) left.push(...unknown);
  }
  return finish(commands, left, message);
}

function finish(commands: Command[], left: string[], message: string): Read | null {
  if (!commands.length && !left.length) return null;
  if (EARLIER.test(message.toLowerCase())) return commands.length ? { commands: [{ kind: 'not_today' }], left: [] } : null;
  return { commands, left: left.map((l) => l.replace(/^[\s,.]+|[\s,.]+$/g, '')).filter((l) => /[a-z]/.test(l)) };
}
