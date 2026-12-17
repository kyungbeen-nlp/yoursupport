(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const header = document.querySelector('.site-header');
  const headerH = () => header.getBoundingClientRect().height;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ───────── 첫 화면 인트로는 intro.js가 맡음 (끝나면 'ys:intro-end') */
  const introActive = () => !!(window.ysIntro && window.ysIntro.active);
  const video = document.querySelector('.hero-video');

  /* ───────── 부드러운 스크롤 (움직임 최소화 설정이면 끔) */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ duration: 1.1, smoothWheel: true });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    if (introActive()) {
      lenis.stop();
      window.addEventListener('ys:intro-end', () => lenis.start(), { once: true });
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    const offset = id === '#top' ? 0 : -headerH() + 1;
    if (lenis) lenis.scrollTo(el, { offset });
    else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + offset, behavior: reduce ? 'auto' : 'smooth' });
    if (el.matches('section, main')) {
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    }
    history.replaceState(null, '', id);
  });

  /* ───────── 메뉴바: 첫 화면을 지나면 흰 바탕 */
  const hero = document.querySelector('.hero');
  if (hero && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => {
      header.classList.toggle('is-solid', !e.isIntersecting);
    }, { rootMargin: `-${Math.round(headerH())}px 0px 0px 0px` });
    io.observe(hero);
  }

  /* ───────── 배경 영상: 멈춤 버튼 + 화면 밖이면 정지 */
  const toggle = document.querySelector('.video-toggle');
  let userPaused = reduce;
  const setPaused = (paused) => {
    if (!video) return;
    if (paused) video.pause(); else video.play().catch(() => {});
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.setAttribute('aria-label', paused ? '배경 영상 재생' : '배경 영상 멈춤');
  };
  if (video && toggle) {
    if (reduce) { video.removeAttribute('autoplay'); setPaused(true); }
    toggle.addEventListener('click', () => { userPaused = !video.paused ? true : false; setPaused(userPaused); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        if (userPaused || introActive()) return;       /* 인트로 중에는 첫 장면에 멈춰 둠 */
        if (e.isIntersecting) video.play().catch(() => {}); else video.pause();
      }).observe(video);
    }
  }

  /* ───────── 공지 팝업: 인트로가 끝나고 첫 화면이 자리 잡은 뒤 한 번.
     이번 방문에서 이미 닫았거나 '오늘 하루 보지 않기'를 눌렀으면 띄우지 않음 */
  const notice = document.querySelector('dialog.notice');
  if (notice && typeof notice.showModal === 'function') {
    const id = notice.dataset.notice || '1';
    const kSeen = `ys-notice-seen:${id}`;
    const kHide = `ys-notice-hide:${id}`;
    const box = (name) => { try { return window[name]; } catch (e) { return null; } };
    const ss = box('sessionStorage'), ls = box('localStorage');
    const get = (s, k) => { try { return s ? s.getItem(k) : null; } catch (e) { return null; } };
    const set = (s, k, v) => { try { if (s) s.setItem(k, v); } catch (e) { /* 저장 못 해도 팝업은 그대로 */ } };
    const skip = () => !!get(ss, kSeen) || Number(get(ls, kHide)) > Date.now();
    let leaving = null;

    const open = () => {
      if (notice.open || skip()) return;
      notice.showModal();
      root.classList.add('is-notice');
      if (lenis) lenis.stop();
      requestAnimationFrame(() => requestAnimationFrame(() => notice.classList.add('is-in')));
    };
    const close = (today) => {
      if (!notice.open || leaving) return;
      set(ss, kSeen, '1');
      if (today) { const t = new Date(); t.setHours(24, 0, 0, 0); set(ls, kHide, String(t.getTime())); }
      notice.classList.remove('is-in');
      notice.classList.add('is-out');
      leaving = setTimeout(() => notice.close(), reduce ? 0 : 300);
    };
    notice.addEventListener('close', () => {      /* 버튼 · 바깥 · Esc 어느 쪽으로 닫혀도 정리 */
      clearTimeout(leaving); leaving = null;
      set(ss, kSeen, '1');
      notice.classList.remove('is-in', 'is-out');
      root.classList.remove('is-notice');
      if (lenis && !introActive()) lenis.start();
    });
    notice.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
    notice.addEventListener('click', (e) => {
      const b = e.target.closest('[data-close]');
      if (b) close(b.dataset.close === 'today');
      else if (e.target === notice) close(false);   /* 종이 바깥 어두운 곳 */
    });

    if (introActive()) window.addEventListener('ys:intro-end', () => setTimeout(open, reduce ? 400 : 1700), { once: true });
    else setTimeout(open, reduce ? 300 : 900);
  }

  /* ───────── 상담 과정: 스크롤 진행도 → 단계 (3D 점은 journey.js가 읽어 감) */
  const journey = document.querySelector('.journey');
  const steps = journey ? Array.from(journey.querySelectorAll('.jstep')) : [];
  const dashes = journey ? Array.from(journey.querySelectorAll('.journey-scale li')) : [];
  window.ysJourney = { p: 0, s: 0, active: 0 };
  /* 진행도 p(0~1) → 모양 단계 s(0~3): 모양이 다 만들어진 구간을 두고 사이에서 바뀜 */
  const shape = (p) => {
    const keys = [[0, 0], [0.1, 0], [0.3, 1], [0.4, 1], [0.6, 2], [0.7, 2], [0.9, 3], [1, 3]];
    for (let i = 1; i < keys.length; i++) {
      const [p1, s1] = keys[i], [p0, s0] = keys[i - 1];
      if (p <= p1) { const t = (p - p0) / (p1 - p0 || 1); const e = t * t * (3 - 2 * t); return s0 + (s1 - s0) * e; }
    }
    return 3;
  };
  let lastActive = -1;
  const updateJourney = () => {
    if (!journey) return;
    const r = journey.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    const p = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
    const active = p < 0.2 ? 0 : p < 0.5 ? 1 : p < 0.8 ? 2 : 3;
    window.ysJourney.p = p;
    window.ysJourney.s = shape(p);
    window.ysJourney.active = active;
    if (active !== lastActive) {
      steps.forEach((el, i) => el.classList.toggle('is-active', i === active));
      dashes.forEach((d, i) => d.classList.toggle('is-on', i < active));
      lastActive = active;
    }
  };
  if (lenis) lenis.on('scroll', updateJourney);
  window.addEventListener('scroll', updateJourney, { passive: true });
  window.addEventListener('resize', updateJourney);
  updateJourney();

  /* ───────── 네 계단: 보이면 블록이 한 칸씩 솟고, 점이 1→4로 뛰어오름 */
  const stairs = document.querySelector('.stairs');
  if (stairs) {
    const items = Array.from(stairs.querySelectorAll('.stair'));
    const blocks = items.map((li) => li.querySelector('.stair-block'));
    const dot = document.createElement('span');
    dot.className = 'stair-dot';
    dot.setAttribute('aria-hidden', 'true');
    stairs.appendChild(dot);
    const spot = (i) => {
      const s = stairs.getBoundingClientRect(), b = blocks[i].getBoundingClientRect();
      return [b.left - s.left + b.width / 2, b.top - s.top];
    };
    const at = ([x, y]) => `translate(${x}px, ${y}px)`;
    const place = (i) => { dot.style.transform = at(spot(i)); };
    let done = false;
    const finish = () => {
      items.forEach((li) => li.classList.add('is-on'));
      place(items.length - 1);
      dot.classList.add('is-in');
      stairs.classList.add('is-done');
      done = true;
    };
    if (reduce || !('IntersectionObserver' in window) || !dot.animate) {
      finish();
    } else {
      stairs.classList.add('is-armed');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const climb = async () => {
        items[0].classList.add('is-on');
        await wait(500);
        place(0);
        dot.classList.add('is-in');
        for (let i = 1; i < items.length; i++) {
          await wait(260);
          items[i].classList.add('is-on');
          await wait(380);
          const a = spot(i - 1), b = spot(i);
          const apex = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 30];   /* 윗칸 글 아래 여백 안에서만 뜀 */
          const hop = dot.animate([
            { transform: at(a), easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
            { transform: at(apex), offset: 0.5, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
            { transform: at(b) },
          ], { duration: 520, fill: 'forwards' });
          await hop.finished;
          place(i);
          hop.cancel();
        }
        finish();
      };
      const io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        climb();
      }, { threshold: 0.45 });
      io.observe(stairs);
    }
    window.addEventListener('resize', () => { if (done) place(items.length - 1); });
  }

  /* ───────── 이런 밤이 잦다면: 표시한 항목을 신청서에 미리 적어 둠 */
  const checks = Array.from(document.querySelectorAll('.checklist input[type="checkbox"]'));
  const concern = document.getElementById('f-concern');
  let concernTouched = false;
  let lastPrefill = '';
  if (concern) concern.addEventListener('input', () => { concernTouched = concern.value !== lastPrefill; });
  checks.forEach((c) => c.addEventListener('change', () => {
    const picked = checks.filter((x) => x.checked).map((x) => x.dataset.text);
    if (concern && !concernTouched) {
      lastPrefill = picked.length ? picked.map((t) => `· ${t}`).join('\n') + '\n' : '';
      concern.value = lastPrefill;
    }
  }));

  /* ───────── 자주 묻는 질문: 읽은 질문에 주황 점 */
  document.querySelectorAll('.faq-list details').forEach((d) => {
    d.addEventListener('toggle', () => { if (d.open) d.classList.add('is-read'); });
  });

  /* ───────── 첫 상담 신청 폼 */
  const form = document.getElementById('apply-form');
  if (!form) return;
  const status = form.querySelector('.form-status');
  const submit = form.querySelector('button[type="submit"]');
  const rules = {
    name: (v) => (v.trim() ? '' : '이름을 적어 주세요.'),
    phone: (v) => (/^01\d{8,9}$/.test(v.replace(/\D/g, '')) ? '' : '휴대폰 번호를 숫자 10~11자리로 적어 주세요. 예: 010-1234-5678'),
    concern: (v) => (v.trim().length >= 2 ? '' : '고민을 한 줄이라도 적어 주세요. 정리되지 않아도 괜찮습니다.'),
  };
  const setError = (el, errId, msg) => {
    const err = document.getElementById(errId);
    if (msg) { el.setAttribute('aria-invalid', 'true'); err.textContent = msg; err.hidden = false; }
    else { el.removeAttribute('aria-invalid'); err.textContent = ''; err.hidden = true; }
    return !msg;
  };
  const validate = () => [
    setError(form.name, 'e-name', rules.name(form.name.value)),
    setError(form.phone, 'e-phone', rules.phone(form.phone.value)),
    setError(form.concern, 'e-concern', rules.concern(form.concern.value)),
    setError(form.consent, 'e-consent', form.consent.checked ? '' : '개인정보 수집·이용에 동의해야 신청서를 보낼 수 있습니다.'),
  ].every(Boolean);
  ['name', 'phone', 'concern'].forEach((n) => {
    form[n].addEventListener('blur', () => {
      if (form[n].hasAttribute('aria-invalid')) setError(form[n], `e-${n}`, rules[n](form[n].value));
    });
  });
  form.consent.addEventListener('change', () => { if (form.consent.checked) setError(form.consent, 'e-consent', ''); });
  const setStatus = (msg, kind) => { status.textContent = msg; status.className = 'form-status' + (kind ? ` is-${kind}` : ''); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus('', '');
    if (!validate()) {
      const first = form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
      return;
    }
    const endpoint = form.dataset.endpoint;
    if (!endpoint) {
      setStatus('온라인 신청 접수는 곧 열립니다. 그동안은 대표번호(010-5585-0161)나 이메일(yoursupport.js@gmail.com)로 연락해 주세요.', 'notice');
      return;
    }
    submit.setAttribute('aria-busy', 'true'); submit.disabled = true; submit.textContent = '보내는 중…';
    try {
      const res = await fetch(endpoint, { method: 'POST', body: new FormData(form) });
      if (!res.ok && res.type !== 'opaque') throw new Error(String(res.status));
      const done = document.createElement('div');
      done.className = 'apply-done'; done.tabIndex = -1;
      done.innerHTML = '<h3>신청서를 받았습니다</h3><p>남겨 주신 번호로 연락드릴게요. 그 사이 떠오르는 생각이 있다면 메모해 두셔도 좋습니다.</p>';
      form.replaceChildren(done);
      done.focus();
    } catch (err) {
      setStatus('신청서를 보내지 못했습니다. 잠시 뒤 다시 시도하시거나 전화로 연락해 주세요.', 'error');
      submit.removeAttribute('aria-busy'); submit.disabled = false; submit.textContent = '첫 상담 신청하기';
    }
  });
})();
