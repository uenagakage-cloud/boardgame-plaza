// 麻雀（リーチ麻雀・4人。サーバーとブラウザで共通）
// 136枚（赤ドラなし）。東風戦か半荘戦。持ち点25000点。人が足りない席は CPU（部屋で「CPU を入れる」）。
// 流れ: 配牌13枚 → 親から順に、ツモって1枚捨てる。捨て牌はロン・ポン・カン（大明槓）・チー（次の人だけ）できる。
//   あがるには役が1つ以上いる。リーチ（門前・テンパイ・1000点以上・山が4枚以上）・ドラ（カンドラ・リーチなら裏ドラ）あり。
//   ふりテン（自分の捨て牌の待ち・見逃したあと次に捨てるまで・リーチ後の見逃し）ではロンできない。
//   山がなくなったら流局（ノーテン罰符3000点）。親があがるかテンパイなら連荘。誰かが0点未満になるか、最後の局が終わったら終了。
// 3人麻雀（sanma.js から使う）: 萬子の2〜8を抜いた108枚・持ち点35000点・チーなし・北抜き（抜くとドラ1つ、代わりにリンシャン牌をツモる）・
//   ツモはツモ損（2人からだけもらう）・ノーテン罰符は合計2000点・東風戦は東3局まで。
// 入っていないもの: 赤ドラ・途中流局（九種九牌など）・ダブルリーチ・天和/地和・搶槓・喰い替えの禁止・包。
// 牌: 0〜135 の番号。種類は番号÷4（0〜8 萬子、9〜17 筒子、18〜26 索子、27〜30 東南西北、31 白 32 發 33 中）。
// 手: 自分の番 { discard: 牌, riichi?: true } / { tsumo: true } / { kan: 種類 }（暗槓・加槓）
//     { kita: true } 北抜き（3人麻雀）
//     鳴き待ち { ron: true } / { pon: true } / { kan: true }（大明槓）/ { chi: [牌, 牌] } / { pass: true }
//     { next: true } 結果を見たあと次の局へ（ホスト）/ { resign: true }
import { shuffle, pickOptions, optionText } from './util.js';

export const id = 'mahjong';
export const title = '麻雀';
export const sideNames = ['プレイヤー1', 'プレイヤー2', 'プレイヤー3', 'プレイヤー4'];
export const minPlayers = 4;
export const maxPlayers = 4;
export const lobbyReturn = true;
export const logTitle = 'ログ';
export const OPTIONS = [{ key: 'length', label: '長さ', values: ['east', 'south'], names: ['東風戦', '半荘戦'] }];
export const normalizeOptions = (o) => pickOptions(o, OPTIONS);
export const variantName = (o) => optionText(OPTIONS, normalizeOptions(o)).join('');
export const START_POINTS = 25000;
export const SANMA_POINTS = 35000;
export const KITA = 30; // 北
export const CLAIM_MS = 12000;  // 鳴き・ロンを選ぶ時間（すぎたらパス）
export const RESULT_MS = 25000; // 局の結果を見せる時間
export const WINDS = ['東', '南', '西', '北'];
export const botDelay = (s) => (s.phase === 'claim' ? 500 : 900);

// ---------- 牌 ----------
export const kindOf = (t) => t >> 2;
const isHonor = (k) => k >= 27;
const numOf = (k) => (k % 9) + 1;
const isTerminal = (k) => k < 27 && (k % 9 === 0 || k % 9 === 8);
const isYaochu = (k) => isHonor(k) || isTerminal(k);
const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
const SUIT_NAME = ['萬', '筒', '索'];
const HONOR_NAME = ['東', '南', '西', '北', '白', '發', '中'];
export const kindName = (k) => (k < 27 ? `${numOf(k)}${SUIT_NAME[Math.floor(k / 9)]}` : HONOR_NAME[k - 27]);
export const tileName = (t) => kindName(kindOf(t));
// ドラ表示牌の次の牌
export function doraOf(k, sanma = false) {
  if (sanma && k === 0) return 8;
  if (sanma && k === 8) return 0;
  if (k < 27) return Math.floor(k / 9) * 9 + ((k % 9) + 1) % 9;
  if (k < 31) return 27 + ((k - 27 + 1) % 4);
  return 31 + ((k - 31 + 1) % 3);
}
export function counts(tiles) {
  const c = Array(34).fill(0);
  for (const t of tiles) c[kindOf(t)]++;
  return c;
}

