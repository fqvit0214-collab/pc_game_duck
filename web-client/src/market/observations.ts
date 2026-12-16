import { products, stands, type Intent, type Product } from '../../../game-server/src/market';

// A trial is always opt-in. A and B are separate offline profiles on the same device.
export const slots = [1, 2, 3, 4, 5];
const candidate = new URLSearchParams(location.search).get('trial') || '';
export const trialCode = /^[1-5][AB]$/.test(candidate) ? candidate : '';
const prefix = 'duckTown.shopStudy.v1.';
const session = crypto.randomUUID?.() ?? String(Date.now()) + Math.random();
const day = 86_400_000;
const key = (code: string) => prefix + code;
let running = false;
let seenShop = '';
let genericShelf = false;
export function browseCatalog() { genericShelf = true; }

type EventKind = 'start' | 'enter' | 'leave' | 'view' | 'sample' | 'tryOn' | 'tryPlace'
  | 'buy' | 'use' | 'wear' | 'remove' | 'place' | 'move' | 'store' | 'on' | 'off' | 'read'
  | 'album' | 'fail' | 'wallet' | 'dinner' | 'picnic' | 'guide' | 'cancel' | 'finish';
export interface Entry {
  time: number;
  session: string;
  kind: EventKind;
  shop?: string;
  item?: string;
  detail?: string;
  coins?: number;
  before?: number;
}
export type Decision = '' | '独立完成' | '求助后完成' | '未完成';
export interface Observation {
  a: Decision;
  b: Decision;
  stuck: string;
  why: string;
}
export const emptyObservation = (): Observation => ({ a: '', b: '', stuck: '', why: '' });

export function entries(code: string): Entry[] {
  const value = JSON.parse(localStorage.getItem(key(code)) || '[]');
  if (!Array.isArray(value)) throw Error('试玩记录损坏');
  return value;
}
export function notes(n: number): Observation {
  return JSON.parse(localStorage.getItem(key('notes.' + n)) || 'null') || emptyObservation();
}
export function writeNotes(n: number, note: Observation) {
  localStorage.setItem(key('notes.' + n), JSON.stringify(note));
}
function add(kind: EventKind, data: Omit<Entry, 'time' | 'session' | 'kind'> = {}) {
  if (!trialCode || !running) return;
  try {
    const history = entries(trialCode);
    history.push({ time: Date.now(), session, kind, ...data });
    localStorage.setItem(key(trialCode), JSON.stringify(history));
  } catch {
    running = false;
    window.dispatchEvent(new Event('duck-town:trial-full'));
  }
}
export function startVisit(coins: number) {
  if (!trialCode || running) return;
  running = true;
  add('start', { coins });
  window.addEventListener('pagehide', () => visit(''), { once: true });
}
export function visit(shop: string) {
  if (!trialCode || !running) return;
  // Opening the whole directory shows the bakery by default. Only a deliberate
  // shop selection or product interaction should count as a return there.
  if (genericShelf) { genericShelf = false; return; }
  if (seenShop === shop) return;
  if (seenShop) add('leave', { shop: seenShop });
  seenShop = shop;
  if (shop) add('enter', { shop });
}
export function recordSample(kind: 'view' | 'sample' | 'tryOn' | 'tryPlace' | 'read' | 'album' | 'cancel', item: Product, detail?: string) {
  add(kind, { shop: item.stand, item: item.id, detail });
}
export function recordWallet(before: number, coins: number) {
  if (before !== coins) add('wallet', { before, coins });
}
export function recordGuide() { add('guide'); }
export function recordOrder(op: Intent, before: number, coins: number, moved: boolean, error?: string) {
  const item = products.get(op.item);
  if (!trialCode || !item) return;
  const data = { item: item.id, shop: item.stand, before, coins };
  if (error) { add('fail', { ...data, detail: op.type + ' ' + error }); return; }
  switch (op.type) {
    case 'buy':
      add('buy', data);
      if (item.kind === 'photo') add('album', data);
      break;
    case 'wear': add(op.on ? 'wear' : 'remove', data); break;
    case 'power': add(op.on ? 'on' : 'off', data); break;
    case 'place': add(moved ? 'move' : 'place', data); break;
    case 'page': add('read', { ...data, detail: String(op.page + 1) }); break;
    case 'use': add('use', { ...data, detail: op.target }); break;
    case 'store': add('store', data); break;
  }
}

