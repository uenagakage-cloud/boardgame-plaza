// アソビ大全から入れたゲームのテスト
import assert from 'node:assert/strict';
import * as morris from '../public/games/morris.js';
import * as hex from '../public/games/hex.js';
import * as checkers from '../public/games/checkers.js';
import * as domino from '../public/games/domino.js';
import * as ccheckers from '../public/games/ccheckers.js';
import * as ludo from '../public/games/ludo.js';
import * as sevens from '../public/games/sevens.js';
import * as speed from '../public/games/speed.js';
import * as memory from '../public/games/memory.js';
import * as blackjack from '../public/games/blackjack.js';
import * as lastcard from '../public/games/lastcard.js';
import * as pigtail from '../public/games/pigtail.js';
import * as yacht from '../public/games/yacht.js';
import * as koikoi from '../public/games/koikoi.js';
import * as tanks from '../public/games/tanks.js';
import * as hbball from '../public/games/hbball.js';
import * as chinchiro from '../public/games/chinchiro.js';
import * as roulette from '../public/games/roulette.js';
import * as eshiritori from '../public/games/eshiritori.js';
import * as edengon from '../public/games/edengon.js';
import * as babanuki from '../public/games/babanuki.js';
import * as jijinuki from '../public/games/jijinuki.js';
import * as oldmaid from '../public/games/oldmaid.js';
import * as cave from '../public/games/cave.js';
import * as mj from '../public/games/mahjong.js';
import * as sanma from '../public/games/sanma.js';

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };

// 決まった乱数（毎回同じ結果になる）
function seeded(seed) {
  let a = seed >>> 0;
  return (k = 6) => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return 1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * k);
  };
}
// 時計をあやつる（tickAt を使うゲーム）
let clock = 1_000_000;
Date.now = () => clock;

// 全員 CPU で最後まで遊ぶ。終わった状態を返す
function playOut(mod, players, options = {}, seed = 1, maxSteps = 20000) {
  const rng = seeded(seed);
  const ctx = { hostSeat: 0, online: Array(players).fill(true), bots: Array(players).fill(true) };
  let s = mod.init(options, players, rng, ctx);
  for (let step = 0; step < maxSteps; step++) {
    if (s.result) return s;
    let moved = false;
    const seats = [s.turn, ...[...Array(players).keys()].filter((p) => p !== s.turn)];
    if (mod.aiMove) {
      for (const p of seats) {
        if (s.turn !== p && !mod.canActOutOfTurn?.(s)) continue;
        const mv = mod.aiMove(s, p, rng);
        if (!mv) continue;
        s = mod.applyMove(s, mv, p, rng, ctx);
        moved = true;
        break;
      }
    }
    if (moved) continue;
    if (s.tickAt || s.tickAfter) {
      clock = s.tickAt ? Math.max(clock, s.tickAt) : clock + s.tickAfter;
      s = mod.tick(s, rng, ctx);
      continue;
    }
    throw new Error(`${mod.id}: だれも動けない（${JSON.stringify({ phase: s.phase, turn: s.turn })}）`);
  }
  throw new Error(`${mod.id}: ${maxSteps}手で終わらなかった`);
}

const allCpu = [
  [morris, 2], [hex, 2], [checkers, 2], [domino, 2], [domino, 4], [ccheckers, 2], [ccheckers, 3], [ccheckers, 6],
  [ludo, 2], [ludo, 4], [sevens, 3], [sevens, 6], [speed, 2], [memory, 1], [memory, 3], [blackjack, 1], [blackjack, 4],
  [lastcard, 3], [pigtail, 4], [yacht, 1], [yacht, 3], [koikoi, 2], [tanks, 2], [tanks, 4], [hbball, 1], [hbball, 3], [chinchiro, 2], [chinchiro, 5], [roulette, 1], [roulette, 4], [babanuki, 2], [babanuki, 4], [babanuki, 6], [jijinuki, 3], [jijinuki, 5],
];
for (const [mod, players] of allCpu) {
  test(`${mod.id}: ${players}人の CPU 対戦が最後まで進む`, () => {
    for (const seed of [1, 2, 3]) {
      const s = playOut(mod, players, {}, seed, mod.id === 'tanks' ? 60000 : mod.id === 'ccheckers' ? 40000 : 20000);
      assert.ok(s.result, '結果がある');
      assert.ok(s.result.winner == null || (s.result.winner >= 0 && s.result.winner < players));
    }
  });
}

test('morris: ミルを作ると相手のコマを取る・ミルの中のコマは取れない', () => {
  let s = morris.init({});
  const mv = (m, p) => { s = morris.applyMove(s, m, p); };
  mv({ place: 0 }, 0); mv({ place: 9 }, 1); mv({ place: 1 }, 0); mv({ place: 21 }, 1);
  // 黒がミルの手前（9・21）。白が 2 に置くとミル
  mv({ place: 2 }, 0);
  assert.equal(s.removing, true);
  assert.equal(s.turn, 0);
  mv({ remove: 9 }, 0);
  assert.equal(s.board[9], null);
  assert.equal(s.turn, 1);
  // 黒が 3 4 5 でミル → 白のミル（0,1,2）の中しかなければ取れる
  assert.deepEqual(morris.removable({ ...s, turn: 1 }, 1).sort((a, b) => a - b), [0, 1, 2]);
});

test('hex: 上下（赤）・左右（青）がつながると勝ち', () => {
  let s = hex.init({ size: 7 });
  for (let r = 0; r < 7; r++) {
    s = hex.applyMove(s, { to: [r, 0] }, 0);
    if (s.result) break;
    s = hex.applyMove(s, { to: [r, 3] }, 1);
  }
  assert.equal(s.result.winner, 0);
  assert.equal(s.winPath.length, 7);
});

test('checkers: 取れるときは必ず取る・続けて跳ぶ・奥でキング', () => {
  const s = checkers.init({});
  const b = Array.from({ length: 8 }, () => Array(8).fill(null));
  b[5][2] = { o: 0, k: false };
  b[4][3] = { o: 1, k: false };
  b[2][3] = { o: 1, k: false };
  b[7][0] = { o: 0, k: false };
  const t = { ...s, board: b };
  const moves = checkers.legalMoves(t);
  assert.deepEqual(moves, [[[5, 2], [3, 4], [1, 2]]], '2回続けて跳ぶ手だけ');
  const ns = checkers.applyMove(t, { path: moves[0] }, 0);
  assert.equal(ns.board[1][2].o, 0);
  assert.equal(ns.board[4][3], null);
  assert.equal(ns.board[2][3], null);
  assert.equal(ns.result.winner, 0, '相手のコマがなくなった');
  const b2 = Array.from({ length: 8 }, () => Array(8).fill(null));
  b2[1][2] = { o: 0, k: false }; b2[6][1] = { o: 1, k: false };
  const k = checkers.applyMove({ ...s, board: b2 }, { path: [[1, 2], [0, 1]] }, 0);
  assert.equal(k.board[0][1].k, true);
});

test('domino: 同じ目でつながり、置けなければ引く', () => {
  let s = domino.init({}, 2, seeded(5));
  const t0 = s.hands[0][0];
  s = domino.applyMove(s, { play: t0.id, side: 'R' }, 0);
  const [l, r] = domino.ends(s);
  assert.deepEqual([l, r], [t0.a, t0.b]);
  const hand = s.hands[1];
  if (!domino.playable(s, 1).length) {
    const before = hand.length;
    s = domino.applyMove(s, { draw: true }, 1);
    assert.equal(s.hands[1].length, before + 1);
  } else assert.throws(() => domino.applyMove(s, { draw: true }, 1), /置ける牌/);
});