// ---------- シャンテン数 ----------
// 1つの色（9種類）で作れる（面子, 搭子）の組をすべて求める（メモつき）
const suitMemo = new Map();
function suitOptions(arr) {
  const key = arr.join('');
  if (suitMemo.has(key)) return suitMemo.get(key);
  const out = new Set();
  const a = arr.slice();
  const rec = (i, m, t) => {
    while (i < 9 && !a[i]) i++;
    if (i >= 9) { out.add(m * 10 + t); return; }
    // この牌を使わない
    a[i]--; rec(i, m, t); a[i]++;
    if (a[i] >= 3) { a[i] -= 3; rec(i, m + 1, t); a[i] += 3; }
    if (i <= 6 && a[i + 1] && a[i + 2]) { a[i]--; a[i + 1]--; a[i + 2]--; rec(i, m + 1, t); a[i]++; a[i + 1]++; a[i + 2]++; }
    if (a[i] >= 2) { a[i] -= 2; rec(i, m, t + 1); a[i] += 2; }
    if (i <= 7 && a[i + 1]) { a[i]--; a[i + 1]--; rec(i, m, t + 1); a[i]++; a[i + 1]++; }
    if (i <= 6 && a[i + 2]) { a[i]--; a[i + 2]--; rec(i, m, t + 1); a[i]++; a[i + 2]++; }
  };
  rec(0, 0, 0);
  // 同じ面子数なら搭子が多いものだけ残す
  const best = new Map();
  for (const v of out) { const m = Math.floor(v / 10), t = v % 10; if (!best.has(m) || best.get(m) < t) best.set(m, t); }
  const list = [...best].map(([m, t]) => [m, t]);
  suitMemo.set(key, list);
  return list;
}
function normalShanten(c, melds) {
  const limit = 4 - melds;
  let best = 8;
  const calc = (cc, pair) => {
    const lists = [0, 1, 2].map((s) => suitOptions(cc.slice(s * 9, s * 9 + 9)));
    let hm = 0, ht = 0;
    for (let k = 27; k < 34; k++) { if (cc[k] >= 3) hm++; else if (cc[k] === 2) ht++; }
    for (const [m0, t0] of lists[0]) for (const [m1, t1] of lists[1]) for (const [m2, t2] of lists[2]) {
      const m = Math.min(limit, m0 + m1 + m2 + hm);
      const t = Math.min(limit - m, t0 + t1 + t2 + ht);
      const sh = 8 - 2 * melds - 2 * m - t - pair;
      if (sh < best) best = sh;
    }
  };
  calc(c, 0);
  for (let k = 0; k < 34; k++) if (c[k] >= 2) { c[k] -= 2; calc(c, 1); c[k] += 2; }
  return best;
}
export function shanten(c, melds = 0) {
  let best = normalShanten(c.slice(), melds);
  if (melds === 0) {
    const kinds = c.filter((n) => n > 0).length, pairs = c.filter((n) => n >= 2).length;
    best = Math.min(best, 6 - pairs + Math.max(0, 7 - kinds));
    const yk = YAOCHU.filter((k) => c[k] > 0).length;
    best = Math.min(best, 13 - yk - (YAOCHU.some((k) => c[k] >= 2) ? 1 : 0));
  }
  return best;
}

// ---------- あがりの形 ----------
// 雀頭＋面子に分ける方法をすべて返す（{ pair, sets: [{ t: 's'|'k', k }] }）
function decompose(c) {
  const out = [];
  const a = c.slice();
  const sets = [];
  const rec = (i) => {
    while (i < 34 && !a[i]) i++;
    if (i >= 34) { out.push(sets.slice()); return; }
    if (a[i] >= 3) { a[i] -= 3; sets.push({ t: 'k', k: i }); rec(i); sets.pop(); a[i] += 3; }
    if (i < 27 && i % 9 <= 6 && a[i + 1] && a[i + 2]) {
      a[i]--; a[i + 1]--; a[i + 2]--; sets.push({ t: 's', k: i }); rec(i); sets.pop(); a[i]++; a[i + 1]++; a[i + 2]++;
    }
  };
  const res = [];
  for (let k = 0; k < 34; k++) {
    if (a[k] < 2) continue;
    a[k] -= 2;
    out.length = 0;
    rec(0);
    for (const s of out) res.push({ pair: k, sets: s });
    a[k] += 2;
  }
  return res;
}
const isChiitoi = (c) => c.filter((n) => n === 2).length === 7;
const isKokushi = (c) => YAOCHU.every((k) => c[k] >= 1) && YAOCHU.some((k) => c[k] === 2) && c.reduce((a, b) => a + b, 0) === 14;
export function isAgariShape(c, melds) {
  if (melds === 0 && (isChiitoi(c) || isKokushi(c))) return true;
  return decompose(c).length > 0;
}
// 待ち（13枚などの手で、来たらあがりの形になる種類）
export function waits(c, melds) {
  const out = [];
  for (let k = 0; k < 34; k++) {
    if (c[k] >= 4) continue;
    c[k]++;
    if (isAgariShape(c, melds)) out.push(k);
    c[k]--;
  }
  return out;
}

// ---------- 役と点数 ----------
function basePoints(han, fu, yakuman) {
  if (yakuman) return 8000 * yakuman;
  if (han >= 13) return 8000;
  if (han >= 11) return 6000;
  if (han >= 8) return 4000;
  if (han >= 6) return 3000;
  const b = fu * 2 ** (han + 2);
  return han >= 5 || b >= 2000 ? 2000 : b;
}
export const LIMIT_NAMES = { 2000: '満貫', 3000: '跳満', 4000: '倍満', 6000: '三倍満', 8000: '役満' };
const up100 = (n) => Math.ceil(n / 100) * 100;

