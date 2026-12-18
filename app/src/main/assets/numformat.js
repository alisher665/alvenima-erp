/* ============================================================
   ALVENIMA ERP — numformat.js
   Единый формат чисел: точка — разделитель тысяч, запятая — дроби.

   Что делает:
   1. Все числовые поля (type="number" и inputmode="decimal")
      по мере ввода показывают 1.000 / 100.000 / 1.000.000,
      дробная часть — через запятую: 1.200,50.
   2. Код приложения по-прежнему читает из поля обычное число:
      input.value для «1.000,5» вернёт «1000.5», поэтому все
      parseFloat / Number работают без изменений.
   3. Вывод сумм через toLocaleString('ru-RU') тоже рисует
      точки: «1.000» вместо «1 000» или «1000».
   ============================================================ */
(function () {
    'use strict';

    var nativeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

    function nativeGet(el) { return nativeDesc.get.call(el); }
    function nativeSet(el, v) { nativeDesc.set.call(el, v); }

    function isNum(el) {
        return !!(el && el.dataset && el.dataset.numfmt === '1');
    }

    /* ------------------------------------------------------------
       Преобразование «отформатированного» текста в число для расчётов
       «1.000,5» -> «1000.5», «1.000» -> «1000», «12,5» -> «12.5»
       ------------------------------------------------------------ */
    function toRaw(display) {
        var s = String(display == null ? '' : display).replace(/\s|\u00A0/g, '');
        if (!s) return '';

        var neg = s.charAt(0) === '-';
        if (neg) s = s.slice(1);

        var comma = s.indexOf(',');
        if (comma !== -1) {
            var ip = s.slice(0, comma).replace(/\./g, '');
            var dp = s.slice(comma + 1).replace(/[^\d]/g, '');
            s = ip + (dp ? '.' + dp : '');
        } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
            // «1.000», «12.345.678» — точки это тысячи
            s = s.replace(/\./g, '');
        } else if (s.indexOf('.') !== s.lastIndexOf('.')) {
            // несколько точек, но не подходит под разряды — считаем их тысячами
            s = s.replace(/\./g, '');
        }

        s = s.replace(/[^\d.]/g, '');
        return (neg ? '-' : '') + s;
    }

    /* ------------------------------------------------------------
       Любое значение -> строка с точками-разделителями и запятой
       ------------------------------------------------------------ */
    function formatDisplay(value) {
        if (value === null || value === undefined) return '';
        var s = String(value).replace(/\s|\u00A0/g, '');
        if (!s) return '';

        var neg = false;
        if (s.charAt(0) === '-') { neg = true; s = s.slice(1); }
        else if (s.charAt(0) === '+') { s = s.slice(1); }

        var comma = s.indexOf(',');
        var intDigits = '';
        var decDigits = '';

        if (comma !== -1) {
            intDigits = s.slice(0, comma).replace(/[^\d]/g, '');
            decDigits = s.slice(comma + 1).replace(/[^\d]/g, '').slice(0, 3);
        } else if (/^\d{1,3}(\.\d{3})+(\d*)$/.test(s)) {
            // уже с точками-тысячами (возможно, пользователь дописал цифру в конце)
            intDigits = s.replace(/\./g, '');
        } else if (s.indexOf('.') !== -1) {
            var dot = s.indexOf('.');
            intDigits = s.slice(0, dot).replace(/[^\d]/g, '');
            decDigits = s.slice(dot + 1).replace(/[^\d]/g, '').slice(0, 3);
        } else {
            intDigits = s.replace(/[^\d]/g, '');
        }

        if (!intDigits && !decDigits) return '';

        intDigits = intDigits.replace(/^0+(?=\d)/, '');
        var grouped = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        var out = grouped;
        if (comma !== -1 || decDigits) out += ',' + decDigits;

        return (neg ? '-' : '') + out;
    }

    /* ------------------------------------------------------------
       Поля: превращаем type="number" в текст, чтобы в нём могли
       быть точки-разделители. Мобильная цифровая клавиатура
       остаётся (inputmode="decimal").
       ------------------------------------------------------------ */
    function ensure(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        if (isNum(el)) return true;

        var type = (el.getAttribute('type') || 'text').toLowerCase();
        var im = (el.getAttribute('inputmode') || '').toLowerCase();

        if (type !== 'number' && im !== 'decimal') return false;

        if (type === 'number') {
            el.type = 'text';
            el.setAttribute('inputmode', 'decimal');
        }

        el.setAttribute('data-numfmt', '1');

        var cur = nativeGet(el);
        if (cur) nativeSet(el, formatDisplay(cur));

        return true;
    }

    function scan(root) {
        if (!root || !root.querySelectorAll) return;
        var list = root.querySelectorAll('input[type="number"], input[inputmode="decimal"]');
        for (var i = 0; i < list.length; i++) ensure(list[i]);
    }

    /* ------------------------------------------------------------
       Сохранение позиции курсора при переформатировании
       ------------------------------------------------------------ */
    function countDigits(str) {
        var m = String(str).match(/\d/g);
        return m ? m.length : 0;
    }

    function indexAfterDigits(str, n) {
        if (n <= 0) return str.charAt(0) === '-' ? 1 : 0;
        var seen = 0;
        for (var i = 0; i < str.length; i++) {
            if (/\d/.test(str.charAt(i))) {
                seen++;
                if (seen === n) return i + 1;
            }
        }
        return str.length;
    }

    function handleInput(el) {
        var disp = nativeGet(el);
        var start = el.selectionStart;
        var before = (start === null || start === undefined) ? disp.length : start;
        var digitsBefore = countDigits(disp.slice(0, before));

        var formatted = formatDisplay(disp);
        if (formatted === disp) return;

        nativeSet(el, formatted);
        var pos = indexAfterDigits(formatted, digitsBefore);
        try { el.setSelectionRange(pos, pos); } catch (e) {}
    }

    function handleBlur(el) {
        var disp = nativeGet(el);
        var formatted = formatDisplay(disp).replace(/,$/, '');
        if (formatted !== disp) nativeSet(el, formatted);
    }

    /* ------------------------------------------------------------
       Перехват чтения/записи .value
       Чтение отдаёт «сырое» число, запись — красиво форматирует.
       ------------------------------------------------------------ */
    Object.defineProperty(HTMLInputElement.prototype, 'value', {
        configurable: true,
        enumerable: true,
        get: function () {
            var v = nativeGet(this);
            return isNum(this) ? toRaw(v) : v;
        },
        set: function (v) {
            if (isNum(this)) nativeSet(this, formatDisplay(v));
            else nativeSet(this, v);
        }
    });

    /* ------------------------------------------------------------
       События (делегирование — работает и для динамических окон)
       ------------------------------------------------------------ */
    document.addEventListener('focusin', function (e) {
        ensure(e.target);
    }, true);

    document.addEventListener('input', function (e) {
        var el = e.target;
        if (!el || el.tagName !== 'INPUT') return;
        if (!ensure(el)) return;
        handleInput(el);
    }, true);

    document.addEventListener('blur', function (e) {
        var el = e.target;
        if (el && isNum(el)) handleBlur(el);
    }, true);

    /* ------------------------------------------------------------
       Новые поля, появляющиеся после innerHTML (диалоги, окна)
       ------------------------------------------------------------ */
    function observe() {
        scan(document);
        if (typeof MutationObserver === 'undefined') return;
        var mo = new MutationObserver(function (mutations) {
            for (var i = 0; i < mutations.length; i++) {
                var added = mutations[i].addedNodes;
                for (var j = 0; j < added.length; j++) {
                    var node = added[j];
                    if (!node || node.nodeType !== 1) continue;
                    if (node.tagName === 'INPUT') ensure(node);
                    scan(node);
                }
            }
        });
        mo.observe(document.documentElement, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', observe);
    } else {
        observe();
    }

    /* ------------------------------------------------------------
       Вывод сумм: toLocaleString('ru-RU') тоже с точками
       ------------------------------------------------------------ */
    function formatNumLocale(num, maxFrac, minFrac) {
        if (!isFinite(num)) return String(num);
        maxFrac = Math.max(0, Math.min(20, maxFrac === undefined || maxFrac === null ? 3 : Number(maxFrac)));
        minFrac = Math.max(0, Math.min(maxFrac, minFrac === undefined || minFrac === null ? 0 : Number(minFrac)));

        var neg = num < 0;
        var fixed = Math.abs(num).toFixed(maxFrac);
        var parts = fixed.split('.');
        var ip = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        var dp = parts[1] || '';

        while (dp.length > minFrac && dp.charAt(dp.length - 1) === '0') {
            dp = dp.slice(0, -1);
        }

        var out = dp.length ? ip + ',' + dp : ip;
        return (neg ? '-' : '') + out;
    }

    var origNumberToLocale = Number.prototype.toLocaleString;
    Number.prototype.toLocaleString = function (locales, options) {
        try {
            var loc = locales;
            var ru = (loc === undefined || loc === null || loc === 'ru-RU' || loc === 'ru');
            if (ru) {
                if (!options) {
                    return formatNumLocale(Number(this), 3, 0);
                }
                // Разрешаем только «числовые» опции (без стилей валюты и т.п.)
                var keys = Object.keys(options);
                var simple = true;
                for (var i = 0; i < keys.length; i++) {
                    var k = keys[i];
                    if (k !== 'maximumFractionDigits' && k !== 'minimumFractionDigits' && k !== 'useGrouping') {
                        simple = false;
                        break;
                    }
                }
                if (simple && options.useGrouping !== false) {
                    return formatNumLocale(Number(this), options.maximumFractionDigits, options.minimumFractionDigits);
                }
            }
        } catch (e) {}
        return origNumberToLocale.apply(this, arguments);
    };

    /* Публичные помощники (на случай, если понадобятся в коде) */
    window.AlvNumberFormat = {
        format: formatDisplay,
        toRaw: toRaw
    };
})();