test('ccheckers: 盤は121の穴、跳び越しは続けられる', () => {
  assert.equal(ccheckers.CELLS.length, 121);
  const s = ccheckers.init({}, 2);
  assert.equal(s.board.filter((x) => x === 0).length, 10);
  // 最初の陣地の先頭のコマは、となりのコマを跳び越せる
  const reach = [...s.board.keys()].filter((i) => s.board[i] === 0).map((i) => ccheckers.reach(s.board, i).size);
  assert.ok(reach.some((k) => k > 0));
});

test('ludo: 6でコマを出す・相手のコマを取る・ちょうどの目でゴール', () => {
  let s = ludo.init({}, 2);
  s = { ...s, dice: 6, rolled: true };
  assert.deepEqual(ludo.movable(s, 0), [0, 1, 2, 3]);
  s = ludo.applyMove(s, { token: 0 }, 0);
  assert.equal(s.tokens[0][0], 0);
  assert.equal(s.turn, 0, '6はもう1回');
  // 黄（席1）のコマが赤の 5 マス目（通し番号 5）にいるとき、5 で取れる
  s = { ...s, tokens: [[0, -1, -1, -1], [ (5 - 26 + 52) % 52, -1, -1, -1]], dice: 5, rolled: true, turn: 0 };
  s = ludo.applyMove(s, { token: 0 }, 0);
  assert.equal(s.tokens[1][0], -1);
  s = { ...s, tokens: [[54, 56, 56, 56], [-1, -1, -1, -1]], dice: 3, rolled: true, turn: 0 };
  assert.deepEqual(ludo.movable(s, 0), [], 'ゴールを越える目では動けない');
  s = { ...s, dice: 2 };
  s = ludo.applyMove(s, { token: 0 }, 0);
  assert.equal(s.result.winner, 0);
});

test('sevens: となりの数だけ出せる・パスしすぎるとドボン', () => {
  let s = sevens.init({ passes: 1 }, 3, seeded(2));
  const c = s.hands[0].find((x) => x.r === 6 || x.r === 8);
  if (c) assert.ok(sevens.canPlay(s, c));
  const far = s.hands[0].find((x) => x.r === 1);
  if (far) assert.ok(!sevens.canPlay(s, far));
  s = sevens.applyMove(s, { pass: true }, 0);
  s = sevens.applyMove(s, { pass: true }, 1);
  s = sevens.applyMove(s, { pass: true }, 2);
  s = sevens.applyMove(s, { pass: true }, 0);
  assert.equal(s.out[0], true, '2回目のパスでドボン');
  assert.equal(s.hands[0].length, 0);
});

test('sevens: ドボンした人のカードはその場所に置かれ、間のカードも出せる', () => {
  let s = sevens.init({ passes: 0 }, 3, seeded(4));
  const heart2 = { id: 900, s: 'h', r: 2 };
  // P1 が ♥A と ♥3 を持ったままドボン → ♥2 は ♥A と ♥3 の間に出せる
  s = { ...s, options: { passes: 0 }, hands: [[{ id: 901, s: 'h', r: 1 }, { id: 902, s: 'h', r: 3 }], [heart2, { id: 903, s: 's', r: 1 }], s.hands[2]], turn: 0 };
  s = sevens.applyMove(s, { pass: true }, 0);
  assert.equal(s.out[0], true);
  assert.ok(s.table.h[1] && s.table.h[3] && !s.table.h[2]);
  assert.ok(sevens.canPlay(s, heart2), '間の ♥2 を出せる');
  s = sevens.applyMove(s, { play: 900 }, 1);
  assert.ok(s.table.h[2]);
});

test('speed: まちがったカードを出すと1秒出せない', () => {
  let s = speed.init({}, 2, seeded(3));
  s = { ...s, phase: 'play', piles: [[{ id: 'h5', s: 'h', r: 5 }], [{ id: 's9', s: 's', r: 9 }]], field: [[{ id: 'd6', s: 'd', r: 6 }, { id: 'h1', s: 'h', r: 1 }, null, null], s.field[1]] };
  const t0 = clock;
  let t = speed.applyMove(s, { play: 1, pile: 0 }, 0); // A は 5 にも 9 にも出せない
  assert.equal(t.penalty[0], t0 + speed.PENALTY_MS);
  assert.equal(t.field[0][1].id, 'h1', 'カードは手元に残る');
  assert.equal(speed.applyMove(t, { play: 0, pile: 0 }, 0), t, 'ペナルティ中は出せない（何も変わらない）');
  clock += speed.PENALTY_MS + 1;
  t = speed.applyMove(t, { play: 0, pile: 0 }, 0); // 6 は 5 の上に出せる
  assert.equal(t.piles[0].at(-1).id, 'd6');
  clock = t0;
});

test('speed: 1つちがい（KとAはつながる）だけ出せる', () => {
  assert.ok(speed.adjacent(13, 1));
  assert.ok(speed.adjacent(5, 6));
  assert.ok(!speed.adjacent(5, 7));
});

test('memory: 同じ数字ならもらってもう一度、ちがえば次の人', () => {
  let s = memory.init({ pairs: 12 }, 2, seeded(3));
  const a = 0, b = s.cards.findIndex((c, i) => i !== 0 && c.r === s.cards[0].r);
  s = memory.applyMove(memory.applyMove(s, { flip: a }, 0), { flip: b }, 0);
  assert.equal(s.scores[0], 1);
  assert.equal(s.turn, 0);
  const x = s.cards.findIndex((c, i) => s.taken[i] == null);
  const y = s.cards.findIndex((c, i) => s.taken[i] == null && c.r !== s.cards[x].r);
  s = memory.applyMove(memory.applyMove(s, { flip: x }, 0), { flip: y }, 0);
  assert.equal(s.phase, 'show');
  s = memory.tick(s);
  assert.equal(s.turn, 1);
  assert.equal(memory.viewFor(s).cards[x], null, 'めくっていない札の中身は見えない');
});

test('blackjack: 賭けは100枚ずつ（足りなければ全部）', () => {
  const s = blackjack.init({}, 2, seeded(4));
  assert.throws(() => blackjack.applyMove(s, { bet: 150 }, 0), /100枚ずつ/);
  assert.equal(blackjack.applyMove(s, { bet: 300 }, 0).bets[0], 300);
  const poor = { ...s, chips: [60, 1000] };
  assert.equal(blackjack.applyMove(poor, { bet: 60 }, 0).bets[0], 60);
});

test('roulette: 配当（数字36倍・赤黒など2倍・ダズンと列3倍・0は外側の外れ）', () => {
  assert.equal(roulette.payout('n17', 17), 35);
  assert.equal(roulette.payout('n17', 18), 0);
  assert.equal(roulette.payout('red', 1), 1);
  assert.equal(roulette.payout('black', 1), 0);
  assert.equal(roulette.payout('even', 0), 0, '0は偶数ではない');
  assert.equal(roulette.payout('d3', 30), 2);
  assert.equal(roulette.payout('c1', 34), 2);
  assert.equal(roulette.payout('c3', 36), 2);
  assert.equal(roulette.payout('n0', 0), 35);
  assert.equal(roulette.WHEEL.length, 37);
  assert.equal(new Set(roulette.WHEEL).size, 37);
});