// あがりの点数（役なしなら null）。win: { seat, tile, tsumo, rinshan }
export function evaluate(s, seat, tile, tsumo, rinshan = false) {
  const hand = tsumo ? s.hands[seat].slice() : [...s.hands[seat], tile];
  const melds = s.melds[seat];
  const c = counts(hand);
  const w = kindOf(tile);
  const menzen = melds.every((m) => m.type === 'ankan');
  const seatW = 27 + seatWind(s, seat), roundW = 27 + s.wind;
  const dragonOrWind = (k) => k >= 31 || k === seatW || k === roundW;
  const allKinds = [...hand.map(kindOf), ...melds.flatMap((m) => m.tiles.map(kindOf))];
  const empty = s.wall.length === 0;
  // どの形でも同じ役
  const common = [];
  if (s.riichi[seat]) common.push(['リーチ', 1]);
  if (s.riichi[seat] && s.ippatsu[seat]) common.push(['一発', 1]);
  if (menzen && tsumo) common.push(['門前清自摸和', 1]);
  if (tsumo && rinshan) common.push(['嶺上開花', 1]);
  else if (tsumo && empty) common.push(['海底摸月', 1]);
  if (!tsumo && empty) common.push(['河底撈魚', 1]);
  if (allKinds.every((k) => !isYaochu(k))) common.push(['断么九', 1]);
  const suits = new Set(allKinds.filter((k) => k < 27).map((k) => Math.floor(k / 9)));
  const honors = allKinds.some(isHonor);
  if (suits.size === 1 && !honors) common.push(['清一色', menzen ? 6 : 5]);
  else if (suits.size === 1 && honors) common.push(['混一色', menzen ? 3 : 2]);
  const commonYakuman = [];
  if (allKinds.every(isHonor)) commonYakuman.push(['字一色', 1]);
  if (allKinds.every((k) => [19, 20, 21, 23, 25, 32].includes(k))) commonYakuman.push(['緑一色', 1]);
  if (allKinds.every(isTerminal)) commonYakuman.push(['清老頭', 1]);

  const cands = [];
  // 国士無双
  if (melds.length === 0 && isKokushi(c)) cands.push({ yaku: [], yakuman: [['国士無双', 1]], fu: 0 });
  // 七対子
  if (melds.length === 0 && isChiitoi(c)) {
    const yaku = [...common, ['七対子', 2]];
    if (allKinds.every(isYaochu)) yaku.push(['混老頭', 2]);
    cands.push({ yaku, yakuman: commonYakuman.slice(), fu: 25 });
  }
  // ふつうの形（4面子1雀頭）
  const meldSets = melds.map((m) => {
    const ks = m.tiles.map(kindOf);
    const k = Math.min(...ks);
    if (m.type === 'chi') return { type: 'shuntsu', k, open: true, concealed: false };
    if (m.type === 'pon') return { type: 'koutsu', k, open: true, concealed: false };
    return { type: 'kantsu', k, open: m.type !== 'ankan', concealed: m.type === 'ankan' };
  });
  for (const d of decompose(c)) {
    const groups = [{ g: 'pair', k: d.pair }, ...d.sets.map((x) => ({ g: x.t === 's' ? 'shuntsu' : 'koutsu', k: x.k }))];
    groups.forEach((grp, gi) => {
      const has = grp.g === 'shuntsu' ? w >= grp.k && w <= grp.k + 2 : grp.k === w;
      if (!has) return;
      const wait = grp.g === 'pair' ? 'tanki' : grp.g === 'koutsu' ? 'shanpon'
        : w === grp.k + 1 ? 'kanchan' : (w === grp.k && grp.k % 9 === 6) || (w === grp.k + 2 && grp.k % 9 === 0) ? 'penchan' : 'ryanmen';
      const closedSets = d.sets.map((x, i) => ({
        type: x.t === 's' ? 'shuntsu' : 'koutsu', k: x.k, open: false,
        // ロンで完成した刻子は明刻あつかい
        concealed: !(x.t === 'k' && !tsumo && i === gi - 1),
      }));
      cands.push(scoreNormal({ sets: [...closedSets, ...meldSets], pair: d.pair, wait, menzen, tsumo, seatW, roundW, dragonOrWind, common, commonYakuman, c, melds }));
    });
  }
  // 一番高いもの
  let best = null;
  for (const cand of cands) {
    const yakumanN = cand.yakuman.reduce((a, [, n]) => a + n, 0);
    if (!yakumanN && !cand.yaku.length) continue; // 役なし
    let han = cand.yaku.reduce((a, [, n]) => a + n, 0);
    const dora = [];
    if (!yakumanN) {
      const doraKinds = s.doraInd.slice(0, s.doraCount).map((t) => doraOf(kindOf(t), s.sanma));
      const n = allKinds.filter((k) => doraKinds.includes(k)).length;
      if (n) dora.push(['ドラ', n]);
      if (s.kita && s.kita[seat].length) dora.push(['抜きドラ（北）', s.kita[seat].length]);
      if (s.riichi[seat]) {
        const ura = s.uraInd.slice(0, s.doraCount).map((t) => doraOf(kindOf(t), s.sanma));
        const u = allKinds.filter((k) => ura.includes(k)).length;
        if (u) dora.push(['裏ドラ', u]);
      }
      han += dora.reduce((a, [, n2]) => a + n2, 0);
    }
    const base = basePoints(han, cand.fu, yakumanN);
    const r = { yaku: yakumanN ? cand.yakuman : [...cand.yaku, ...dora], han, fu: cand.fu, yakuman: yakumanN, base };
    if (!best || r.base > best.base || (r.base === best.base && r.han > best.han)) best = r;
  }
  return best;
}

