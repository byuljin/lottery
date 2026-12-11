/*
 * 로또 6/45 당첨금 계산 로직 (순수 함수, DOM 의존 없음)
 *
 * 계산 기준 (인수인계 문서 기준)
 * - 2·3등 전체 당첨금은 기본적으로 1등 전체 당첨금의 1/6로 추정한다.
 *   (이월금 등 회차별 예외가 있으면 직접 입력 옵션을 사용한다.)
 * - 4등은 1게임 5만원 고정이며 세금 없음.
 * - 세금은 "게임 1건"마다 따로 계산한다. 여러 게임의 당첨금을 합쳐서 한꺼번에 과세하지 않는다.
 * - 당첨금 200만원 이하 비과세. 200만원 초과이면 해당 게임 당첨금 전체를 과세 대상으로 본다.
 *   과세 대상 중 3억원까지는 소득세 20% + 지방소득세 2%, 3억원 초과분은 소득세 30% + 지방소득세 3%.
 * - 복권 구입비 공제와 원 단위 절사는 적용하지 않은 추정치다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.LottoCalc = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EOK = 100000000;           // 1억 원 (원 단위 환산)
  var FOURTH_PRIZE = 50000;      // 4등 1게임 고정 당첨금
  var TAX_FREE_LIMIT = 2000000;  // 200만원 이하 비과세 기준
  var BRACKET = 300000000;       // 3억원 세율 구간 경계
  var SHARE_OF_FIRST = 6;        // 2·3등 각각 1등 총액의 1/6

  var RATE_LOW = { income: 0.20, local: 0.02 };   // 3억원 이하 구간
  var RATE_HIGH = { income: 0.30, local: 0.03 };  // 3억원 초과 구간

  /** 게임 1건의 세금 계산 (원 단위 반올림) */
  function taxPerGame(gross) {
    if (!(gross > TAX_FREE_LIMIT)) {
      return { income: 0, local: 0, total: 0 };
    }
    var low = Math.min(gross, BRACKET);
    var high = Math.max(0, gross - BRACKET);
    var income = Math.round(low * RATE_LOW.income + high * RATE_HIGH.income);
    var local = Math.round(low * RATE_LOW.local + high * RATE_HIGH.local);
    return { income: income, local: local, total: income + local };
  }

  /** 등수 하나의 결과 묶음 생성 */
  function makeRank(games, myGames, totalGross, gross) {
    var tax = taxPerGame(gross);
    var net = gross - tax.total;
    return {
      games: games,
      myGames: myGames,
      perGame: {
        gross: gross,
        income: tax.income,
        local: tax.local,
        tax: tax.total,
        net: net,
        rate: gross > 0 ? tax.total / gross : 0,      // 실효세율 (0~1)
        ratio: net > 0 ? tax.total / net : 0           // 세금 / 실수령
      },
      total: {
        gross: totalGross,
        tax: tax.total * games,
        net: net * games
      },
      mine: {
        gross: gross * myGames,
        tax: tax.total * myGames,
        net: net * myGames
      }
    };
  }

  /**
   * 전체 시나리오 계산
   * input = {
   *   firstTotal: 1등 전체 당첨금(원),
   *   second: { override: bool, total: 2등 전체 당첨금(원) },
   *   third:  { override: bool, total: 3등 전체 당첨금(원) },
   *   games:  { 1: n, 2: n, 3: n, 4: n },   // 등수별 전체 당첨 게임 수
   *   myGames:{ 1: n, 2: n, 3: n, 4: n }    // 내 당첨 게임 수
   * }
   */
  function buildScenario(input) {
    var totals = {
      1: input.firstTotal,
      2: input.second.override ? input.second.total : input.firstTotal / SHARE_OF_FIRST,
      3: input.third.override ? input.third.total : input.firstTotal / SHARE_OF_FIRST
    };
    var out = {};
    [1, 2, 3].forEach(function (r) {
      var games = input.games[r];
      var gross = games > 0 ? totals[r] / games : 0;
      out[r] = makeRank(games, input.myGames[r], totals[r], gross);
    });
    var games4 = input.games[4];
    out[4] = makeRank(games4, input.myGames[4], FOURTH_PRIZE * games4, FOURTH_PRIZE);

    var sum = { gross: 0, tax: 0, net: 0 };
    var mine = { gross: 0, tax: 0, net: 0 };
    [1, 2, 3, 4].forEach(function (r) {
      sum.gross += out[r].total.gross;
      sum.tax += out[r].total.tax;
      sum.net += out[r].total.net;
      mine.gross += out[r].mine.gross;
      mine.tax += out[r].mine.tax;
      mine.net += out[r].mine.net;
    });
    out.totals = { all: sum, mine: mine, totals: totals };
    return out;
  }

  /** 당첨 게임 수별 비교표 행 (1게임 기준) */
  function compareRows(totalGross, counts) {
    return counts.map(function (n) {
      var gross = totalGross / n;
      var tax = taxPerGame(gross);
      var net = gross - tax.total;
      return {
        games: n,
        gross: gross,
        tax: tax.total,
        net: net,
        rate: gross > 0 ? tax.total / gross : 0
      };
    });
  }

  /**
   * 입력값 검사
   * opts = { min, max, integer }
   * 빈 값, 숫자가 아닌 값, 범위 밖, 정수 조건 위반은 모두 ok:false로 돌려준다.
   */
  function parseBounded(raw, opts) {
    var s = String(raw == null ? '' : raw).replace(/,/g, '').trim();
    if (s === '') {
      return { ok: false, error: '값을 입력해 주세요.' };
    }
    var n = Number(s);
    if (!isFinite(n)) {
      return { ok: false, error: '숫자만 입력할 수 있습니다.' };
    }
    if (opts.integer && Math.floor(n) !== n) {
      return { ok: false, error: '정수로 입력해 주세요.' };
    }
    if (n < opts.min) {
      return { ok: false, error: opts.min.toLocaleString('ko-KR') + ' 이상으로 입력해 주세요.' };
    }
    if (n > opts.max) {
      return { ok: false, error: opts.max.toLocaleString('ko-KR') + ' 이하로 입력해 주세요.' };
    }
    return { ok: true, value: n };
  }

  return {
    EOK: EOK,
    FOURTH_PRIZE: FOURTH_PRIZE,
    TAX_FREE_LIMIT: TAX_FREE_LIMIT,
    BRACKET: BRACKET,
    SHARE_OF_FIRST: SHARE_OF_FIRST,
    taxPerGame: taxPerGame,
    buildScenario: buildScenario,
    compareRows: compareRows,
    parseBounded: parseBounded
  };
});