test('roulette: 置いて、全員OKで回り、止まってから配当', () => {
  let s = roulette.init({}, 2);
  s = roulette.applyMove(s, { place: { spot: 'red', amount: 200 } }, 0);
  s = roulette.applyMove(s, { place: { spot: 'n7', amount: 100 } }, 0);
  assert.equal(s.chips[0], 700);
  assert.throws(() => roulette.applyMove(s, { place: { spot: 'red', amount: 150 } }, 0), /100枚ずつ/);
  assert.throws(() => roulette.applyMove(s, { place: { spot: 'n37', amount: 100 } }, 0), /置けません/);
  s = roulette.applyMove(s, { place: { spot: 'black', amount: 100 } }, 1);
  s = roulette.applyMove(s, { clear: true }, 1);
  assert.equal(s.chips[1], 1000, '戻した');
  s = roulette.applyMove(s, { ready: true }, 0);
  assert.equal(s.phase, 'bet');
  const seven = () => roulette.WHEEL.indexOf(7) + 1; // rng が 7 の場所を返す
  s = roulette.applyMove(s, { ready: true }, 1, seven);
  assert.equal(s.phase, 'spin');
  assert.equal(s.number, 7);
  assert.equal(s.chips[0], 700, '回っている間は配当しない');
  s = roulette.tick(s);
  assert.equal(s.phase, 'result');
  assert.equal(s.chips[0], 700 + 400 + 3600, '赤（7は赤）2倍・7に36倍');
});

test('blackjack: 合計の数え方と配当', () => {
  assert.equal(blackjack.total([{ r: 1 }, { r: 13 }]), 21);
  assert.equal(blackjack.total([{ r: 1 }, { r: 1 }, { r: 9 }]), 21);
  assert.equal(blackjack.total([{ r: 10 }, { r: 5 }, { r: 9 }]), 24);
  let s = blackjack.init({}, 1, seeded(4));
  s = blackjack.applyMove(s, { bet: 100 }, 0);
  assert.equal(s.phase === 'play' || s.phase === 'dealer', true);
  assert.equal(s.chips[0], 900);
  assert.equal(blackjack.viewFor(s).dealer[1] === null || s.phase !== 'play', true, 'ディーラーの2枚目は伏せる');
});

test('lastcard: 言い忘れを指摘されると2枚', () => {
  let s = lastcard.init({}, 3, seeded(9));
  const card = { id: 999, c: s.color, v: '5' };
  s = { ...s, hands: [[card, { id: 998, c: 'g', v: '1' }], ...s.hands.slice(1)], turn: 0, drawn: null };
  s = lastcard.applyMove(s, { play: 999 }, 0);
  assert.equal(s.unoPending, 0);
  s = lastcard.applyMove(s, { catchUno: 0 }, 2);
  assert.equal(s.hands[0].length, 3);
});

test('lastcard: ドロー2・ドロー4は重ねられて、重ねられなかった人がまとめて引く', () => {
  let s = lastcard.init({}, 3, seeded(11));
  const c = (id, col, v) => ({ id, c: col, v });
  s = { ...s, color: 'r', discard: [c(900, 'r', '5')], turn: 0, drawn: null,
    hands: [[c(901, 'r', '+2'), c(902, 'g', '1')], [c(903, 'b', '+2'), c(904, 'y', '3')], [c(905, null, '+4'), c(906, 'g', '7')]] };
  s = lastcard.applyMove(s, { play: 901 }, 0);
  assert.equal(s.drawStack, 2);
  assert.equal(s.turn, 1);
  assert.deepEqual(lastcard.playableIds(s, 1), [903], '重ね中はドロー2だけ（色はちがってよい）');
  s = lastcard.applyMove(s, { play: 903 }, 1);
  assert.equal(s.drawStack, 4);
  s = lastcard.applyMove(s, { play: 905, color: 'g' }, 2);
  assert.equal(s.drawStack, 8);
  assert.equal(s.turn, 0);
  const before = s.hands[0].length;
  s = lastcard.applyMove(s, { draw: true }, 0);
  assert.equal(s.hands[0].length, before + 8, 'たまった8枚をまとめて引く');
  assert.equal(s.drawStack, 0);
  assert.equal(s.turn, 1, '引いた人は飛ばされる');
});

test('lastcard: イベント（雷・早押し・手札まわし・もう1回）', () => {
  const c = (id, col, v) => ({ id, c: col, v });
  const base = () => ({ ...lastcard.init({}, 3, seeded(12)), color: 'r', discard: [c(900, 'r', '5')], turn: 0, drawn: null,
    hands: [[c(901, 'r', 'event'), c(902, 'g', '1'), c(907, 'g', '2')], [c(903, 'b', '9')], [c(905, 'y', '4'), c(906, 'g', '7')]] });
  // rng(n) が返す値で効果を選ぶ（0:雷 1:早押し 2:手札まわし 3:もう1回）
  const pickEvent = (k, after = []) => { const q = [k + 1, ...after]; return () => (q.length ? q.shift() : 100); };
  let s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(0, [100]));
  assert.equal(s.thunder, 1, '雷が次の人に付く');
  s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(0, [1])); // 番が来た瞬間に雷が落ちた
  assert.equal(s.thunder, null);
  assert.equal(s.hands[1].length, 1 + lastcard.THUNDER_DRAW);
  s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(2));
  assert.deepEqual(s.hands[1].map((x) => x.id), [902, 907], '手札まわし');
  s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(3));
  assert.equal(s.turn, 0, 'もう1回');
  s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(1), { bots: [false, false, false] });
  assert.ok(s.race, '早押しが始まる');
  assert.throws(() => lastcard.applyMove(s, { draw: true }, 1), /早押し中/);
  s = lastcard.applyMove(s, { press: true }, 2);
  s = lastcard.applyMove(s, { press: true }, 0);
  s = lastcard.applyMove(s, { press: true }, 1);
  assert.equal(s.race, null);
  assert.deepEqual(s.hands.map((h) => h.length), [2 + 1, 1 + 2, 2 + 0], '押した順に +0・+1・+2');
  assert.equal(s.turn, 1);
  // 押さなかった人は時間切れで最後
  s = lastcard.applyMove(base(), { play: 901 }, 0, pickEvent(1), { bots: [false, false, false] });
  s = lastcard.applyMove(s, { press: true }, 1);
  clock = s.race.deadline + 1;
  s = lastcard.tick(s, seeded(1), { bots: [false, false, false] });
  assert.equal(s.race, null);
  assert.deepEqual(s.hands.map((h) => h.length), [2 + 1, 1, 2 + 2]);
});

test('lastcard: 雷は落ちなければ次の番の人へ移る', () => {
  const c = (id, col, v) => ({ id, c: col, v });
  let s = { ...lastcard.init({}, 3, seeded(12)), color: 'r', discard: [c(900, 'r', '5')], turn: 0, drawn: null,
    hands: [[c(901, 'r', 'event'), c(902, 'g', '1')], [c(903, 'r', '9'), c(904, 'b', '1')], [c(905, 'r', '4'), c(906, 'g', '7')]] };
  const never = () => 100; // 0 で雷イベント、その後は落ちない
  let first = true;
  s = lastcard.applyMove(s, { play: 901 }, 0, () => (first ? (first = false, 1) : 100));
  assert.equal(s.thunder, 1);
  s = lastcard.applyMove(s, { play: 903 }, 1, never);
  assert.equal(s.thunder, 2, 'P2 の番が終わると P3 へ');
  assert.equal(s.turn, 2);
  s = lastcard.applyMove(s, { play: 905 }, 2, () => 0); // P1 の番で落ちる
  assert.equal(s.thunder, null);
  assert.equal(s.hands[0].length, 1 + lastcard.THUNDER_DRAW);
});