function scoreNormal({ sets, pair, wait, menzen, tsumo, seatW, roundW, dragonOrWind, common, commonYakuman, c, melds }) {
  const yaku = common.slice();
  const yakuman = commonYakuman.slice();
  const shuntsu = sets.filter((x) => x.type === 'shuntsu');
  const triplets = sets.filter((x) => x.type !== 'shuntsu');
  const pinfu = menzen && shuntsu.length === 4 && !dragonOrWind(pair) && wait === 'ryanmen';
  if (pinfu) yaku.push(['平和', 1]);
  // 一盃口・二盃口
  if (menzen) {
    const ks = shuntsu.map((x) => x.k).sort((a, b) => a - b);
    let dup = 0;
    for (let i = 0; i + 1 < ks.length; i++) if (ks[i] === ks[i + 1]) { dup++; i++; }
    if (dup === 2) yaku.push(['二盃口', 3]);
    else if (dup === 1) yaku.push(['一盃口', 1]);
  }
  // 役牌
  for (const x of triplets) {
    if (x.k === 31) yaku.push(['役牌 白', 1]);
    if (x.k === 32) yaku.push(['役牌 發', 1]);
    if (x.k === 33) yaku.push(['役牌 中', 1]);
    if (x.k === seatW) yaku.push([`自風 ${HONOR_NAME[x.k - 27]}`, 1]);
    if (x.k === roundW) yaku.push([`場風 ${HONOR_NAME[x.k - 27]}`, 1]);
  }
  const op = (closedHan) => (menzen ? closedHan : closedHan - 1);
  // 三色同順・一気通貫
  for (let n = 0; n < 7; n++) if ([0, 1, 2].every((s) => shuntsu.some((x) => x.k === s * 9 + n))) { yaku.push(['三色同順', op(2)]); break; }
  for (let s = 0; s < 3; s++) if ([0, 3, 6].every((n) => shuntsu.some((x) => x.k === s * 9 + n))) { yaku.push(['一気通貫', op(2)]); break; }
  // 全帯么九・純全帯么九・混老頭
  const groupYao = (x) => (x.type === 'shuntsu' ? x.k % 9 === 0 || x.k % 9 === 6 : isYaochu(x.k));
  const groupTerm = (x) => (x.type === 'shuntsu' ? x.k % 9 === 0 || x.k % 9 === 6 : isTerminal(x.k));
  if (sets.every(groupYao) && isYaochu(pair)) {
    if (!shuntsu.length) yaku.push(['混老頭', 2]);
    else if (sets.every(groupTerm) && isTerminal(pair)) yaku.push(['純全帯么九', op(3)]);
    else yaku.push(['混全帯么九', op(2)]);
  }
  if (triplets.length === 4) yaku.push(['対々和', 2]);
  const anko = triplets.filter((x) => x.concealed).length;
  if (anko === 3) yaku.push(['三暗刻', 2]);
  for (let n = 0; n < 9; n++) if ([0, 1, 2].every((s) => triplets.some((x) => x.k === s * 9 + n))) { yaku.push(['三色同刻', 2]); break; }
  const kans = sets.filter((x) => x.type === 'kantsu').length;
  if (kans === 3) yaku.push(['三槓子', 2]);
  const dragonsT = triplets.filter((x) => x.k >= 31).length;
  if (dragonsT === 2 && pair >= 31) yaku.push(['小三元', 2]);
  // 役満
  if (dragonsT === 3) yakuman.push(['大三元', 1]);
  if (anko === 4) yakuman.push(['四暗刻', 1]);
  const windsT = triplets.filter((x) => x.k >= 27 && x.k <= 30).length;
  if (windsT === 4) yakuman.push(['大四喜', 2]);
  else if (windsT === 3 && pair >= 27 && pair <= 30) yakuman.push(['小四喜', 1]);
  if (kans === 4) yakuman.push(['四槓子', 1]);
  if (menzen && melds.length === 0) {
    const s0 = [0, 1, 2].find((s) => c.slice(s * 9, s * 9 + 9).reduce((a, b) => a + b, 0) === 14);
    if (s0 != null) {
      const a = c.slice(s0 * 9, s0 * 9 + 9);
      if (a[0] >= 3 && a[8] >= 3 && a.every((n) => n >= 1)) yakuman.push(['九蓮宝燈', 1]);
    }
  }
  // 符
  let fu;
  if (pinfu) fu = tsumo ? 20 : 30;
  else {
    fu = 20;
    if (menzen && !tsumo) fu += 10;
    if (tsumo) fu += 2;
    for (const x of triplets) {
      let f = x.type === 'kantsu' ? 8 : 2;
      if (isYaochu(x.k)) f *= 2;
      if (x.concealed) f *= 2;
      fu += f;
    }
    if (pair >= 31) fu += 2;
    if (pair === seatW) fu += 2;
    if (pair === roundW) fu += 2;
    if (wait === 'tanki' || wait === 'kanchan' || wait === 'penchan') fu += 2;
    if (!menzen && fu === 20) fu = 30;
    fu = Math.ceil(fu / 10) * 10;
  }
  return { yaku, yakuman, fu };
}

// ---------- 局の進行 ----------
export const seatWind = (s, p) => (p - s.dealer + s.players) % s.players;
const seatsOf = (s) => [...Array(s.players).keys()];
const othersOf = (s, seat) => seatsOf(s).filter((p) => p !== seat).map((_, i) => (seat + i + 1) % s.players);
const falses = (s) => Array(s.players).fill(false);
const label = (p) => `P${p + 1}`;

export function init(options, players = 4, rng) {
  const n = players === 3 ? 3 : 4;
  const s = {
    players: n, sanma: n === 3, options: normalizeOptions(options), points: Array(n).fill(n === 3 ? SANMA_POINTS : START_POINTS),
    wind: 0, dealer: 0, honba: 0, sticks: 0, handNo: 0, out: Array(n).fill(false),
    result: null, history: [], tickAt: null,
  };
  startHand(s, rng);
  return s;
}

function startHand(s, rng) {
  // 3人麻雀は萬子の2〜8を使わない
  const wall = shuffle([...Array(136).keys()].filter((t) => !s.sanma || kindOf(t) === 0 || kindOf(t) >= 8), rng);
  s.dead = wall.splice(0, 14); // 王牌
  s.doraInd = s.dead.slice(0, 5);
  s.uraInd = s.dead.slice(5, 10);
  s.rinshan = s.dead.slice(10, 14);
  s.doraCount = 1;
  s.kans = 0;
  s.hands = seatsOf(s).map(() => []);
  for (let i = 0; i < 13; i++) for (let p = 0; p < s.players; p++) s.hands[(s.dealer + p) % s.players].push(wall.pop());
  s.wall = wall;
  s.hands = s.hands.map((h) => h.sort((a, b) => a - b));
  s.melds = seatsOf(s).map(() => []);
  s.rivers = seatsOf(s).map(() => []);
  s.discarded = seatsOf(s).map(() => []); // ふりテン用（鳴かれた牌も含む）
  s.kita = seatsOf(s).map(() => []); // 北抜き（3人麻雀）
  s.riichi = falses(s);
  s.ippatsu = falses(s);
  s.tempFuriten = falses(s);
  s.riichiFuriten = falses(s);
  s.pendingRiichi = -1;
  s.claim = null;
  s.handResult = null;
  s.handNo += 1;
  s.phase = 'play';
  s.tickAt = null;
  s.history = [`${WINDS[s.wind]}${s.dealer + 1}局 ${s.honba}本場${s.sticks ? `（供託${s.sticks}本）` : ''}`];
  drawTile(s, s.dealer);
  if (s.out[s.dealer]) autoDiscard(s, s.dealer, rng);
}

