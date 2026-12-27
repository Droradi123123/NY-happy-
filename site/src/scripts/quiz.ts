/**
 * The two games of the magazine (QuizTrivia.astro, QuizSort.astro). Each panel carries its quiz as JSON ([data-cfg]).
 * Nothing about the player is kept: a finished game sends its score and time, or its house, and that is all.
 * GA events, each with quiz_id: quiz_challenge_open, quiz_start, quiz_q5, quiz_q10, quiz_finish, quiz_share (method).
 */
type Any = any;
const HEADER = 68;
const FONT = '"Bricolage Grotesque Variable", "Bricolage Grotesque", system-ui, sans-serif';
const fmt = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const shuffle = <T,>(a: T[]) => { for (let j = a.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); [a[j], a[k]] = [a[k], a[j]]; } return a; };
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

function panel(root: HTMLElement) {
  const Q: Any = JSON.parse(root.querySelector('[data-cfg]')!.textContent!);
  const $ = (s: string) => root.querySelector(s) as Any;
  const ev = (name: string, p: Any = {}) => (window as Any).gtag?.('event', name, { quiz_id: Q.id, ...p });
  const show = (k: string) => {
    root.querySelectorAll<HTMLElement>('[data-s]').forEach((e) => { e.hidden = e.dataset.s !== k; });
    root.dataset.state = k;
    document.documentElement.classList.toggle('quiz-on', k === 'play'); // nothing may cover or interrupt a game
  };
  const toTop = () => { const y = root.getBoundingClientRect().top + scrollY - HEADER; if (Math.abs(scrollY - y) > 40) scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }); };
  const submit = (fn: string, body: Any): Promise<Any> => fetch(`${Q.api.url}/${fn}`, { method: 'POST', headers: { apikey: Q.api.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  /** the share row: the phone's own sheet first, then WhatsApp, the link, and the story picture */
  const shareRow = (get: () => { text: string; link: string; tag: Any }, file: string, picture: (done: (b: Blob | null) => void) => void) => {
    const say = (b: HTMLElement, t: string) => { const l = b.querySelector('span') ?? b; b.dataset.t ??= l.textContent!; l.textContent = t; setTimeout(() => { l.textContent = b.dataset.t!; }, 2200); };
    const copy = (b: HTMLElement, text: string) => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('no clipboard'))).then(() => say(b, 'Copied'), () => { prompt('Copy this:', text); });
    $('[data-share]').onclick = (e: Any) => {
      const r = get(); const b = e.currentTarget;
      ev('quiz_share', { method: 'share' in navigator ? 'native' : 'copy_result', ...r.tag });
      if ('share' in navigator) (navigator as Any).share({ text: r.text }).catch((x: Any) => { if (x?.name !== 'AbortError') copy(b, r.text); });
      else copy(b, r.text);
    };
    $('[data-wa]').onclick = (e: Any) => { const r = get(); e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(r.text)}`; ev('quiz_share', { method: 'whatsapp', ...r.tag }); };
    $('[data-copy]').onclick = (e: Any) => { const r = get(); ev('quiz_share', { method: 'copy', ...r.tag }); copy(e.currentTarget, r.link); };
    $('[data-pic]').onclick = () => {
      ev('quiz_share', { method: 'picture', ...get().tag });
      picture((blob) => {
        if (!blob) return;
        const f = new File([blob], file, { type: 'image/png' });
        if (navigator.canShare?.({ files: [f] }) && /Android|iPhone|iPad/.test(navigator.userAgent)) navigator.share({ files: [f] }).catch(() => {});
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      });
    };
  };
  /** 1 to 4 or A to D answer the open question */
  const keys = (isOpen: () => boolean) => addEventListener('keydown', (e) => {
    if (!isOpen() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
    const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (e.key.length === 1 && k >= 0) (root.querySelectorAll('.hq-a')[k] as HTMLElement | undefined)?.click();
  });
  return { Q, $, ev, show, toTop, submit, shareRow, keys };
}
/** a 1080x1920 canvas with centered text that shrinks to fit */
function story() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const x = c.getContext('2d')!; x.textAlign = 'center'; (x as Any).direction = 'ltr';
  const t = (s: string, y: number, weight: number, size: number, col: string, max = 940) => {
    let z = size; do { x.font = `${weight} ${z}px ${FONT}`; z -= 4; } while (x.measureText(s).width > max && z > 24);
    x.fillStyle = col; x.fillText(s, 540, y);
  };
  return { c, x, t };
}

export function trivia(root: HTMLElement) {
  const { Q, $, ev, show, toTop, submit, shareRow, keys } = panel(root);
  const N: number = Q.questions.length; const LET = ['A', 'B', 'C', 'D'];
  let timed = true; let i = 0; let right: boolean[] = []; let picks: (string | null)[] = []; let spent = 0; let t0 = 0; let raf = 0; let open = false; let wait: Any; let runs = 0;
  let vs: { s: number; t: number } | null = null; let res: Any;
  const candles = () => root.querySelectorAll('.hq-play .hq-candles li');

  // a friend's challenge: ?c=<score>.<seconds>, two numbers and nothing else
  const m = /[?&]c=(\d{1,2})\.(\d{1,3})(?:&|$)/.exec(location.search);
  if (m && +m[1] <= N && +m[2] >= 3 && +m[2] <= N * Q.seconds) {
    vs = { s: +m[1], t: +m[2] };
    $('[data-ch]').textContent = `You've been challenged: ${vs.s} of ${N} in ${fmt(vs.t * 1000)}. Can you beat that?`; $('[data-ch]').hidden = false;
    $('[data-go]').textContent = 'Challenge accepted'; ev('quiz_challenge_open', { score: vs.s });
  }

  function start() {
    root.classList.toggle('calm', !timed); i = 0; right = []; picks = []; spent = 0; runs++;
    candles().forEach((l) => { l.className = ''; }); show('play'); toTop(); ask();
    ev('quiz_start', { run: runs, challenged: vs ? 1 : 0, timed: timed ? 1 : 0 });
  }
  function ask() {
    const q = Q.questions[i]; const box = $('[data-as]');
    $('[data-lvl]').textContent = Q.levels[Math.floor((i * Q.levels.length) / N)];
    $('[data-num]').textContent = `Question ${i + 1} of ${N}`;
    $('[data-q]').textContent = q.q; $('[data-said]').textContent = '';
    candles()[i].className = 'now'; box.textContent = '';
    shuffle(q.a.map((t: string, k: number) => ({ t, ok: k === 0 }))).forEach((o: Any, k: number) => {
      const b = el('button', 'hq-a') as Any; const s = el('span', 'hq-seal', LET[k]);
      b.type = 'button'; s.setAttribute('aria-hidden', 'true'); b.append(s, el('b', '', o.t)); b._ok = o.ok; b._t = o.t; b.onclick = () => answer(b); box.append(b);
    });
    open = true; t0 = performance.now(); $('[data-q]').focus({ preventScroll: true }); cancelAnimationFrame(raf); if (timed) tick();
  }
  function tick() {
    if (!open) return;
    const d = performance.now() - t0; const L = Q.seconds * 1000; const left = Math.max(0, 1 - d / L); const bar = $('[data-bar]');
    bar.style.transform = `scaleX(${left})`; bar.className = left < 0.25 ? 'low' : '';
    $('[data-clock]').textContent = fmt(spent + Math.min(d, L));
    if (d >= L) return answer(null);
    raf = requestAnimationFrame(tick);
  }
  function answer(b: Any) {
    if (!open) return; open = false; cancelAnimationFrame(raf);
    if (timed) spent += Math.min(performance.now() - t0, Q.seconds * 1000);
    const ok = !!b?._ok; let good = '';
    root.querySelectorAll<Any>('.hq-a').forEach((x) => {
      x.disabled = true;
      if (x._ok) { good = x._t; x.classList.add('ok'); x.firstChild.textContent = '✓'; } else if (x === b) { x.classList.add('no'); x.firstChild.textContent = '✕'; } else x.classList.add('off');
    });
    right.push(ok); picks.push(b ? b._t : null); candles()[i].className = ok ? 'lit' : 'out';
    $('[data-said]').textContent = ok ? 'Correct!' : `${b ? 'Not this time' : "Time's up"}. It was: ${good}`;
    if (i === 4 || i === 9) ev(`quiz_q${i + 1}`);
    clearTimeout(wait); wait = setTimeout(() => { i++; if (i < N) ask(); else end(); }, ok ? 750 : 1800);
  }
  function end() {
    const s = right.filter(Boolean).length; const r = Q.ranks.filter((x: Any) => s >= x[0]).pop(); const sec = Math.max(3, Math.round(spent / 1000));
    const link = Q.url + (timed ? `?c=${s}.${sec}` : '');
    res = { s, sec, rank: r[1], link, tag: { score: s },
      text: `⚡ ${Q.short}: ${s} of ${N}${timed ? ` in ${fmt(sec * 1000)}` : ''}\n${right.map((x) => (x ? '🔥' : '💨')).join('')}\nMy rank: ${r[1]}\nCan you beat me? ${link}` };
    const sc = $('[data-score]'); sc.textContent = ''; sc.append(el('b', '', String(s)), ` of ${N}`); if (timed) sc.append(' ', el('span', '', `in ${fmt(sec * 1000)}`));
    $('[data-rank]').textContent = r[1]; $('[data-line]').textContent = r[2];
    const row = $('[data-done]'); row.textContent = ''; right.forEach((x) => { const li = el('li', x ? 'lit' : 'out'); li.append(el('i')); row.append(li); }); row.setAttribute('aria-label', `${s} of ${N} candles lit`);
    const v = $('[data-vs]'); v.hidden = !vs || !timed;
    if (vs) { const them = `${vs.s} in ${fmt(vs.t * 1000)}`; const tie = s === vs.s && sec === vs.t; const win = s > vs.s || (s === vs.s && sec < vs.t);
      v.textContent = tie ? 'A perfect tie. That calls for another round.' : win ? `You win! They had ${them}.` : `They win this one, with ${them}. Rematch?`; }
    const ol = $('[data-rev]'); ol.textContent = '';
    Q.questions.forEach((q: Any, k: number) => { const li = el('li', right[k] ? 'y' : 'n');
      li.append(el('b', '', q.q), el('p', 'a', `✓ ${q.a[0]}${right[k] ? '' : picks[k] ? `. You said: ${picks[k]}` : '. Time ran out'}`), el('p', '', q.why)); ol.append(li); });
    $('[data-pct]').hidden = true; show('end'); toTop(); sc.focus({ preventScroll: true });
    ev('quiz_finish', { score: s, seconds: sec, run: runs, timed: timed ? 1 : 0 });
    // the first game only: a second round with the answers known says nothing about the player
    if (runs === 1 && timed) submit('quiz_submit', { p_quiz: Q.id, p_ms: Math.max(3000, Math.round(spent)), p_mask: right.reduce((a, x, k) => a + (x ? 1 << k : 0), 0) }).then((d) => {
      if (d?.better == null) return; // fewer than 50 finished games so far
      if (d.better >= 30) { $('[data-pct]').textContent = `You beat ${d.better}% of players`; $('[data-pct]').hidden = false; }
      if (d.rates) ol.querySelectorAll('li').forEach((li: Any, k: number) => li.append(el('small', '', `${d.rates[k]}% of players got this right`)));
    });
  }
  // the picture for a story, drawn here from our own illustration
  function picture(done: (b: Blob | null) => void) {
    const { c, x, t } = story(); const im = new Image();
    im.onload = () => {
      x.fillStyle = '#16122b'; x.fillRect(0, 0, 1080, 1920); x.drawImage(im, 330, 0, 1000, 900, 0, 0, 1080, 972);
      const g = x.createLinearGradient(0, 660, 0, 960); g.addColorStop(0, 'rgba(22,18,43,0)'); g.addColorStop(1, '#16122b'); x.fillStyle = g; x.fillRect(0, 660, 1080, 330);
      t(Q.short, 1050, 800, 72, '#f6ead0'); t(`${res.s} of ${N}`, 1275, 800, 210, '#ffd977'); t(res.rank, 1385, 800, 76, '#ffffff');
      right.forEach((ok, k) => { const cx = 540 + (k - (N - 1) / 2) * 62; x.fillStyle = ok ? '#f6ead0' : '#565289'; x.fillRect(cx - 12, 1500, 24, 78);
        if (ok) { x.fillStyle = '#ffb739'; x.beginPath(); x.moveTo(cx, 1440); x.quadraticCurveTo(cx + 24, 1482, cx, 1494); x.quadraticCurveTo(cx - 24, 1482, cx, 1440); x.fill(); } });
      t(`${timed ? `In ${fmt(res.sec * 1000)}. ` : ''}Can you beat me?`, 1700, 700, 56, '#f6ead0'); t('yaynyc.com', 1800, 700, 46, '#c3b5ff');
      c.toBlob(done, 'image/png');
    };
    im.onerror = () => done(null); im.src = Q.img;
  }
  $('[data-go]').onclick = () => { timed = true; start(); }; $('[data-calm]').onclick = () => { timed = false; start(); }; $('[data-again]').onclick = start;
  shareRow(() => res, 'harry-potter-quiz.png', picture); keys(() => open);
}