test('lastcard: 同じ色・同じ数字はまとめて出せる', () => {
  const c = (id, col, v) => ({ id, c: col, v });
  const base = () => ({ ...lastcard.init({}, 3, seeded(12)), color: 'r', discard: [c(900, 'r', '5')], turn: 0, drawn: null,
    hands: [[c(901, 'r', '5'), c(902, 'r', '5'), c(903, 'g', '5'), c(904, 'r', 'skip'), c(905, 'r', 'skip'), c(906, 'r', '+2'), c(907, 'r', '+2')], [c(910, 'b', '1')], [c(911, 'y', '4')]] });
  let s = lastcard.applyMove(base(), { play: 901, more: [902] }, 0);
  assert.equal(s.hands[0].length, 5);
  assert.equal(s.turn, 1);
  assert.throws(() => lastcard.applyMove(base(), { play: 901, more: [903] }, 0), /同じ色・同じ数字/);
  s = lastcard.applyMove(base(), { play: 904, more: [905] }, 0);
  assert.equal(s.turn, 0, 'スキップ2枚で2人飛ばし');
  s = lastcard.applyMove(base(), { play: 906, more: [907] }, 0);
  assert.equal(s.drawStack, 4, 'ドロー2を2枚で +4');
  const ai = lastcard.aiMove(base(), 0);
  assert.ok(ai.more && ai.more.length === 1, 'CPU もまとめて出す');
});

test('pigtail: マークか数字がそろうと山を全部引き取る', () => {
  let s = pigtail.init({}, 2, seeded(6));
  const ring = s.ring.map((c, i) => [c, i]);
  const [c0, i0] = ring[0];
  const [, i1] = ring.find(([c]) => c.s === c0.s && c !== c0);
  s = pigtail.applyMove(s, { flip: i0 }, 0);
  s = pigtail.applyMove(s, { flip: i1 }, 1);
  assert.equal(s.hands[1].length, 2);
  assert.equal(s.pile.length, 0);
});

test('yacht: 役の点数', () => {
  assert.equal(yacht.scoreFor('yacht', [4, 4, 4, 4, 4]), 50);
  assert.equal(yacht.scoreFor('full', [2, 2, 3, 3, 3]), 13);
  assert.equal(yacht.scoreFor('full', [2, 2, 3, 3, 4]), 0);
  assert.equal(yacht.scoreFor('sstr', [1, 2, 3, 4, 6]), 15);
  assert.equal(yacht.scoreFor('bstr', [2, 3, 4, 5, 6]), 30);
  assert.equal(yacht.scoreFor('four', [6, 6, 6, 6, 1]), 25);
  assert.equal(yacht.scoreFor('fives', [5, 5, 1, 2, 5]), 15);
  assert.equal(yacht.bonusOf({ ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 }), 35);
});

test('koikoi: 役（三光・猪鹿蝶・赤短・タネ・カス）', () => {
  const pts = (ids) => Object.fromEntries(koikoi.yaku(ids));
  assert.equal(pts([0, 8, 28])['三光'], 5);
  assert.equal(pts([0, 8, 28, 40])['雨四光'], 7);
  assert.equal(pts([24, 36, 20])['猪鹿蝶'], 5);
  assert.equal(pts([1, 5, 9])['赤短'], 5);
  assert.equal(pts([8, 32])['花見で一杯'], 5);
  assert.equal(pts([4, 12, 16, 20, 24, 36])['タネ'], 2);
  const kasu = koikoi.CARDS.filter((c) => c.type === 'kasu').slice(0, 10).map((c) => c.id);
  assert.equal(pts(kasu)['カス'], 1);
});

test('koikoi: 月の結果は「次の月へ」まで見せる（時間がたつと自動）', () => {
  let s = koikoi.init({ months: 3 }, 2, seeded(8));
  const hikari = ['松に鶴', '桜に幕', '芒に月'].map((n) => koikoi.CARDS.find((c) => c.name === n).id);
  s = { ...s, phase: 'koikoi', turn: 0, captured: [hikari, []], hands: [s.hands[0], s.hands[1]] }; // 三光
  s = koikoi.applyMove(s, { stop: true }, 0);
  assert.equal(s.phase, 'monthEnd');
  assert.ok(s.monthResult.yaku.some(([n]) => n === '三光'));
  assert.deepEqual(s.monthResult.cards, hikari, '勝った人の取り札');
  assert.ok(s.tickAt - Date.now() >= 20000, 'すぐには進まない');
  assert.ok(koikoi.canActOutOfTurn(s), 'どちらでも「次の月へ」を押せる');
  const next = koikoi.applyMove(s, { next: true }, 1);
  assert.equal(next.month, 2);
  assert.equal(next.phase === 'play' || next.phase === 'monthEnd', true);
  assert.equal(koikoi.tick(s).month, 2, '時間切れでも進む');
});
test('koikoi: 同じ月が2枚あるときは取る札を選ぶ', () => {
  let s = koikoi.init({}, 2, seeded(7));
  s = { ...s, hands: [[1, ...s.hands[0].slice(1)], s.hands[1]], field: [2, 3, ...s.field.filter((x) => koikoi.monthOf(x) !== 1)].slice(0, 8), deck: s.deck.filter((x) => koikoi.monthOf(x) !== 1), turn: 0, phase: 'play' };
  assert.throws(() => koikoi.applyMove(s, { play: 1 }, 0), /取る札/);
  const ns = koikoi.applyMove(s, { play: 1, target: 3 }, 0);
  assert.ok(ns.captured[0].includes(1) && ns.captured[0].includes(3));
  assert.ok(ns.field.includes(2));
  // 手札を出したら、少し待ってから山をめくる
  assert.equal(ns.phase, 'flip');
  assert.equal(ns.last.played, 1);
  assert.equal(ns.last.drawn, null);
  assert.ok(ns.tickAt > Date.now());
  assert.throws(() => koikoi.applyMove(ns, { play: ns.hands[0][0] }, 0), /めくっています/);
  assert.equal(koikoi.aiMove(ns, 0), null, 'CPU も待つ');
  const after = koikoi.tick(ns);
  assert.equal(after.last.drawn, ns.deck[0], 'めくった札が分かる');
  assert.ok(['play', 'drawPick', 'koikoi', 'monthEnd'].includes(after.phase));
});

test('tanks: 入力はみんなに送り直さない・弾は壁で1回はね返る', () => {
  assert.equal(tanks.quietMove({ input: {} }), true);
  let s = tanks.init({}, 2, seeded(1));
  s = { ...s, phase: 'play', map: 0, bullets: [{ id: 1, by: 0, x: 0.12, y: 5.5, vx: -6, vy: 0, bounces: 1, age: 1 }], tanks: s.tanks.map((t, i) => ({ ...t, x: 8.5 + i, y: 0.5 })) };
  s = tanks.tick(s, seeded(1), { bots: [false, false] });
  assert.ok(s.bullets[0].vx > 0, 'はね返った');
});

