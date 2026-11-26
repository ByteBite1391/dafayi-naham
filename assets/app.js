(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fa = (n) => Number(n).toLocaleString('fa-IR', { maximumFractionDigits: 2, useGrouping: false });
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ذخیره در دسترس نیست */ } }
  };
  const shuffle = (a) => {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  };
  const questions = window.LESSONS.flatMap((l) =>
    l.items.filter((i) => !i.note).map((i) => ({ ...i, lesson: l.id, title: l.title })));

  // حالت روشن و تیره
  $('.theme').addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    store.set('theme', root.dataset.theme);
  });

  function home() {
    const box = $('#flash');
    let current;
    const next = () => {
      let q;
      do { q = questions[Math.floor(Math.random() * questions.length)]; } while (q === current);
      current = q;
      $('.from', box).textContent = 'از درس ' + q.title;
      $('.fq', box).textContent = q.q;
      $('.answer', box).innerHTML = q.a;
      $('.answer', box).hidden = true;
      $('[data-act=show]', box).hidden = false;
    };
    box.addEventListener('click', (e) => {
      const act = e.target.dataset.act;
      if (act === 'next') next();
      if (act === 'show') { $('.answer', box).hidden = false; e.target.hidden = true; }
    });
    next();
    box.hidden = false;
    const best = store.get('best');
    if (best !== null) $('#best').textContent = 'بهترین نمره: ' + fa(best);
  }

  function lesson() {
    const page = $('.lesson');
    const norm = (s) => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[‌\s]+/g, '')
      .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
    $('#hide').addEventListener('change', (e) => {
      page.classList.toggle('quiz-mode', e.target.checked);
      $$('.card.open').forEach((c) => c.classList.remove('open'));
      $$('.reveal').forEach((b) => { b.textContent = 'دیدن پاسخ'; b.setAttribute('aria-expanded', 'false'); });
    });
    page.addEventListener('click', (e) => {
      const b = e.target.closest('.reveal');
      if (!b) return;
      const open = b.closest('.card').classList.toggle('open');
      b.textContent = open ? 'پنهان کردن پاسخ' : 'دیدن پاسخ';
      b.setAttribute('aria-expanded', open);
    });
    $('#q').addEventListener('input', (e) => {
      const term = norm(e.target.value);
      let shown = 0;
      $$('.card', page).forEach((c) => {
        c.hidden = !norm(c.textContent).includes(term);
        if (!c.hidden) shown++;
      });
      $$('.sech', page).forEach((h) => { h.hidden = term !== ''; });
      $('.empty', page).hidden = shown > 0;
    });
  }

  function exam() {
    const root = $('#exam');
    const only = Number(new URLSearchParams(location.search).get('l'));
    let list = [], answers = [], at = 0, mode = 'mc', running = false;

    window.addEventListener('beforeunload', (e) => { if (running) { e.preventDefault(); e.returnValue = ''; } });

    function setup() {
      running = false;
      const radio = (name, value, text, on) =>
        `<label class="choice"><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}>${text}</label>`;
      root.innerHTML = `<h1>امتحان پایانی</h1>
        <p>درس‌ها، نوع و تعداد سؤال را انتخاب کن.</p>
        <form>
          <fieldset><legend>درس‌ها</legend><div class="choices">${window.LESSONS.map((l) =>
            `<label class="choice"><input type="checkbox" name="lesson" value="${l.id}"${!only || only === l.id ? ' checked' : ''}>${l.title}</label>`).join('')}</div></fieldset>
          <fieldset><legend>نوع امتحان</legend><div class="choices">${radio('mode', 'mc', 'تستی (نمره خودکار)', true)}${radio('mode', 'essay', 'تشریحی (خودارزیابی)')}</div></fieldset>
          <fieldset><legend>تعداد سؤال</legend><div class="choices">${radio('count', 0, 'همه سؤال‌ها', true)}${radio('count', 20, '۲۰ سؤال')}${radio('count', 40, '۴۰ سؤال')}</div></fieldset>
          <fieldset><legend>ترتیب سؤال‌ها</legend><div class="choices">${radio('order', 'book', 'به ترتیب درس‌ها', true)}${radio('order', 'random', 'تصادفی')}</div></fieldset>
          <p class="info-line" aria-live="polite"></p>
          <button class="btn gold">شروع امتحان</button>
        </form>`;
      const form = $('form', root);
      const pool = () => {
        const ids = $$('[name=lesson]:checked', form).map((x) => Number(x.value));
        return questions.filter((q) => ids.includes(q.lesson));
      };
      const update = () => {
        const n = pool().length, c = Number(form.elements.count.value);
        $('.info-line', form).textContent = n ? `${fa(c ? Math.min(c, n) : n)} سؤال در این امتحان است.` : 'دست‌کم یک درس را انتخاب کن.';
        $('button', form).disabled = !n;
      };
      form.addEventListener('change', update);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        let p = pool();
        const count = Number(form.elements.count.value);
        const random = form.elements.order.value === 'random';
        if (count && count < p.length) {
          const picked = new Set(shuffle(p).slice(0, count));
          p = p.filter((q) => picked.has(q));
        }
        start(random ? shuffle(p) : p, form.elements.mode.value);
      });
      update();
    }

    function start(p, m) {
      mode = m;
      list = p.map((q) => ({ ...q, choices: shuffle(q.options) }));
      answers = list.map(() => null);
      at = 0;
      running = true;
      draw();
      scrollTo(0, 0);
    }

    // در حالت تستی پاسخ درست اولین گزینه داده‌هاست
    const isRight = (i) => mode === 'mc' ? answers[i] === list[i].options[0] : answers[i] === true;

    function draw(focus) {
      const q = list[at];
      const done = answers.filter((a) => a !== null).length;
      const body = mode === 'mc'
        ? `<div role="radiogroup" aria-label="گزینه‌ها">${q.choices.map((c, i) =>
            `<label class="opt"><input type="radio" name="opt" value="${i}"${answers[at] === c ? ' checked' : ''}><span>${c}</span></label>`).join('')}</div>`
        : `<p>پاسخ را در ذهن یا روی کاغذ بنویس، بعد با پاسخ درست مقایسه کن.</p>
           <button type="button" class="btn ghost" data-act="show"${answers[at] !== null ? ' hidden' : ''}>دیدن پاسخ</button>
           <div class="self"${answers[at] === null ? ' hidden' : ''}><div class="card"><div class="answer">${q.a}</div></div>
           <div class="choices"><label class="choice"><input type="radio" name="self" value="1"${answers[at] === true ? ' checked' : ''}>درست جواب دادم</label>
           <label class="choice"><input type="radio" name="self" value="0"${answers[at] === false ? ' checked' : ''}>بلد نبودم</label></div></div>`;
      root.innerHTML = `<div class="meta"><span>سؤال ${fa(at + 1)} از ${fa(list.length)}</span><span>${q.title}</span><span>${fa(done)} پاسخ داده شده</span></div>
        <div class="bar"><i style="width:${(done / list.length) * 100}%"></i></div>
        <h1 class="qtitle" tabindex="-1">${q.q}</h1>${body}
        <div class="nav"><button type="button" class="btn ghost" data-act="prev"${at ? '' : ' disabled'}>سؤال قبل</button>
        ${at < list.length - 1 ? '<button type="button" class="btn" data-act="next">سؤال بعد</button>' : ''}
        <button type="button" class="btn gold" data-act="finish">پایان امتحان</button></div>
        <div class="warn" role="alert" hidden></div>
        <div class="dots" aria-label="فهرست سؤال‌ها">${list.map((_, i) =>
          `<button type="button" data-go="${i}" class="${answers[i] !== null ? 'done' : ''}"${i === at ? ' aria-current="step"' : ''}>${fa(i + 1)}</button>`).join('')}</div>`;
      if (focus) $('.qtitle', root).focus({ preventScroll: true });
    }

    function result() {
      running = false;
      const right = list.filter((_, i) => isRight(i)).length;
      const score = Math.round((right / list.length) * 2000) / 100;
      const full = list.length === questions.length;
      if (full && mode === 'mc' && score > Number(store.get('best') || -1)) store.set('best', score);
      const wrong = list.filter((_, i) => !isRight(i));
      const msg = score >= 17 ? 'عالی بود!' : score >= 12 ? 'خوب بود؛ سؤال‌های اشتباه را دوباره مرور کن.' : 'درس‌ها را یک بار دیگر بخوان و دوباره امتحان بده.';
      root.innerHTML = `<div class="score"><h1 tabindex="-1">نمره تو</h1><b>${fa(score)}</b><p>از ۲۰</p><p>${fa(right)} پاسخ درست از ${fa(list.length)} سؤال. ${msg}</p></div>
        <div class="actions">${wrong.length ? '<button type="button" class="btn gold" data-act="retry">امتحان دوباره از اشتباه‌ها</button>' : ''}
        <button type="button" class="btn ghost" data-act="new">امتحان تازه</button></div>
        <h2 class="sech">بررسی پاسخ‌ها</h2>
        ${window.LESSONS.map((l) => {
          const mine = list.map((q, i) => i).filter((i) => list[i].lesson === l.id);
          return mine.length ? `<p>${l.title}: ${fa(mine.filter(isRight).length)} درست از ${fa(mine.length)}</p>` : '';
        }).join('')}
        <label class="switch"><input type="checkbox" id="onlyWrong">فقط اشتباه‌ها</label><br>
        ${list.map((q, i) => `<article class="card result ${isRight(i) ? 'right' : 'wrong'}">
          <p class="mark">${isRight(i) ? 'درست' : answers[i] === null ? 'بدون پاسخ' : 'نادرست'}</p>
          <h3><span class="num">${fa(i + 1)}</span>${q.q}</h3>
          ${mode === 'mc' && !isRight(i) && answers[i] !== null ? `<p>انتخاب تو: ${answers[i]}</p>` : ''}
          <div class="answer">${q.a}</div></article>`).join('')}`;
      $('#onlyWrong').addEventListener('change', (e) => $$('.result.right', root).forEach((c) => { c.hidden = e.target.checked; }));
      list.wrong = wrong;
      scrollTo(0, 0);
      $('.score h1', root).focus({ preventScroll: true });
    }

    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name !== 'opt' && t.name !== 'self') return;
      answers[at] = t.name === 'opt' ? list[at].choices[Number(t.value)] : t.value === '1';
      const done = answers.filter((a) => a !== null).length;
      $('.meta span:last-child', root).textContent = `${fa(done)} پاسخ داده شده`;
      $('.bar i', root).style.width = `${(done / list.length) * 100}%`;
      $(`[data-go="${at}"]`, root).classList.add('done');
      $('.warn', root).hidden = true;
    });

    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.go !== undefined) { at = Number(b.dataset.go); draw(true); return; }
      const act = b.dataset.act;
      if (act === 'prev') { at--; draw(true); }
      if (act === 'next') { at++; draw(true); }
      if (act === 'show') { b.hidden = true; $('.self', root).hidden = false; }
      if (act === 'finish') {
        const left = answers.filter((a) => a === null).length;
        if (!left) { result(); return; }
        const w = $('.warn', root);
        w.innerHTML = `${fa(left)} سؤال هنوز پاسخ ندارد و نادرست حساب می‌شود.<div class="actions"><button type="button" class="btn gold" data-act="force">پایان و دیدن نمره</button><button type="button" class="btn ghost" data-act="back">رفتن به اولین سؤال بی‌پاسخ</button></div>`;
        w.hidden = false;
      }
      if (act === 'force') result();
      if (act === 'back') { at = answers.indexOf(null); draw(true); }
      if (act === 'retry') start(shuffle(list.wrong), mode);
      if (act === 'new') { setup(); scrollTo(0, 0); }
    });

    setup();
  }

  const pages = { home, lesson, exam };
  pages[document.body.dataset.page]();
})();
