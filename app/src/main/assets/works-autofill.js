/* ============================================================
   ALVENIMA ERP — works-autofill.js
   Подсказки из справочника работ для сметы:
   название, цена и единица подставляются при выборе.
   Подключать последним.
   ============================================================ */
(function () {
    'use strict';

    let works = [];
    let listEl = null;

    function esc(value) {
        return String(value).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function isVisible(el) {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);

        return rect.width > 0 && rect.height > 0 &&
            style.display !== 'none' && style.visibility !== 'hidden';
    }

    function fieldText(el) {
        let label = '';

        if (el.labels && el.labels.length) {
            label = Array.from(el.labels).map(function (l) {
                return l.textContent;
            }).join(' ');
        }

        return (
            (el.placeholder || '') + ' ' +
            (el.id || '') + ' ' +
            (el.name || '') + ' ' +
            (el.getAttribute('aria-label') || '') + ' ' +
            label
        ).toLowerCase();
    }

    function getName(item) {
        return item.name || item.title || item.work || item.workName ||
            item['название'] || item['наименование'] || '';
    }

    function getPrice(item) {
        const raw = item.price ?? item.salePrice ?? item.pricePerUnit ??
            item['цена'] ?? item.cost;

        const cleaned = String(raw).replace(/\s/g, '').replace(',', '.');
        const num = parseFloat(cleaned);

        return Number.isFinite(num) ? num : 0;
    }

    function getUnit(item) {
        return item.unit || item.unitName || item['ед'] || item['единица'] || '';
    }

    function normalizeUnit(value) {
        return String(value).toLowerCase()
            .replace(/кв\.?\s*м/g, 'м²')
            .replace(/куб\.?\s*м/g, 'м³')
            .replace(/м2/g, 'м²')
            .replace(/м3/g, 'м³')
            .replace(/\./g, '')
            .trim();
    }

    function collectWorks() {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));

        const preferred = keys.filter(function (k) {
            return /work|работ/i.test(k);
        });
        const fallback = keys.filter(function (k) {
            return /price|цен/i.test(k);
        });
        const useKeys = preferred.length ? preferred : fallback;
        const result = [];

        useKeys.forEach(function (key) {
            let data;
            try {
                data = JSON.parse(localStorage.getItem(key));
            } catch (e) {
                return;
            }

            let arr = null;

            if (Array.isArray(data)) {
                arr = data;
            } else if (data && Array.isArray(data.items)) {
                arr = data.items;
            } else if (data && Array.isArray(data.works)) {
                arr = data.works;
            } else if (data && typeof data === 'object') {
                const values = Object.values(data);
                if (values.length && values.every(function (v) {
                    return v && typeof v === 'object';
                })) {
                    const names = Object.keys(data);
                    arr = values.map(function (v, index) {
                        if (!v.name && !v.title) {
                            return Object.assign({ name: names[index] }, v);
                        }
                        return v;
                    });
                }
            }

            if (!arr) return;

            arr.forEach(function (item) {
                if (!item || typeof item !== 'object') return;

                const name = String(getName(item)).trim();
                if (!name) return;

                const price = getPrice(item);
                const unit = String(getUnit(item)).trim();

                if (!price && !unit) return;

                result.push({ name: name, price: price, unit: unit });
            });
        });

        const map = new Map();

        result.forEach(function (m) {
            const key = m.name.toLowerCase();
            const prev = map.get(key);

            if (!prev) {
                map.set(key, m);
            } else if (!prev.price && m.price) {
                map.set(key, m);
            }
        });

        return Array.from(map.values());
    }

    function ensureList() {
        if (listEl && document.body.contains(listEl)) return listEl;

        listEl = document.getElementById('works-autofill-list');

        if (!listEl) {
            listEl = document.createElement('datalist');
            listEl.id = 'works-autofill-list';
            document.body.appendChild(listEl);
        }

        return listEl;
    }

    function renderList() {
        const list = ensureList();
        list.innerHTML = works.map(function (m) {
            return '<option value="' + esc(m.name) + '"></option>';
        }).join('');
    }

    function findNameInput() {
        const inputs = Array.from(document.querySelectorAll('input'));

        return inputs.find(function (el) {
            if (!isVisible(el)) return false;
            if (el.type && el.type !== 'text' && el.type !== 'search') return false;

            const text = fieldText(el);
            if (/поиск|search|фильтр|filter/.test(text)) return false;

            if (/название работ|наименование работ|работа|work|sm-name|work-name/.test(text)) {
                return true;
            }

            const smeta = el.closest('#view-smeta, [id*="smeta"], .smeta-modal');
            return !!smeta && /название|наименование/.test(text);
        });
    }

    function findPriceInput(scope, nameInput) {
        const inputs = Array.from(scope.querySelectorAll('input'));

        return inputs.find(function (el) {
            if (el === nameInput) return false;
            if (!isVisible(el)) return false;

            return /цена|price|стоимост|cost/.test(fieldText(el));
        });
    }

    function fillUnit(scope, unit) {
        if (!unit) return;

        const target = normalizeUnit(unit);

        Array.from(scope.querySelectorAll('select')).forEach(function (select) {
            const option = Array.from(select.options).find(function (opt) {
                return normalizeUnit(opt.textContent) === target;
            });

            if (option) select.value = option.value;
        });

        Array.from(scope.querySelectorAll('input')).forEach(function (el) {
            if (!el.value && /ед|unit/.test(fieldText(el))) {
                el.value = unit;
            }
        });
    }

    function findScope(input) {
        let el = input.parentElement;

        while (el && el !== document.body) {
            const inputs = Array.from(el.querySelectorAll('input'));

            const hasPrice = inputs.some(function (other) {
                return other !== input && isVisible(other) &&
                    /цена|price|стоимост|cost/.test(fieldText(other));
            });

            if (hasPrice) return el;
            el = el.parentElement;
        }

        return input.closest('form, .modal, .sheet, [id*="smeta"], #view-smeta') || document;
    }

    function attach() {
        const input = findNameInput();
        if (!input || input.dataset.worksAutofill === '1') return;

        works = collectWorks();
        if (!works.length) return;

        renderList();
        input.setAttribute('list', ensureList().id);
        input.dataset.worksAutofill = '1';

        input.addEventListener('focus', function () {
            works = collectWorks();
            renderList();
        });

        input.addEventListener('input', function () {
            const value = input.value.trim().toLowerCase();
            if (!value) return;

            const match = works.find(function (m) {
                return m.name.toLowerCase() === value;
            });

            if (!match) return;

            const scope = findScope(input);
            const priceInput = findPriceInput(scope, input);

            if (priceInput && !priceInput.value && match.price) {
                priceInput.value = match.price;
            }

            fillUnit(scope, match.unit);
        });

        console.log('[works-autofill] attached, works:', works.length);
    }

    let scheduled = false;

    function scheduleAttach() {
        if (scheduled) return;
        scheduled = true;

        setTimeout(function () {
            scheduled = false;
            attach();
        }, 120);
    }

    const observer = new MutationObserver(scheduleAttach);
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(attach, 600);
    });

    window.addEventListener('load', function () {
        setTimeout(attach, 400);
    });

    setInterval(attach, 2500);
})();
