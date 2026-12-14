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
    // 今狙うといい役
    const targets = yakuTargets(s, me);
    const noYaku = !menzen && !targets.some((t) => t.need === 0);
    if (noYaku) add('warn', '鳴いているのに、まだ役がありません。下の役を作らないと、あがれません');
    return { lines, rec, safe, targets };
  }

  // 今の手から、作りやすくて高い役を探す。need: あと何枚（入れかえる牌の数のめやす）、missing: 足りない牌の種類
  function yakuTargets(s, me) {
    const hand = s.hands[me] || [];
    const melds = s.melds[me];
    const menzen = melds.every((m) => m.type === 'ankan');
    const c = mj.counts(hand);
    const meldK = melds.map((m) => m.tiles.map(mj.kindOf));
    const allK = [...hand.map(mj.kindOf), ...meldK.flat()];
    const seatW = 27 + mj.seatWind(s, me), roundW = 27 + s.wind;
    const out = [];
    const push = (name, han, need, how, missing = []) => out.push({ name, han, need, how, missing });
    const op = (closed) => (menzen ? closed : closed - 1);
    // 役牌
    for (const k of [...new Set([31, 32, 33, seatW, roundW])]) {
      const has3 = c[k] >= 3 || meldK.some((ks) => ks.length >= 3 && ks.every((x) => x === k));
      const nm = mj.kindName(k);
      if (has3) push(`役牌（${nm}）`, 1, 0, `${nm}が3枚そろっているので、役はOK`);
      else if (c[k] === 2) push(`役牌（${nm}）`, 1, 1, `${nm}をもう1枚（ポンでもOK）`, [k]);
    }
    // 断么九
    if (!meldK.flat().some(isYaochu)) {
      const yao = hand.filter((t) => isYaochu(mj.kindOf(t))).length;
      push('断么九（タンヤオ）', 1, yao, yao ? `1・9・字牌（あと${yao}枚）を捨てる。鳴いてもOK` : '1・9・字牌がない。このままでOK（鳴いてもOK）');
    }
    // 混一色・清一色
    const meldSuits = new Set(meldK.flat().filter((k) => k < 27).map((k) => Math.floor(k / 9)));
    for (let su = 0; su < 3; su++) {
      if ([...meldSuits].some((x) => x !== su)) continue;
      const other = allK.filter((k) => k < 27 && Math.floor(k / 9) !== su).length;
      const honors = allK.filter((k) => k >= 27).length;
      const mine = allK.filter((k) => k < 27 && Math.floor(k / 9) === su).length;
      if (mine < 5) continue;
      const nm = SUIT_LONG[su];
      if (!meldK.flat().some((k) => k >= 27)) push('清一色', op(6), other + honors, `${nm}だけにする（ほかの牌 あと${other + honors}枚を捨てる）`);
      push('混一色', op(3), other, `${nm}と字牌だけにする（ほかの色 あと${other}枚を捨てる）`);
    }
    // 三色同順・一気通貫（順子が作れるかを数える）
    const chiK = meldK.filter((ks) => ks.length === 3 && ks[0] !== ks[1]).flat();
    const pool = mj.counts([]);
    for (const k of [...hand.map(mj.kindOf), ...chiK]) pool[k]++;
    const missingOf = (need) => { const p = pool.slice(); const miss = []; for (const k of need) { if (p[k] > 0) p[k]--; else miss.push(k); } return miss; };
    if (!meldK.some((ks) => ks[0] === ks[1])) {
      let best = null;
      for (let n = 0; n < 7; n++) {
        const miss = missingOf([0, 1, 2].flatMap((su) => [su * 9 + n, su * 9 + n + 1, su * 9 + n + 2]));
        if (!best || miss.length < best.miss.length) best = { n, miss };
      }
      if (best && best.miss.length <= 4) push('三色同順', op(2), best.miss.length, `萬子・筒子・索子で同じ ${best.n + 1}${best.n + 2}${best.n + 3} をそろえる`, best.miss);
      let bi = null;
      for (let su = 0; su < 3; su++) {
        const miss = missingOf([...Array(9).keys()].map((i) => su * 9 + i));
        if (!bi || miss.length < bi.miss.length) bi = { su, miss };
      }
      if (bi && bi.miss.length <= 4) push('一気通貫', op(2), bi.miss.length, `${SUIT_LONG[bi.su]}で 123・456・789 をそろえる`, bi.miss);
    }
    // 七対子（鳴いていないとき）
    if (menzen && !melds.length) {
      const pairs = c.filter((n) => n >= 2).length;
      if (pairs >= 4) push('七対子', 2, 6 - pairs + Math.max(0, 7 - c.filter((n) => n > 0).length), `同じ牌2枚の組を7つ（今${pairs}組）`);
    }
    // 対々和（鳴きがポン・カンだけのとき）
    if (meldK.every((ks) => ks[0] === ks[1])) {
      const trip = c.filter((n) => n >= 3).length + meldK.length;
      const pairs = c.filter((n) => n === 2).length;
      if (trip + pairs >= 4) push('対々和', 2, (4 - trip) + Math.max(0, 5 - trip - pairs), `同じ牌3枚の組を4つ（今${trip}組・2枚の組${pairs}つ）。ポンしてもOK`);
    }
    // リーチ（鳴いていなければ、テンパイすれば役になる）
    if (menzen && !s.riichi[me]) {
      const sh = mj.shanten(c, melds.length);
      const after = hand.length % 3 === 2 ? Math.max(0, sh) : sh;
      push('リーチ', 1, Math.max(0, after), 'テンパイしたら「リーチ」で役になる（鳴かないこと）');
    } else if (s.riichi[me]) push('リーチ', 1, 0, 'リーチしているので、役はOK');
    // 近い順（同じくらいなら高い役）
    out.sort((a, b) => (a.need - a.han * 0.7) - (b.need - b.han * 0.7) || b.han - a.han);
    return out.filter((t) => t.need <= 5).slice(0, 3);
  }
  function assistPanel(info) {
    const box = h('div', 'mj-assist');
    box.append(h('div', 'mj-assist-title', '🔰 アシスト'));
    if (!info.lines.length) box.append(h('div', 'muted small', 'ほかの人の番です'));
    for (const l of info.lines) box.append(h('div', 'mj-hint ' + l.tone, l.text));
    if (info.targets && info.targets.length) {
      const t = h('div', 'mj-targets');
      t.append(h('div', 'mj-assist-sub', '🎯 今狙うといい役'));
      for (const x of info.targets) {
        const row = h('div', 'mj-target');
        row.append(h('b', null, x.name), h('span', 'mj-han', `${x.han}翻`), h('span', 'mj-need' + (x.need ? '' : ' ok'), x.need ? `あと${x.need}枚` : 'できている'));
        row.append(h('div', 'small', x.how));
        if (x.missing.length) {
          const m = h('div', 'mj-missing');
          m.append(h('span', 'muted small', '足りない牌：'), ...x.missing.slice(0, 6).map((k) => kindTile(k, 'small')));
          row.append(m);
        }
        t.append(row);
      }
      box.append(t);
    }
    return box;
  }

  // ---------- 役一覧 ----------
  // [名前, 翻（門前）, 鳴いたときの翻（null は門前だけ）, 説明, 例]
  const YAKU_LIST = [
    ['1翻', [
      ['リーチ', 1, null, '鳴かずにテンパイして「リーチ」と言う（1000点を出す）。ほかに役がなくてもあがれる', ''],
      ['門前清自摸和', 1, null, '鳴かずにツモであがる', ''],
      ['役牌', 1, 1, '白・發・中、自分の風（自風）、場の風（場風）を3枚そろえる', '555z123m456p789s22p'],
      ['断么九（タンヤオ）', 1, 1, '2〜8の数字だけで作る（1・9・字牌を使わない）', '234m567p345s666s88p'],
      ['平和（ピンフ）', 1, null, '4つとも順子（123のような並び）、頭は役牌以外、待ちは両面', '234m456p678s345s99p'],
      ['一盃口', 1, null, '同じ順子を2つ（鳴かずに）', '112233m456p789s55s'],
      ['一発', 1, null, 'リーチしてから1周以内にあがる', ''],
      ['海底摸月・河底撈魚', 1, 1, '最後の1枚でツモ、または最後の捨て牌でロン', ''],
      ['嶺上開花', 1, 1, 'カン（3人麻雀は北抜きも）のあとにツモった牌であがる', ''],
    ]],
    ['2翻', [
      ['七対子', 2, null, '同じ牌2枚の組を7つ（25符）', '1199m2266p3377s11z'],
      ['三色同順', 2, 1, '萬子・筒子・索子で同じ数の順子', '123m123p123s789s55p'],
      ['一気通貫', 2, 1, '同じ色で 123・456・789', '123456789m234p55s'],
      ['混全帯么九（チャンタ）', 2, 1, 'すべての組と頭に1・9・字牌が入る', '123m789p999s111z22z'],
      ['対々和', 2, 2, '4つとも刻子（同じ牌3枚）', '222m555p888s777z33z'],
      ['三暗刻', 2, 2, '鳴かずに作った刻子が3つ', '222m555p888s345s11z'],
      ['三色同刻', 2, 2, '萬子・筒子・索子で同じ数の刻子', '777m777p777s234s55z'],
      ['小三元', 2, 2, '白・發・中のうち2つが刻子、1つが頭', '555666z77z123m456p'],
      ['混老頭', 2, 2, '1・9・字牌だけで作る', '111m999p111s777z22z'],
      ['三槓子', 2, 2, 'カンを3つ', ''],
    ]],
    ['3翻〜6翻', [
      ['混一色（ホンイツ）', 3, 2, '1つの色と字牌だけで作る', '123456m789m555z11z'],
      ['純全帯么九（ジュンチャン）', 3, 2, 'すべての組と頭に1・9が入る（字牌なし）', '123m789m123p999s11p'],
      ['二盃口', 3, null, '一盃口を2つ', '112233m556677p99s'],
      ['清一色（チンイツ）', 6, 5, '1つの色だけで作る', '123345678m789m99m'],
    ]],
    ['役満（すごく高い）', [
      ['国士無双', 13, null, '1・9・字牌13種類を1枚ずつ＋どれか1枚', '19m19p19s1234567z1m'],
      ['四暗刻', 13, null, '鳴かずに作った刻子が4つ', '111m555p999s777z22z'],
      ['大三元', 13, 13, '白・發・中をすべて刻子', '555666777z123m11p'],
      ['字一色', 13, 13, '字牌だけで作る', '111222333555z77z'],
      ['緑一色', 13, 13, '2・3・4・6・8索と發だけで作る', '223344s666s888s66z'],
      ['清老頭', 13, 13, '1と9だけで作る', '111m999m111p999p11s'],
      ['小四喜・大四喜', 13, 13, '東南西北のうち3つが刻子＋1つが頭（大四喜は4つとも刻子・ダブル役満）', '111222333z44z123m'],
      ['九蓮宝燈', 13, null, '1つの色で 1112345678999＋どれか1枚', '1112345678999m5m'],
      ['四槓子', 13, 13, 'カンを4つ', ''],
    ]],
  ];
  const specKinds = (spec) => {
    const out = [];
    for (const [, nums, su] of spec.matchAll(/(\d+)([mpsz])/g)) for (const d of nums) out.push(su === 'z' ? 26 + Number(d) : 'mps'.indexOf(su) * 9 + Number(d) - 1);
    return out;
  };
  function openYakuList() {
    const modal = h('div', 'mj-modal');
    const box = h('div', 'mj-yakulist');
    const head = h('div', 'mj-yakulist-head');
    const close = hk(h('button', 'btn small', 'とじる'), 'escape');
    head.append(h('b', null, '📖 役の一覧'), close);
    box.append(head, h('p', 'muted small', 'あがるには役が1つ以上いる（ドラは役ではない）。「鳴き」は鳴いたときの翻数（— は鳴くとつかない）。'));
    for (const [group, list] of YAKU_LIST) {
      box.append(h('div', 'mj-yaku-group', group));
      for (const [name, han, open, desc, ex] of list) {
        const row = h('div', 'mj-yaku-row');
        const top = h('div', 'mj-yaku-top');
        top.append(h('b', null, name), h('span', 'mj-han', han >= 13 ? '役満' : `${han}翻`), h('span', 'muted small', open == null ? '鳴き —' : han >= 13 ? '' : `鳴き ${open}翻`));
        row.append(top, h('div', 'small', desc));
        if (ex) { const t = h('div', 'mj-yaku-ex'); specKinds(ex).forEach((k) => t.append(kindTile(k, 'small'))); row.append(t); }
        box.append(row);
      }
    }
    modal.append(box);
    const done = () => modal.remove();
    close.onclick = done;
    modal.onclick = (e) => { if (e.target === modal) done(); };
    document.body.append(modal);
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
    const yl = hk(h('button', 'btn small', '📖 役一覧'), 'y');
    yl.onclick = openYakuList;
    info.append(yl);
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
