/* ============================================================
   ALVENIMA ERP — materials-autofill.js
   Связывает справочник материалов со складом:
   подсказывает названия и подставляет цену/единицу.
   Подключать последним.
   ============================================================ */
(function () {
    'use strict';

    let materials = [];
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
        return item.name || item.title || item.material || item.materialName ||
            item['название'] || item['наименование'] || '';
    }

    function getPrice(item) {
        const raw = item.price ?? item.salePrice ?? item.pricePerUnit ??
            item['цена'] ?? item.cost;
        const num = Number(raw);
        return Number.isFinite(num) ? num : 0;
    }

    function getUnit(item) {
        return item.unit || item.unitName || item['ед'] || item['единица'] || '';
    }

    function collectMaterials() {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));

        const preferred = keys.filter(function (k) {
            return /material|мат|справочник/i.test(k);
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
            } else if (data && Array.isArray(data.materials)) {
                arr = data.materials;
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

        listEl = document.getElementById('materials-autofill-list');

        if (!listEl) {
            listEl = document.createElement('datalist');
            listEl.id = 'materials-autofill-list';
            document.body.appendChild(listEl);
        }

        return listEl;
    }

    function renderList() {
        const list = ensureList();
        list.innerHTML = materials.map(function (m) {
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

            return /название материал|материал|material|наименование|wh-name|mat-name/.test(text);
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

        const normalized = unit.toLowerCase();

        Array.from(scope.querySelectorAll('select')).forEach(function (select) {
            const option = Array.from(select.options).find(function (opt) {
                return opt.textContent.trim().toLowerCase() === normalized;
            });

            if (option) select.value = option.value;
        });

        Array.from(scope.querySelectorAll('input')).forEach(function (el) {
            if (!el.value && /ед|unit/.test(fieldText(el))) {
                el.value = unit;
            }
        });
    }

    function attach() {
        const input = findNameInput();
        if (!input || input.dataset.materialsAutofill === '1') return;

        materials = collectMaterials();
        if (!materials.length) return;

        renderList();
        input.setAttribute('list', ensureList().id);
        input.dataset.materialsAutofill = '1';

        input.addEventListener('focus', function () {
            materials = collectMaterials();
            renderList();
        });

        input.addEventListener('input', function () {
            const value = input.value.trim().toLowerCase();
            if (!value) return;

            const match = materials.find(function (m) {
                return m.name.toLowerCase() === value;
            });

            if (!match) return;

            const scope = input.closest('form, .modal, .sheet, [id*="warehouse"], #view-warehouse') || document;
            const priceInput = findPriceInput(scope, input);

            if (priceInput && !priceInput.value && match.price) {
                priceInput.value = match.price;
            }

            fillUnit(scope, match.unit);
        });

        console.log('[materials-autofill] attached, materials:', materials.length);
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