function drawTile(s, seat, rinshan = false) {
  if (rinshan) { s.drawn = s.rinshan.length ? s.rinshan.pop() : null; if (s.drawn == null) s.drawn = s.wall.shift(); else s.wall.shift(); } else s.drawn = s.wall.pop();
  s.afterKan = rinshan;
  s.hands[seat].push(s.drawn);
  s.turn = seat;
  s.phase = 'play';
}

// テンパイのまま捨てられる牌（リーチできるもの）
export function riichiDiscards(s, seat) {
  if (s.riichi[seat] || s.points[seat] < 1000 || s.wall.length < 4 || s.melds[seat].some((m) => m.type !== 'ankan')) return [];
  const hand = s.hands[seat];
  const ids = [];
  const seen = new Set();
  for (const t of hand) {
    const k = kindOf(t);
    if (seen.has(k)) { if (ids.some((x) => kindOf(x) === k)) ids.push(t); continue; }
    seen.add(k);
    const c = counts(hand.filter((x) => x !== t));
    if (shanten(c, s.melds[seat].length) === 0) ids.push(t);
  }
  return ids;
}

export function kanOptions(s, seat) {
  if (s.wall.length === 0 || s.kans >= 4 || s.riichi[seat]) return [];
  const c = counts(s.hands[seat]);
  const out = [];
  for (let k = 0; k < 34; k++) if (c[k] === 4) out.push(k);
  for (const m of s.melds[seat]) if (m.type === 'pon' && c[kindOf(m.tiles[0])]) out.push(kindOf(m.tiles[0]));
  return out;
}

// 北抜き（3人麻雀）: 自分の番に北を持っていれば抜ける（リーチ中はツモった北だけ）
export const canKita = (s, seat) => !!s.sanma && s.phase === 'play' && s.turn === seat && s.drawn != null && s.wall.length > 0
  && (s.riichi[seat] ? kindOf(s.drawn) === KITA : s.hands[seat].some((t) => kindOf(t) === KITA));

export const canTsumo = (s, seat) => s.phase === 'play' && s.turn === seat && s.drawn != null
  && isAgariShape(counts(s.hands[seat]), s.melds[seat].length) && !!evaluate(s, seat, s.drawn, true, s.afterKan);

function isFuriten(s, seat) {
  if (s.tempFuriten[seat] || s.riichiFuriten[seat]) return true;
  const ws = waits(counts(s.hands[seat]), s.melds[seat].length);
  return ws.some((k) => s.discarded[seat].includes(k));
}

// 捨て牌に対して、それぞれの人ができること
function claimChoices(s, from, tile) {
  const k = kindOf(tile);
  const out = {};
  for (const p of othersOf(s, from)) {
    if (s.out[p]) continue;
    const c = counts(s.hands[p]);
    const ch = {};
    c[k]++;
    if (isAgariShape(c, s.melds[p].length) && !isFuriten(s, p) && evaluate(s, p, tile, false)) ch.ron = true;
    c[k]--;
    if (s.wall.length > 0 && !s.riichi[p]) {
      if (c[k] >= 2) ch.pon = true;
      if (c[k] >= 3 && s.kans < 4) ch.kan = true;
      if (!s.sanma && p === (from + 1) % s.players && k < 27) {
        const n = k % 9, base = k - n;
        const chis = [];
        const pick = (kk) => s.hands[p].find((t) => kindOf(t) === kk);
        for (const [a, b] of [[n - 2, n - 1], [n - 1, n + 1], [n + 1, n + 2]]) {
          if (a < 0 || b > 8) continue;
          if (c[base + a] && c[base + b]) chis.push([pick(base + a), pick(base + b)]);
        }
        if (chis.length) ch.chi = chis;
      }
    }
    if (Object.keys(ch).length) out[p] = ch;
  }
  return out;
}

export const canActOutOfTurn = (s) => s.phase === 'claim' || s.phase === 'result';

export function viewFor(s, seat) {
  const open = s.phase === 'result' || !!s.result;
  const v = {
    ...s, wall: null, dead: null, rinshan: null, uraInd: open && s.handResult && s.handResult.ura ? s.uraInd.slice(0, s.doraCount) : null,
    wallCount: s.wall.length,
    doraInd: s.doraInd.slice(0, s.doraCount),
    hands: s.hands.map((h, i) => (i === seat || open && s.handResult && s.handResult.show.includes(i) || seat < 0 && open ? h : null)),
    handCounts: s.hands.map((h) => h.length),
    drawn: seat === s.turn ? s.drawn : null,
    claim: s.claim && { from: s.claim.from, tile: s.claim.tile, deadline: s.claim.deadline, mine: s.claim.choices[seat] || null,
      waiting: Object.keys(s.claim.choices).map(Number).filter((p) => !s.claim.resp[p]), answered: !!s.claim.resp[seat] },
  };
  if (seat >= 0 && s.phase === 'play' && s.turn === seat && !s.result) {
    v.canTsumo = canTsumo(s, seat);
    v.riichiIds = s.drawn != null ? riichiDiscards(s, seat) : [];
    v.kanKinds = s.drawn != null ? kanOptions(s, seat) : [];
    v.canKita = canKita(s, seat);
  }
  return v;
}

export function phaseText(s, you) {
  if (s.result) return null;
  if (s.phase === 'result') return '局の結果です。まもなく次の局へ';
  if (s.phase === 'claim') return s.claim && s.claim.mine && !s.claim.answered ? 'ロン・ポン・チー・カンするか、パスしてください' : null;
  if (you === s.turn) return s.riichi[you] ? 'リーチ中：ツモ切りします（あがれるならツモ）' : '捨てる牌を選んでください';
  return null;
}
export const scoreOf = (s, seat) => `${s.points[seat]}点`;