export function finishAction(action: { item: Product; target: string; scene: string; lamp?: string; atCounter?: boolean }, hat?: string) {
  if (!trialCode) return;
  const { item, target, scene, lamp, atCounter } = action;
  const data = { item: item.id, shop: item.stand, detail: [target, scene, lamp, hat].join('/') };
  add('finish', data);
  if (!['bread_hot', 'honey_bread'].includes(item.id) || target !== 'duck') return;
  if (scene === 'home' && lamp) add('dinner', data);
  if (scene === 'town' && hat && atCounter) add('picnic', data);
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
const used = new Set<EventKind>(['use', 'wear', 'place', 'read', 'album']);
export function measure(history: Entry[], now = Date.now()) {
  const firstIndex = history.findIndex(e => e.kind === 'buy');
  if (firstIndex < 0) return null;
  const first = history[firstIndex];
  const deadline = first.time + 7 * day;
  const windowEvents = history.slice(firstIndex + 1).filter(e => e.time >= first.time && e.time <= Math.min(deadline, now));
  const sameDayUse = windowEvents.some(e => e.item === first.item && used.has(e.kind) && sameDay(first.time, e.time));
  let left = false;
  let returned = false;
  let income = 0;
  let coins = first.coins!;
  const activeDays = new Set<string>([new Date(first.time).toDateString()]);
  for (const e of windowEvents) {
    if (e.kind === 'leave' && e.shop === first.shop) left = true;
    // A fresh launch also ends a previous visit interrupted by an unexpected close.
    if (e.kind === 'start' && e.session !== first.session) left = true;
    if (left && e.kind === 'enter' && e.session !== first.session && e.shop === first.shop) returned = true;
    if (e.kind === 'wallet') income += Math.max(0, e.coins! - e.before!);
    if (e.coins !== undefined) coins = e.coins;
    if (e.kind !== 'leave') activeDays.add(new Date(e.time).toDateString());
  }
  const daily = income / activeDays.size;
  const full = now >= deadline;
  return {
    first: first.time, shop: stands.find(s => s[0] === first.shop)?.[1] ?? first.shop,
    item: first.item, used: sameDayUse ? '是' : sameDay(first.time, now) ? '待观察' : '否',
    returned: full ? returned ? '是' : '否' : '待观察', deadline,
    initial: first.before!, balance: full ? coins : null, net: full ? coins - first.before! : null,
    income, days: activeDays.size, group: !full ? '' : daily < 12 ? '低于 12' : daily < 40 ? '12 至不足 40' : '40 及以上'
  };
}
function seconds(history: Entry[], goal: 'dinner' | 'picnic') {
  const start = history.find(e => e.kind === 'start');
  const end = history.find(e => e.kind === goal && e.session === start?.session);
  return start && end ? Math.max(1, Math.ceil((end.time - start.time) / 1000)) : null;
}
export function report(n: number, now = Date.now()) {
  const a = entries(n + 'A');
  const b = entries(n + 'B');
  const host = notes(n);
  const dinner = seconds(a, 'dinner');
  const picnic = seconds(b, 'picnic');
  const complete = !!host.a && (host.a === '未完成' || dinner !== null);
  return { n, a, b, host, dinner, picnic, complete, passed: complete && host.a === '独立完成' && dinner !== null && dinner <= 180, week: measure(a, now) };
}
export function launch(code: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('trial', code);
  else url.searchParams.delete('trial');
  location.replace(url.href);
}