test('hbball: ヒットとブローの数え方', () => {
  assert.deepEqual(hbball.judge([0, 1, 2, 3], [0, 2, 1, 5]), { hit: 1, blow: 2 });
  assert.deepEqual(hbball.judge([0, 0, 1, 1], [1, 0, 0, 2]), { hit: 1, blow: 2 });
  const s = hbball.init({}, 2, seeded(8));
  assert.equal(hbball.viewFor(s).secret, null);
});

test('chinchiro: 役の強さ', () => {
  const r = (d, t = 3) => chinchiro.role(d, t);
  assert.equal(r([1, 1, 1]).kind, 'pinzoro');
  assert.equal(r([4, 4, 4]).mult, 3);
  assert.equal(r([6, 4, 5]).kind, 'shigoro');
  assert.equal(r([3, 1, 2]).kind, 'hifumi');
  assert.deepEqual([r([2, 2, 5]).kind, r([2, 2, 5]).rank], ['me', 5]);
  assert.equal(r([1, 3, 6], 1).final, false, '役なしは3回までふり直し');
  assert.equal(r([1, 3, 6], 3).name, '目なし');
  assert.ok(r([1, 1, 1]).rank > r([6, 6, 6]).rank && r([2, 2, 2]).rank > r([4, 5, 6]).rank && r([4, 5, 6]).rank > r([6, 6, 1]).rank);
});

test('chinchiro: 子が先に全員ふり、最後に親がふってから比べる', () => {
  // サイコロの目を決めてふらせる（rng(6) は 1〜6 を返す）
  const fixed = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
  const stop = (x) => { assert.ok(x.wait, 'ころがっている間は結果を出さない'); return chinchiro.tick(x); }; // サイコロが止まる
  let s = chinchiro.init({}, 3);
  s = chinchiro.applyMove(s, { bet: 100 }, 1);
  s = chinchiro.applyMove(s, { bet: 100 }, 2);
  assert.equal(s.phase, 'roll');
  assert.equal(s.turn, 1, '子からふる');
  assert.throws(() => chinchiro.applyMove(s, { roll: true }, 0), /番ではありません/, '親は最後');
  let t = stop(chinchiro.applyMove(s, { roll: true }, 1, fixed([5, 5, 6]))); // 子1は6の目
  assert.equal(t.turn, 2, '役が出たらそこで決まり（ふり直しはできない）');
  t = stop(chinchiro.applyMove(t, { roll: true }, 2, fixed([1, 3, 6]))); // 子2は役なし → ふり直す
  assert.equal(t.turn, 2);
  t = stop(chinchiro.applyMove(t, { roll: true }, 2, fixed([2, 2, 4]))); // 4の目
  assert.equal(t.turn, 0, '子が終わったら親');
  assert.deepEqual(t.chips, [1000, 1000, 1000], '親がふるまでチップは動かない');
  const before = t;
  t = stop(chinchiro.applyMove(before, { roll: true }, 0, fixed([3, 3, 4]))); // 親は4の目
  assert.deepEqual(t.chips, [900, 1100, 1000], '子1は勝ち・子2は引き分け');
  assert.equal(t.phase, 'result');
  t = stop(chinchiro.applyMove(before, { roll: true }, 0, fixed([4, 5, 6]))); // 親がシゴロ
  assert.deepEqual(t.chips, [1400, 800, 800], 'シゴロは2倍');
  // 3回とも役が出なければ目なし
  let u = before;
  for (let k = 0; k < 3; k++) u = stop(chinchiro.applyMove(u, { roll: true }, 0, fixed([1, 3, 6])));
  assert.equal(u.phase, 'result');
  assert.equal(u.rolls[0].role.name, '目なし');
  t = chinchiro.tick(t);
  assert.equal(t.parent, 1, '親は次の人へ');
});

test('chinchiro: サイコロが止まるまでは、ログ・番・チップが変わらない（結果が先に分からない）', () => {
  const fixed = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
  let s = chinchiro.init({}, 2);
  s = chinchiro.applyMove(s, { bet: 100 }, 1);
  s = chinchiro.tick(chinchiro.applyMove(s, { roll: true }, 1, fixed([5, 5, 6])));
  const before = s;
  const rolling = chinchiro.applyMove(before, { roll: true }, 0, fixed([4, 5, 6])); // 親のシゴロ
  assert.deepEqual(rolling.chips, before.chips, 'チップはまだ動かない');
  assert.equal(rolling.history.length, before.history.length, 'ログにもまだ出ない');
  assert.equal(rolling.phase, 'roll');
  assert.ok(rolling.tickAt > 0);
  assert.throws(() => chinchiro.applyMove(rolling, { roll: true }, 0), /止まるまで/);
  const done = chinchiro.tick(rolling);
  assert.equal(done.phase, 'result');
  assert.deepEqual(done.chips, [1200, 800]);
});

test('chinchiro: 賭けは100枚ずつ', () => {
  const s = chinchiro.init({}, 3);
  assert.throws(() => chinchiro.applyMove(s, { bet: 150 }, 1), /100枚ずつ/);
  assert.equal(chinchiro.applyMove(s, { bet: 300 }, 1).bets[1], 300);
  const poor = { ...s, chips: [1000, 70, 1000] };
  assert.equal(chinchiro.applyMove(poor, { bet: 70 }, 1).bets[1], 70, '100枚より少なければ全部賭けられる');
});

test('chinchiro: 比べ方（強い役が勝ち・倍率・ヒフミは2倍払い・同じは引き分け）', () => {
  const r = (d) => chinchiro.role(d, 3);
  assert.equal(chinchiro.compare(r([5, 5, 6]), r([3, 3, 4])), 1);
  assert.equal(chinchiro.compare(r([2, 2, 4]), r([3, 3, 4])), 0);
  assert.equal(chinchiro.compare(r([1, 1, 1]), r([6, 6, 2])), 5);
  assert.equal(chinchiro.compare(r([3, 3, 1]), r([2, 2, 2])), -3);
  assert.equal(chinchiro.compare(r([1, 2, 3]), r([2, 2, 1])), -2, '子のヒフミは2倍払い');
  assert.equal(chinchiro.compare(r([1, 3, 6]), r([1, 2, 3])), 2, '親のヒフミは2倍払い');
  assert.equal(chinchiro.compare(r([1, 3, 6]), r([2, 4, 6])), 0, '目なしどうしは引き分け');
});

// ---------- 絵しりとり・絵の伝言ゲーム ----------
const line = { stroke: { type: 'line', x1: 10, y1: 10, x2: 200, y2: 200, c: 1 } };

test('eshiritori: つながり方（濁点・小さい文字・のばす音）', () => {
  assert.ok(eshiritori.links('しりとり', 'りんご'));
  assert.ok(eshiritori.links('りんご', 'こま'), '濁点はなくてもよい');
  assert.ok(eshiritori.links('きしゃ', 'やかん'), '小さい文字は大きく');
  assert.ok(eshiritori.links('コーヒー', 'ひよこ'), 'のばす音は1つ前の文字');
  assert.ok(!eshiritori.links('りんご', 'いぬ'));
  assert.equal(eshiritori.checkWord('ゴリラ'), 'ごりら');
  assert.throws(() => eshiritori.checkWord('みかん'), /ん/);
  assert.throws(() => eshiritori.checkWord('cat'), /ひらがな/);
});