const clone = (s) => ({
  ...s, points: s.points.slice(), out: s.out.slice(), wall: s.wall.slice(), dead: s.dead.slice(), rinshan: s.rinshan.slice(),
  hands: s.hands.map((h) => h.slice()), melds: s.melds.map((m) => m.map((x) => ({ ...x, tiles: x.tiles.slice() }))),
  rivers: s.rivers.map((r) => r.map((x) => ({ ...x }))), discarded: s.discarded.map((d) => d.slice()), kita: s.kita.map((k) => k.slice()),
  riichi: s.riichi.slice(), ippatsu: s.ippatsu.slice(), tempFuriten: s.tempFuriten.slice(), riichiFuriten: s.riichiFuriten.slice(),
  claim: s.claim && { ...s.claim, choices: { ...s.claim.choices }, resp: { ...s.claim.resp } }, history: s.history.slice(),
});

// 捨て牌のあと、だれも鳴かなければ次の人がツモる
function afterDiscard(ns, rng) {
  if (ns.pendingRiichi >= 0) {
    const p = ns.pendingRiichi;
    ns.points[p] -= 1000;
    ns.sticks += 1;
    ns.pendingRiichi = -1;
  }
  const next = (ns.claim ? ns.claim.from : ns.turn) + 1;
  ns.claim = null;
  ns.tickAt = null;
  if (!ns.wall.length) { drawGame(ns); return; }
  drawTile(ns, next % ns.players);
  if (ns.out[next % ns.players]) autoDiscard(ns, next % ns.players, rng);
}

// 鳴き・ロンの答えがそろったら決める
function resolveClaim(ns, rng) {
  const cl = ns.claim;
  const order = othersOf(ns, cl.from);
  // 見逃し: ロンできたのにしなかった人はふりテン
  for (const p of order) {
    if (cl.choices[p] && cl.choices[p].ron && cl.resp[p] !== 'ron') {
      if (ns.riichi[p]) ns.riichiFuriten[p] = true; else ns.tempFuriten[p] = true;
    }
  }
  const rons = order.filter((p) => cl.resp[p] === 'ron');
  if (rons.length) {
    if (ns.pendingRiichi === cl.from) { ns.riichi[cl.from] = false; ns.ippatsu[cl.from] = false; ns.pendingRiichi = -1; } // ロンされたリーチは不成立
    win(ns, rons, cl.from, cl.tile);
    return;
  }
  const big = order.find((p) => cl.resp[p] === 'pon' || cl.resp[p] === 'kan');
  const chi = order.find((p) => Array.isArray(cl.resp[p]));
  if (big == null && chi == null) { afterDiscard(ns, rng); return; }
  // 鳴いた: 供託を払い、一発は消える
  if (ns.pendingRiichi >= 0) { ns.points[ns.pendingRiichi] -= 1000; ns.sticks += 1; ns.pendingRiichi = -1; }
  ns.ippatsu = falses(ns);
  const k = kindOf(cl.tile);
  const river = ns.rivers[cl.from];
  river[river.length - 1].taken = true;
  ns.claim = null;
  ns.tickAt = null;
  if (big != null) {
    const p = big;
    const isKan = cl.resp[p] === 'kan';
    const mine = ns.hands[p].filter((t) => kindOf(t) === k).slice(0, isKan ? 3 : 2);
    ns.hands[p] = ns.hands[p].filter((t) => !mine.includes(t));
    ns.melds[p].push({ type: isKan ? 'minkan' : 'pon', tiles: [...mine, cl.tile], from: cl.from, called: cl.tile });
    ns.history.push(`${label(p)} ${isKan ? 'カン' : 'ポン'}（${kindName(k)}）`);
    if (isKan) { ns.kans++; ns.doraCount++; drawTile(ns, p, true); return; }
    ns.turn = p; ns.drawn = null; ns.phase = 'play';
    return;
  }
  const p = chi;
  const pair = cl.resp[p];
  ns.hands[p] = ns.hands[p].filter((t) => !pair.includes(t));
  ns.melds[p].push({ type: 'chi', tiles: [...pair, cl.tile].sort((a, b) => a - b), from: cl.from, called: cl.tile });
  ns.history.push(`${label(p)} チー（${[...pair, cl.tile].map(kindOf).sort((a, b) => a - b).map(kindName).join('')}）`);
  ns.turn = p; ns.drawn = null; ns.phase = 'play';
}

function pay(ns, deltas) { deltas.forEach((d, i) => { ns.points[i] += d; }); }

// あがり。from は放銃した人（ツモなら -1）
function win(ns, winners, from, tile) {
  const deltas = Array(ns.players).fill(0);
  const wins = [];
  winners.forEach((p, i) => {
    const tsumo = from < 0;
    const r = evaluate(ns, p, tile, tsumo, tsumo && ns.afterKan);
    const dealer = p === ns.dealer;
    const honba = i === 0 ? ns.honba : 0;
    let total = 0;
    if (tsumo) {
      for (const q of othersOf(ns, p)) {
        const n = (dealer || q === ns.dealer ? up100(r.base * 2) : up100(r.base)) + honba * 100;
        deltas[q] -= n; total += n;
      }
    } else {
      const n = up100(r.base * (dealer ? 6 : 4)) + honba * 300;
      deltas[from] -= n; total += n;
    }
    if (i === 0) { total += ns.sticks * 1000; ns.sticks = 0; }
    deltas[p] += total;
    const limit = r.yakuman ? (r.yakuman > 1 ? `${r.yakuman}倍役満` : '役満') : LIMIT_NAMES[r.base] || '';
    wins.push({ seat: p, from, tile, yaku: r.yaku, han: r.han, fu: r.fu, yakuman: r.yakuman, limit, points: total, hand: ns.hands[p].slice(), melds: ns.melds[p] });
    ns.history.push(`${label(p)} ${tsumo ? 'ツモ' : `ロン（${label(from)} から）`} ${r.yakuman ? limit : `${r.han}翻${r.fu}符${limit ? ` ${limit}` : ''}`} ${total}点`);
  });
  pay(ns, deltas);
  ns.handResult = { type: 'win', wins, deltas, ura: winners.some((p) => ns.riichi[p]), show: winners };
  endHand(ns, winners.includes(ns.dealer), false);
}

