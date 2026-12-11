(function () {
  'use strict';

  var P = window.PensionCalc;
  var THEME_KEY = 'lotto-prize-theme';
  var DEFAULT_COUNTS = { '1': 1, '2': 0, 'b': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0 };
  var counts = clone(DEFAULT_COUNTS);

  function el(id) { return document.getElementById(id); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function won(n) {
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

  function line(label, value) {
    return '<div class="line"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  function describe(r) {
    return r.kind === 'pension'
      ? '월 ' + won(r.monthly) + ' × ' + r.years + '년 (연금식)'
      : '일시금 ' + won(r.amount);
  }

  // 등수별 입력칸 생성
  function buildInputs() {
    el('inputs').innerHTML = P.RANKS.map(function (r) {
      return '<div class="in-row">' +
        '<div><b>' + r.name + '</b><small class="block">' + describe(r) + '</small></div>' +
        '<div class="in-field">' +
        '<input type="number" id="c-' + r.id + '" min="0" max="1000000" step="1" inputmode="numeric" value="' + counts[r.id] + '" aria-label="' + r.name + ' 개수">' +
        '<p class="err" id="err-' + r.id + '"></p>' +
        '</div></div>';
    }).join('');
    if (window.addSpinners) window.addSpinners(el('inputs'));
    P.RANKS.forEach(function (r) {
      el('c-' + r.id).addEventListener('input', function () { onCount(r.id); });
      el('c-' + r.id).addEventListener('blur', function () { restore(r.id); });
    });
  }

  function onCount(id) {
    var inp = el('c-' + id);
    var res = P.parseInteger(inp.value, 0, 1000000);
    if (!res.ok) {
      el('err-' + id).textContent = res.error;
      inp.classList.add('invalid');
      return;
    }
    el('err-' + id).textContent = '';
    inp.classList.remove('invalid');
    counts[id] = res.value;
    update();
  }

  function restore(id) {
    var inp = el('c-' + id);
    if (!el('err-' + id).textContent) return;
    inp.value = String(counts[id]);
    inp.classList.remove('invalid');
    el('err-' + id).textContent = '';
  }

  function stepRow(no, title, value) {
    return '<li><span class="step-no">' + no + '</span><div><div>' + title + '</div><b>' + value + '</b></div></li>';
  }

  // 등수별 세금 계산 과정 (1개 기준)
  function taxDetailHTML(c) {
    var blocks = c.lines.map(function (l) {
      var one = l.one;
      var rows = [];
      if (one.kind === 'pension') {
        var inc = Math.round(one.monthlyGross * 0.20);
        var loc = Math.round(one.monthlyGross * 0.02);
        rows.push(stepRow(1, '월 세전 지급액', won(one.monthlyGross)));
        rows.push(stepRow(2, '소득세 20%', won(inc)));
        rows.push(stepRow(3, '지방소득세 2%', won(loc)));
        rows.push(stepRow(4, '월 원천징수 합계 (소득세 + 지방소득세)', won(one.monthlyTax)));
        rows.push(stepRow(5, '월 실수령 (세전 − 원천징수)', won(one.monthlyNet)));
        rows.push(stepRow(6, '지급 기간 ' + one.months + '회 동안 1개당 총 세금', won(one.totalTax)));
      } else {
        rows.push(stepRow(1, '일시금 세전 당첨금', won(one.gross)));
        rows.push(stepRow(2, one.gross <= 2000000 ? '200만 원 이하이므로 비과세' : '200만 원 초과 · 22% 과세', won(one.tax)));
        rows.push(stepRow(3, '실수령액', won(one.net)));
      }
      return '<p class="muted" style="margin:12px 0 0"><b>' + one.name + ' 1개 기준</b></p>' +
        '<ol class="steps">' + rows.join('') + '</ol>';
    }).join('');
    return '<details class="tax-detail"><summary>세금 계산 과정 보기</summary>' + blocks +
      '<p class="muted">계산한 개수는 위 금액에 개수만큼 곱해집니다.</p></details>';
  }

  function renderResult() {
    var c = P.calcCombo(counts);
    var box = el('result');
    if (!c.lines.length) {
      box.innerHTML = '<p class="muted">등수별 개수를 하나 이상 입력하면 결과가 표시됩니다.</p>';
      return;
    }

    var first = P.monthlyNetAt(counts, 1);
    var after10 = P.monthlyNetAt(counts, 121);
    var hasPension = c.pensionTotalNet > 0;

    var pensionBlock = hasPension
      ? '<div class="grid two">' +
        '<div class="stat hi"><small>1개월차 월 실수령 (연금 합계)</small><b>' + won(first) + '</b></div>' +
        '<div class="stat"><small>121회차 이후 월 실수령</small><b>' + won(after10) + '</b></div>' +
        '</div>' +
        '<div class="sub">' +
        line('연금 총 세전 지급액', won(c.pensionTotalGross)) +
        line('연금 총 원천징수액', won(c.pensionTotalTax)) +
        line('연금 총 실수령액', won(c.pensionTotalNet)) +
        line('마지막 지급 회차', c.maxMonths + '회차') +
        '</div>'
      : '';

    var lumpBlock = c.lumpTotalNet > 0
      ? '<div class="sub">' +
        line('일시금 총 세전 당첨금', won(c.lumpTotalGross)) +
        line('일시금 총 세금', won(c.lumpTotalTax)) +
        line('일시금 총 실수령액 (한 번에 지급)', won(c.lumpTotalNet)) +
        '</div>'
      : '';

    box.innerHTML =
      '<div class="big">' + won(c.grandTotalNet) + '</div>' +
      '<small>입력한 당첨 조합 전체의 세후 합계</small>' +
      '<div class="grid two" style="margin-top:12px">' +
      '<div class="stat"><small>세전 합계</small><b>' + won(c.grandTotalGross) + '</b></div>' +
      '<div class="stat"><small>원천징수 합계</small><b>' + won(c.grandTotalTax) + '</b></div>' +
      '</div>' +
      pensionBlock + lumpBlock + taxDetailHTML(c);
  }

  function renderBreakdown() {
    var c = P.calcCombo(counts);
    if (!c.lines.length) {
      el('breakdown').innerHTML = '';
      return;
    }
    var rows = c.lines.map(function (l) {
      return '<tr><td>' + l.name + '</td><td>' + l.count.toLocaleString('ko-KR') + '개</td>' +
        '<td>' + (l.kind === 'pension' ? '연금식' : '일시금') + '</td>' +
        '<td>' + won(l.subGross) + '</td><td>' + won(l.subTax) + '</td><td>' + won(l.subNet) + '</td></tr>';
    }).join('');
    el('breakdown').innerHTML =
      '<table><thead><tr><th>등수</th><th>개수</th><th>지급 방식</th><th>세전</th><th>원천징수</th><th>실수령</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  function update() {
    renderResult();
    renderBreakdown();
  }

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

  function reset() {
    counts = clone(DEFAULT_COUNTS);
    P.RANKS.forEach(function (r) {
      var inp = el('c-' + r.id);
      inp.value = String(counts[r.id]);
      inp.classList.remove('invalid');
      el('err-' + r.id).textContent = '';
    });
    update();
  }

  initTheme();
  buildInputs();
  el('reset').addEventListener('click', reset);
  update();
})();
