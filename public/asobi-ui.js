// アソビ大全から入れたゲームの画面（app.js から使う）
// asobiRenderers(api) で { ゲームのキー: 描く関数(el, v, act) } を返す。api は app.js の道具（h・送信・選択の窓など）
import * as morris from './games/morris.js';
import * as hex from './games/hex.js';
import * as checkers from './games/checkers.js';
import * as domino from './games/domino.js';
import * as ccheckers from './games/ccheckers.js';
import * as ludo from './games/ludo.js';
import * as sevens from './games/sevens.js';
import * as speed from './games/speed.js';
import * as memory from './games/memory.js';
import * as blackjack from './games/blackjack.js';
import * as lastcard from './games/lastcard.js';
import * as pigtail from './games/pigtail.js';
import * as yacht from './games/yacht.js';
import * as koikoi from './games/koikoi.js';
import * as tanks from './games/tanks.js';
import * as hbball from './games/hbball.js';
import * as chinchiro from './games/chinchiro.js';
import * as roulette from './games/roulette.js';
import * as oldmaid from './games/oldmaid.js';
import { SUIT_MARK, RANK_LABEL } from './games/util.js';

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export function asobiRenderers(api) {
  const { h, hk, send, sendMove, choose, render, revealPanel, now } = api;
  const nameOf = (v, i) => v.seats[i]?.name || '?';
  const move = (mv) => send({ type: 'move', move: mv });
  // 操作の途中（選んだコマなど）を覚えておく。盤が変わったら消す
  const ui = { key: '', data: {} };
  const local = (v) => {
    const k = `${v.code}:${v.gameNo}:${v.state.history.length}:${v.state.turn}:${v.state.phase}:${v.state.removing}:${v.state.rolled}`;
    if (k !== ui.key) { ui.key = k; ui.data = {}; }
    return ui.data;
  };

  // 掛け金を選ぶ: −100 / 金額 / ＋100 / 全部 / 賭ける（← → で増減、Enter で賭ける）。
  // 100枚ずつ選べて、「全部」は持っているチップ全部（端数も）。key が変わったら最初の額に戻す
  let betSel = { key: '', n: 0 };
  function betPicker(key, chips, onBet, { step = 100, label = '賭ける', start = step } = {}) {
    const top = chips < step ? chips : Math.floor(chips / step) * step; // ＋で行ける一番上
    const low = Math.min(step, chips);
    if (betSel.key !== key) betSel = { key, n: Math.min(chips, Math.max(low, start)) };
    betSel.n = Math.min(chips, Math.max(low, betSel.n));
    const set = (n) => { betSel.n = Math.min(chips, Math.max(low, n)); render(); };
    const box = h('span', 'bet-picker');
    const minus = hk(h('button', 'btn', `−${step}`), 'arrowleft arrowdown');
    minus.disabled = betSel.n <= low;
    minus.onclick = () => set(betSel.n > top ? top : betSel.n - step);
    const plus = hk(h('button', 'btn', `＋${step}`), 'arrowright arrowup');
    plus.disabled = betSel.n >= top;
    plus.onclick = () => set(betSel.n + step);
    const all = hk(h('button', 'btn small', `全部（${chips}）`), 'a');
    all.disabled = betSel.n === chips;
    all.onclick = () => set(chips);
    const go = hk(h('button', 'btn primary', `${betSel.n}枚 ${label}`), 'enter');
    go.onclick = () => onBet(betSel.n);
    box.append(minus, h('span', 'bet-amount', String(betSel.n)), plus, all, go);
    return box;
  }

  // 参加者の並び（手番・自分・抜けた・勝ち）
  function players(v, info, extra, after) {
    const s = v.state, me = v.you;
    const row = h('div', 'uno-players');
    for (let i = 0; i < v.seats.length; i++) {
      if (!v.seats[i]) continue;
      const out = s.out && s.out[i];
      const win = s.result && (s.result.winner === i);
      const chip = h('div', 'wb-player' + (i === me ? ' me' : '') + (out ? ' out' : '') + (!s.result && i === s.turn ? ' turn' : '') + (win ? ' winner' : ''));
      if (extra) extra(chip, i);
      chip.append(h('span', 'pname', nameOf(v, i)));
      if (v.seats[i]) chip.append(h('span', 'dot ' + (v.seats[i].online ? 'on' : 'off')));
      const t = info(i);
      if (t != null && t !== '') chip.append(h('span', 'wb-count', out ? '抜けた' : t));
      if (after) after(chip, i);
      row.append(chip);
    }
    return row;
  }

  // トランプ（A=1）
  function card(c, extra = '') {
    if (!c) return h('span', 'pcard back ' + extra);
    if (c.s === 'j') { const j = h('span', `pcard joker ${extra}`); j.append(h('span', 'pc-rank', 'JOKER'), h('span', 'pc-suit', '🃏')); return j; }
    const red = c.s === 'h' || c.s === 'd';
    const e = h('span', `pcard ${red ? 'red' : 'black'} ${extra}`);
    e.append(h('span', 'pc-rank', RANK_LABEL[c.r]), h('span', 'pc-suit', SUIT_MARK[c.s]));
    return e;
  }

  // ================= ナインメンズモリス =================
  function renderMorris(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const legal = act ? morris.legalMoves(s) : [];
    const box = h('div', 'as-board-wrap');
    const S = 70, P = 35;
    const g = svg('svg', { viewBox: `0 0 ${6 * S + 2 * P} ${6 * S + 2 * P}`, class: 'mr-board' + (act ? ' active' : '') });
    const at = (i) => [P + morris.POINTS[i][1] * S, P + morris.POINTS[i][0] * S];
    g.append(svg('rect', { x: 2, y: 2, width: 6 * S + 2 * P - 4, height: 6 * S + 2 * P - 4, rx: 18, class: 'mr-bg' }));
    for (const m of morris.MILLS) {
      const [x1, y1] = at(m[0]), [x2, y2] = at(m[2]);
      g.append(svg('line', { x1, y1, x2, y2, class: 'mr-line' }));
    }
    const millSet = new Set();
    for (const m of morris.MILLS) if (m.every((j) => s.board[j] != null && s.board[j] === s.board[m[0]])) m.forEach((j) => millSet.add(j));
    const targets = new Set();
    if (L.from != null) legal.filter((m) => m.from === L.from).forEach((m) => targets.add(m.to));
    const placeable = new Set(legal.filter((m) => m.place != null).map((m) => m.place));
    const removable = new Set(legal.filter((m) => m.remove != null).map((m) => m.remove));
    const movers = new Set(legal.filter((m) => m.from != null).map((m) => m.from));
    for (let i = 0; i < 24; i++) {
      const [x, y] = at(i);
      const p = s.board[i];
      const grp = svg('g', { class: 'mr-pt' });
      grp.append(svg('circle', { cx: x, cy: y, r: 9, class: 'mr-dot' }));
      if (p != null) {
        const cls = `mr-stone p${p}` + (millSet.has(i) ? ' mill' : '') + (s.last && s.last.to === i ? ' last' : '') + (L.from === i ? ' sel' : '') + (removable.has(i) ? ' target-remove' : '') + (movers.has(i) ? ' can' : '');
        grp.append(svg('circle', { cx: x, cy: y, r: 23, class: cls }));
      } else if (placeable.has(i) || targets.has(i)) {
        grp.append(svg('circle', { cx: x, cy: y, r: 13, class: 'mr-hint' }));
      }
      if (s.last && s.last.removed === i) { const x2 = svg('text', { x, y: y + 9, class: 'mr-x' }); x2.textContent = '×'; grp.append(x2); }
      grp.append(svg('circle', { cx: x, cy: y, r: 30, class: 'mr-hit' }));
      grp.addEventListener('click', () => {
        if (!act) return;
        if (removable.has(i)) return sendMove({ remove: i });
        if (placeable.has(i)) return sendMove({ place: i });
        if (targets.has(i)) return sendMove({ from: L.from, to: i });
        if (movers.has(i)) { L.from = L.from === i ? null : i; render(); }
      });
      g.append(grp);
    }
    // 手持ちのコマ
    const hands = h('div', 'mr-hands');
    for (const p of [0, 1]) {
      const row = h('div', 'mr-hand');
      row.append(h('span', 'small', `${morris.sideNames[p]}（${nameOf(v, p)}）`));
      for (let k = 0; k < s.hand[p]; k++) row.append(h('span', `mr-mini p${p}`));
      if (!s.hand[p]) row.append(h('span', 'muted small', '全部置いた'));
      hands.append(row);
    }
    box.append(hands, g);
    if (act) box.append(h('p', 'muted small as-help', s.removing ? '赤く光っているコマを取れます' : morris.phaseOf(s, me) === 'place' ? '光っている点をタップして置きます' : 'コマをタップして選び、光った点へ動かします'));
    el.replaceChildren(box);
  }

  // ================= ヘックス =================
  function renderHex(el, v, act) {
    const s = v.state, n = s.n;
    const R = 20, w = Math.sqrt(3) * R;
    const cx = (r, c) => 30 + w * (c + r / 2) + w / 2, cy = (r) => 30 + R * 1.5 * r + R;
    const W = 60 + w * (n + (n - 1) / 2), Hh = 60 + R * 1.5 * (n - 1) + 2 * R;
    const g = svg('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'hx-board' + (act ? ' active' : '') });
    const win = new Set((s.winPath || []).map(([r, c]) => r * n + c));
    // ふち（赤: 上下、青: 左右）
    const corner = (r, c, k) => { const a = Math.PI / 180 * (60 * k - 30); return [cx(r, c) + R * Math.cos(a), cy(r) + R * Math.sin(a)]; };
    const edge = (pts, cls) => g.append(svg('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: cls }));
    edge(Array.from({ length: n }, (_, c) => [corner(0, c, 4), corner(0, c, 5)]).flat(), 'hx-edge red');
    edge(Array.from({ length: n }, (_, c) => [corner(n - 1, c, 1), corner(n - 1, c, 2)]).flat().reverse(), 'hx-edge red');
    edge(Array.from({ length: n }, (_, r) => [corner(r, 0, 3), corner(r, 0, 2)]).flat(), 'hx-edge blue');
    edge(Array.from({ length: n }, (_, r) => [corner(r, n - 1, 5), corner(r, n - 1, 0)]).flat(), 'hx-edge blue');
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const pts = Array.from({ length: 6 }, (_, k) => corner(r, c, k).join(',')).join(' ');
      const x = s.board[r][c];
      const last = s.last && s.last[0] === r && s.last[1] === c;
      const poly = svg('polygon', { points: pts, class: 'hx-cell' + (x != null ? ` p${x}` : act ? ' can' : '') + (last ? ' last' : '') + (win.has(r * n + c) ? ' win' : '') });
      if (act && x == null) poly.addEventListener('click', () => sendMove({ to: [r, c] }));
      g.append(poly);
    }
    const box = h('div', 'as-board-wrap');
    box.append(g, h('p', 'muted small as-help', '赤は上と下、青は左と右のふちを、自分の色でつなげたら勝ち'));
    el.replaceChildren(box);
  }

  // ================= チェッカー =================
  function renderCheckers(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const flip = me === 1;
    const legal = act ? checkers.legalMoves(s) : [];
    const path = L.path || [];
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const cands = legal.filter((m) => path.every((p, i) => m[i] && same(m[i], p)));
    const starts = new Set(legal.map((m) => m[0][0] * 8 + m[0][1]));
    const nexts = new Set(path.length ? cands.filter((m) => m.length > path.length).map((m) => m[path.length][0] * 8 + m[path.length][1]) : []);
    const lastPath = new Set((s.last ? s.last.path : []).map(([r, c]) => r * 8 + c));
    const board = h('div', 'ck-board' + (act ? ' active' : ''));
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const r = flip ? 7 - i : i, c = flip ? 7 - j : j;
      const cell = h('div', 'ck-sq ' + ((r + c) % 2 ? 'dark' : 'light') + (lastPath.has(r * 8 + c) ? ' last' : ''));
      const x = s.board[r][c];
      const inPath = path.some((p) => p[0] === r && p[1] === c);
      if (x && !(path.length && same(path[0], [r, c]))) cell.append(h('span', `ck-piece p${x.o}` + (x.k ? ' king' : '') + (starts.has(r * 8 + c) && !path.length ? ' can' : ''), x.k ? '♛' : ''));
      if (path.length && same(path[0], [r, c])) cell.append(h('span', `ck-piece p${me} sel` + (x && x.k ? ' king' : ''), x && x.k ? '♛' : ''));
      if (inPath && !same(path[0], [r, c])) cell.append(h('span', 'ck-step'));
      if (nexts.has(r * 8 + c)) cell.append(h('span', 'hint dot'));
      cell.onclick = () => {
        if (!act) return;
        if (nexts.has(r * 8 + c)) {
          const np = [...path, [r, c]];
          const full = legal.find((m) => m.length === np.length && m.every((p, k) => same(p, np[k])));
          const longer = legal.some((m) => m.length > np.length && np.every((p, k) => same(p, m[k])));
          if (full && !longer) return sendMove({ path: np });
          L.path = np;
          return render();
        }
        if (starts.has(r * 8 + c)) { L.path = path.length && same(path[0], [r, c]) ? null : [[r, c]]; render(); }
      };
      board.append(cell);
    }
    const box = h('div', 'as-board-wrap');
    box.append(board);
    if (act) box.append(h('p', 'muted small as-help', legal.some((m) => Math.abs(m[1][0] - m[0][0]) === 2) ? '取れるコマがあります。取る手しか指せません（続けて跳べるときは続けて選ぶ）' : 'コマを選んで、ななめ前の点へ動かします'));
    el.replaceChildren(box);
  }

  // ================= ドミノ =================
  const PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function half(n) {
    const e = h('span', 'dm-half');
    for (let k = 0; k < 9; k++) e.append(h('span', PIPS[n].includes(k) ? 'dm-pip' : 'dm-nopip'));
    return e;
  }
  function tile(t, extra = '') {
    const e = h('span', 'dm-tile ' + (t.a === t.b ? 'double ' : '') + extra);
    e.append(half(t.a), h('span', 'dm-bar'), half(t.b));
    return e;
  }
  function renderDomino(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const root = h('div', 'dm');
    root.append(players(v, (i) => `${s.handCounts[i]}枚`));
    const table = h('div', 'dm-table');
    const line = h('div', 'dm-line');
    if (!s.line.length) line.append(h('span', 'muted small', 'まだ何も置かれていません。どの牌からでも始められます'));
    s.line.forEach((t, i) => line.append(tile(t, 'flat' + (s.last && s.last.type === 'play' && s.last.id === t.id ? ' last' : ''))));
    table.append(line);
    const e = domino.ends(s);
    if (e) table.append(h('div', 'dm-ends', `左はし ${e[0]}　・　右はし ${e[1]}`));
    table.append(h('div', 'muted small', `山 ${s.boneyardCount}枚`));
    root.append(table);
    if (me >= 0 && s.hands[me] && !s.out[me]) {
      const playable = new Set(act ? domino.playable(s, me).map((t) => t.id) : []);
      const hand = h('div', 'dm-hand');
      let nk = 0;
      for (const t of s.hands[me]) {
        const b = h('button', 'dm-hand-btn' + (playable.has(t.id) ? ' playable' : '') + (L.tile === t.id ? ' sel' : ''));
        b.append(tile(t));
        b.disabled = !playable.has(t.id);
        if (playable.has(t.id) && nk < 9) hk(b, String(++nk));
        b.onclick = () => {
          const sides = domino.sidesFor(s, t);
          if (sides.length === 1 || (e && e[0] === e[1])) return sendMove({ play: t.id, side: sides[0] });
          L.tile = t.id;
          render();
        };
        hand.append(b);
      }
      root.append(h('div', 'cc-hand-title', 'あなたの牌'), hand);
      const bar = h('div', 'uno-actions');
      if (L.tile != null) {
        const l = h('button', 'btn primary', '◀ 左はしに置く'), r = h('button', 'btn primary', '右はしに置く ▶');
        hk(l, 'arrowleft');
        hk(r, 'arrowright');
        l.onclick = () => sendMove({ play: L.tile, side: 'L' });
        r.onclick = () => sendMove({ play: L.tile, side: 'R' });
        bar.append(l, r);
      }
      if (act && !playable.size) {
        const b = hk(h('button', 'btn primary', s.boneyardCount ? '山から1枚引く' : 'パス'), 'd enter');
        b.onclick = () => sendMove(s.boneyardCount ? { draw: true } : { pass: true });
        bar.append(b);
      }
      if (bar.childElementCount) root.append(bar);
    }
    const others = [...Array(s.players).keys()].filter((i) => i !== me && s.hands[i]);
    if (s.seesAll || s.result) { const p = revealPanel(v, others.map((i) => [i, s.hands[i].map((t) => tile(t, 'small'))]), 'みんなの牌'); if (p) root.append(p); }
    el.replaceChildren(root);
  }

  // ================= チャイニーズチェッカー =================
  function renderCChecker(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    // 自分の陣地が下に来るよう回す（観戦者は最初の人）
    const myHome = s.homes[me >= 0 ? me : 0];
    const rot = (k, [x, y, z]) => { let p = [x, y, z]; for (let i = 0; i < k; i++) p = [-p[2], -p[0], -p[1]]; return p; };
    // 陣地 0 は x が大きい角。画面の下（+y の向き）に来るよう回す数を探す
    const down = ([x, y, z]) => { const px = Math.sqrt(3) * (x + z / 2), py = 1.5 * z; return Math.atan2(py, px); };
    const tipIdx = ccheckers.TIPS[myHome];
    let k = 0, bestD = Infinity;
    for (let i = 0; i < 6; i++) { const a = down(rot(i, ccheckers.CELLS[tipIdx])); const d = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))); if (d < bestD) { bestD = d; k = i; } }
    const pos = ccheckers.CELLS.map((c) => { const [x, , z] = rot(k, c); return [Math.sqrt(3) * (x + z / 2), 1.5 * z]; });
    const S = 15;
    const g = svg('svg', { viewBox: `${-14.5 * S} ${-13.5 * S} ${29 * S} ${27 * S}`, class: 'cc2-board' + (act ? ' active' : '') });
    // 角の色
    s.homes.forEach((home, p) => {
      for (const t of [home, ccheckers.targetOf(home)]) for (const i of ccheckers.TRIANGLES[t]) {
        const [x, y] = pos[i];
        g.append(svg('circle', { cx: x * S, cy: y * S, r: S * 0.95, fill: ccheckers.COLORS[p], opacity: t === home ? 0.16 : 0.1 }));
      }
    });
    const reach = L.from != null ? ccheckers.reach(s.board, L.from) : new Map();
    if (s.last && s.last.path) g.append(svg('polyline', { points: s.last.path.map((i) => `${pos[i][0] * S},${pos[i][1] * S}`).join(' '), class: 'cc2-trail' }));
    ccheckers.CELLS.forEach((_, i) => {
      const [x, y] = pos[i];
      const p = s.board[i];
      const grp = svg('g');
      grp.append(svg('circle', { cx: x * S, cy: y * S, r: S * 0.42, class: 'cc2-hole' }));
      if (p != null) grp.append(svg('circle', { cx: x * S, cy: y * S, r: S * 0.62, fill: ccheckers.COLORS[p], class: 'cc2-peg' + (L.from === i ? ' sel' : '') + (act && p === me ? ' can' : '') + (s.last && s.last.path && s.last.path.at(-1) === i ? ' last' : '') }));
      if (reach.has(i)) grp.append(svg('circle', { cx: x * S, cy: y * S, r: S * 0.45, class: 'cc2-target' }));
      grp.append(svg('circle', { cx: x * S, cy: y * S, r: S * 0.85, class: 'cc2-hit' }));
      grp.addEventListener('click', () => {
        if (!act) return;
        if (reach.has(i)) return sendMove({ from: L.from, to: i });
        if (p === me) { L.from = L.from === i ? null : i; render(); }
      });
      g.append(grp);
    });
    const root = h('div', 'as-board-wrap');
    root.append(players(v, (i) => `${ccheckers.inTarget(s, i)}/10`, (chip, i) => { const sw = h('span', 'as-swatch'); sw.style.background = ccheckers.COLORS[i]; chip.prepend(sw); }));
    root.append(g);
    if (act) root.append(h('p', 'muted small as-help', 'コマを選ぶと、行ける穴が光ります。向かいの角（うすい同じ色）へ全部運ぼう'));
    el.replaceChildren(root);
  }

  // ================= ルドー =================
  const LUDO_COLORS = ['#e03131', '#2f9e44', '#f0b400', '#1c7ed6'];
  let ludoRollKey = '';
  function renderLudo(el, v, act) {
    const s = v.state, me = v.you;
    const root = h('div', 'ld');
    root.append(players(v, (i) => `${s.tokens[i].filter((p) => p === ludo.GOAL).length}/4`, (chip, i) => { const sw = h('span', 'as-swatch'); sw.style.background = LUDO_COLORS[s.colors[i]]; chip.prepend(sw); }));
    const board = h('div', 'ld-board');
    const cells = new Map();
    const put = (r, c, cls, color) => {
      const e = h('div', 'ld-cell ' + cls);
      e.style.gridRow = r + 1;
      e.style.gridColumn = c + 1;
      if (color) e.style.setProperty('--c', color);
      board.append(e);
      cells.set(`${r},${c}`, e);
      return e;
    };
    // 家（4すみ）
    [[0, 0], [0, 9], [9, 9], [9, 0]].forEach(([r, c], col) => {
      const e = h('div', 'ld-base');
      e.style.gridRow = `${r + 1} / span 6`;
      e.style.gridColumn = `${c + 1} / span 6`;
      e.style.setProperty('--c', LUDO_COLORS[col]);
      board.append(e);
    });
    ludo.TRACK.forEach(([r, c], i) => {
      const startOf = [0, 13, 26, 39].indexOf(i);
      put(r, c, 'track' + (ludo.SAFE.has(i) ? ' safe' : '') + (startOf >= 0 ? ' start' : ''), startOf >= 0 ? LUDO_COLORS[startOf] : null);
    });
    ludo.HOME_LANE.forEach((lane, col) => lane.forEach(([r, c]) => put(r, c, 'lane', LUDO_COLORS[col])));
    const center = h('div', 'ld-center');
    center.style.gridRow = '7 / span 3';
    center.style.gridColumn = '7 / span 3';
    board.append(center);
    // コマ
    const movable = new Set(act && s.rolled ? ludo.movable(s, me) : []);
    const baseSpots = [[[2, 2], [2, 4], [4, 2], [4, 4]]];
    const baseOrigin = [[0, 0], [0, 9], [9, 9], [9, 0]];
    const tokensAt = new Map();
    s.tokens.forEach((list, p) => {
      if (s.out[p]) return;
      const color = s.colors[p];
      list.forEach((pos, k) => {
        let rc;
        if (pos === -1) { const [br, bc] = baseOrigin[color]; const [dr, dc] = baseSpots[0][k]; rc = [br + dr, bc + dc, 'base']; }
        else if (pos === ludo.GOAL) rc = [7, 7, 'goal'];
        else if (pos > 50) rc = [...ludo.HOME_LANE[color][pos - 51]];
        else rc = [...ludo.TRACK[ludo.absPos(color, pos)]];
        const key = rc.slice(0, 2).join(',');
        if (!tokensAt.has(key)) tokensAt.set(key, []);
        tokensAt.get(key).push({ p, k, color, rc });
      });
    });
    for (const list of tokensAt.values()) {
      list.forEach((t, idx) => {
        const [r, c, kind] = t.rc;
        const e = h('button', 'ld-token' + (t.p === me && movable.has(t.k) ? ' can' : '') + (s.last && s.last.by === t.p && s.last.token === t.k ? ' last' : ''));
        e.style.setProperty('--c', LUDO_COLORS[t.color]);
        const off = list.length > 1 ? (idx - (list.length - 1) / 2) * 0.28 : 0;
        e.style.left = `calc(${((kind === 'base' ? c : c + 0.5) + off) * (100 / 15)}% )`;
        e.style.top = `calc(${(kind === 'base' ? r : r + 0.5) * (100 / 15)}% )`;
        if (kind === 'goal') { e.style.left = `${(7.5 + off) * (100 / 15)}%`; e.style.top = `${(7.5 + (t.color - 1.5) * 0.25) * (100 / 15)}%`; }
        e.disabled = !(t.p === me && movable.has(t.k));
        if (!e.disabled) hk(e, String(t.k + 1));
        e.onclick = () => sendMove({ token: t.k });
        board.append(e);
      });
    }
    root.append(board);
    // サイコロ
    const bar = h('div', 'ld-bar');
    const rollKey = `${v.code}:${s.history.length}:${s.dice}:${s.turn}`;
    const dice = h('div', 'ld-dice' + (s.rolled && rollKey !== ludoRollKey ? ' rolling' : ''), s.dice ? '⚀⚁⚂⚃⚄⚅'[s.dice - 1] : '🎲');
    ludoRollKey = rollKey;
    bar.append(dice);
    if (act && !s.rolled) { const b = hk(h('button', 'btn primary', 'サイコロをふる'), 'space enter'); b.onclick = () => sendMove({ roll: true }); bar.append(b); }
    else if (act && s.rolled) bar.append(h('span', 'small', `${s.dice}が出ました。光っているコマを選んでください`));
    else bar.append(h('span', 'muted small', s.result ? '' : `${nameOf(v, s.turn)} さんの番`));
    root.append(bar);
    el.replaceChildren(root);
  }

  // ================= 7ならべ =================
  function renderSevens(el, v, act) {
    const s = v.state, me = v.you;
    const root = h('div', 'sv');
    root.append(players(v, (i) => sevens.scoreOf(s, i)));
    const table = h('div', 'sv-table');
    for (const suit of ['s', 'h', 'd', 'c']) {
      const row = h('div', 'sv-row');
      const t = s.table[suit];
      for (let r = 1; r <= 13; r++) {
        if (t[r]) row.append(card({ s: suit, r }, 'small' + (s.last && s.last.card && s.last.card.s === suit && s.last.card.r === r ? ' last' : '')));
        else row.append(h('span', 'pcard empty small' + (t[r - 1] || t[r + 1] ? ' next' : '')));
      }
      table.append(row);
    }
    root.append(table);
    if (me >= 0 && s.hands[me] && !s.out[me]) {
      const ok = new Set(act ? sevens.playable(s, me).map((c) => c.id) : []);
      const hand = h('div', 'uno-hand');
      let nk = 0;
      const sorted = s.hands[me].slice().sort((a, b) => 'shdc'.indexOf(a.s) - 'shdc'.indexOf(b.s) || a.r - b.r);
      for (const c of sorted) {
        const b = h('button', 'uno-hand-card' + (ok.has(c.id) ? ' playable' : ''));
        b.append(card(c));
        b.disabled = !ok.has(c.id);
        if (ok.has(c.id) && nk < 9) hk(b, String(++nk));
        b.onclick = () => sendMove({ play: c.id });
        hand.append(b);
      }
      root.append(h('div', 'cc-hand-title', `あなたの手札（${s.hands[me].length}枚）`), hand);
      if (act) {
        const left = s.options.passes - s.passes[me];
        const b = hk(h('button', 'btn' + (left <= 0 ? ' danger' : ''), left > 0 ? `パス（あと${left}回）` : 'パス（ドボンになります）'), 'p');
        b.onclick = async () => { if (left > 0 || await choose('パスするとドボン（負け）です。いいですか？', [['yes', 'パスする'], [null, 'やめる']])) sendMove({ pass: true }); };
        const bar = h('div', 'uno-actions');
        bar.append(b);
        root.append(bar);
      }
    }
    if (s.seesAll || s.result) {
      const others = [...Array(s.players).keys()].filter((i) => i !== me && s.hands[i] && s.hands[i].length);
      const p = revealPanel(v, others.map((i) => [i, s.hands[i].map((c) => card(c, 'small'))]));
      if (p) root.append(p);
    }
    el.replaceChildren(root);
  }

  // ================= スピード =================
  let spTimer = null;
  function renderSpeed(el, v) {
    const s = v.state, me = v.you, L = local(v);
    const mine = me >= 0 ? me : 0, opp = 1 - mine;
    clearTimeout(spTimer);
    const root = h('div', 'sp');
    // まちがえたら1秒出せない（出せるカードは光らせない。自分の目で見つける）
    const penaltyLeft = me >= 0 && s.penalty ? s.penalty[me] - now() : 0;
    const side = (p, isMe) => {
      const row = h('div', 'sp-side' + (isMe ? ' me' : ''));
      row.append(h('div', 'sp-name', `${nameOf(v, p)}（${speed.sideNames[p]}）・山 ${s.deckCounts[p]}枚`));
      const f = h('div', 'sp-field');
      s.field[p].forEach((c, k) => {
        if (!isMe || me < 0 || s.phase !== 'play') { f.append(c ? card(c, 'big') : h('span', 'pcard empty big')); return; }
        const b = h('button', 'sp-card' + (L.k === k ? ' sel' : ''));
        b.append(c ? card(c, 'big') : h('span', 'pcard empty big'));
        b.disabled = !c || penaltyLeft > 0;
        if (c) hk(b, String(k + 1));
        b.onclick = () => { L.k = L.k === k ? null : k; render(); };
        f.append(b);
      });
      row.append(f);
      if (isMe && penaltyLeft > 0) row.append(h('div', 'sp-penalty', '✋ まちがい！ 1秒お休み'));
      return row;
    };
    if (penaltyLeft > 0) spTimer = setTimeout(render, penaltyLeft + 30);
    root.append(side(opp, false));
    const center = h('div', 'sp-center');
    [0, 1].forEach((pi) => {
      const top = s.piles[pi][s.piles[pi].length - 1];
      const b = h('button', 'sp-pile' + (L.k != null ? ' armed' : '') + (s.last && !s.last.miss && s.last.pile === pi && s.last.at && now() - s.last.at < 600 ? ' bump' : '')
        + (s.last && s.last.miss === me && s.last.pile === pi && now() - s.last.at < 600 ? ' miss' : ''));
      b.append(top ? card(top, 'big') : h('span', 'pcard empty big'));
      hk(b, pi === 0 ? 'arrowleft' : 'arrowright');
      b.disabled = me < 0 || s.phase !== 'play';
      b.onclick = () => {
        if (L.k == null || penaltyLeft > 0) return;
        const k = L.k;
        L.k = null;
        move({ play: k, pile: pi });
      };
      center.append(b);
    });
    root.append(center);
    root.append(side(mine, me >= 0));
    if (s.phase === 'ready') {
      const over = h('div', 'sp-over');
      if (me >= 0 && !s.ready[me]) { const b = hk(h('button', 'btn primary big', 'スタート'), 'space enter'); b.onclick = () => move({ ready: true }); over.append(b); }
      else over.append(h('div', 'sp-count small', me >= 0 ? '相手を待っています…' : '準備中'));
      root.append(over);
    } else if (s.phase === 'count') {
      const left = Math.max(0, Math.ceil((s.tickAt - now()) / 1000));
      const over = h('div', 'sp-over');
      over.append(h('div', 'sp-count', left ? String(left) : 'スピード！'));
      root.append(over);
      spTimer = setTimeout(render, 200);
    } else if (s.stuckAt) {
      root.append(h('div', 'sp-stuck', 'どちらも出せない！ 山から出しなおします…'));
    }
    if (s.phase === 'play' && me >= 0) root.append(h('p', 'muted small as-help', '自分の札をタップしてから、出す台をタップ（パソコンは 1〜4 → ← →）。台のカードと1つちがい（KとAはつながる）なら出せる。まちがえると1秒出せない！'));
    el.replaceChildren(root);
  }

  // ================= 神経衰弱 =================
  function renderMemory(el, v, act) {
    const s = v.state;
    const root = h('div', 'mm c' + s.cards.length);
    root.append(players(v, (i) => memory.scoreOf(s, i)));
    const grid = h('div', 'mm-grid n' + s.cards.length);
    s.cards.forEach((c, i) => {
      const taken = s.taken[i] != null;
      const open = s.open.includes(i);
      const b = h('button', 'mm-card' + (taken ? ' taken' : '') + (open ? ' open' : '') + (s.phase === 'show' && open ? ' miss' : '') + (s.last && s.last.match && s.last.cards.includes(i) ? ' got' : ''));
      if (taken && !s.result) b.append(h('span', 'mm-gone'));
      else b.append(card(c, ''));
      b.disabled = !act || taken || open || s.phase !== 'pick';
      b.onclick = () => move({ flip: i });
      grid.append(b);
    });
    root.append(grid);
    el.replaceChildren(root);
  }

  // ================= ブラックジャック =================
  function renderBlackjack(el, v) {
    const s = v.state, me = v.you;
    const root = h('div', 'bj');
    const dealer = h('div', 'bj-dealer');
    const dcards = h('div', 'bj-cards');
    s.dealer.forEach((c) => dcards.append(card(c, 'big')));
    const shown = s.dealer.filter(Boolean);
    dealer.append(h('div', 'bj-label', 'ディーラー' + (shown.length ? `：${s.dealer.includes(null) ? `${blackjack.total(shown)}＋？` : blackjack.total(shown)}` : '')), dcards);
    root.append(h('div', 'muted small', `第${s.round}/${s.options.rounds}ゲーム・17以上になるまでディーラーは引く`), dealer);
    const seats = h('div', 'bj-seats');
    for (let p = 0; p < s.players; p++) {
      const box = h('div', 'bj-seat' + (p === me ? ' me' : '') + (s.out[p] ? ' out' : '') + (s.result && s.result.winner === p ? ' winner' : ''));
      box.append(h('div', 'bj-name', `${nameOf(v, p)}・チップ ${s.chips[p]}`));
      const cs = h('div', 'bj-cards');
      s.hands[p].forEach((c) => cs.append(card(c, '')));
      box.append(cs);
      const info = [];
      if (s.bets[p]) info.push(`賭け ${s.bets[p]}`);
      if (s.hands[p].length) info.push(`合計 ${blackjack.total(s.hands[p])}`);
      if (s.phase === 'bet') info.push(s.bets[p] == null ? '考え中…' : '');
      else if (s.phase === 'play' && s.hands[p].length) info.push(s.done[p] ? (blackjack.total(s.hands[p]) > 21 ? 'バースト' : 'スタンド') : '考え中…');
      box.append(h('div', 'small', info.filter(Boolean).join('・')));
      if (s.outcome && s.outcome[p]) box.append(h('div', 'bj-outcome ' + (s.outcome[p].gain > 0 ? 'win' : s.outcome[p].gain < 0 ? 'lose' : ''), `${s.outcome[p].text} ${s.outcome[p].gain >= 0 ? '+' : ''}${s.outcome[p].gain}`));
      seats.append(box);
    }
    root.append(seats);
    if (me >= 0 && !s.out[me] && !s.result) {
      const bar = h('div', 'uno-actions');
      if (s.phase === 'bet' && s.bets[me] == null && s.chips[me] > 0) {
        bar.append(h('span', 'small', '賭けるチップ：'), betPicker(`bj:${v.code}:${v.gameNo}:${s.round}`, s.chips[me], (n) => move({ bet: n }), { step: blackjack.BET_STEP }));
      } else if (s.phase === 'play' && s.hands[me].length && !s.done[me]) {
        const hit = h('button', 'btn primary', 'ヒット（もう1枚）'), stand = h('button', 'btn', 'スタンド（止める）');
        hk(hit, 'h');
        hk(stand, 's');
        hit.onclick = () => move({ hit: true });
        stand.onclick = () => move({ stand: true });
        bar.append(hit, stand);
        if (s.hands[me].length === 2 && s.chips[me] >= s.bets[me]) { const d = hk(h('button', 'btn', 'ダブル'), 'd'); d.title = '賭けを2倍にして1枚だけ引く'; d.onclick = () => move({ double: true }); bar.append(d); }
      }
      if (bar.childElementCount) root.append(bar);
    }
    el.replaceChildren(root);
  }

  // ================= ラストカード =================
  const LC_SYMBOL = { skip: '⊘', rev: '⇄', '+2': '+2', wild: 'W', '+4': '+4', event: '★' };
  let lcArmed = false;
  let lcTimer = null;
  function lcCard(c, extra = '') {
    const e = h('span', `lc-card ${c.c ? 'c-' + c.c : 'wild'}${c.v === 'event' ? ' event' : ''} ${extra}`);
    e.append(h('span', 'lc-oval'), h('span', 'lc-val', LC_SYMBOL[c.v] || c.v));
    e.title = lastcard.cardName(c);
    return e;
  }
  // 手札にある、いっしょに出せる同じカード
  const lcTwins = (hand, c) => (c.c && c.v !== 'event' ? hand.filter((x) => x.id !== c.id && x.c === c.c && x.v === c.v) : []);
  async function playLc(c, armed, hand) {
    let color, more;
    if (!c.c) {
      color = await choose('色を選んでください', lastcard.COLORS.map((x) => [x, lastcard.COLOR_NAMES[x]]));
      if (!color) return;
    }
    const twins = lcTwins(hand, c);
    if (twins.length) {
      const n = await choose(`${lastcard.cardName(c)} を何枚出しますか？`, [...Array(twins.length + 1).keys()].map((i) => [String(i + 1), `${i + 1}枚`]).reverse());
      if (!n) return;
      more = twins.slice(0, Number(n) - 1).map((x) => x.id);
    }
    lcArmed = false;
    sendMove({ play: c.id, more, color, uno: armed || undefined });
  }
  function renderLastcard(el, v) {
    const s = v.state, me = v.you;
    const myTurn = me >= 0 && s.turn === me && !s.result && !s.out[me];
    const playable = me >= 0 ? lastcard.playableIds(s, me) : [];
    const myHand = me >= 0 ? s.hands[me] || [] : [];
    // まとめて出して残り1枚になれるときも「ラストカード」を言える
    const canLast = myHand.length === 2 || playable.some((id) => { const c = myHand.find((x) => x.id === id); return c && myHand.length - lcTwins(myHand, c).length <= 2; });
    if (!canLast) lcArmed = false;
    clearTimeout(lcTimer);
    const root = h('div', 'uno');
    root.append(players(v, (i) => `${s.handCounts[i]}枚`, null, (chip, i) => {
      if (!s.out[i] && s.handCounts[i] === 1) chip.append(h('span', 'uno-badge', 'ラスト'));
      if (s.thunder === i) chip.append(h('span', 'lc-thunder', '⚡雷'));
      if (s.unoPending === i && me >= 0 && me !== i && !s.out[me]) {
        const b = hk(h('button', 'btn danger small', '言ってない！'), 'c');
        b.onclick = () => move({ catchUno: i });
        chip.append(b);
      }
    }));
    const table = h('div', 'uno-table');
    const pile = h('button', 'uno-pile' + (myTurn && s.drawn == null && !s.race ? ' active' : '') + (s.drawStack > 0 ? ' stack' : ''));
    pile.append(h('span', 'uno-back', s.drawStack > 0 ? `+${s.drawStack}` : 'LAST'), h('span', 'uno-pile-count', myTurn && s.drawStack > 0 ? `まとめて${s.drawStack}枚引く` : `山札 ${s.deckCount}`));
    pile.disabled = !(myTurn && s.drawn == null && !s.race);
    pile.onclick = () => sendMove({ draw: true });
    hk(pile, 'd');
    const discard = h('div', 'uno-discard');
    discard.append(lcCard(lastcard.top(s), 'big'));
    const info = h('div', 'uno-info');
    info.append(h('span', `uno-color-chip lc-chip-${s.color}`, `場の色：${lastcard.COLOR_NAMES[s.color]}`), h('span', 'uno-dir', s.direction === 1 ? '順番 ↻' : '順番 ↺'));
    if (s.drawStack > 0) info.append(h('span', 'lc-stack', `+${s.drawStack} たまり中！`));
    table.append(pile, discard, info);
    root.append(table);
    // 早押し
    if (s.race) {
      const race = h('div', 'lc-race');
      const left = Math.max(0, Math.ceil((s.race.deadline - now()) / 1000));
      race.append(h('div', 'lc-race-title', `⚡ 早押し！（あと${left}秒）押した順に +0・+1・+2…枚`));
      if (me >= 0 && !s.out[me] && !s.race.order.includes(me)) {
        const b = hk(h('button', 'btn primary lc-press', '押す！'), 'space enter');
        b.onclick = () => move({ press: true });
        race.append(b);
      }
      race.append(h('div', 'lc-race-order', s.race.order.length ? s.race.order.map((p, i) => `${i + 1}番 ${nameOf(v, p)}（+${i}）`).join('　') : 'まだだれも押していません'));
      root.append(race);
      lcTimer = setTimeout(render, 300);
    }
    const la = s.lastAction;
    if (la && !s.result) {
      const text = la.type === 'play' ? `${nameOf(v, la.seat)} が ${lastcard.cardName(la.card)}${la.n > 1 ? ` を${la.n}枚まとめて` : ' を'}出しました`
        : la.type === 'draw' ? `${nameOf(v, la.seat)} が1枚引きました`
        : la.type === 'pass' ? `${nameOf(v, la.seat)} はパス`
        : la.type === 'caught' ? `${nameOf(v, la.by)} が ${nameOf(v, la.seat)} の言い忘れを指摘！ 2枚引きます`
        : la.type === 'event' ? `${nameOf(v, la.seat)} のイベント：${lastcard.EVENT_NAMES[la.event]}！`
        : la.type === 'stackDraw' ? `${nameOf(v, la.seat)} は重ねられず、${la.n}枚引きました`
        : la.type === 'thunder' ? `⚡ ${nameOf(v, la.seat)} に雷が落ちて${lastcard.THUNDER_DRAW}枚！`
        : la.type === 'race' ? `早押しの結果：${la.order.map((p, i) => `${nameOf(v, p)} +${i}`).join('・')}`
        : `${nameOf(v, la.seat)}：ラストカード！`;
      root.append(h('div', 'uno-last', text));
    }
    if (me >= 0 && !s.out[me] && !s.result) {
      const bar = h('div', 'uno-actions');
      if (myTurn && canLast && playable.length) {
        const arm = h('button', 'btn uno-call' + (lcArmed ? ' armed' : ''), lcArmed ? 'ラストカード！（出すときに宣言）' : '「ラストカード」と言う');
        hk(arm, 'u');
        arm.onclick = () => { lcArmed = !lcArmed; render(); };
        bar.append(arm);
      }
      if (s.unoPending === me) { const late = hk(h('button', 'btn uno-call armed', 'ラストカード！（今すぐ宣言）'), 'u'); late.onclick = () => move({ uno: true }); bar.append(late); }
      if (myTurn && s.drawn != null) { const pass = hk(h('button', 'btn', 'パス'), 'p'); pass.onclick = () => sendMove({ pass: true }); bar.append(pass); }
      if (bar.childElementCount) root.append(bar);
    }
    if (me >= 0 && !s.out[me]) {
      const hand = h('div', 'uno-hand');
      let nk = 0;
      for (const c of myHand) {
        const ok = playable.includes(c.id);
        const b = h('button', 'uno-hand-card' + (ok ? ' playable' : '') + (s.drawn === c.id ? ' drawn' : ''));
        b.append(lcCard(c));
        b.disabled = !ok;
        if (ok && nk < 9) hk(b, String(++nk));
        b.onclick = () => playLc(c, lcArmed, myHand);
        hand.append(b);
      }
      root.append(hand);
    }
    if (s.result || s.seesAll) {
      const others = [...Array(s.players).keys()].filter((i) => i !== me && s.hands[i] && s.hands[i].length);
      const p = revealPanel(v, others.map((i) => [i, s.hands[i].map((c) => lcCard(c, 'small'))]));
      if (p) root.append(p);
    }
    el.replaceChildren(root);
  }

  // ================= ぶたのしっぽ =================
  // まちがって押さないよう、1回目のタップは「選ぶ」だけ。同じカードをもう一度タップするか、「めくる／出す」ボタンで決まる
  function renderPigtail(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const sel = act ? L.sel : null; // { ring: 位置 } か { hand: カードid }
    const choose1 = (x) => {
      const same = sel && sel.ring === x.ring && sel.hand === x.hand;
      if (same) { L.sel = null; sendMove(x.ring != null ? { flip: x.ring } : { play: x.hand }); return; }
      L.sel = x;
      render();
    };
    const root = h('div', 'pg');
    root.append(players(v, (i) => `${s.handCounts[i]}枚`));
    const ring = h('div', 'pg-ring');
    const n = s.ring.length;
    s.ring.forEach((c, i) => {
      if (!c) return;
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const on = sel && sel.ring === i;
      const b = h('button', 'pg-slot' + (act ? ' can' : '') + (on ? ' sel' : ''));
      // 選んだカードは少し内側に出して大きくする
      const r = on ? 37 : 43;
      b.style.left = `${50 + Math.cos(a) * r}%`;
      b.style.top = `${50 + Math.sin(a) * r}%`;
      b.style.transform = `translate(-50%, -50%) rotate(${a + Math.PI / 2}rad)${on ? ' scale(1.5)' : ''}`;
      b.append(card(null, 'small'));
      b.disabled = !act;
      b.onclick = () => choose1({ ring: i });
      ring.append(b);
    });
    const mid = h('div', 'pg-mid');
    const pile = h('div', 'pg-pile');
    s.pile.forEach((c, k) => { const e = card(c, 'big'); e.style.transform = `rotate(${(k - s.pile.length + 1) * 9}deg)`; pile.append(e); });
    if (!s.pile.length) pile.append(h('span', 'muted small', 'からっぽ'));
    mid.append(pile, h('div', 'small', `山 ${s.pileCount}枚・輪 ${s.ringLeft}枚`));
    if (s.last && s.last.took) mid.append(h('div', 'pg-took', `${nameOf(v, s.last.by)} が ${s.last.took}枚 引き取り！`));
    ring.append(mid);
    root.append(ring);
    if (act) {
      const bar = h('div', 'uno-actions');
      if (sel) {
        // 選んだカードで決める
        const go = hk(h('button', 'btn primary pg-go', sel.ring != null ? 'このカードをめくる' : 'この手札を出す'), 'space enter');
        go.onclick = () => choose1(sel);
        const cancel = hk(h('button', 'btn', 'やめる'), 'escape');
        cancel.onclick = () => { L.sel = null; render(); };
        bar.append(go, cancel);
      } else {
        // キーボード・マウスで、輪のどれか1枚をめくる
        const flip = hk(h('button', 'btn primary', '輪からどれか1枚めくる'), 'space enter');
        const left = s.ring.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
        flip.onclick = () => sendMove({ flip: left[Math.floor(Math.random() * left.length)] });
        bar.append(flip);
      }
      root.append(bar);
    }
    if (me >= 0 && s.hands[me] && s.hands[me].length) {
      const hand = h('div', 'uno-hand pg-hand');
      let nk = 0;
      for (const c of s.hands[me]) {
        const on = sel && sel.hand === c.id;
        const b = h('button', 'uno-hand-card' + (act ? ' playable' : '') + (on ? ' sel' : ''));
        b.append(card(c));
        b.disabled = !act;
        if (act && nk < 9) hk(b, String(++nk));
        b.onclick = () => choose1({ hand: c.id });
        hand.append(b);
      }
      root.append(h('div', 'cc-hand-title', `あなたの手札（${s.hands[me].length}枚・タップで選んでから出す）`), hand);
    }
    if (act) root.append(h('p', 'muted small as-help', sel ? 'もう一度同じカードをタップするか「めくる／出す」で決定。ほかのカードをタップすると選び直し' : '輪のカードか手札をタップして選び、もう一度タップ（または下のボタン）で決定。真ん中の一番上とマークか数字が同じだと、山を全部引き取り…'));
    el.replaceChildren(root);
  }

  // ================= ババ抜き・ジジ抜き =================
  // まちがって引かないよう、1回目のタップは選ぶだけ。同じカードをもう一度タップするか「このカードを引く」で決まる
  function renderOldMaid(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const tgt = oldmaid.target(s);
    const baba = s.mode === 'baba';
    const root = h('div', 'om');
    root.append(players(v, (i) => {
      const r = s.rank.indexOf(i);
      return r >= 0 ? `${r + 1}位で抜けた` : `${s.handCounts[i]}枚`;
    }, null, (chip, i) => {
      if (!s.result && i === tgt) chip.append(h('span', 'wb-vote', '引かれる人'));
      if (s.result && i === s.loser) chip.append(h('span', 'om-lose', baba ? 'ババ' : 'ジジ'));
    }));
    // 直前に引いたもの（何を引いたかは、引いた人と引かれた人だけに見える）
    const la = s.last;
    if (la && !s.result) {
      const box = h('div', 'om-last');
      const what = la.card ? oldmaid.name(la.card) : '1枚';
      if (me === la.to) {
        if (la.card && oldmaid.isJoker(la.card)) box.append(h('div', 'om-bad', '😱 ババを引いてしまった…'));
        else if (la.pair) box.append(h('div', 'om-good', `✨ ${what} を引いてペア！ 2枚捨てた`));
        else box.append(h('div', null, `${nameOf(v, la.from)} から ${what} を引いた`));
      } else if (me === la.from) {
        if (la.card && oldmaid.isJoker(la.card)) box.append(h('div', 'om-good', '😏 ババを引かせた！'));
        else box.append(h('div', null, `${nameOf(v, la.to)} に ${what} を引かれた${la.pair ? '（ペアで捨てられた）' : ''}`));
      } else box.append(h('div', null, `${nameOf(v, la.to)} が ${nameOf(v, la.from)} から1枚引いた${la.pair ? `（ペア！ ${la.pair.map((c) => oldmaid.name(c)).join('・')} を捨てた）` : ''}`));
      root.append(box);
    }
    // 引かれる人の手札（裏向き）
    if (!s.result && tgt >= 0) {
      const area = h('div', 'om-target' + (act ? ' active' : ''));
      area.append(h('div', 'cc-hand-title', act ? `${nameOf(v, tgt)} さんの手札から1枚えらんで引こう（${s.handCounts[tgt]}枚）` : `${nameOf(v, s.turn)} さんが ${nameOf(v, tgt)} さんの手札から引いています（${s.handCounts[tgt]}枚）`));
      const row = h('div', 'om-fan');
      const faces = s.hands[tgt]; // 観戦者・抜けた人には表が見える
      for (let i = 0; i < s.handCounts[tgt]; i++) {
        const on = act && L.sel === i;
        const b = h('button', 'om-card' + (on ? ' sel' : '') + (act ? ' can' : ''));
        b.append(card(faces ? faces[i] : null));
        b.disabled = !act;
        b.onclick = () => {
          if (L.sel === i) { L.sel = null; sendMove({ draw: i }); return; }
          L.sel = i;
          render();
        };
        row.append(b);
      }
      area.append(row);
      if (act) {
        const bar = h('div', 'uno-actions');
        if (L.sel != null) {
          const go = hk(h('button', 'btn primary pg-go', 'このカードを引く'), 'space enter');
          go.onclick = () => { const i = L.sel; L.sel = null; sendMove({ draw: i }); };
          const cancel = hk(h('button', 'btn', 'やめる'), 'escape');
          cancel.onclick = () => { L.sel = null; render(); };
          bar.append(go, cancel);
        } else {
          const rnd = hk(h('button', 'btn', 'どれか1枚引く'), 'space enter');
          rnd.onclick = () => sendMove({ draw: Math.floor(Math.random() * s.handCounts[tgt]) });
          bar.append(rnd, h('span', 'muted small', 'カードをタップして選び、もう一度タップで引く'));
        }
        area.append(bar);
      }
      root.append(area);
    }
    // 捨てたペア
    const disc = h('div', 'om-discards');
    disc.append(h('span', 'muted small', `捨てたペア ${s.discards.length}組`));
    for (const pair of s.discards.slice(-3)) { const p = h('span', 'om-pair'); p.append(...pair.map((c) => card(c, 'small'))); disc.append(p); }
    root.append(disc);
    // 結果
    if (s.result) {
      const res = h('div', 'om-result');
      res.append(h('div', 'om-rank', s.rank.map((p, i) => `${i + 1}位 ${nameOf(v, p)}`).join('　')));
      if (s.loser >= 0) res.append(h('div', 'om-bad', `${nameOf(v, s.loser)} さんの負け（最後に${baba ? 'ババ' : 'ジジ'}が残った）`));
      if (!baba && s.removed) { const r = h('div', 'om-removed'); r.append(h('span', null, 'はじめに抜いておいたカード：'), card(s.removed)); res.append(r); }
      root.append(res);
    }
    // 自分の手札
    if (me >= 0 && s.hands[me] && s.hands[me].length) {
      const hand = h('div', 'uno-hand om-hand');
      for (const c of s.hands[me]) hand.append(card(c));
      const title = h('div', 'cc-hand-title om-hand-title');
      title.append(h('span', null, `あなたの手札（${s.hands[me].length}枚）`));
      if (!s.result && !s.out[me]) {
        const mix = hk(h('button', 'btn small', '🔀 混ぜる'), 's');
        mix.onclick = () => sendMove({ shuffle: true });
        title.append(mix);
      }
      root.append(title, hand);
    } else if (me >= 0 && !s.result && s.rank.includes(me)) root.append(h('div', 'om-good', `あがり！ ${s.rank.indexOf(me) + 1}位で抜けました。みんなの手札が見えます`));
    if (s.seesAll && !s.result) {
      const others = [...Array(s.players).keys()].filter((i) => i !== me && s.hands[i] && s.hands[i].length);
      const p = revealPanel(v, others.map((i) => [i, s.hands[i].map((c) => card(c, 'small'))]));
      if (p) root.append(p);
    }
    el.replaceChildren(root);
  }

  // ================= ヨット =================
  const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  function renderYacht(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const root = h('div', 'yt');
    root.append(players(v, (i) => `${yacht.totalOf(s.sheets[i])}点`));
    const dice = h('div', 'yt-dice');
    const hold = L.hold || s.held.slice();
    L.hold = hold;
    s.dice.forEach((d, i) => {
      const b = h('button', 'yt-die' + (hold[i] && s.rolls ? ' held' : '') + (s.last && s.last.type === 'roll' && s.last.rolled[i] ? ' rolled' : ''), s.rolls || s.result ? DIE[d] : '？');
      b.disabled = !(act && s.rolls > 0 && s.rolls < 3);
      hk(b, String(i + 1));
      b.onclick = () => { hold[i] = !hold[i]; render(); };
      dice.append(b);
    });
    root.append(dice);
    if (act) {
      const bar = h('div', 'uno-actions');
      if (s.rolls < 3) {
        const b = h('button', 'btn primary', s.rolls ? `残すサイコロ以外をふり直す（あと${3 - s.rolls}回）` : 'サイコロをふる');
        hk(b, 'space r');
        b.onclick = () => sendMove({ roll: true, hold: s.rolls ? hold : undefined });
        bar.append(b);
      }
      root.append(bar);
      if (s.rolls) root.append(h('p', 'muted small as-help', 'サイコロをタップすると残します（黄色）。点数表の光っているところをタップして点を書きます'));
    }
    // 点数表
    const tbl = h('table', 'yt-sheet');
    const head = h('tr');
    head.append(h('th', null, '役'));
    for (let p = 0; p < s.players; p++) head.append(h('th', p === s.turn && !s.result ? 'turn' : '', nameOf(v, p)));
    tbl.append(head);
    const row = (labelText, cell, cls = '') => {
      const tr = h('tr', cls);
      tr.append(h('td', 'yt-cat', labelText));
      for (let p = 0; p < s.players; p++) tr.append(cell(p));
      tbl.append(tr);
    };
    const catCell = (cat) => (p) => {
      const val = s.sheets[p][cat];
      if (val != null) return h('td', 'yt-val' + (s.last && s.last.type === 'score' && s.last.by === p && s.last.cat === cat ? ' last' : ''), String(val));
      if (act && p === me && s.rolls) {
        const td = h('td', 'yt-val can');
        const b = h('button', 'yt-pick', String(yacht.scoreFor(cat, s.dice)));
        b.onclick = () => sendMove({ score: cat });
        td.append(b);
        return td;
      }
      return h('td', 'yt-val empty', '');
    };
    for (const cat of yacht.UPPER) row(yacht.CAT_NAMES[cat], catCell(cat));
    row('小計（63でボーナス）', (p) => h('td', 'yt-val sub', `${yacht.upperSum(s.sheets[p])}`), 'sub');
    row('ボーナス +35', (p) => h('td', 'yt-val sub', yacht.bonusOf(s.sheets[p]) ? '35' : '−'), 'sub');
    for (const cat of yacht.CATS.slice(6)) row(yacht.CAT_NAMES[cat], catCell(cat));
    row('合計', (p) => h('td', 'yt-val total', String(yacht.totalOf(s.sheets[p]))), 'total');
    root.append(tbl);
    el.replaceChildren(root);
  }

  // ================= 花札（こいこい） =================
  const HANA = {
    // 月ごとに色と絵をちがうものにする（梅は赤い花・桜はピンクの花など、似たものが並ばないように）
    1: ['#2b8a3e', '🌲'], 2: ['#e03131', '🌺'], 3: ['#faa2c1', '🌸'], 4: ['#7048e8', '🪻'], 5: ['#4263eb', '💠'], 6: ['#ae3ec9', '🌹'],
    7: ['#c2255c', '🌿'], 8: ['#868e96', '🌾'], 9: ['#f59f00', '🌼'], 10: ['#e8590c', '🍁'], 11: ['#37b24d', '🎋'], 12: ['#5f3dc4', '🍃'],
  };
  const SPECIAL = { 0: '🦢', 8: '🎪', 28: '🌕', 40: '☂️', 44: '🦚', 4: '🦜', 12: '🐦', 16: '🌉', 20: '🦋', 24: '🐗', 29: '🪿', 32: '🍶', 36: '🦌', 41: '🕊️' };
  function hana(id, extra = '') {
    if (id == null) return h('span', 'hf-card back ' + extra);
    const c = koikoi.CARDS[id];
    const [color, icon] = HANA[c.month];
    const e = h('span', `hf-card t-${c.type}${c.tan ? ' tan-' + c.tan : ''} ${extra}`);
    e.style.setProperty('--m', color);
    e.append(h('span', 'hf-month', koikoi.MONTHS[c.month - 1]), h('span', 'hf-icon', SPECIAL[id] || icon));
    if (c.type === 'tan') e.append(h('span', 'hf-ribbon'));
    // 短冊は色も文字で出す（赤短・青短・短冊）
    const tanName = c.tan === 'aka' ? ['赤短', 'aka'] : c.tan === 'ao' ? ['青短', 'ao'] : ['短冊', 'plain'];
    e.append(c.type === 'tan' ? h('span', 'hf-type ' + tanName[1], tanName[0]) : h('span', 'hf-type', { hikari: '光', tane: '種', kasu: '' }[c.type]));
    e.title = c.name;
    return e;
  }
  function captured(ids) {
    const box = h('div', 'hf-captured');
    for (const type of ['hikari', 'tane', 'tan', 'kasu']) {
      const list = ids.filter((i) => koikoi.CARDS[i].type === type);
      if (!list.length) continue;
      const g = h('div', 'hf-group');
      list.forEach((i) => g.append(hana(i, 'mini')));
      g.append(h('span', 'hf-count', String(list.length)));
      box.append(g);
    }
    if (!box.childElementCount) box.append(h('span', 'muted small', 'まだ取った札はありません'));
    return box;
  }
  let hfAnimKey = ''; // 同じ出来事で何度もアニメーションしないように
  let hfTimer = null;
  let hfResultKey = '';
  let hfClosedKey = ''; // 最終結果をとじた試合
  // 取った札でできている役（まだなら「役なし」）
  function hfYakuLine(ids) {
    const list = koikoi.yaku(ids);
    return h('div', 'hf-yaku' + (list.length ? ' on' : ''), list.length ? `役：${list.map(([n, p]) => `${n} ${p}点`).join('・')}` : '役：まだなし');
  }
  function renderKoikoi(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    const mine = me >= 0 ? me : 0, opp = 1 - mine;
    const root = h('div', 'hf');
    root.append(h('div', 'hf-head', `${s.month}/${s.options.months}月目・親は${nameOf(v, s.oya)}・合計 ${nameOf(v, 0)} ${s.scores[0]}点 / ${nameOf(v, 1)} ${s.scores[1]}点`));
    // 相手
    const top = h('div', 'hf-side');
    const oh = h('div', 'hf-hand opp');
    (s.hands[opp] || Array(s.handCounts[opp]).fill(null)).forEach((id) => oh.append(hana(s.hands[opp] ? id : null, 'small')));
    top.append(h('div', 'hf-who', `${nameOf(v, opp)}${s.koikoi[opp] ? '（こいこい中）' : ''}`), oh, captured(s.captured[opp]), hfYakuLine(s.captured[opp]));
    root.append(top);
    // 直前に出した札・めくった札と、それで取った札（大富豪の「場」のように、何が起きたか分かるように）
    const la = s.last;
    const lastKey = la ? `${s.month}:${la.by}:${la.played}:${la.drawn}:${(la.drawGot || []).join(',')}` : '';
    const fresh = lastKey !== hfAnimKey;
    hfAnimKey = lastKey;
    const newIds = new Set();
    if (la && s.phase !== 'monthEnd') {
      const box = h('div', 'hf-last');
      box.append(h('div', 'hf-last-who', `${la.by === me ? 'あなた' : nameOf(v, la.by)} の番`));
      const row = (label, id, got, state) => {
        const r = h('div', 'hf-last-row');
        r.append(h('span', 'hf-last-label', label));
        if (id == null) { r.append(h('span', 'hf-flipping', state)); return r; }
        r.append(hana(id, fresh ? 'pop' : ''));
        if (got && got.length) {
          r.append(h('span', 'hf-arrow', '→ 取った'), ...got.slice(1).map((x) => hana(x, 'small' + (fresh ? ' pop' : ''))));
        } else if (state) r.append(h('span', 'hf-note', state));
        else { r.append(h('span', 'hf-note', '場に置いた')); newIds.add(id); }
        return r;
      };
      box.append(row('手札から', la.played, la.got));
      if (s.phase === 'flip') box.append(row('山から', null, null, '🎴 めくっています…'));
      else if (la.drawn != null) box.append(row('山から', la.drawn, la.drawGot, s.phase === 'drawPick' ? '取る札を選んでいます…' : ''));
      root.append(box);
    }
    // 場
    const field = h('div', 'hf-field');
    const sel = L.card;
    const matchFor = (id) => (id == null ? [] : s.field.filter((f) => koikoi.monthOf(f) === koikoi.monthOf(id)));
    const pickTargets = new Set(act && s.phase === 'drawPick' ? matchFor(s.drawn) : act && sel != null && matchFor(sel).length === 2 ? matchFor(sel) : []);
    const hilite = new Set(sel != null ? matchFor(sel) : []);
    let tk2 = 0;
    for (const id of s.field) {
      const b = h('button', 'hf-btn' + (pickTargets.has(id) ? ' target' : hilite.has(id) ? ' match' : '') + (newIds.has(id) ? ' new' : ''));
      if (pickTargets.has(id)) hk(b, String(++tk2));
      b.append(hana(id));
      b.disabled = !pickTargets.has(id);
      b.onclick = () => (s.phase === 'drawPick' ? sendMove({ target: id }) : sendMove({ play: sel, target: id }));
      field.append(b);
    }
    const deck = h('div', 'hf-deck' + (s.phase === 'flip' ? ' flipping' : ''));
    deck.append(hana(null), h('span', 'small', `山 ${s.deckCount}`));
    if (s.drawn != null) { deck.append(h('span', 'small', 'めくった札'), hana(s.drawn, 'drawn')); }
    const ft = h('div', 'hf-table');
    ft.append(deck, field);
    root.append(ft);
    // 自分
    const bottom = h('div', 'hf-side me');
    bottom.append(captured(s.captured[mine]), hfYakuLine(s.captured[mine]));
    if (s.hands[mine]) {
      const hand = h('div', 'hf-hand');
      let nk = 0;
      for (const id of s.hands[mine]) {
        const can = act && s.phase === 'play' && me >= 0;
        const b = h('button', 'hf-btn' + (sel === id ? ' sel' : '') + (can && matchFor(id).length ? ' has' : ''));
        b.append(hana(id));
        b.disabled = !can;
        if (can && !pickTargets.size) hk(b, String(++nk));
        b.onclick = () => {
          const m = matchFor(id);
          if (m.length === 2) { L.card = sel === id ? null : id; return render(); }
          if (sel === id || m.length !== 2) sendMove({ play: id });
        };
        hand.append(b);
      }
      bottom.append(h('div', 'hf-who', me >= 0 ? `あなた${s.koikoi[mine] ? '（こいこい中）' : ''}` : nameOf(v, mine)), hand);
    }
    root.append(bottom);
    if (act && s.phase === 'play') root.append(h('p', 'muted small as-help', sel != null ? '取る札を場から選んでください' : '手札をタップして出します（同じ月の札が光っていれば取れます）'));
    if (act && s.phase === 'koikoi') {
      const pts = koikoi.yakuPoints(s.captured[me]);
      const over = h('div', 'hf-koikoi');
      over.append(h('div', 'hf-koikoi-title', `役ができた！ ${pts}点`), h('div', 'small', koikoi.yaku(s.captured[me]).map(([n, p]) => `${n} ${p}点`).join('・')));
      const a = h('button', 'btn primary', '勝負（ここでやめる）'), b = h('button', 'btn', 'こいこい（続ける）');
      hk(a, 's');
      hk(b, 'k');
      a.onclick = () => sendMove({ stop: true });
      b.onclick = () => sendMove({ koikoi: true });
      const bar = h('div', 'uno-actions');
      bar.append(a, b);
      over.append(bar, h('div', 'muted small', 'こいこいすると、相手が役を作ったら相手の点が2倍になります'));
      root.append(over);
    }
    // 月の結果（「次の月へ」を押すまで出しておく）
    if ((s.phase === 'monthEnd' || s.result) && s.monthResult && hfClosedKey !== `${v.code}:${v.gameNo}:end`) {
      const r = s.monthResult;
      // 画面のまん中に出す（見のがさないように）。アニメーションは最初の1回だけ
      const rkey = `${v.code}:${v.gameNo}:${s.month}:${!!s.result}`;
      const first = rkey !== hfResultKey;
      hfResultKey = rkey;
      const over = h('div', 'hf-result' + (r.winner == null ? ' draw' : r.winner === me ? ' win' : ' lose') + (first ? ' pop' : ''));
      const who = r.winner == null ? '' : r.winner === me ? 'あなた' : nameOf(v, r.winner);
      over.append(h('div', 'hf-result-month', `${s.month}月目（${koikoi.MONTHS[(s.month - 1) % 12]}）の結果`));
      if (r.winner == null) {
        over.append(h('div', 'hf-result-title', '引き分け'), h('div', 'small', 'どちらも勝負しないまま、手札がなくなりました。この月は点なし'));
      } else {
        over.append(h('div', 'hf-result-title', `${who}の勝ち！ +${r.points}点`));
        over.append(h('div', 'small hf-result-how', r.how === 'hand' ? '配られた手札で役（手役）ができていました' : `${who}が役を作って「勝負」しました`));
        const list = h('ul', 'hf-result-yaku');
        for (const [n, p] of r.yaku) list.append(h('li', p ? '' : 'bonus', p ? `${n}　${p}点` : `★ ${n}`));
        over.append(list);
        if (r.cards && r.cards.length) { over.append(h('div', 'muted small', `${who}の取り札`), captured(r.cards)); }
      }
      over.append(h('div', 'hf-result-total', `合計　${nameOf(v, 0)} ${s.scores[0]}点 ／ ${nameOf(v, 1)} ${s.scores[1]}点`));
      if (s.result) {
        const t = h('table', 'hf-log');
        for (const m of s.monthLog) {
          const tr = h('tr');
          tr.append(h('td', null, `${m.month}月`), h('td', null, m.winner == null ? '引き分け' : `${nameOf(v, m.winner)} +${m.points}`), h('td', 'small', m.yaku.filter(([, p]) => p).map(([n]) => n).join('・')));
          t.append(tr);
        }
        over.append(h('div', 'muted small', 'これまでの月'), t);
        // 最後は「もう一度遊ぶ」などを押せるように、とじられる
        const close = hk(h('button', 'btn', 'とじる'), 'escape enter');
        close.onclick = () => { hfClosedKey = `${v.code}:${v.gameNo}:end`; render(); };
        over.append(close);
      } else {
        const left = Math.max(0, Math.ceil((s.tickAt - now()) / 1000));
        const last = s.month >= s.options.months;
        if (me >= 0) {
          const nx = hk(h('button', 'btn primary', last ? '最終結果を見る' : '次の月へ'), 'enter space');
          nx.onclick = () => sendMove({ next: true });
          over.append(nx);
        }
        over.append(h('div', 'muted small', `${left}秒たつと自動で${last ? '終わります' : '次の月に進みます'}`));
        clearTimeout(hfTimer);
        hfTimer = setTimeout(render, 1000); // 残り秒数を数える
      }
      const modal = h('div', 'hf-modal');
      modal.append(over);
      root.append(modal);
    }
    el.replaceChildren(root);
  }

  // ================= VSタンク =================
  let tk = null; // { el, canvas, ctx, snaps: [{t, s}], input, ... }
  function tkSetup(el) {
    const root = h('div', 'tk');
    const wrap = h('div', 'tk-wrap');
    const canvas = h('canvas', 'tk-canvas');
    canvas.width = tanks.W * 40; canvas.height = tanks.H * 40;
    wrap.append(canvas);
    const info = h('div', 'tk-info');
    const pads = h('div', 'tk-pads');
    const lpad = h('div', 'tk-stick left'), rpad = h('div', 'tk-stick right');
    lpad.append(h('div', 'tk-knob'));
    rpad.append(h('div', 'tk-knob'));
    const mineBtn = h('button', 'btn tk-mine', '💣 地雷');
    pads.append(lpad, mineBtn, rpad);
    root.append(info, wrap, pads, h('p', 'muted small as-help tk-help', 'パソコン: WASD か矢印キーで移動・マウスでねらってクリックで発射・スペースで地雷。スマホ: 左のスティックで移動、右のスティックでねらって指をはなすと発射'));
    el.replaceChildren(root);
    const state = { el, root, canvas, ctx: canvas.getContext('2d'), info, snaps: [], input: { mx: 0, my: 0, aim: null, fire: 0, mine: 0 }, keys: new Set(), sentAt: 0, dirty: false, raf: 0, fx: [] };
    const sendInput = (force) => {
      const t = performance.now();
      if (!force && t - state.sentAt < 50) { state.dirty = true; return; }
      state.sentAt = t;
      state.dirty = false;
      send({ type: 'move', move: { input: { ...state.input } } });
    };
    state.sendInput = sendInput;
    // キーボード
    const keyMove = () => {
      const k = state.keys;
      state.input.mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      state.input.my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      sendInput();
    };
    state.onKey = (e) => {
      if (!view() || view().game !== 'tanks' || e.target.closest('input, textarea')) return;
      const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
      if (!codes.includes(e.code)) return;
      e.preventDefault();
      if (e.type === 'keydown') {
        if (e.code === 'Space' && !e.repeat) { state.input.mine++; sendInput(true); return; }
        state.keys.add(e.code);
      } else state.keys.delete(e.code);
      keyMove();
    };
    addEventListener('keydown', state.onKey);
    addEventListener('keyup', state.onKey);
    // マウス: ねらう・クリックで発射
    const aimAt = (cx, cy) => {
      const v = view(), me = v && v.you;
      const s = state.snaps.at(-1)?.s;
      if (!s || me < 0 || !s.tanks[me]) return;
      const r = canvas.getBoundingClientRect();
      const x = (cx - r.left) / r.width * tanks.W, y = (cy - r.top) / r.height * tanks.H;
      state.input.aim = Math.atan2(y - s.tanks[me].y, x - s.tanks[me].x);
    };
    canvas.addEventListener('mousemove', (e) => { aimAt(e.clientX, e.clientY); sendInput(); });
    canvas.addEventListener('mousedown', (e) => { e.preventDefault(); aimAt(e.clientX, e.clientY); if (e.button === 2) state.input.mine++; else state.input.fire++; sendInput(true); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // スティック（スマホ）
    const stick = (pad, onMove, onEnd) => {
      let id = null;
      const knob = pad.firstChild;
      const pos = (e) => {
        const r = pad.getBoundingClientRect();
        let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        knob.style.transform = `translate(${dx * 50}%, ${dy * 50}%)`;
        return [dx, dy];
      };
      pad.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch { /* そのまま */ } onMove(...pos(e)); });
      pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) onMove(...pos(e)); });
      const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; onEnd(); };
      pad.addEventListener('pointerup', end);
      pad.addEventListener('pointercancel', end);
    };
    stick(lpad, (dx, dy) => { const l = Math.hypot(dx, dy); state.input.mx = l > 0.2 ? dx : 0; state.input.my = l > 0.2 ? dy : 0; sendInput(); },
      () => { state.input.mx = state.input.my = 0; sendInput(true); });
    let aimed = false;
    stick(rpad, (dx, dy) => { if (Math.hypot(dx, dy) > 0.25) { state.input.aim = Math.atan2(dy, dx); aimed = true; sendInput(); } },
      () => { state.input.fire++; aimed = false; sendInput(true); });
    mineBtn.addEventListener('click', () => { state.input.mine++; sendInput(true); });
    // 送りそびれた入力
    state.flush = setInterval(() => { if (state.dirty) sendInput(true); }, 60);
    const loop = () => { state.raf = requestAnimationFrame(loop); tkDraw(state); };
    state.raf = requestAnimationFrame(loop);
    return state;
  }
  let viewRef = null;
  const view = () => viewRef;
  function tkTeardown() {
    if (!tk) return;
    cancelAnimationFrame(tk.raf);
    clearInterval(tk.flush);
    removeEventListener('keydown', tk.onKey);
    removeEventListener('keyup', tk.onKey);
    tk = null;
  }
  function renderTanks(el, v) {
    viewRef = v;
    if (!tk || tk.el !== el || !el.contains(tk.root)) { tkTeardown(); tk = tkSetup(el); }
    const s = v.state;
    const t = performance.now();
    // 新しいラウンドになったら補間をやり直す
    if (tk.snaps.length && (tk.snaps.at(-1).s.round !== s.round || tk.snaps.at(-1).code !== v.code)) tk.snaps = [];
    tk.snaps.push({ t, s, code: v.code });
    if (tk.snaps.length > 3) tk.snaps.shift();
    // 爆発の演出を覚える
    const seen = new Set(tk.fx.map((f) => f.id));
    for (const b of s.blasts || []) if (!seen.has(b.id)) tk.fx.push({ ...b, start: t });
    tk.info.replaceChildren(players(v, (i) => `${s.wins[i]}勝`, (chip, i) => { const sw = h('span', 'as-swatch'); sw.style.background = tanks.COLORS[i]; chip.prepend(sw); }));
    tk.root.classList.toggle('spectating', v.you < 0);
  }
  function tkDraw(st) {
    if (!st.snaps.length) return;
    if (!document.body.contains(st.canvas)) { tkTeardown(); return; }
    const now2 = performance.now();
    const a = st.snaps.length > 1 ? st.snaps[st.snaps.length - 2] : st.snaps.at(-1), b = st.snaps.at(-1);
    const span = Math.max(1, b.t - a.t);
    const k = Math.min(1, (now2 - b.t) / span); // 1つ前から今への補間
    const lerp = (x, y) => x + (y - x) * k;
    const s = b.s, ps = a.s;
    const c = st.ctx, Z = 40;
    c.clearRect(0, 0, st.canvas.width, st.canvas.height);
    c.fillStyle = '#efe6cf';
    c.fillRect(0, 0, st.canvas.width, st.canvas.height);
    c.strokeStyle = 'rgba(0,0,0,.05)';
    for (let x = 0; x <= tanks.W; x++) { c.beginPath(); c.moveTo(x * Z, 0); c.lineTo(x * Z, tanks.H * Z); c.stroke(); }
    for (let y = 0; y <= tanks.H; y++) { c.beginPath(); c.moveTo(0, y * Z); c.lineTo(tanks.W * Z, y * Z); c.stroke(); }
    tanks.MAPS[s.map].forEach((row, r) => [...row].forEach((ch, col) => {
      if (ch !== '#') return;
      c.fillStyle = '#8d6e4f'; c.fillRect(col * Z, r * Z, Z, Z);
      c.fillStyle = '#a9865f'; c.fillRect(col * Z + 3, r * Z + 3, Z - 6, Z - 10);
    }));
    // 地雷
    for (const m of s.mines) {
      c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(m.x * Z, m.y * Z, tanks.MINE_R * Z, 0, Math.PI * 2); c.fill();
      c.fillStyle = m.late && Math.floor(now2 / 150) % 2 ? '#ff0000' : m.armed ? '#c92a2a' : '#888';
      c.beginPath(); c.arc(m.x * Z, m.y * Z, tanks.MINE_R * Z * 0.45, 0, Math.PI * 2); c.fill();
    }
    // 戦車
    s.tanks.forEach((t, i) => {
      const p0 = ps.tanks && ps.tanks[i] ? ps.tanks[i] : t;
      const x = lerp(p0.x, t.x) * Z, y = lerp(p0.y, t.y) * Z;
      if (!t.alive) {
        c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(x, y, tanks.TANK_R * Z, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#333'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 9, y - 9); c.lineTo(x + 9, y + 9); c.moveTo(x + 9, y - 9); c.lineTo(x - 9, y + 9); c.stroke();
        return;
      }
      c.save(); c.translate(x, y); c.rotate(t.a);
      c.fillStyle = '#333'; c.fillRect(-16, -15, 32, 6); c.fillRect(-16, 9, 32, 6);
      c.fillStyle = tanks.COLORS[i]; c.fillRect(-14, -11, 28, 22);
      c.restore();
      c.save(); c.translate(x, y); c.rotate(t.t);
      c.fillStyle = '#222'; c.fillRect(0, -3.5, 22, 7);
      c.fillStyle = tanks.COLORS[i]; c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
      c.restore();
      if (viewRef && viewRef.you === i) { c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(x, y, tanks.TANK_R * Z + 6, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
    });
    // 弾
    const prevB = new Map((ps.bullets || []).map((x) => [x.id, x]));
    for (const bl of s.bullets) {
      const p0 = prevB.get(bl.id) || bl;
      c.fillStyle = '#222'; c.beginPath(); c.arc(lerp(p0.x, bl.x) * Z, lerp(p0.y, bl.y) * Z, tanks.BULLET_R * Z * 1.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = tanks.COLORS[bl.by]; c.beginPath(); c.arc(lerp(p0.x, bl.x) * Z, lerp(p0.y, bl.y) * Z, tanks.BULLET_R * Z * 0.6, 0, Math.PI * 2); c.fill();
    }
    // 爆発
    st.fx = st.fx.filter((f) => now2 - f.start < 700);
    for (const f of st.fx) {
      const q = (now2 - f.start) / 700;
      const r = (f.small ? 0.5 : f.tank != null ? 1.1 : tanks.BLAST_R) * Z * (0.4 + q * 0.8);
      c.fillStyle = `rgba(255,${Math.round(180 - q * 120)},40,${0.8 * (1 - q)})`;
      c.beginPath(); c.arc(f.x * Z, f.y * Z, r, 0, Math.PI * 2); c.fill();
    }
    // 表示
    c.textAlign = 'center';
    c.font = 'bold 44px sans-serif';
    if (s.phase === 'count') {
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, st.canvas.width, st.canvas.height);
      c.fillStyle = '#fff'; c.fillText(`ラウンド ${s.round}`, st.canvas.width / 2, st.canvas.height / 2 - 10);
      c.font = 'bold 24px sans-serif'; c.fillText('READY…', st.canvas.width / 2, st.canvas.height / 2 + 30);
    } else if (s.phase === 'roundEnd') {
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, st.canvas.width, st.canvas.height);
      c.fillStyle = '#fff';
      const w = s.roundWinner;
      c.fillText(w == null ? '相打ち！' : `${viewRef ? nameOf(viewRef, w) : ''} の勝ち！`, st.canvas.width / 2, st.canvas.height / 2);
    }
  }

  // ================= ヒット&ブロー（ボール） =================
  function ball(c, extra = '') {
    const e = h('span', 'hbb-ball ' + extra);
    if (c == null) e.classList.add('empty');
    else e.style.setProperty('--c', hbball.COLORS[c]);
    return e;
  }
  function renderHbball(el, v, act) {
    const s = v.state, me = v.you, L = local(v);
    L.pick = L.pick || [];
    const root = h('div', 'hbb');
    root.append(players(v, (i) => `${s.guesses.filter((g) => g.by === i).length}回`));
    const secret = h('div', 'hbb-secret');
    secret.append(h('span', 'small', 'ひみつの並び：'));
    for (let i = 0; i < hbball.LEN; i++) secret.append(s.secret ? ball(s.secret[i], 'big') : h('span', 'hbb-ball big hidden', '?'));
    root.append(secret);
    const list = h('div', 'hbb-list');
    s.guesses.forEach((g, k) => {
      const row = h('div', 'hbb-row' + (g.by === me ? ' mine' : '') + (k === s.guesses.length - 1 ? ' last' : ''));
      row.append(h('span', 'hbb-who', nameOf(v, g.by)));
      const balls = h('span', 'hbb-balls');
      g.guess.forEach((c) => balls.append(ball(c)));
      row.append(balls, h('span', 'hbb-res', `${g.hit}ヒット ${g.blow}ブロー`));
      const pegs = h('span', 'hbb-pegs');
      for (let i = 0; i < g.hit; i++) pegs.append(h('span', 'hbb-peg hit'));
      for (let i = 0; i < g.blow; i++) pegs.append(h('span', 'hbb-peg blow'));
      row.append(pegs);
      list.append(row);
    });
    if (!s.guesses.length) list.append(h('p', 'muted small', 'まだだれも予想していません'));
    root.append(list);
    if (act) {
      const input = h('div', 'hbb-input');
      const slots = h('div', 'hbb-slots');
      for (let i = 0; i < hbball.LEN; i++) {
        const b = h('button', 'hbb-slot');
        b.append(ball(L.pick[i]));
        if (i === L.pick.length - 1) hk(b, 'backspace');
        b.onclick = () => { L.pick.splice(i, 1); render(); };
        slots.append(b);
      }
      const palette = h('div', 'hbb-palette');
      hbball.COLORS.forEach((_, c) => {
        const b = h('button', 'hbb-color');
        b.append(ball(c, 'big'));
        b.disabled = L.pick.length >= hbball.LEN || (!s.options.dup && L.pick.includes(c));
        b.title = hbball.COLOR_NAMES[c];
        hk(b, String(c + 1));
        b.onclick = () => { L.pick.push(c); render(); };
        palette.append(b);
      });
      const go = hk(h('button', 'btn primary', '予想する'), 'enter');
      go.disabled = L.pick.length !== hbball.LEN;
      go.onclick = () => sendMove({ guess: L.pick.slice() });
      input.append(slots, palette, go, h('p', 'muted small', '色をタップして左から並べます（並べたボールをタップで外せる）。ヒット＝色も場所も正解、ブロー＝色だけ正解'));
      root.append(input);
    }
    el.replaceChildren(root);
  }

  // ================= チンチロ =================
  // ふったサイコロは約1.2秒ころがってから止まり、出た目と役を大きく出す。最後にふった目は次の人がふるまで残す
  const CR_ROLL_MS = 1200;
  let crAnim = { key: '', until: 0 };
  let crTimer = null;
  function crDice(dice, extra = '') {
    const box = h('div', 'cr-dice ' + extra);
    dice.forEach((d) => box.append(h('span', 'cr-die', DIE[d])));
    return box;
  }
  function renderChinchiro(el, v) {
    const s = v.state, me = v.you;
    clearTimeout(crTimer);
    const root = h('div', 'cr');
    root.append(players(v, (i) => `${s.chips[i]}枚`, (chip, i) => { if (i === s.parent && !s.result) chip.prepend(h('span', 'cr-oya', '親')); }));
    root.append(h('div', 'muted small cr-head', s.result ? '' : `第${s.hand}/${s.players * s.options.laps}回・親は ${nameOf(v, s.parent)}（子が先にふって、最後に親がふります）`));
    // どんぶり: いちばん新しい出目
    const bowl = h('div', 'cr-bowl');
    const last = s.last;
    const key = last ? `${v.code}:${last.at}` : '';
    if (key && key !== crAnim.key) crAnim = { key, until: Date.now() + CR_ROLL_MS };
    const rolling = key && Date.now() < crAnim.until;
    if (last) {
      bowl.append(h('div', 'cr-who', `${nameOf(v, last.by)}（${last.by === s.parent ? '親' : '子'}）${last.tries > 1 ? `・${last.tries}回目` : ''}`));
      if (rolling) {
        bowl.append(crDice([0, 0, 0].map(() => 1 + Math.floor(Math.random() * 6)), 'rolling'));
        bowl.append(h('div', 'cr-role', 'コロコロ…'));
        crTimer = setTimeout(render, 90);
      } else {
        bowl.append(crDice(last.dice, 'landed'));
        bowl.append(h('div', `cr-role ${last.role.final ? 'big' : 'retry'} ${last.role.kind}`, last.role.final ? last.role.name : `役なし… もう一度（あと${3 - last.tries}回）`));
      }
    } else {
      bowl.append(crDice([1, 2, 3], 'idle'));
      bowl.append(h('div', 'cr-role', s.phase === 'bet' ? '子がチップを賭けています…' : `${nameOf(v, s.turn)} の番`));
    }
    root.append(bowl);
    if (s.phase === 'roll' && !rolling && (!last || last.by !== s.turn)) {
      root.append(h('div', 'cr-next', `次は ${nameOf(v, s.turn)}（${s.turn === s.parent ? '親・最後' : '子'}）がふります`));
    }
    // ふる順（子 → 親）。それぞれの出目と役、結果
    const list = h('div', 'cr-list');
    const order = s.order && s.order.length ? [...s.order, s.parent] : [...Array(s.players).keys()];
    for (const p of order) {
      if (!v.seats[p]) continue;
      const r = s.rolls[p];
      const showing = rolling && last && last.by === p; // ころがっている途中は結果を出さない
      const row = h('div', 'cr-row' + (p === me ? ' me' : '') + (p === s.turn && s.phase === 'roll' ? ' turn' : '') + (s.out[p] ? ' out' : '') + (p === s.parent ? ' oya' : ''));
      row.append(h('span', 'cr-name', `${p === s.parent ? '👑 親 ' : ''}${nameOf(v, p)}`));
      const info = h('span', 'cr-info');
      if (p !== s.parent) info.append(s.bets[p] != null ? `賭け ${s.bets[p]}` : s.phase === 'bet' && s.chips[p] > 0 && !s.out[p] ? '考え中…' : '');
      if (r && !showing) { info.append(crDice(r.dice, 'mini')); info.append(h('b', `cr-mini-role ${r.role.kind}`, r.role.name)); }
      row.append(info);
      const o = s.outcome && s.outcome[p];
      if (o && !rolling) row.append(h('span', 'cr-gain ' + (o.gain > 0 ? 'win' : o.gain < 0 ? 'lose' : ''), `${o.gain > 0 ? '+' : ''}${o.gain}${o.mult > 1 ? `（${o.mult}倍）` : ''}`));
      list.append(row);
    }
    root.append(list);
    // 操作
    if (me >= 0 && !s.out[me] && !s.result) {
      const bar = h('div', 'uno-actions');
      if (s.phase === 'bet' && me !== s.parent && s.bets[me] == null && s.chips[me] > 0) {
        bar.append(h('span', 'small', '賭けるチップ：'), betPicker(`cr:${v.code}:${v.gameNo}:${s.hand}`, s.chips[me], (n) => move({ bet: n }), { step: chinchiro.BET_STEP }));
      }
      if (s.phase === 'roll' && s.turn === me) {
        const b = hk(h('button', 'btn primary big', s.rolls[me] ? 'もう一度ふる' : 'サイコロをふる'), 'space enter');
        b.disabled = rolling || !!s.wait; // ころがっている間は待つ
        b.onclick = () => move({ roll: true });
        bar.append(b);
      }
      if (bar.childElementCount) root.append(bar);
    }
    root.append(h('p', 'muted small as-help', '役: ピンゾロ(1・1・1) 5倍 ＞ ゾロ目 3倍 ＞ シゴロ(4・5・6) 2倍 ＞ 目(6〜1) ＞ 目なし ＞ ヒフミ(1・2・3)。強い役が勝ち、ヒフミで負けると2倍払い'));
    el.replaceChildren(root);
  }

  // ================= ルーレット =================
  // ホイールは作り直さずに使い回す（回る動きが途中で止まらないように）。ほかの部分は毎回描き直す
  let rl = null;
  let rlChip = 100; // 置くチップの額
  const RL_COLOR = { red: '#d62f2f', black: '#222', green: '#1c8a43' };
  function rlBuild(el) {
    const root = h('div', 'rl');
    const top = h('div', 'rl-top');
    const wheelBox = h('div', 'rl-wheel-box');
    const R = 100, n = roulette.WHEEL.length, step = 360 / n;
    const g = svg('svg', { viewBox: '-110 -110 220 220', class: 'rl-wheel' });
    const spin = svg('g', { class: 'rl-spin' });
    roulette.WHEEL.forEach((num, i) => {
      const a0 = ((i - 0.5) * step - 90) * Math.PI / 180, a1 = ((i + 0.5) * step - 90) * Math.PI / 180;
      const p = (a, r) => `${Math.cos(a) * r},${Math.sin(a) * r}`;
      spin.append(svg('path', { d: `M0,0 L${p(a0, R)} A${R},${R} 0 0 1 ${p(a1, R)} Z`, fill: RL_COLOR[roulette.colorOf(num)], stroke: '#c9a227', 'stroke-width': 0.6 }));
      const am = (i * step - 90) * Math.PI / 180;
      const t = svg('text', { x: Math.cos(am) * 86, y: Math.sin(am) * 86, class: 'rl-num', transform: `rotate(${i * step} ${Math.cos(am) * 86} ${Math.sin(am) * 86})` });
      t.textContent = String(num);
      spin.append(t);
    });
    spin.append(svg('circle', { r: 58, fill: '#5c3b1e', stroke: '#c9a227', 'stroke-width': 3 }), svg('circle', { r: 12, fill: '#c9a227' }));
    g.append(spin, svg('polygon', { points: '-7,-112 7,-112 0,-96', class: 'rl-pointer' }));
    wheelBox.append(g);
    const info = h('div', 'rl-info');
    top.append(wheelBox, info);
    const players = h('div', 'rl-players');
    const table = h('div', 'rl-table');
    const bar = h('div', 'uno-actions rl-bar');
    const recent = h('div', 'rl-recent');
    root.append(players, top, bar, table, recent, h('p', 'muted small as-help', '置くチップを選んで、テーブルのマスをタップ（何か所でも）。数字1つは36倍、赤・黒・奇数・偶数・1〜18・19〜36は2倍、1〜12などと列は3倍（賭けた分も入れて）。0が出ると外側の賭けは外れ。'));
    el.replaceChildren(root);
    return { el, root, spin, info, players, table, bar, recent, spinKey: '', angle: 0 };
  }
  function renderRoulette(el, v) {
    const s = v.state, me = v.you;
    if (!rl || rl.el !== el || !el.contains(rl.root)) rl = rlBuild(el);
    const n = roulette.WHEEL.length, step = 360 / n;
    // ホイール: 回り始めたら、出る数が上の▼に来るよう約5秒かけて回す
    const key = s.spinAt ? `${v.code}:${s.spinAt}` : '';
    if (key && key !== rl.spinKey && (s.phase === 'spin' || s.phase === 'result')) {
      rl.spinKey = key;
      const i = roulette.WHEEL.indexOf(s.number);
      const target = Math.ceil(rl.angle / 360) * 360 + 360 * 6 - i * step; // 何周かしてから止まる
      const left = s.spinAt + roulette.SPIN_MS - 300 - now();
      rl.angle = target;
      rl.spin.style.transition = left > 200 ? `transform ${left}ms cubic-bezier(.15, .7, .1, 1)` : 'none';
      rl.spin.style.transform = `rotate(${target}deg)`;
    }
    // 結果
    rl.info.replaceChildren();
    if (s.phase === 'spin') rl.info.append(h('div', 'rl-big', '🎡 回っています…'));
    else if (s.phase === 'result' || (s.result && s.number != null)) {
      const c = roulette.colorOf(s.number);
      const big = h('div', `rl-big rl-hit ${c}`, String(s.number));
      rl.info.append(big, h('div', 'small', { red: '赤', black: '黒', green: '緑（0）' }[c]));
      const o = me >= 0 && s.outcome && s.outcome[me];
      if (o && o.bet) rl.info.append(h('div', 'rl-gain ' + (o.win > o.bet ? 'win' : o.win < o.bet ? 'lose' : ''), roulette.netText(o)));
    } else if (s.phase === 'bet') {
      const left = Math.max(0, Math.ceil((s.deadline - now()) / 1000));
      rl.info.append(h('div', 'rl-big small', `第${s.round}/${s.options.rounds}回`), h('div', 'small', `チップを置いてください（あと${left}秒）`));
    }
    // 参加者（チップ・置いた額・OK）
    rl.players.replaceChildren(players(v, (i) => `${s.chips[i]}枚${(s.phase === 'bet' || s.phase === 'spin') && roulette.staked(s, i) ? `・置いた${roulette.staked(s, i)}` : ''}`, null, (chip, i) => {
      if (s.phase === 'bet' && s.ready[i]) chip.append(h('span', 'pt-ok', 'OK'));
    }));
    // テーブル
    const mine = (spot) => s.bets.filter((b) => b.spot === spot && b.by === me).reduce((a, b) => a + b.amount, 0);
    const others = (spot) => s.bets.filter((b) => b.spot === spot && b.by !== me).reduce((a, b) => a + b.amount, 0);
    const canPlace = me >= 0 && !s.out[me] && s.phase === 'bet' && !s.result && s.chips[me] > 0;
    const amount = Math.min(rlChip, me >= 0 ? s.chips[me] : 0);
    const won = (spot) => (s.phase === 'result' || s.result) && s.number != null && roulette.payout(spot, s.number) > 0;
    const cell = (spot, text, cls, col, row, span = 1, rowSpan = 1) => {
      const b = h('button', `rl-cell ${cls}` + (won(spot) ? ' won' : ''));
      b.style.gridColumn = `${col} / span ${span}`;
      b.style.gridRow = `${row} / span ${rowSpan}`;
      b.append(h('span', 'rl-label', text));
      const m = mine(spot), o = others(spot);
      if (m) b.append(h('span', 'rl-chip mine', String(m)));
      if (o) b.append(h('span', 'rl-chip other', String(o)));
      b.disabled = !canPlace;
      b.onclick = () => move({ place: { spot, amount } });
      return b;
    };
    const grid = h('div', 'rl-grid');
    grid.append(cell('n0', '0', 'green', 1, 1, 1, 3));
    for (let c = 0; c < 12; c++) for (let r = 0; r < 3; r++) {
      const num = c * 3 + (3 - r);
      grid.append(cell(`n${num}`, String(num), roulette.colorOf(num), c + 2, r + 1));
    }
    ['c3', 'c2', 'c1'].forEach((sp, r) => grid.append(cell(sp, '2:1', 'out', 14, r + 1)));
    ['d1', 'd2', 'd3'].forEach((sp, k) => grid.append(cell(sp, roulette.OUTSIDE[sp].name, 'out', 2 + k * 4, 4, 4)));
    ['low', 'even', 'red', 'black', 'odd', 'high'].forEach((sp, k) => grid.append(cell(sp, roulette.OUTSIDE[sp].name, `out ${sp === 'red' ? 'red' : sp === 'black' ? 'black' : ''}`, 2 + k * 2, 5, 2)));
    rl.table.replaceChildren(grid);
    // 操作
    rl.bar.replaceChildren();
    if (canPlace || (me >= 0 && s.phase === 'bet' && !s.out[me] && roulette.staked(s, me))) {
      rl.bar.append(h('span', 'small', '置くチップ：'));
      [100, 200, 500, 1000].forEach((x, k) => {
        if (x > (s.chips[me] || 0) && x !== 100) return;
        const b = hk(h('button', 'btn small' + (rlChip === x ? ' primary' : ''), String(x)), String(k + 1));
        b.onclick = () => { rlChip = x; render(); };
        rl.bar.append(b);
      });
      if (roulette.staked(s, me)) { const c = hk(h('button', 'btn small ghost', '置いたチップを戻す'), 'c'); c.onclick = () => move({ clear: true }); rl.bar.append(c); }
      const ok = hk(h('button', 'btn primary' + (s.ready[me] ? ' done' : ''), s.ready[me] ? 'OK済み（待って）' : 'OK（回して！）'), 'enter');
      ok.onclick = () => move({ ready: !s.ready[me] });
      rl.bar.append(ok);
    }
    // 最近の結果
    rl.recent.replaceChildren(h('span', 'small muted', '最近の結果：'), ...(s.spins || []).slice().reverse().map((x) => h('span', `rl-mini ${roulette.colorOf(x)}`, String(x))));
    clearTimeout(rl.timer);
    if (s.phase === 'bet' && !s.result) rl.timer = setTimeout(render, 1000); // 残り時間
  }

  // Esc・右クリック: 選んでいる途中のものをやめる
  const clear = () => { ui.data = {}; lcArmed = false; };
  return { clear, renderers: {
    morris: renderMorris, hex: renderHex, checkers: renderCheckers, domino: renderDomino, ccheckers: renderCChecker, ludo: renderLudo,
    sevens: renderSevens, speed: renderSpeed, memory: renderMemory, blackjack: renderBlackjack, lastcard: renderLastcard,
    pigtail: renderPigtail, babanuki: renderOldMaid, jijinuki: renderOldMaid, yacht: renderYacht, koikoi: renderKoikoi, tanks: renderTanks, hbball: renderHbball, chinchiro: renderChinchiro, roulette: renderRoulette,
  } };
}