test('eshiritori: はじめの文字と順番は毎回ランダム', () => {
  const starts = new Set(), firsts = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const s = eshiritori.init({}, 4, seeded(seed));
    assert.ok(eshiritori.START_KANA.includes(s.start));
    assert.deepEqual(s.order.slice().sort(), [0, 1, 2, 3], '順番は全員1回ずつ');
    assert.equal(s.turn, s.order[0]);
    starts.add(s.start);
    firsts.add(s.turn);
  }
  assert.ok(starts.size > 5 && firsts.size > 1, 'いろいろ変わる');
});

test('eshiritori: 1周ごとに順番をシャッフルし直し、同じ人が続けて描かない', () => {
  const orders = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const rng = seeded(seed);
    let s = eshiritori.init({ laps: 3 }, 4, rng);
    const drawers = [];
    while (!s.result) {
      drawers.push(s.turn);
      s = eshiritori.applyMove(s, line, s.turn, rng);
      s = eshiritori.applyMove(s, { submit: true, word: 'かめ' }, s.turn, rng);
    }
    for (let lap = 0; lap < 3; lap++) assert.deepEqual(drawers.slice(lap * 4, lap * 4 + 4).sort(), [0, 1, 2, 3], '1周で全員1回ずつ');
    for (let i = 1; i < drawers.length; i++) assert.notEqual(drawers[i], drawers[i - 1], '同じ人が続けて描かない');
    orders.add(drawers.slice(0, 4).join('') + drawers.slice(4, 8).join(''));
  }
  assert.ok(orders.size > 10, '並び順も毎回変わる');
});

test('eshiritori: 順番に描いて、最後に答え合わせ', () => {
  let s = eshiritori.init({ laps: 1, seconds: 60 }, 3, seeded(2));
  s = { ...s, start: 'り', order: [0, 1, 2], next: 1, turn: 0 }; // 順番とはじめの文字を決めて試す
  assert.equal(s.turn, 0);
  assert.ok(!eshiritori.quietMove?.(line), '描く手はみんなに送る（リアルタイムで見える）');
  assert.throws(() => eshiritori.applyMove(s, line, 1), /番ではありません/);
  assert.throws(() => eshiritori.applyMove(s, { submit: true, word: 'りす' }, 0), /絵を描いて/);
  s = eshiritori.applyMove(s, line, 0);
  s = eshiritori.applyMove(s, { submit: true, word: 'りす' }, 0);
  assert.equal(s.turn, 1);
  let v = eshiritori.viewFor(s, 1);
  assert.equal(v.prev.shapes.length, 1, '次の人は前の絵が見える');
  assert.equal(v.chain[0].word, undefined, '言葉は見えない');
  assert.equal(eshiritori.viewFor(s, 2).chain[0].shapes.length, 1, '描いた絵はみんなに見える（ログ）');
  assert.equal(eshiritori.viewFor(s, 2).chain[0].len, 2, 'お題の文字数は見える（りす＝2文字）');
  assert.equal(eshiritori.viewFor(s, 1).prev.len, 2);
  assert.equal(eshiritori.viewFor(s, 2).chain[0].word, undefined);
  s = eshiritori.applyMove(s, line, 1);
  s = eshiritori.applyMove(s, { submit: true, word: 'すいか' }, 1);
  // 3人目は時間切れ（言葉なし）
  s = eshiritori.applyMove(s, line, 2);
  clock = s.tickAt;
  s = eshiritori.tick(s);
  assert.ok(s.result);
  assert.equal(s.chain[2].word, null);
  assert.equal(s.linked, 2, 'り→りす→すいか はつながり、時間切れはつながらない');
});

test('eshiritori: 時間切れでも、言葉を書いてあって絵もあれば成立', () => {
  let s = eshiritori.init({ laps: 1 }, 2, seeded(4));
  s = { ...s, start: 'り', order: [0, 1], next: 1, turn: 0 };
  assert.ok(eshiritori.quietMove({ draftWord: 'り' }), '入力中の言葉はみんなに送らない');
  s = eshiritori.applyMove(s, line, 0);
  s = eshiritori.applyMove(s, { draftWord: 'リス' }, 0);
  assert.equal(eshiritori.viewFor(s, 1).draftWord, '', 'ほかの人には見えない');
  clock = s.tickAt;
  s = eshiritori.tick(s);
  assert.equal(s.chain[0].word, 'りす', '書いてあった言葉で成立');
  assert.match(s.history.at(-1), /書いてあった言葉で成立/);
  // 言葉がだめ（「ん」で終わる）なら、これまでどおり時間切れ
  s = eshiritori.applyMove(s, line, 1);
  s = eshiritori.applyMove(s, { draftWord: 'すいかん' }, 1);
  clock = s.tickAt;
  s = eshiritori.tick(s);
  assert.equal(s.chain[1].word, null);
});

test('edengon: お題→絵→言葉と伝言して、ホストが発表を進める', () => {
  let s = edengon.init({ start: 'write' }, 3);
  const ctx = { hostSeat: 0 };
  assert.equal(edengon.kindAt(s, 0), 'text');
  for (const p of [0, 1, 2]) s = edengon.applyMove(s, { text: `お題${p}` }, p, null, ctx);
  assert.equal(s.step, 1, '全員出したら次へ');
  // 1番の人は 0番の人のお題を描く
  const t = edengon.viewFor(s, 1).task;
  assert.equal(t.kind, 'draw');
  assert.equal(t.prev.text, 'お題0');
  assert.equal(edengon.viewFor(s, 1).chains[0].items.length, 0, 'ほかの伝言は見えない');
  s = edengon.applyMove(s, line, 1, null, ctx);
  s = edengon.applyMove(s, { submit: true }, 1, null, ctx);
  s = edengon.applyMove(s, { unsubmit: true }, 1, null, ctx);
  assert.equal(s.done[1], false, '直せる');
  s = edengon.applyMove(s, { submit: true }, 1, null, ctx);
  s = edengon.applyMove(s, line, 2, null, ctx);
  s = edengon.applyMove(s, { submit: true }, 2, null, ctx);
  // 0番の人は時間切れ → 描いたところまで（何もなし）
  clock = s.tickAt;
  s = edengon.tick(s);
  assert.equal(s.step, 2);
  assert.equal(edengon.viewFor(s, 2).task.prev.kind, 'draw', '2番の人は 0番の伝言の絵を見る');
  for (const p of [0, 1, 2]) s = edengon.applyMove(s, { text: `こたえ${p}` }, p, null, ctx);
  assert.equal(s.phase, 'reveal');
  assert.deepEqual(s.chains[0].items.map((x) => x.kind), ['text', 'draw', 'text']);
  assert.equal(s.chains[0].items[2].text, 'こたえ2');
  assert.equal(edengon.viewFor(s, 1).chains[0].items.length, 1, '発表は1つずつ');
  assert.throws(() => edengon.applyMove(s, { next: true }, 1, null, ctx), /ホスト/);
  for (let i = 0; i < 9; i++) s = edengon.applyMove(s, { next: true }, 0, null, ctx);
  assert.ok(s.result, '全部見せたら終わり');
});

test('edengon: お題を配るときは絵から始まる・抜けた人の番は埋まる', () => {
  let s = edengon.init({ start: 'random' }, 4, seeded(3));
  assert.equal(edengon.kindAt(s, 0), 'draw');
  assert.ok(edengon.viewFor(s, 0).task.prev.text, 'お題が配られている');
  s = edengon.applyMove(s, { resign: true }, 3, null, { hostSeat: 0 });
  for (const p of [0, 1, 2]) { s = edengon.applyMove(s, line, p); s = edengon.applyMove(s, { submit: true }, p); }
  assert.equal(s.step, 1);
  assert.equal(s.chains[3].items[1].shapes.length, 0, '抜けた人の分は空の絵');
});

