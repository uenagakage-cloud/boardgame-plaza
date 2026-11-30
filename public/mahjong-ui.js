// 麻雀の画面（4人・3人とも）
// 手牌は1回タップで選び、もう一度タップで捨てる（まちがって捨てないように）。リーチは「リーチ」を押してから捨てる牌を選ぶ。
import * as mj from './games/mahjong.js';

const NUM_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SUIT_CHAR = ['萬', '筒', '索'];

export function mahjongRenderer({ h, hk, sendMove, now, render }) {
  let sel = null;      // 選んでいる牌
  let riichiMode = false;
  let key = '';
  let timer = null;

  // 牌1枚。t は牌の番号（null なら裏）
  function tile(t, extra = '') {
    if (t == null) return h('span', 'mj-tile back ' + extra);
    const k = mj.kindOf(t);
    if (k < 27) {
      const s = Math.floor(k / 9), n = k % 9;
      const e = h('span', `mj-tile s${s} ${extra}`);
      e.append(h('b', null, s === 0 ? NUM_KANJI[n] : String(n + 1)), h('i', null, SUIT_CHAR[s]));
      e.title = mj.kindName(k);
      return e;
    }
    const e = h('span', `mj-tile z z${k - 27} ${extra}`);
    e.append(h('b', null, k === 31 ? '' : mj.kindName(k)));
    e.title = mj.kindName(k);
    return e;
  }
  const kindTile = (k, extra) => tile(k * 4, extra);
  const nameOf = (v, p) => v.seats[p]?.name || '?';
  const windOf = (s, p) => mj.WINDS[mj.seatWind(s, p)];

  // ---------- アシスト（初心者向けのヒント。ON/OFF はこの端末に覚える） ----------
  let assistOn = true;
  try { assistOn = localStorage.getItem('mjAssist') !== '0'; } catch { /* そのまま */ }
  const isYaochu = (k) => k >= 27 || k % 9 === 0 || k % 9 === 8;
  const SUIT_LONG = ['萬子', '筒子', '索子'];
  // 今の自分の手で、何をしたらいいか・どの役を狙えるか
  function assistInfo(v) {
    const s = v.state, me = v.you;
    if (me < 0 || s.result || s.phase === 'result' || s.out[me]) return null;
    const hand = s.hands[me] || [];
    const melds = s.melds[me];
    const mc = melds.length;
    const menzen = melds.every((m) => m.type === 'ankan');
    const lines = [];
    const add = (tone, text) => lines.push({ tone, text });
    let rec = null;
    // リーチしている人に安全な牌（その人がもう捨てた牌＝現物）
    const riichers = [...Array(s.players).keys()].filter((p) => p !== me && s.riichi[p]);
    const safe = new Set();
    if (riichers.length) {
      const sets = riichers.map((p) => new Set(s.rivers[p].map((r) => mj.kindOf(r.id))));
      for (let k = 0; k < 34; k++) if (sets.every((x) => x.has(k))) safe.add(k);
      add('warn', `${riichers.map((p) => nameOf(v, p)).join('・')} がリーチ中！ 「安全」の印がある牌（リーチした人がもう捨てた牌）なら、その人にロンされません`);
    }
    const seatW = 27 + mj.seatWind(s, me), roundW = 27 + s.wind;
    const yakuhai = (k) => k >= 31 || k === seatW || k === roundW;
    // 鳴き・ロン
    if (s.phase === 'claim' && s.claim && s.claim.mine && !s.claim.answered) {
      const ch = s.claim.mine, k = mj.kindOf(s.claim.tile);
      if (ch.ron) add('good', 'ロンであがれます！ 「ロン！」を押そう');
      else if (ch.pon && yakuhai(k)) add('good', `ポンすると「${mj.kindName(k)}」の役牌（1翻）がつきます。鳴いても役があるので、ポンがおすすめ`);
      else if (menzen) add('info', '鳴くとリーチができなくなり、役（役牌・断么九など）がないとあがれなくなります。迷ったら「パス」');
      else add('info', '鳴くと手は早く進みますが、役があるか確かめよう。迷ったら「パス」');
      return { lines, rec, safe };
    }
    const myTurn = s.phase === 'play' && s.turn === me;
    if (myTurn) {
      if (s.canTsumo) add('good', 'ツモであがれます！ 「ツモ！」を押そう');
      if (s.canKita) add('good', '北があります。「北抜き」を押すと、北がドラ1つになって代わりの牌をツモれる');
      if (s.riichi[me]) { add('info', 'リーチ中は、ツモった牌をそのまま捨てます（「ツモ切り」）。あがれるときは「ツモ！」'); return { lines, rec, safe }; }
      const best = mj.suggestDiscard(hand, mc);
      if (best) {
        rec = best.t;
        const name = mj.tileName(best.t);
        if (best.sh === 0) {
          const ws = mj.waits(mj.counts(hand.filter((x) => x !== best.t)), mc);
          add('good', `「${name}」を捨てるとテンパイ！ 待ちは ${ws.map(mj.kindName).join('・')}`);
          if ((s.riichiIds || []).includes(best.t)) add('good', 'リーチできます。「リーチ」を押して、光っている牌を捨てよう（1000点を出すと、役がなくてもあがれる）');
          else if (!menzen) add('info', '鳴いているのでリーチはできません。役があるか確かめよう');
        } else {
          add('info', `おすすめは「${name}」を捨てること（「おすすめ」の印）。あと${best.sh}枚そろうとテンパイ。手が進む牌は ${best.kinds.length}種類・${best.ukeire}枚`);
        }
      }
    } else if (s.phase === 'play' && hand.length % 3 === 1) {
      const c = mj.counts(hand);
      const sh = mj.shanten(c, mc);
      if (sh === 0) {
        const ws = mj.waits(c, mc);
        add('good', `テンパイ中！ 待ちは ${ws.map(mj.kindName).join('・')}`);
        if (ws.some((k) => (s.discarded[me] || []).includes(k))) add('warn', 'ふりテン（自分の捨て牌に待ちの牌がある）なので、ロンはできません。ツモならあがれます');
      } else add('info', `あと${sh}枚そろうとテンパイ`);
    }
    // 狙える役
    const c = mj.counts(hand);
    const allK = [...hand.map(mj.kindOf), ...melds.flatMap((m) => m.tiles.map(mj.kindOf))];
    const yakuK = [...new Set([31, 32, 33, seatW, roundW])];
    const have3 = yakuK.filter((k) => c[k] >= 3 || melds.some((m) => m.type !== 'chi' && mj.kindOf(m.tiles[0]) === k));
    const pairs2 = yakuK.filter((k) => c[k] === 2 && !have3.includes(k));
    if (have3.length) add('tip', `${have3.map(mj.kindName).join('・')} が3枚あるので、役（役牌）はもうOK`);
    else if (pairs2.length) add('tip', `${pairs2.map(mj.kindName).join('・')} が2枚：もう1枚（ポンでもOK）で役牌の役がつく`);
    const yao = allK.filter(isYaochu).length;
    const meldYao = melds.some((m) => m.tiles.some((t) => isYaochu(mj.kindOf(t))));
    let tanyao = false;
    if (!meldYao && yao === 0) { tanyao = true; add('tip', '1・9・字牌がない形：このままなら断么九（タンヤオ）で役がつく。鳴いてもOK'); }
    else if (!meldYao && yao <= 3) { tanyao = true; add('tip', `断么九（タンヤオ）を狙える：1・9・字牌（${yao}枚）を先に捨てよう`); }
    const bySuit = [0, 1, 2].map((su) => allK.filter((k) => k < 27 && Math.floor(k / 9) === su).length);
    const honors = allK.filter((k) => k >= 27).length;
    const top = bySuit.indexOf(Math.max(...bySuit));
    const otherSuits = allK.length - bySuit[top] - honors;
    let itsu = false;
    if (otherSuits <= 3 && bySuit[top] >= 7) {
      itsu = true;
      add('tip', honors === 0 && otherSuits <= 2
        ? `${SUIT_LONG[top]}が多い：${SUIT_LONG[top]}だけで集めると清一色（6翻）！ ほかの牌（${otherSuits}枚）を捨てよう`
        : `${SUIT_LONG[top]}と字牌を集めて混一色（3翻）を狙える：ほかの色の牌（${otherSuits}枚）を捨てよう`);
    }
    const pairCount = c.filter((n) => n >= 2).length;
    if (menzen && mc === 0 && pairCount >= 5) add('tip', `同じ牌2枚の組が${pairCount}組：七対子（2枚ずつ×7組）も狙える`);
    if (!have3.length && menzen && !s.riichi[me]) add('tip', 'まだ鳴いていないので、テンパイしたらリーチすれば役がつく');
    if (!menzen && !have3.length && !tanyao && !itsu) add('warn', '鳴いているのに役がありません。役牌・断么九・混一色などを作らないと、あがれません');
    return { lines, rec, safe };
  }
  function assistPanel(info) {
    const box = h('div', 'mj-assist');
    box.append(h('div', 'mj-assist-title', '🔰 アシスト'));
    if (!info.lines.length) box.append(h('div', 'muted small', 'ほかの人の番です'));
    for (const l of info.lines) box.append(h('div', 'mj-hint ' + l.tone, l.text));
    return box;
  }

  function meldsView(ms) {
    const box = h('div', 'mj-melds');
    for (const m of ms) {
      const g = h('span', 'mj-meld');
      m.tiles.forEach((t, i) => g.append(m.type === 'ankan' && (i === 0 || i === 3) ? tile(null, 'small') : tile(t, 'small' + (t === m.called ? ' called' : ''))));
      box.append(g);
    }
    return box;
  }

  function seatPanel(v, p, me) {
    const s = v.state;
    const box = h('div', 'mj-seat' + (p === me ? ' me' : '') + (!s.result && s.turn === p && s.phase === 'play' ? ' turn' : ''));
    const head = h('div', 'mj-seat-head');
    head.append(h('span', 'mj-wind' + (p === s.dealer ? ' dealer' : ''), windOf(s, p)), h('b', null, nameOf(v, p)), h('span', 'mj-pts', `${s.points[p]}点`));
    if (s.riichi[p]) head.append(h('span', 'mj-riichi', 'リーチ'));
    if (s.kita && s.kita[p].length) head.append(h('span', 'mj-kita', `北×${s.kita[p].length}`));
    if (s.out[p]) head.append(h('span', 'muted small', '（抜けた）'));
    if (p !== me) head.append(h('span', 'muted small', `手牌 ${s.handCounts[p]}枚`));
    box.append(head);
    const river = h('div', 'mj-river');
    for (const r of s.rivers[p]) river.append(tile(r.id, 'small' + (r.riichi ? ' sideways' : '') + (r.taken ? ' taken' : '')));
    if (s.phase === 'claim' && s.claim && s.claim.from === p && river.lastChild) river.lastChild.classList.add('last');
    box.append(river);
    if (s.melds[p].length) box.append(meldsView(s.melds[p]));
    return box;
  }

  function resultView(v) {
    const s = v.state, r = s.handResult;
    const box = h('div', 'mj-result');
    if (r.type === 'win') {
      for (const w of r.wins) {
        const card = h('div', 'mj-win');
        card.append(h('div', 'mj-win-title', `${nameOf(v, w.seat)} ${w.from < 0 ? 'ツモ' : `ロン（${nameOf(v, w.from)} から）`}`));
        const hand = h('div', 'mj-hand small');
        const ids = w.from < 0 ? w.hand.filter((t) => t !== w.tile) : w.hand;
        ids.slice().sort((a, b) => a - b).forEach((t) => hand.append(tile(t)));
        hand.append(tile(w.tile, 'win'));
        card.append(hand);
        if (w.melds.length) card.append(meldsView(w.melds));
        const list = h('ul', 'mj-yaku');
        for (const [name, n] of w.yaku) list.append(h('li', null, w.yakuman ? `${name}${n > 1 ? `（${n}倍）` : ''}` : `${name} ${n}翻`));
        card.append(list, h('div', 'mj-score', w.yakuman ? `${w.limit} ${w.points}点` : `${w.han}翻 ${w.fu}符${w.limit ? ` ${w.limit}` : ''}　${w.points}点`));
        box.append(card);
      }
    } else {
      box.append(h('div', 'mj-win-title', `流局（テンパイ：${r.tenpai.length ? r.tenpai.map((p) => nameOf(v, p)).join('・') : 'なし'}）`));
      for (const p of r.tenpai) if (s.hands[p]) {
        const hand = h('div', 'mj-hand small');
        s.hands[p].forEach((t) => hand.append(tile(t)));
        box.append(h('div', 'muted small', nameOf(v, p)), hand);
      }
    }
    if (s.uraInd) {
      const ura = h('div', 'mj-dora');
      ura.append(h('span', 'muted small', '裏ドラ表示牌'), ...s.uraInd.map((t) => tile(t, 'small')));
      box.append(ura);
    }
    const d = h('div', 'mj-deltas');
    r.deltas.forEach((x, p) => d.append(h('span', x > 0 ? 'plus' : x < 0 ? 'minus' : '', `${nameOf(v, p)} ${x > 0 ? '+' : ''}${x}`)));
    box.append(d);
    return box;
  }

  function renderMahjong(el, v) {
    const s = v.state, me = v.you;
    const base = me >= 0 ? me : 0;
    const k = `${v.code}:${v.gameNo}:${s.handNo}:${s.turn}:${s.phase}:${s.hands[base] ? s.hands[base].length : 0}`;
    if (k !== key) { key = k; sel = null; riichiMode = false; }
    clearTimeout(timer);
    const root = h('div', 'mj');

    // 局の情報とドラ
    const info = h('div', 'mj-info');
    info.append(h('b', null, `${mj.WINDS[s.wind]}${s.dealer + 1}局`), h('span', null, `${s.honba}本場`), h('span', null, `供託 ${s.sticks}本`), h('span', null, `残り ${s.wallCount}枚`));
    const dora = h('span', 'mj-dora');
    dora.append(h('span', 'muted small', 'ドラ表示牌'), ...s.doraInd.map((t) => tile(t, 'small')));
    info.append(dora);
    if (me >= 0) {
      const sw = hk(h('button', 'btn small mj-assist-btn' + (assistOn ? ' primary' : ''), `🔰 アシスト ${assistOn ? 'ON' : 'OFF'}`), 'h');
      sw.title = '初心者向けのヒント（おすすめの捨て牌・狙える役など）を出す／出さない';
      sw.onclick = () => { assistOn = !assistOn; try { localStorage.setItem('mjAssist', assistOn ? '1' : '0'); } catch { /* そのまま */ } render(); };
      info.append(sw);
    }
    root.append(info);
    const assist = assistOn ? assistInfo(v) : null;

    // ほかの3人（下家・対面・上家の順）と自分
    const table = h('div', 'mj-table');
    // 4人: 対面・上家・下家、3人: 上家・下家
    for (const d of s.players === 3 ? [2, 1] : [2, 3, 1]) table.append(seatPanel(v, (base + d) % s.players, me));
    root.append(table);

    if (s.result) {
      const end = h('div', 'mj-result');
      end.append(h('div', 'mj-win-title', '終局'), h('div', 'mj-rank', s.ranking.map((p, i) => `${i + 1}位 ${nameOf(v, p)} ${s.points[p]}点`).join('　')));
      root.append(end);
    } else if (s.phase === 'result' && s.handResult) {
      root.append(resultView(v));
      const bar = h('div', 'mj-actions');
      const left = Math.max(0, Math.ceil((s.tickAt - now()) / 1000));
      if (me >= 0 && me === v.hostSeat) {
        const next = hk(h('button', 'btn primary', `次の局へ（${left}秒）`), 'enter space');
        next.onclick = () => sendMove({ next: true });
        bar.append(next);
      } else bar.append(h('span', 'muted', `まもなく次の局へ（${left}秒）`));
      root.append(bar);
      timer = setTimeout(render, 1000);
    }

    // 鳴き・ロン
    if (s.phase === 'claim' && s.claim && s.claim.mine && !s.claim.answered && me >= 0) {
      const c = s.claim.mine;
      const box = h('div', 'mj-claim');
      const left = Math.max(0, Math.ceil((s.claim.deadline - now()) / 1000));
      const head = h('div', 'mj-claim-head');
      head.append(h('span', null, `${nameOf(v, s.claim.from)} の捨て牌`), tile(s.claim.tile), h('span', 'muted small', `あと${left}秒`));
      box.append(head);
      const bar = h('div', 'mj-actions');
      if (c.ron) { const b = hk(h('button', 'btn danger big', 'ロン！'), 'r'); b.onclick = () => sendMove({ ron: true }); bar.append(b); }
      if (c.pon) { const b = hk(h('button', 'btn primary', 'ポン'), 'p'); b.onclick = () => sendMove({ pon: true }); bar.append(b); }
      if (c.kan) { const b = hk(h('button', 'btn primary', 'カン'), 'k'); b.onclick = () => sendMove({ kan: true }); bar.append(b); }
      if (c.chi) for (const pair of c.chi) {
        const b = h('button', 'btn primary mj-chi');
        b.append('チー ', ...[...pair, s.claim.tile].sort((a, b2) => a - b2).map((t) => tile(t, 'small')));
        b.onclick = () => sendMove({ chi: pair });
        bar.append(b);
      }
      const pass = hk(h('button', 'btn', 'パス'), 'escape n');
      pass.onclick = () => sendMove({ pass: true });
      bar.append(pass);
      box.append(bar);
      root.append(box);
      timer = setTimeout(render, 1000);
    } else if (s.phase === 'claim' && s.claim) {
      root.append(h('div', 'muted small mj-wait', s.claim.waiting.length ? `${s.claim.waiting.map((p) => nameOf(v, p)).join('・')} が考えています…` : ''));
    }

    // 自分
    if (me >= 0) {
      if (assist) root.append(assistPanel(assist));
      root.append(seatPanel(v, me, me));
      const myTurn = !s.result && s.phase === 'play' && s.turn === me;
      const hand = s.hands[me] || [];
      const riichiIds = v.state.riichiIds || [];
      const bar = h('div', 'mj-actions');
      if (myTurn) {
        if (s.canTsumo) { const b = hk(h('button', 'btn danger big', 'ツモ！'), 't'); b.onclick = () => sendMove({ tsumo: true }); bar.append(b); }
        if (riichiIds.length && !s.riichi[me]) {
          const b = hk(h('button', 'btn' + (riichiMode ? ' primary' : ''), riichiMode ? 'リーチ：捨てる牌を選ぶ（やめる）' : 'リーチ'), 'q');
          b.onclick = () => { riichiMode = !riichiMode; sel = null; render(); };
          bar.append(b);
        }
        if (s.canKita) { const b = hk(h('button', 'btn primary', '北抜き'), 'f'); b.onclick = () => sendMove({ kita: true }); bar.append(b); }
        for (const kk of s.kanKinds || []) {
          const b = h('button', 'btn');
          b.append('カン ', kindTile(kk, 'small'));
          b.onclick = () => sendMove({ kan: kk });
          bar.append(b);
        }
        if (s.riichi[me] && s.drawn != null) { const b = hk(h('button', 'btn primary', 'ツモ切り'), 'enter space'); b.onclick = () => sendMove({ discard: s.drawn }); bar.append(b); }
      }
      if (bar.childElementCount) root.append(bar);
      const handBox = h('div', 'mj-hand');
      const rest = hand.filter((t) => t !== s.drawn).sort((a, b) => a - b);
      const make = (t, drawn) => {
        const allowed = myTurn && (s.riichi[me] ? t === s.drawn : !riichiMode || riichiIds.includes(t));
        const b = h('button', 'mj-pick' + (sel === t ? ' sel' : '') + (drawn ? ' drawn' : '') + (allowed ? ' can' : '')
          + (assist && assist.rec === t ? ' rec' : ''));
        b.append(tile(t));
        if (assist && assist.rec === t) b.append(h('span', 'mj-tag rec', 'おすすめ'));
        else if (assist && assist.safe.has(mj.kindOf(t))) b.append(h('span', 'mj-tag safe', '安全'));
        b.disabled = !allowed;
        b.onclick = () => {
          if (sel === t) { sel = null; sendMove(riichiMode ? { discard: t, riichi: true } : { discard: t }); return; }
          sel = t;
          render();
        };
        return b;
      };
      rest.forEach((t) => handBox.append(make(t, false)));
      if (s.drawn != null && hand.includes(s.drawn)) handBox.append(make(s.drawn, true));
      root.append(handBox);
      if (myTurn && !s.riichi[me]) root.append(h('p', 'muted small', riichiMode ? '光っている牌を捨てるとリーチ（もう一度タップで決定）' : '捨てる牌をタップで選び、もう一度タップで捨てる'));
    }
    el.replaceChildren(root);
  }

  return { renderers: { mahjong: renderMahjong, sanma: renderMahjong }, clear: () => { sel = null; riichiMode = false; } };
}