// 流局（山がなくなった）
function drawGame(ns) {
  const tenpai = seatsOf(ns).filter((p) => !ns.out[p] && shanten(counts(ns.hands[p]), ns.melds[p].length) === 0);
  const deltas = Array(ns.players).fill(0);
  // ノーテン罰符: 4人は合計3000点、3人は合計2000点
  const total = ns.sanma ? 2000 : 3000;
  if (tenpai.length && tenpai.length < ns.players) {
    const noten = seatsOf(ns).filter((p) => !tenpai.includes(p));
    for (const p of tenpai) deltas[p] += total / tenpai.length;
    for (const p of noten) deltas[p] -= total / noten.length;
  }
  pay(ns, deltas);
  ns.history.push(`流局（テンパイ：${tenpai.length ? tenpai.map(label).join('・') : 'なし'}）`);
  ns.handResult = { type: 'draw', tenpai, deltas, ura: false, show: tenpai };
  endHand(ns, tenpai.includes(ns.dealer), true);
}

function endHand(ns, renchan, drawn) {
  ns.phase = 'result';
  ns.claim = null;
  ns.drawn = null;
  ns.tickAt = Date.now() + RESULT_MS;
  ns.nextHand = { renchan, drawn };
}

function isOver(ns) {
  if (ns.points.some((p) => p < 0)) return true;
  if (ns.nextHand.renchan) return false;
  const lastWind = ns.options.length === 'south' ? 1 : 0;
  return ns.wind === lastWind && ns.dealer === ns.players - 1;
}

function nextHand(ns, rng) {
  if (isOver(ns)) { finish(ns); return; }
  const { renchan, drawn } = ns.nextHand;
  if (renchan) ns.honba += 1;
  else {
    ns.honba = drawn ? ns.honba + 1 : 0;
    ns.dealer = (ns.dealer + 1) % ns.players;
    if (ns.dealer === 0) ns.wind += 1;
  }
  ns.nextHand = null;
  startHand(ns, rng);
}

function finish(ns) {
  ns.phase = 'end';
  ns.tickAt = null;
  const order = seatsOf(ns).sort((a, b) => ns.points[b] - ns.points[a] || a - b);
  ns.ranking = order;
  ns.history.push(`終局：${order.map((p, i) => `${i + 1}位 ${label(p)} ${ns.points[p]}点`).join('　')}`);
  ns.result = { winner: order[0], reason: `${ns.points[order[0]]}点でトップ` };
}

export function tick(s, rng) {
  if (s.result) return { ...s, tickAt: null };
  const ns = clone(s);
  if (s.phase === 'claim') {
    for (const p of Object.keys(ns.claim.choices).map(Number)) if (!ns.claim.resp[p]) ns.claim.resp[p] = 'pass';
    resolveClaim(ns, rng);
    return ns;
  }
  if (s.phase === 'result') { nextHand(ns, rng); return ns; }
  return { ...s, tickAt: null };
}

export function applyMove(s, mv, seat, rng, ctx = {}) {
  if (s.result) throw new Error('ゲームは終了しています');
  mv = mv || {};
  const ns = clone(s);
  if (mv.resign) {
    // 抜けた人の席は、そのまま CPU のように自動で打つことはできないので、ツモ切りだけする
    ns.out[seat] = true;
    ns.history.push(`${label(seat)} が抜けました（以降は自動でツモ切り）`);
    if (ns.phase === 'claim' && ns.claim.choices[seat] && !ns.claim.resp[seat]) { ns.claim.resp[seat] = 'pass'; maybeResolve(ns, rng); }
    else if (ns.phase === 'play' && ns.turn === seat) autoDiscard(ns, seat, rng);
    return ns;
  }
  if (mv.next) {
    if (s.phase !== 'result') return s;
    if (ctx.hostSeat >= 0 && seat !== ctx.hostSeat) throw new Error('次の局へ進めるのはホストだけです');
    nextHand(ns, rng);
    return ns;
  }
  if (s.phase === 'claim') {
    const ch = s.claim.choices[seat];
    if (!ch || s.claim.resp[seat]) throw new Error('今はできません');
    if (mv.pass) ns.claim.resp[seat] = 'pass';
    else if (mv.ron && ch.ron) ns.claim.resp[seat] = 'ron';
    else if (mv.pon && ch.pon) ns.claim.resp[seat] = 'pon';
    else if (mv.kan && ch.kan) ns.claim.resp[seat] = 'kan';
    else if (mv.chi && ch.chi) {
      const pair = ch.chi.find((x) => x.length === 2 && mv.chi.length === 2 && x.every((t, i) => kindOf(t) === kindOf(mv.chi[i])));
      if (!pair) throw new Error('そのチーはできません');
      ns.claim.resp[seat] = pair;
    } else throw new Error('その操作はできません');
    maybeResolve(ns, rng);
    return ns;
  }
  if (s.phase !== 'play') throw new Error('今はできません');
  if (s.turn !== seat) throw new Error('あなたの番ではありません');

  if (mv.tsumo) {
    if (!canTsumo(s, seat)) throw new Error('ツモあがりできません');
    win(ns, [seat], -1, s.drawn);
    return ns;
  }
  if (mv.kita) {
    if (!canKita(s, seat)) throw new Error('今は北を抜けません');
    const t = s.drawn != null && kindOf(s.drawn) === KITA ? s.drawn : ns.hands[seat].find((x) => kindOf(x) === KITA);
    ns.hands[seat] = ns.hands[seat].filter((x) => x !== t);
    ns.kita[seat].push(t);
    ns.history.push(`${label(seat)} 北抜き`);
    ns.drawn = null;
    drawTile(ns, seat, true);
    return ns;
  }
  if (mv.kan != null) {
    const k = Number(mv.kan);
    if (s.drawn == null || !kanOptions(s, seat).includes(k)) throw new Error('そのカンはできません');
    const tiles = ns.hands[seat].filter((t) => kindOf(t) === k);
    if (tiles.length === 4) {
      ns.hands[seat] = ns.hands[seat].filter((t) => kindOf(t) !== k);
      ns.melds[seat].push({ type: 'ankan', tiles, from: -1 });
      ns.history.push(`${label(seat)} 暗槓（${kindName(k)}）`);
    } else {
      const m = ns.melds[seat].find((x) => x.type === 'pon' && kindOf(x.tiles[0]) === k);
      ns.hands[seat] = ns.hands[seat].filter((t) => t !== tiles[0]);
      m.type = 'kakan';
      m.tiles.push(tiles[0]);
      ns.history.push(`${label(seat)} 加槓（${kindName(k)}）`);
    }
    ns.kans++;
    ns.doraCount++;
    ns.ippatsu = falses(ns);
    ns.drawn = null;
    drawTile(ns, seat, true);
    return ns;
  }
  if (mv.discard == null) throw new Error('不明な操作です');
  const t = Number(mv.discard);
  if (!ns.hands[seat].includes(t)) throw new Error('その牌は持っていません');
  if (s.riichi[seat] && t !== s.drawn) throw new Error('リーチ中はツモった牌しか捨てられません');
  if (mv.riichi && !riichiDiscards(s, seat).includes(t)) throw new Error('その牌ではリーチできません');
  discard(ns, seat, t, !!mv.riichi, rng);
  return ns;
}