// ---------- ババ抜き・ジジ抜き ----------
test('babanuki: 配ったときにペアを捨て、ジョーカーは最後まで残る', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const s = babanuki.init({}, 4, seeded(seed));
    for (const h of s.hands) {
      const ranks = h.filter((c) => !oldmaid.isJoker(c)).map((c) => c.r);
      assert.equal(new Set(ranks).size, ranks.length, '同じ数字は残っていない');
    }
    assert.equal(s.hands.flat().filter(oldmaid.isJoker).length, 1);
    assert.equal(s.hands.flat().length + s.discards.length * 2, 53);
    const v = babanuki.viewFor(s, 0);
    assert.equal(v.hands[1], null, 'ほかの人の手札は見えない');
    assert.equal(v.handCounts[1], s.hands[1].length);
  }
  const end = playOut(babanuki, 4, {}, 7);
  assert.ok(oldmaid.isJoker(end.hands[end.loser][0]) && end.hands[end.loser].length === 1, '負けた人はババだけ持っている');
  assert.equal(end.rank.length, 3);
});

test('babanuki: 引いて、そろったら捨て、引かれた人が次に引く', () => {
  const c = (id, s, r) => ({ id, s, r });
  let s = { ...babanuki.init({}, 3, seeded(1)), hands: [[c(1, 's', 5), c(2, 'h', 9)], [c(3, 'd', 5), oldmaid.JOKER], [c(4, 'c', 9), c(5, 's', 2)]], turn: 0, rank: [], discards: [] };
  s = babanuki.applyMove(s, { draw: 0 }, 0);
  assert.deepEqual(s.hands[0].map((x) => x.id), [2], '5がそろって捨てた');
  assert.equal(s.discards.length, 1);
  assert.equal(s.turn, 1, '引かれた人が次に引く');
  assert.equal(babanuki.viewFor(s, 2).last.card, null, '何を引いたかは本人たちだけ');
  assert.equal(babanuki.viewFor(s, 1).last.card.id, 3);
  assert.throws(() => babanuki.applyMove(s, { draw: 0 }, 0), /あなたの番ではありません/);
  s = babanuki.applyMove(s, { shuffle: true }, 0, seeded(2));
  assert.equal(s.hands[0].length, 1, '手札はいつでも混ぜられる');
});

test('jijinuki: 1枚抜いておき、その相方が最後に残る', () => {
  const s = jijinuki.init({}, 3, seeded(5));
  assert.ok(s.removed, '1枚抜いてある');
  assert.equal(s.hands.flat().filter(oldmaid.isJoker).length, 0, 'ジョーカーはない');
  assert.equal(jijinuki.viewFor(s, 0).removed, null, '抜いたカードは終わるまでひみつ');
  const end = playOut(jijinuki, 3, {}, 5);
  const left = end.hands[end.loser];
  assert.equal(left.length, 1);
  assert.equal(left[0].r, end.removed.r, '残ったのは抜いたカードと同じ数字');
  assert.ok(jijinuki.viewFor(end, 0).removed, '終わったら見せる');
});

// ---------- 洞窟脱出ジャンプ（部屋） ----------
test('cave: みんな同時にスタートし、ゴールした順に順位（タイムはサーバーが数える）', () => {
  let s = cave.init({}, 3);
  assert.equal(s.startAt, clock + cave.COUNTDOWN_MS);
  clock = s.startAt + 60_000;
  s = cave.applyMove(s, { finish: { jumps: 20, falls: 2 } }, 1);
  assert.deepEqual(s.rank, [1]);
  assert.equal(s.results[1].frames, 3600, '60秒');
  assert.equal(cave.applyMove(s, { finish: {} }, 1), s, '2回目は無視');
  s = cave.applyMove(s, { resign: true }, 2);
  assert.ok(!s.result);
  clock += 30_000;
  s = cave.applyMove(s, { finish: { jumps: 5, falls: 0 } }, 0);
  assert.ok(s.result, 'ゴールしていない人がいなくなったら終わり');
  assert.equal(s.result.winner, 1);
  // 1人でも遊べる・時間切れ
  let solo = cave.init({}, 1);
  clock = solo.tickAt;
  solo = cave.tick(solo);
  assert.ok(solo.result);
  assert.equal(solo.result.winner, null);
});

