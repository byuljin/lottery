/*
 * 숫자 입력칸 옆에 ▲▼ 버튼을 붙이는 공통 스크립트.
 * 기존 input 요소를 그대로 두고 감싸기만 하므로, 각 페이지의 id 기반 코드는 그대로 동작한다.
 * 버튼을 누르면 input 이벤트를 발생시켜 기존 입력 검사와 계산이 같이 돌도록 한다.
 */
(function () {
  'use strict';

  function stepOf(input) {
    var s = parseFloat(input.getAttribute('data-step') || input.step || '1');
    return s > 0 ? s : 1;
  }

  function decimalsOf(s) {
    var part = String(s).split('.')[1];
    return part ? part.length : 0;
  }

  function step(input, dir) {
    if (input.disabled) return;
    var s = stepOf(input);
    var min = input.min === '' ? -Infinity : parseFloat(input.min);
    var max = input.max === '' ? Infinity : parseFloat(input.max);
    var cur = parseFloat(String(input.value).replace(/,/g, ''));
    if (!isFinite(cur)) cur = isFinite(min) ? min : 0;
    var next = Number((cur + dir * s).toFixed(decimalsOf(s)));
    if (next < min) next = min;
    if (next > max) next = max;
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function wrap(input) {
    if (input.parentNode && input.parentNode.classList && input.parentNode.classList.contains('num-wrap')) return;
    var box = document.createElement('div');
    box.className = 'num-wrap';
    input.parentNode.insertBefore(box, input);
    box.appendChild(input);

    var spin = document.createElement('div');
    spin.className = 'spin';
    spin.innerHTML =
      '<button type="button" class="spin-up" aria-label="' + (input.getAttribute('aria-label') || '값') + ' 올리기">▲</button>' +
      '<button type="button" class="spin-down" aria-label="' + (input.getAttribute('aria-label') || '값') + ' 내리기">▼</button>';
    box.appendChild(spin);

    spin.querySelector('.spin-up').addEventListener('click', function () { step(input, 1); });
    spin.querySelector('.spin-down').addEventListener('click', function () { step(input, -1); });
  }

  function addSpinners(root) {
    (root || document).querySelectorAll('input[type="number"]').forEach(wrap);
  }

  window.addSpinners = addSpinners;
  addSpinners(document);
})();
