(function () {
  'use strict';

  var C = window.LottoCalc;
  var KEY = 'lotto-prize-calc-v1';
  var THEME_KEY = 'lotto-prize-theme';

  // 기본값: 인수인계 문서의 기본 1등 280억, 1등 10게임, 2등 70게임, 3등 3000게임
  // 4등 전체 게임 수 1은 예시용 자리표시값이며 공식 발표 수치가 아니다.
  var DEFAULTS = {
    firstEok: 280,
    ov2: false,
    tot2Eok: 46.67,
    ov3: false,
    tot3Eok: 46.67,
    g: { 1: 10, 2: 70, 3: 3000 }
  };

  // 슬라이더 기본 범위 [min, max]. 입력값이 넘으면 슬라이더 최대값을 늘린다.
  var RANGE_BASE = {
    firstRange: [0, 410],
    g1r: [1, 100],
    g2r: [1, 500],
    g3r: [1, 10000],
  };

  // key: 'firstEok' 같은 최상위 키, 'g.1' 같은 중첩 키
  var FIELDS = [
    { id: 'firstEok', key: 'firstEok', err: 'err-firstEok', opts: { min: 0, max: 2000 }, rng: 'firstRange' },
    { id: 'tot2', key: 'tot2Eok', err: 'err-tot2', opts: { min: 0, max: 2000 } },
    { id: 'tot3', key: 'tot3Eok', err: 'err-tot3', opts: { min: 0, max: 2000 } },
    { id: 'g1', key: 'g.1', err: 'err-g1', opts: { min: 1, max: 1000000, integer: true }, rng: 'g1r' },
    { id: 'g2', key: 'g.2', err: 'err-g2', opts: { min: 1, max: 1000000, integer: true }, rng: 'g2r' },
    { id: 'g3', key: 'g.3', err: 'err-g3', opts: { min: 1, max: 1000000, integer: true }, rng: 'g3r' },
  ];

  // 필드 id → 필드 정의 (range 연동용)
  var RANGE_TO_FIELD = {};
  FIELDS.forEach(function (f) { if (f.rng) RANGE_TO_FIELD[f.rng] = f; });

  var state = load();

  /* ---------- 유틸 ---------- */

  function el(id) { return document.getElementById(id); }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function getKey(k) {
    var p = k.split('.');
    return p.length > 1 ? state[p[0]][p[1]] : state[k];
  }

  function setKey(k, v) {
    var p = k.split('.');
    if (p.length > 1) { state[p[0]][p[1]] = v; } else { state[k] = v; }
  }

  // 원 단위 → 억/만/원 표기
  function short(n) {
    n = Math.round(n);
    if (!n) return '0원';
    var eok = Math.floor(n / 1e8);
    var man = Math.floor((n % 1e8) / 1e4);
    var rest = n % 1e4;
    var parts = [];
    if (eok) parts.push(eok.toLocaleString('ko-KR') + '억');
    if (man) parts.push(man.toLocaleString('ko-KR') + '만');
    if (rest) parts.push(rest.toLocaleString('ko-KR'));
    return parts.join(' ') + '원';
  }

  function pct(x) { return (x * 100).toFixed(2) + '%'; }

  function line(label, value) {
    return '<div class="line"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  /* ---------- 저장/불러오기 ---------- */

  function sanitize(s) {
    var out = clone(DEFAULTS);
    if (!s || typeof s !== 'object') return out;
    ['firstEok', 'tot2Eok', 'tot3Eok'].forEach(function (k) {
      if (typeof s[k] === 'number' && isFinite(s[k]) && s[k] >= 0 && s[k] <= 2000) out[k] = s[k];
    });
    ['ov2', 'ov3'].forEach(function (k) {
      if (typeof s[k] === 'boolean') out[k] = s[k];
    });
    [1, 2, 3].forEach(function (n) {
      var g = s.g && s.g[n];
      if (Number.isInteger(g) && g >= 1 && g <= 10000000) out.g[n] = g;
    });
    return out;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? sanitize(JSON.parse(raw)) : clone(DEFAULTS);
    } catch (e) {
      return clone(DEFAULTS);
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경은 무시 */ }
  }

  /* ---------- 입력 동기화 ---------- */

  function setRangeValue(rangeId, v) {
    var r = el(rangeId);
    var base = RANGE_BASE[rangeId];
    r.max = Math.max(base[1], v);
    r.min = base[0];
    r.value = v;
  }

  // 저장된 상태를 모든 입력칸에 반영
  function syncAllInputs() {
    FIELDS.forEach(function (f) {
      var inp = el(f.id);
      var v = getKey(f.key);
      if (f.id === 'tot2' && !state.ov2) v = state.firstEok / C.SHARE_OF_FIRST;
      if (f.id === 'tot3' && !state.ov3) v = state.firstEok / C.SHARE_OF_FIRST;
      inp.value = f.id.indexOf('tot') === 0 ? Number(v).toFixed(2) : String(v);
      inp.classList.remove('invalid');
      if (f.err) el(f.err).textContent = '';
      if (f.rng) setRangeValue(f.rng, v);
    });
    el('ov2').checked = state.ov2;
    el('ov3').checked = state.ov3;
    el('tot2').disabled = !state.ov2;
    el('tot3').disabled = !state.ov3;
  }

  /* ---------- 입력 검사 & 이벤트 ---------- */

  function checkField(f, raw) {
    var res = C.parseBounded(raw, f.opts);
    if (!res.ok) return res;
    return res;
  }

  function onNumber(f) {
    var inp = el(f.id);
    var errEl = el(f.err);
    var res = checkField(f, inp.value);
    if (!res.ok) {
      errEl.textContent = res.error;
      inp.classList.add('invalid');
      return;
    }
    errEl.textContent = '';
    inp.classList.remove('invalid');
    setKey(f.key, res.value);

    if (f.rng) {
      var r = el(f.rng);
      var base = RANGE_BASE[f.rng];
      if (res.value > r.max) r.max = res.value;
      if (res.value < base[0]) r.min = res.value;
      r.value = res.value;
    }
    update();
  }

  function onNumberBlur(f) {
    // 잘못된 값으로 끝나면 마지막 정상값으로 되돌린다
    var inp = el(f.id);
    if (!el(f.err) || !el(f.err).textContent) return;
    inp.value = f.id.indexOf('tot') === 0 ? Number(getKey(f.key)).toFixed(2) : String(getKey(f.key));
    inp.classList.remove('invalid');
    el(f.err).textContent = '';
  }

  function onRange(f) {
    var r = el(f.rng);
    var v = Number(r.value);
    el(f.id).value = String(v);
    el(f.err).textContent = '';
    el(f.id).classList.remove('invalid');
    setKey(f.key, v);
    update();
  }

  function onToggleTotal(n) {
    var on = el('ov' + n).checked;
    var key = n === 2 ? 'ov2' : 'ov3';
    var tkey = n === 2 ? 'tot2Eok' : 'tot3Eok';
    state[key] = on;
    if (on) {
      // 켜는 순간 현재 추정값을 출발점으로 넣는다
      state[tkey] = Math.round((state.firstEok / C.SHARE_OF_FIRST) * 100) / 100;
    }
    el('tot' + n).disabled = !on;
    el('tot' + n).value = Number(state[tkey]).toFixed(2);
    el('err-tot' + n).textContent = '';
    update();
  }

  /* ---------- 계산 & 렌더링 ---------- */

  function currentScenario() {
    return C.buildScenario({
      firstTotal: Math.round(state.firstEok * C.EOK),
      second: { override: state.ov2, total: Math.round(state.tot2Eok * C.EOK) },
      third: { override: state.ov3, total: Math.round(state.tot3Eok * C.EOK) },
      games: { 1: state.g[1], 2: state.g[2], 3: state.g[3], 4: 0 },
      myGames: { 1: 0, 2: 0, 3: 0, 4: 0 }
    });
  }

  // 세금 계산 과정 (접기 메뉴 안에 들어감)
  function stepRow(no, title, value) {
    return '<li><span class="step-no">' + no + '</span><div><div>' + title + '</div><b>' + value + '</b></div></li>';
  }

  function taxDetailHTML(p) {
    var g = p.gross;
    var low = Math.min(g, 300000000);
    var high = Math.max(0, g - 300000000);
    var rows = [];
    rows.push(stepRow(1, '1게임 세전 당첨금', short(g)));
    if (g <= 2000000) {
      rows.push(stepRow(2, '200만 원 이하이므로 비과세', '세금 0원'));
    } else {
      rows.push(stepRow(2, '200만 원을 넘어 과세 대상', short(g)));
      rows.push(stepRow(3, '3억 원 이하 구간 · 22% (소득세 20% + 지방소득세 2%)',
        short(low) + ' × 22% = ' + short(low * 0.22)));
      rows.push(stepRow(4, '3억 원 초과 구간 · 33% (소득세 30% + 지방소득세 3%)',
        high > 0 ? short(high) + ' × 33% = ' + short(high * 0.33) : '해당 없음'));
      rows.push(stepRow(5, '1게임 총 세금 (소득세 + 지방소득세)', short(p.tax)));
    }
    rows.push(stepRow(g <= 2000000 ? 3 : 6, '1게임 실수령액 (세전 − 세금)', short(p.net)));
    return '<details class="tax-detail"><summary>세금 계산 과정 보기</summary>' +
      '<ol class="steps">' + rows.join('') + '</ol>' +
      '<p class="muted">세금은 게임 1건마다 따로 계산합니다.</p></details>';
  }

  function cardHTML(r, x) {
    var p = x.perGame;
    var g = p.gross;
    var incP = g > 0 ? (p.income / g) * 100 : 0;
    var locP = g > 0 ? (p.local / g) * 100 : 0;
    var netP = g > 0 ? 100 - incP - locP : 100;
    var bar =
      '<div class="stack" role="img" aria-label="' + r + '등 1게임 세금 구조">' +
      '<i class="seg-net" style="width:' + netP + '%"></i>' +
      '<i class="seg-inc" style="width:' + incP + '%"></i>' +
      '<i class="seg-loc" style="width:' + locP + '%"></i></div>';
    var note = r === 4 ? ' · 1게임 5만원 고정' : '';
    return (
      '<div class="net-main">' + short(p.net) + '</div>' +
      '<small>1게임 실수령액(세후)' + note + '</small>' +
      bar +
      line('1게임 세전 당첨금', short(g)) +
      line('소득세', short(p.income)) +
      line('지방소득세', short(p.local)) +
      line('총 세금', short(p.tax)) +
      line('실효세율', pct(p.rate)) +
      line('세금 ÷ 실수령', pct(p.ratio)) +
      taxDetailHTML(p) +
      '<div class="sub">' +
      line('전체 지급 (세전)', short(x.total.gross)) +
      line('전체 세금', short(x.total.tax)) +
      line('전체 지급 (세후)', short(x.total.net)) +
      '</div>'
    );
  }

  function renderSummary(sc) {
    var a = sc.totals.all;
    el('summary').innerHTML =
      '<div class="stat"><small>전체 지급 (세전)</small><b>' + short(a.gross) + '</b></div>' +
      '<div class="stat"><small>전체 세금</small><b>' + short(a.tax) + '</b></div>' +
      '<div class="stat hi"><small>전체 지급 (세후)</small><b>' + short(a.net) + '</b></div>';
  }

  function renderChart(sc) {
    var names = { 1: '1등', 2: '2등', 3: '3등', 4: '4등' };
    var html = '';
    [1, 2, 3].forEach(function (r) {
      var p = sc[r].perGame;
      var g = p.gross;
      var incP = g > 0 ? (p.income / g) * 100 : 0;
      var locP = g > 0 ? (p.local / g) * 100 : 0;
      var netP = g > 0 ? 100 - incP - locP : 100;
      html +=
        '<div class="chart-row">' +
        '<div class="chart-label">' + names[r] + '</div>' +
        '<div>' +
        '<div class="stack"><i class="seg-net" style="width:' + netP + '%"></i>' +
        '<i class="seg-inc" style="width:' + incP + '%"></i>' +
        '<i class="seg-loc" style="width:' + locP + '%"></i></div>' +
        '<small>세전 ' + short(g) + ' · 세금 ' + short(p.tax) + ' · 실효 ' + pct(p.rate) + '</small>' +
        '</div></div>';
    });
    el('chart').innerHTML = html;
  }

  function tableHTML(rank, totalGross, counts, cur) {
    var rows = C.compareRows(totalGross, counts);
    var body = rows.map(function (row) {
      var cls = row.games === cur ? ' class="cur"' : '';
      return (
        '<tr' + cls + '><td>' + row.games.toLocaleString('ko-KR') + '게임</td>' +
        '<td>' + short(row.gross) + '</td>' +
        '<td>' + short(row.tax) + '</td>' +
        '<td>' + short(row.net) + '</td>' +
        '<td>' + pct(row.rate) + '</td></tr>'
      );
    }).join('');
    return (
      '<p class="muted" style="margin-top:4px">' + rank + ' 전체 당첨금 ' + short(totalGross) + ' 기준</p>' +
      '<table><thead><tr><th>전체 게임 수</th><th>1게임 세전</th><th>세금</th><th>1게임 세후</th><th>실효세율</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>'
    );
  }

  function renderTables(sc) {
    var t = sc.totals.totals;
    var c1 = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    el('cmp-1').innerHTML = tableHTML('1등', t[1], c1, state.g[1]);
    el('cmp-2').innerHTML = tableHTML('2등', t[2], [30, 50, 70, 100, 150, 200], state.g[2]);
    el('cmp-3').innerHTML = tableHTML('3등', t[3], [1000, 2000, 3000, 4000, 5000, 6000], state.g[3]);
  }

  function update() {
    // 직접 입력을 끈 2·3등 총액은 1등 기준 추정값으로 표시
    if (!state.ov2) el('tot2').value = (state.firstEok / C.SHARE_OF_FIRST).toFixed(2);
    if (!state.ov3) el('tot3').value = (state.firstEok / C.SHARE_OF_FIRST).toFixed(2);

    var sc = currentScenario();
    [1, 2, 3].forEach(function (r) {
      el('out-' + r).innerHTML = cardHTML(r, sc[r]);
    });
    renderSummary(sc);
    renderChart(sc);
    renderTables(sc);
    save();
  }

  /* ---------- 테마 & 초기화 ---------- */

  function currentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t) return t;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    el('theme').textContent = t === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환';
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) { saved = null; }
    applyTheme(saved === 'dark' || saved === 'light' ? saved : currentTheme());
    el('theme').addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* 무시 */ }
    });
  }

  function resetAll() {
    state = clone(DEFAULTS);
    try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
    syncAllInputs();
    update();
  }

  /* ---------- 시작 ---------- */

  function bind() {
    FIELDS.forEach(function (f) {
      el(f.id).addEventListener('input', function () { onNumber(f); });
      el(f.id).addEventListener('blur', function () { onNumberBlur(f); });
    });
    Object.keys(RANGE_TO_FIELD).forEach(function (rid) {
      el(rid).addEventListener('input', function () { onRange(RANGE_TO_FIELD[rid]); });
    });
    el('ov2').addEventListener('change', function () { onToggleTotal(2); });
    el('ov3').addEventListener('change', function () { onToggleTotal(3); });
    el('reset').addEventListener('click', resetAll);
  }

  initTheme();
  bind();
  syncAllInputs();
  update();
})();