// ---------- 麻雀 ----------
// "23m567m234p" のような書き方を牌の番号にする（z: 1東2南3西4北5白6發7中）
function mjTiles(spec, used = new Set()) {
  const out = [];
  for (const [, nums, suit] of spec.matchAll(/(\d+)([mpsz])/g)) for (const d of nums) {
    const k = suit === 'z' ? 26 + Number(d) : 'mps'.indexOf(suit) * 9 + Number(d) - 1;
    let id = k * 4;
    while (used.has(id)) id++;
    used.add(id);
    out.push(id);
  }
  return out;
}
// 指定した手牌で局の途中を作る（ドラ表示牌は東＝ドラは南。手牌に南がないようにする）
function mjState(hands, extra = {}) {
  const used = new Set();
  const s = mj.init({}, 4, seeded(1));
  s.hands = hands.map((x) => mjTiles(x, used));
  s.doraInd = [27 * 4 + 3, ...s.doraInd.slice(1)];
  s.uraInd = [27 * 4 + 2, ...s.uraInd.slice(1)];
  s.wall = s.wall.filter((t) => !used.has(t)).slice(0, 40);
  return Object.assign(s, { dealer: 0, honba: 0, sticks: 0, drawn: null, phase: 'play' }, extra);
}
test('mahjong: シャンテン数と待ち', () => {
  const c = (spec) => mj.counts(mjTiles(spec));
  assert.equal(mj.shanten(c('23m567m234p678s99p')), 0, 'テンパイ');
  assert.equal(mj.shanten(c('1133m5577p99s123z')), 1, '七対子の1シャンテン');
  assert.equal(mj.shanten(c('19m19p19s1234567z')), 0, '国士無双のテンパイ');
  assert.deepEqual(mj.waits(c('23m567m234p678s99p'), 0).map(mj.kindName), ['1萬', '4萬']);
});
test('mahjong: 平和ツモ（子）は 20符2翻 1500点', () => {
  let s = mjState(['123456789m1234p', '23m567m234p678s99p1m', '1112z345p', '159s']);
  s.hands[0] = s.hands[0].slice(0, 13); s.hands[2] = []; s.hands[3] = [];
  s = { ...s, turn: 1, drawn: s.hands[1][13] };
  const r = mj.applyMove(s, { tsumo: true }, 1).handResult.wins[0];
  assert.deepEqual(r.yaku.map(([n]) => n).sort(), ['平和', '門前清自摸和'].sort());
  assert.equal(r.han, 2);
  assert.equal(r.fu, 20);
  assert.equal(r.points, 1500);
});
test('mahjong: 七対子ロン（親）は 25符2翻 2400点・ふりテンならロンできない', () => {
  let s = mjState(['1m1m9p9p3s3s4s4s5z5z6z6z7z', '1234m', '7z1234m', '5678s']);
  s = { ...s, turn: 2, drawn: s.hands[2][0] };
  s = mj.applyMove(s, { discard: s.hands[2][0] }, 2); // 中を捨てる
  assert.equal(s.phase, 'claim');
  assert.ok(mj.viewFor(s, 0).claim.mine.ron);
  s = mj.applyMove(s, { ron: true }, 0);
  for (const p of Object.keys(s.claim ? s.claim.choices : {}).map(Number)) if (!s.claim.resp[p]) s = mj.applyMove(s, { pass: true }, p);
  const r = s.handResult.wins[0];
  assert.ok(r.yaku.some(([n]) => n === '七対子'));
  assert.equal(r.fu, 25);
  assert.equal(r.points, 2400);
  assert.equal(s.points[2], 25000 - 2400);
  // 自分の捨て牌に待ちの牌があるとロンできない
  let f = mjState(['1m1m9p9p3s3s4s4s5z5z6z6z7z', '1234m', '7z1234m', '5678s']);
  f.discarded[0] = [33];
  f = { ...f, turn: 2, drawn: f.hands[2][0] };
  f = mj.applyMove(f, { discard: f.hands[2][0] }, 2);
  assert.ok(!(f.claim && f.claim.choices[0]), 'ふりテン');
});
test('mahjong: 国士無双ツモ（子）は役満 32000点', () => {
  let s = mjState(['2345678m', '19m19p19s12345677z', '2345p', '2345s']);
  s.hands[0] = []; s.hands[2] = []; s.hands[3] = [];
  s = { ...s, turn: 1, drawn: s.hands[1][13] };
  const ns = mj.applyMove(s, { tsumo: true }, 1);
  const r = ns.handResult.wins[0];
  assert.equal(r.yakuman, 1);
  assert.equal(r.points, 32000);
  assert.deepEqual(ns.handResult.deltas, [-16000, 32000, -8000, -8000]);
});
test('mahjong: リーチすると1000点を出し、ツモ切りだけになる', () => {
  let s = mjState(['23m567m234p678s99p5z', '1234m', '1234p', '1234s']);
  s = { ...s, turn: 0, drawn: s.hands[0][13] };
  const v = mj.viewFor(s, 0);
  assert.ok(v.riichiIds.includes(s.drawn), '白を捨てればテンパイなのでリーチできる');
  s = mj.applyMove(s, { discard: s.drawn, riichi: true }, 0);
  while (s.phase === 'claim') for (const p of Object.keys(s.claim.choices).map(Number)) if (!s.claim.resp[p]) s = mj.applyMove(s, { pass: true }, p);
  assert.ok(s.riichi[0]);
  assert.equal(s.points[0], 24000);
  assert.equal(s.sticks, 1);
});
for (const [len, seed] of [['east', 1], ['east', 2], ['south', 3]]) {
  test(`mahjong: CPU 4人で${len === 'east' ? '東風戦' : '半荘戦'}が最後まで進み、点数の合計は変わらない`, () => {
    const s = playOut(mj, 4, { length: len }, seed, 40000);
    assert.ok(s.result);
    assert.equal(s.points.reduce((a, b) => a + b, 0) + s.sticks * 1000, 100000);
  });
}

// ---------- 3人麻雀 ----------
test('sanma: 108枚（萬子の2〜8なし）・35000点・チーなし・ドラは 9萬→1萬', () => {
  const s = sanma.init({}, 3, seeded(2));
  const all = [...s.wall, ...s.dead, ...s.hands.flat()];
  assert.equal(all.length, 108);
  assert.ok(all.every((t) => { const k = mj.kindOf(t); return k === 0 || k >= 8; }));
  assert.deepEqual(s.points, [35000, 35000, 35000]);
  assert.equal(mj.doraOf(8, true), 0);
  assert.equal(mj.doraOf(0, true), 8);
  // 次の人でもチーはできない
  let t = { ...s, hands: [mjTiles('1p'), mjTiles('2p3p5s'), mjTiles('7s8s9s')], turn: 0, drawn: null, phase: 'play' };
  t.hands[0].push(0); t.drawn = t.hands[0][0];
  t = sanma.applyMove(t, { discard: t.drawn }, 0);
  assert.ok(!(t.claim && t.claim.choices[1] && t.claim.choices[1].chi));
});
test('sanma: 北抜きでドラが1つ増え、代わりの牌をツモる', () => {
  let s = sanma.init({}, 3, seeded(3));
  const north = mjTiles('4z')[0];
  s.hands[0] = s.hands[0].filter((x) => mj.kindOf(x) !== 30).slice(0, 13).concat([north]);
  s = { ...s, turn: 0, drawn: north, phase: 'play' };
  assert.ok(sanma.viewFor(s, 0).canKita);
  const n = s.hands[0].length;
  s = sanma.applyMove(s, { kita: true }, 0);
  assert.deepEqual(s.kita[0], [north]);
  assert.equal(s.hands[0].length, n, '北の代わりに1枚ツモる');
  assert.equal(s.turn, 0);
  assert.ok(s.drawn != null);
});
test('sanma: ツモ損（子のツモは2人からだけ）・ノーテン罰符は合計2000点', () => {
  // 平和ツモ 20符2翻: 親 700 + 子 400 = 1100点（4人なら1500点）
  let s = sanma.init({}, 3, seeded(4));
  const used = new Set();
  s.hands = [mjTiles('19m1234p5678s', used), mjTiles('23p567p234s678s99p1p', used), mjTiles('1112z345s', used)];
  s.hands[0] = s.hands[0].slice(0, 13);
  s.doraInd = [27 * 4 + 3, ...s.doraInd.slice(1)];
  s.wall = s.wall.filter((t) => !used.has(t)).slice(0, 30);
  s = { ...s, dealer: 0, turn: 1, drawn: s.hands[1][13], phase: 'play', honba: 0, sticks: 0 };
  const w = sanma.applyMove(s, { tsumo: true }, 1);
  assert.deepEqual(w.handResult.deltas, [-700, 1100, -400]);
  // 流局: 1人だけテンパイなら +2000（ノーテンの2人が1000ずつ）
  let d = sanma.init({}, 3, seeded(5));
  d.hands = [mjTiles('23m'.replace('m', 'p') + '567p234s678s99p'), mjTiles('19m19p19s1234z56z'), mjTiles('1199m1199p159s1z')];
  d = { ...d, wall: [], turn: 2, drawn: d.hands[2][0], phase: 'play' };
  d.hands[2].push(...mjTiles('7z')); d.drawn = d.hands[2][d.hands[2].length - 1];
  d = sanma.applyMove(d, { discard: d.drawn }, 2);
  while (d.phase === 'claim') for (const p of Object.keys(d.claim.choices).map(Number)) if (!d.claim.resp[p]) d = sanma.applyMove(d, { pass: true }, p);
  assert.equal(d.handResult.type, 'draw');
  assert.deepEqual(d.handResult.tenpai, [0]);
  assert.deepEqual(d.handResult.deltas, [2000, -1000, -1000]);
});
for (const [len, seed] of [['east', 1], ['south', 2], ['east', 6]]) {
  test(`sanma: CPU 3人で${len === 'east' ? '東風戦' : '半荘戦'}が最後まで進み、点数の合計は変わらない`, () => {
    const s = playOut(sanma, 3, { length: len }, seed, 40000);
    assert.ok(s.result);
    assert.equal(s.points.reduce((a, b) => a + b, 0) + s.sticks * 1000, 105000);
  });
}

console.log(`\n${n} tests passed`);
