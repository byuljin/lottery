/*
 * 연금복권720+ 당첨금 계산 로직 (순수 함수, DOM 의존 없음)
 *
 * 기준: 동행복권 연금복권720+ 안내
 * - 1등: 월 700만 원 × 20년 (240회 분할 지급)
 * - 2등, 보너스: 월 100만 원 × 10년 (120회 분할 지급)
 * - 3등 100만 원, 4등 10만 원, 5등 5만 원, 6등 5천 원, 7등 1천 원 (일시금)
 * - 연금식 당첨금은 지급 때마다 22% 원천징수 (안내 기준)
 * - 일시금은 200만 원 이하 비과세. 200만 원 초과 시 22%로 가정 (현재 등수에는 해당 없음)
 *
 * 한 번에 여러 등수가 섞여 당첨될 수 있으므로 등수별 개수를 받아 합산한다.
 * 예: 1등 1개 + 5등 4개, 2등 2개 + 1등 1개 등.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.PensionCalc = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TAX_RATE = 0.22;
  var LUMP_TAX_FREE_LIMIT = 2000000;

  var RANKS = [
    { id: '1', name: '1등', kind: 'pension', monthly: 7000000, years: 20 },
    { id: '2', name: '2등', kind: 'pension', monthly: 1000000, years: 10 },
    { id: 'b', name: '보너스', kind: 'pension', monthly: 1000000, years: 10 },
    { id: '3', name: '3등', kind: 'lump', amount: 1000000 },
    { id: '4', name: '4등', kind: 'lump', amount: 100000 },
    { id: '5', name: '5등', kind: 'lump', amount: 50000 },
    { id: '6', name: '6등', kind: 'lump', amount: 5000 },
    { id: '7', name: '7등', kind: 'lump', amount: 1000 }
  ];

  function findRank(id) {
    for (var i = 0; i < RANKS.length; i++) {
      if (RANKS[i].id === id) return RANKS[i];
    }
    return null;
  }

  /** 일시금 세금 (200만 원 이하 비과세) */
  function lumpTax(amount) {
    return amount > LUMP_TAX_FREE_LIMIT ? Math.round(amount * TAX_RATE) : 0;
  }

  /** 등수 1게임(1장) 계산 */
  function calcRank(rank) {
    if (rank.kind === 'pension') {
      var months = rank.years * 12;
      var monthlyTax = Math.round(rank.monthly * TAX_RATE);
      var monthlyNet = rank.monthly - monthlyTax;
      return {
        id: rank.id,
        name: rank.name,
        kind: 'pension',
        months: months,
        monthlyGross: rank.monthly,
        monthlyTax: monthlyTax,
        monthlyNet: monthlyNet,
        totalGross: rank.monthly * months,
        totalTax: monthlyTax * months,
        totalNet: monthlyNet * months
      };
    }
    var tax = lumpTax(rank.amount);
    return {
      id: rank.id,
      name: rank.name,
      kind: 'lump',
      gross: rank.amount,
      tax: tax,
      net: rank.amount - tax
    };
  }

  /** 등수별 개수 counts = { '1': 1, '5': 4, ... } 로 전체 결과 계산 */
  function calcCombo(counts) {
    var out = {
      lines: [],
      pensionMonthlyNet: 0,
      pensionTotalGross: 0,
      pensionTotalTax: 0,
      pensionTotalNet: 0,
      lumpTotalGross: 0,
      lumpTotalTax: 0,
      lumpTotalNet: 0,
      grandTotalNet: 0,
      grandTotalGross: 0,
      grandTotalTax: 0,
      maxMonths: 0
    };
    RANKS.forEach(function (r) {
      var n = counts[r.id] || 0;
      if (!n) return;
      var one = calcRank(r);
      if (one.kind === 'pension') {
        out.lines.push({ id: r.id, name: r.name, count: n, kind: 'pension', one: one,
          subGross: one.totalGross * n, subTax: one.totalTax * n, subNet: one.totalNet * n,
          monthlyNet: one.monthlyNet * n });
        out.pensionMonthlyNet += one.monthlyNet * n;
        out.pensionTotalGross += one.totalGross * n;
        out.pensionTotalTax += one.totalTax * n;
        out.pensionTotalNet += one.totalNet * n;
        if (one.months > out.maxMonths) out.maxMonths = one.months;
      } else {
        out.lines.push({ id: r.id, name: r.name, count: n, kind: 'lump', one: one,
          subGross: one.gross * n, subTax: one.tax * n, subNet: one.net * n });
        out.lumpTotalGross += one.gross * n;
        out.lumpTotalTax += one.tax * n;
        out.lumpTotalNet += one.net * n;
      }
    });
    out.grandTotalGross = out.pensionTotalGross + out.lumpTotalGross;
    out.grandTotalTax = out.pensionTotalTax + out.lumpTotalTax;
    out.grandTotalNet = out.pensionTotalNet + out.lumpTotalNet;
    return out;
  }

  /** month 회차(1부터)에 받는 연금 세후 월 합계 */
  function monthlyNetAt(counts, month) {
    var sum = 0;
    RANKS.forEach(function (r) {
      var n = counts[r.id] || 0;
      if (!n || r.kind !== 'pension') return;
      var one = calcRank(r);
      if (month >= 1 && month <= one.months) sum += one.monthlyNet * n;
    });
    return sum;
  }

  /**
   * 입력값 검사 (정수, 범위)
   * 빈 값, 숫자가 아닌 값, 정수가 아닌 값, 범위 밖이면 ok:false
   */
  function parseInteger(raw, min, max) {
    var s = String(raw == null ? '' : raw).replace(/,/g, '').trim();
    if (s === '') return { ok: false, error: '값을 입력해 주세요.' };
    var n = Number(s);
    if (!isFinite(n) || Math.floor(n) !== n) return { ok: false, error: '정수로 입력해 주세요.' };
    if (n < min) return { ok: false, error: min + ' 이상으로 입력해 주세요.' };
    if (n > max) return { ok: false, error: max + ' 이하로 입력해 주세요.' };
    return { ok: true, value: n };
  }

  return {
    RANKS: RANKS,
    TAX_RATE: TAX_RATE,
    findRank: findRank,
    lumpTax: lumpTax,
    calcRank: calcRank,
    calcCombo: calcCombo,
    monthlyNetAt: monthlyNetAt,
    parseInteger: parseInteger
  };
});