export function sorting(root: HTMLElement) {
  const { Q, $, ev, show, toTop, submit, shareRow, keys } = panel(root);
  const N: number = Q.questions.length + 1; const K = ['g', 's', 'r', 'h']; const hat = $('[data-hat]') as HTMLElement;
  let i = 0; let pts: Any; let at: Any; let wish: Any; let open = false; let T: Any; let skip: Any = null; let runs = 0; let res: Any; let friend: string | null = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const name = (k: string) => Q.houses[k].name;
  const see = (k: string) => { show(k); hat.hidden = k === 'start'; };
  const talk = (ms: number) => { if (still) return; hat.classList.add('talk'); setTimeout(() => hat.classList.remove('talk'), ms); };
  const order = () => K.slice().sort((a, b) => pts[b] - pts[a] || at[b] - at[a]); // a tie goes to the house picked last
  const say = (text: string, cls = '') => { const q = $('[data-q]'); q.textContent = text; q.className = `hq-q ${cls}`; };

  const m = /[?&]h=([gsrh])(?:&|$)/.exec(location.search);
  if (m) { friend = m[1]; $('[data-ch]').textContent = `Your friend is in ${name(friend)}. Where will you end up?`; $('[data-ch]').hidden = false; ev('quiz_challenge_open', { house: friend }); }

  function start() {
    i = 0; pts = { g: 0, s: 0, r: 0, h: 0 }; at = { g: -1, s: -1, r: -1, h: -1 }; wish = null; runs++; delete root.dataset.house;
    root.querySelectorAll('.hq-candles li').forEach((l) => { l.className = ''; }); see('play'); toTop(); ask(); ev('quiz_start', { run: runs, challenged: friend ? 1 : 0 });
  }
  function ask() {
    let q: string; let list: Any[]; const box = $('[data-as]'); skip = null; clearTimeout(T);
    if (i < N - 1) { q = Q.questions[i].q; list = shuffle(Q.questions[i].a.slice()); } else {
      const o = order(); q = Q.last.q.replace('{A}', name(o[0])).replace('{B}', name(o[1]));
      list = [[o[0], name(o[0]), 'w'], [o[1], name(o[1]), 'w'], [o[3], Q.last.not.replace('{Z}', name(o[3])), 'not'], [null, Q.last.you, 'you']];
    }
    $('[data-num]').textContent = i < N - 1 ? `Question ${i + 1} of ${N}` : 'The last question';
    root.querySelectorAll('.hq-candles li')[i].className = 'now'; say(q); box.textContent = '';
    list.forEach((o) => { const b = el('button', 'hq-a', o[1]) as HTMLButtonElement; b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); pick(b, o); }; box.append(b); });
    open = true; talk(700); $('[data-q]').focus({ preventScroll: true });
  }
  function pick(b: HTMLElement, o: Any) {
    if (!open) return; open = false;
    root.querySelectorAll<Any>('.hq-a').forEach((x) => { x.disabled = true; x.classList.add(x === b ? 'me' : 'off'); });
    root.querySelectorAll('.hq-candles li')[i].className = 'lit';
    if (i === N - 1) { wish = { how: o[2], k: o[0] }; if (o[2] === 'w') pts[o[0]] += 1.5; return think(); }
    pts[o[0]]++; at[o[0]] = i; say(o[2], 'back'); talk(900); if (i === 4 || i === 9) ev(`quiz_q${i + 1}`); i++;
    skip = ask; T = setTimeout(ask, 1000 + o[2].length * 32);
  }
  function think() {
    $('[data-num]').textContent = ''; $('[data-as]').textContent = ''; root.dataset.state = 'think'; say('Hmm...', 'back'); talk(500);
    skip = null; clearTimeout(T); T = setTimeout(() => { say('Yes. Now I see it.', 'back'); talk(900); T = setTimeout(end, 1500); }, 1300);
  }
  function mix() {
    const t = K.reduce((a, k) => a + pts[k], 0); const r = K.map((k) => { const v = (100 * pts[k]) / t; return { k, p: Math.floor(v), f: v % 1 }; });
    r.slice().sort((a, b) => b.f - a.f).slice(0, 100 - r.reduce((a, x) => a + x.p, 0)).forEach((x) => { x.p++; });
    return r;
  }
  function end() {
    let W = order()[0]; if (wish.how === 'w' && pts[wish.k] === pts[W]) W = wish.k;
    const before = { ...pts }; if (wish.how === 'w') before[wish.k] -= 1.5;
    const lead = K.every((k) => before[W] >= before[k]); const h = Q.houses[W]; const S = Q.said;
    const mx = mix().sort((a, b) => +(b.k === W) - +(a.k === W) || b.p - a.p);
    const said = wish.how === 'you' ? S.you : wish.how === 'not' ? S.not.replace('{Z}', name(wish.k)) : wish.k !== W ? S.lost.replace('{C}', name(wish.k)) : (lead ? S.same : S.won).replace('{W}', name(W));
    const link = `${Q.url}?h=${W}`;
    res = { k: W, h, mix: mx, link, tag: { house: W }, text: `🎩 The Sorting Hat put me in ${h.name} ${h.emoji}\n${mx.map((x) => `${x.p}% ${name(x.k)}`).join(', ')}\nWhich house are you? ${link}` };
    root.dataset.house = W; see('end'); toTop(); talk(1300);
    $('[data-name]').textContent = `${h.name}!`; $('[data-said]').textContent = said; $('[data-who]').textContent = h.who;
    $('[data-plus]').textContent = h.plus; $('[data-minus]').textContent = h.minus; $('[data-eve]').textContent = h.eve.t; $('[data-eve]').href = h.eve.href;
    const p = $('[data-pair]'); p.hidden = !friend; if (friend) p.textContent = Q.pairs[[friend, W].sort().join('')];
    const ul = $('[data-mix]'); ul.textContent = '';
    mx.forEach((x) => { const li = el('li'); const b = el('i', `c-${x.k}`); b.style.setProperty('--p', `${x.p}%`); li.append(el('span', '', name(x.k)), b, el('b', '', `${x.p}%`)); ul.append(li); });
    $('[data-pct]').hidden = true; $('[data-name]').focus({ preventScroll: true });
    ev('quiz_finish', { house: W, run: runs });
    if (runs === 1) submit('house_submit', { p_quiz: Q.id, p_house: W }).then((d) => { if (d?.shares) { $('[data-pct]').textContent = `${d.shares[W]}% of players landed in ${h.name}, like you`; $('[data-pct]').hidden = false; } });
  }
  const COL: Any = { g: ['#7d1620', '#ffd45e', '#ffffff'], s: ['#0d4a33', '#d5dfe2', '#ffffff'], r: ['#183374', '#eebb85', '#ffffff'], h: ['#f2bd33', '#22170a', '#22170a'] };
  function picture(done: (b: Blob | null) => void) {
    const { c, x, t } = story(); const im = new Image(); const C = COL[res.k];
    im.onload = () => {
      x.fillStyle = C[0]; x.fillRect(0, 0, 1080, 1920); const g = x.createRadialGradient(540, 520, 40, 540, 520, 620); g.addColorStop(0, 'rgba(255,222,150,.55)'); g.addColorStop(1, 'rgba(255,222,150,0)'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1200);
      x.strokeStyle = C[1]; x.lineWidth = 8; x.strokeRect(44, 44, 992, 1832); x.drawImage(im, 170, 230, 740, 648);
      t('The Hat has spoken', 1010, 700, 66, C[2]); t(`${res.h.name}!`, 1200, 800, 190, C[1]);
      res.mix.forEach((q: Any, k: number) => t(`${q.p}% ${name(q.k)}`, 1350 + k * 72, k ? 500 : 800, 50, C[2]));
      t('Which house are you?', 1720, 800, 66, C[2]); t('yaynyc.com', 1810, 700, 44, C[1]);
      c.toBlob(done, 'image/png');
    };
    im.onerror = () => done(null);
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="700" viewBox="0 0 400 350">${hat.querySelector('svg')!.innerHTML}</svg>`)}`;
  }
  // a tap anywhere skips the Hat's line
  root.addEventListener('click', (e) => { if (skip && !(e.target as HTMLElement).closest('a')) { const f = skip; skip = null; clearTimeout(T); f(); } });
  $('[data-go]').onclick = start; $('[data-again]').onclick = start;
  shareRow(() => res, 'my-hogwarts-house.png', picture); keys(() => open);
}
