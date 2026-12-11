'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../pension-calc.js');

test('1등 1장: 월 700만원, 원천징수 22%로 월 546만원, 240회', () => {
  const r = P.calcRank(P.findRank('1'));
  assert.equal(r.monthlyTax, 1540000);
  assert.equal(r.monthlyNet, 5460000);
  assert.equal(r.months, 240);
  assert.equal(r.totalNet, 5460000 * 240);
});

test('2등·보너스: 월 78만원 실수령, 120회', () => {
  for (const id of ['2', 'b']) {
    const r = P.calcRank(P.findRank(id));
    assert.equal(r.monthlyNet, 780000);
    assert.equal(r.months, 120);
  }
});

test('일시금 등수는 세금 없음', () => {
  for (const id of ['3', '4', '5', '6', '7']) {
    const r = P.calcRank(P.findRank(id));
    assert.equal(r.tax, 0);
    assert.equal(r.net, r.gross);
  }
});

test('섞인 조합: 1등 1개 + 5등 4개', () => {
  const c = P.calcCombo({ '1': 1, '5': 4 });
  assert.equal(c.pensionTotalNet, 5460000 * 240);
  assert.equal(c.lumpTotalNet, 200000);
  assert.equal(c.grandTotalNet, 5460000 * 240 + 200000);
  assert.equal(c.lines.length, 2);
});

test('섞인 조합: 2등 2개 + 1등 1개의 첫 달 실수령은 702만원', () => {
  const counts = { '1': 1, '2': 2 };
  assert.equal(P.monthlyNetAt(counts, 1), 5460000 + 2 * 780000);
  // 10년(120회) 이후에는 1등만 남는다
  assert.equal(P.monthlyNetAt(counts, 121), 5460000);
  assert.equal(P.monthlyNetAt(counts, 241), 0);
});

test('같은 조합이라도 등수 입력 순서와 무관하게 같은 합계', () => {
  const a = P.calcCombo({ '2': 3, '4': 1 });
  const b = P.calcCombo({ '4': 1, '2': 3 });
  assert.equal(a.grandTotalNet, b.grandTotalNet);
  assert.equal(a.grandTotalNet, 780000 * 120 * 3 + 100000);
});

test('입력 검사', () => {
  assert.equal(P.parseInteger('', 0, 10).ok, false);
  assert.equal(P.parseInteger('-1', 0, 10).ok, false);
  assert.equal(P.parseInteger('1.5', 0, 10).ok, false);
  assert.equal(P.parseInteger('11', 0, 10).ok, false);
  assert.deepEqual(P.parseInteger('0', 0, 10), { ok: true, value: 0 });
});