function discard(ns, seat, t, riichi, rng) {
  ns.hands[seat] = ns.hands[seat].filter((x) => x !== t).sort((a, b) => a - b);
  ns.ippatsu[seat] = false;
  ns.tempFuriten[seat] = false;
  if (riichi) {
    ns.riichi[seat] = true;
    ns.ippatsu[seat] = true;
    ns.pendingRiichi = seat;
  }
  ns.rivers[seat].push({ id: t, riichi, taken: false });
  ns.discarded[seat].push(kindOf(t));
  ns.drawn = null;
  ns.afterKan = false;
  ns.history.push(`${label(seat)} ${riichi ? 'リーチ！ ' : ''}${tileName(t)}`);
  const choices = claimChoices(ns, seat, t);
  // 抜けた人は鳴かない
  for (const p of Object.keys(choices).map(Number)) if (ns.out[p]) delete choices[p];
  if (!Object.keys(choices).length) { ns.turn = seat; afterDiscard(ns, rng); return; }
  ns.phase = 'claim';
  ns.turn = seat;
  ns.claim = { from: seat, tile: t, choices, resp: {}, deadline: Date.now() + CLAIM_MS };
  ns.tickAt = ns.claim.deadline;
}

function maybeResolve(ns, rng) {
  const cl = ns.claim;
  const ps = Object.keys(cl.choices).map(Number);
  // ロンする人がいれば、ほかの答えを待たずに決めてよい（ロンが一番強い）。それ以外は全員そろってから
  if (ps.every((p) => cl.resp[p])) resolveClaim(ns, rng);
}

// 抜けた人の番: ツモ切り
function autoDiscard(ns, seat, rng) {
  const t = ns.drawn != null ? ns.drawn : ns.hands[seat][ns.hands[seat].length - 1];
  discard(ns, seat, t, false, rng);
}

// ---------- おすすめの捨て牌（CPU とアシストで使う） ----------
// 14枚の手牌から1枚捨てたとき、シャンテン数が一番小さく、受け入れ（シャンテン数が進む牌）が一番多くなる牌。
// 同じくらいなら字牌・端の牌から。{ t: 牌, sh: 捨てたあとのシャンテン数, ukeire: 枚数, kinds: 進む牌の種類 }
export function suggestDiscard(hand, meldCount = 0) {
  let best = null;
  const tried = new Set();
  for (const t of hand) {
    const k = kindOf(t);
    if (tried.has(k)) continue;
    tried.add(k);
    const c = counts(hand.filter((x) => x !== t));
    const sh = shanten(c, meldCount);
    let ukeire = 0;
    const kinds = [];
    if (!best || sh <= best.sh) {
      for (let kk = 0; kk < 34; kk++) {
        if (c[kk] >= 4) continue;
        c[kk]++;
        if (shanten(c, meldCount) < sh) { ukeire += 4 - c[kk] + 1; kinds.push(kk); }
        c[kk]--;
      }
    }
    const score = -sh * 1000 + ukeire * 2 + (isHonor(k) ? 3 : isTerminal(k) ? 1 : 0);
    if (!best || score > best.score) best = { t, sh, score, ukeire, kinds };
  }
  return best;
}

// ---------- CPU ----------
// あがれるならあがる。役牌が2枚あれば鳴く。テンパイしたらリーチ。捨てる牌はシャンテン数が一番小さくなるもの（同じなら受け入れの多いもの・字牌や端の牌から）
export function aiMove(s, seat) {
  if (s.result) return null;
  if (s.phase === 'result') return null;
  if (s.phase === 'claim') {
    const ch = s.claim.choices[seat];
    if (!ch || s.claim.resp[seat]) return null;
    if (ch.ron) return { ron: true };
    const k = kindOf(s.claim.tile);
    if (ch.pon && (k >= 31 || k === 27 + seatWind(s, seat) || k === 27 + s.wind)) return { pon: true };
    return { pass: true };
  }
  if (s.phase !== 'play' || s.turn !== seat) return null;
  if (canTsumo(s, seat)) return { tsumo: true };
  if (canKita(s, seat)) return { kita: true };
  if (s.riichi[seat]) return { discard: s.drawn };
  const best = suggestDiscard(s.hands[seat], s.melds[seat].length);
  const riichi = riichiDiscards(s, seat);
  if (best.sh === 0 && riichi.includes(best.t)) return { discard: best.t, riichi: true };
  return { discard: best.t };
}
