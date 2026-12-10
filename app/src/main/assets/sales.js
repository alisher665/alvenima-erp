/* ============================================================
   ALVENIMA ERP — sales.js
   Продажа материала с наценкой и расчётом прибыли.

   Что делает:
   - добавляет в форму склада поле «Цена продажи»;
   - добавляет на карточку кнопку 💰 «Продать»;
   - в диалоге считает выручку, себестоимость и прибыль;
   - проводит операцию sale: склад −, деньги +, COGS и прибыль в отчёт;
   - показывает продажи в финансах и на главной.

   Подключать ПОСЛЕ app.js, warehouse-core.js, dashboard.js,
   warehouse-archive.js:
       <script src="sales.js"></script>
   ============================================================ */
(function () {
    'use strict';

    function num(v) {
        const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
        return isFinite(n) ? n : 0;
    }
    function money(n) {
        const cur = (typeof currencySymbol === 'function') ? currencySymbol() : '₽';
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + cur;
    }
        function moneyCell(n) {
            const v = Number(n) || 0;
            const abs = Math.abs(v);

            if (abs >= 1000000000) {
                return (v / 1000000000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' млрд';
            }
            if (abs >= 1000000) {
                return (v / 1000000).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' млн';
            }
            return v.toLocaleString('ru-RU', { maximumFractionDigits: 0 });
        }
    function moneyShort(n) {
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
    }
    function qty(n) {
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
    }
    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
    function inPeriod(iso, p) {
        if (p === 'object') return true;
        const d = new Date(iso);
        if (isNaN(d)) return false;
        const n = new Date();
        return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
    }

    /* --------------------------------------------------------
       Стили диалога продажи
       -------------------------------------------------------- */
    function injectStyles() {
        if (document.getElementById('sales-style')) return;
        const st = document.createElement('style');
        st.id = 'sales-style';
        st.textContent = `
.sale-overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100002;display:flex;align-items:center;justify-content:center;padding:16px;}
.sale-modal{background:#151515;border:1px solid #333;border-radius:16px;width:100%;max-width:420px;padding:20px;color:#fff;box-shadow:0 20px 60px rgba(0,0,0,.65);}
.sale-modal h3{margin:0 0 4px;font-size:18px;color:#ffd54a;}
.sale-sub{font-size:12px;color:#8a949c;line-height:1.5;margin-bottom:14px;}
.sale-field{margin-bottom:12px;}
.sale-field label{display:block;font-size:12px;color:#9aa7b2;margin-bottom:5px;}
.sale-field input{width:100%;padding:11px 12px;background:#0f0f0f;border:1px solid #333;border-radius:10px;color:#fff;font-size:15px;outline:none;box-sizing:border-box;}
.sale-field input:focus{border-color:#ffd54a;}
.sale-preview{font-size:12px;color:#9aa;line-height:1.6;background:#101418;border:1px solid #24303a;border-radius:10px;padding:10px 12px;margin:4px 0 12px;}
.sale-preview b{color:#fff;}
.sale-err{color:#ff5252;font-size:12px;min-height:16px;margin-bottom:8px;}
.sale-actions{display:flex;gap:10px;}
.sale-btn{flex:1;padding:12px;border-radius:10px;border:none;font-weight:700;font-size:14px;cursor:pointer;}
.sale-btn.primary{background:linear-gradient(135deg,#ffd54a,#ff9800);color:#1a1200;}
.sale-btn.ghost{background:#222;color:#aaa;border:1px solid #444;}
`;
        document.head.appendChild(st);
    }

    /* --------------------------------------------------------
       Поле «Цена продажи» в форме склада
       -------------------------------------------------------- */
    function injectSalePriceField() {
        const buy = document.getElementById('wh-buy-price');
        if (!buy) return;

        const wrap = buy.closest('.input-wrapper');
        if (!wrap) return;

        /* Поле уже стоит сразу после «Цены закупки» — выходим */
        const next = wrap.nextElementSibling;
        if (next && next.id === 'wh-price-wrapper') return;

        /* Удаляем старые/скрытые копии, чтобы не было дублей */
        document.querySelectorAll('#wh-price').forEach(function (el) {
            const holder = el.closest('.input-wrapper');
            if (holder === wrap) {
                el.remove();
            } else if (holder) {
                holder.remove();
            } else {
                el.remove();
            }
        });

        const stale = document.getElementById('wh-price-wrapper');
        if (stale) stale.remove();

        const div = document.createElement('div');
        div.className = 'input-wrapper';
        div.id = 'wh-price-wrapper';
        div.innerHTML =
            '<input type="text" inputmode="decimal" id="wh-price" placeholder=" ">' +
            '<label>Цена продажи (<span class="cur-symbol">₽</span>)</label>';

        wrap.insertAdjacentElement('afterend', div);

        if (typeof updateCurrencySymbols === 'function') updateCurrencySymbols();
    }

    /* --------------------------------------------------------
       Сохранение цены продажи при добавлении/редактировании
       -------------------------------------------------------- */
    function wrapAddWarehouseManual() {
        if (window.__salesAddWrapped) return;
        const original = window.addWarehouseManual;
        if (typeof original !== 'function') return;

        window.addWarehouseManual = function () {
            const nameEl = document.getElementById('wh-name');
            const unitEl = document.getElementById('wh-unit');
            const priceEl = document.getElementById('wh-price');

            const name = nameEl ? nameEl.value.trim() : '';
            const unit = (unitEl && unitEl.value) ? unitEl.value : 'шт.';
            const sellPrice = priceEl ? num(priceEl.value) : 0;
            const editId = (typeof editingWarehouseId !== 'undefined') ? editingWarehouseId : null;

            original.apply(this, arguments);

            /* Если форма не очистилась — добавление не удалось */
            if (nameEl && nameEl.value.trim() !== '') return;

            try {
                if (editId != null) {
                    WhCore.updateItemMeta(editId, { price: sellPrice });
                } else if (name) {
                    const item = WhCore.findByName(name, unit);
                    if (item) WhCore.updateItemMeta(item.id, { price: sellPrice });
                }
            } catch (e) {
                console.warn('sales: price save', e);
            }
        };

        window.__salesAddWrapped = true;
    }

    function wrapStartEditWarehouse() {
        if (window.__salesEditWrapped) return;
        const original = window.startEditWarehouse;
        if (typeof original !== 'function') return;

        window.startEditWarehouse = function (id) {
            original.apply(this, arguments);
            const item = WhCore.getItem(id);
            const el = document.getElementById('wh-price');
            if (item && el) el.value = item.price || '';
        };

        window.__salesEditWrapped = true;
    }

    /* --------------------------------------------------------
       Кнопка «Продать» на карточке
       -------------------------------------------------------- */
    function decorateCards() {
        /* Кнопка 💰 убрана: продажа доступна через «−» */
    }

    function wrapRenderWarehouse() {
        if (window.__salesRenderWrapped) return;
        const original = window.renderWarehouse;
        if (typeof original !== 'function') return;

        window.renderWarehouse = function () {
            original.apply(this, arguments);
            decorateCards();
        };

        window.__salesRenderWrapped = true;
    }

    /* --------------------------------------------------------
       Диалог продажи
       -------------------------------------------------------- */
    function openSellDialog(itemId) {
        if (!window.WhCore) return;
        injectStyles();

        const item = WhCore.getItem(itemId);
        if (!item) return;

        const stock = num(item.qty);
        if (stock <= 0) {
            window.alvAlert('На складе нет остатка для продажи', { title: 'Склад' });
            return;
        }

        const old = document.getElementById('sale-overlay');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'sale-overlay';
        overlay.className = 'sale-overlay';

        const defaultPrice = num(item.price) || num(item.avgCost);

        overlay.innerHTML =
            '<div class="sale-modal">' +
                '<h3>Продажа материала</h3>' +
                '<div class="sale-sub">' + esc(item.name) + '<br>' +
                    'Остаток: <b>' + qty(stock) + ' ' + esc(item.unit || '') + '</b> · ' +
                    'средняя себестоимость: <b>' + money(item.avgCost) + '</b>' +
                '</div>' +
                '<div class="sale-field"><label>Количество</label>' +
                    '<input id="sale-qty" type="text" inputmode="decimal" value="1">' +
                '</div>' +
                '<div class="sale-field"><label>Цена продажи за ' + esc(item.unit || 'ед.') + '</label>' +
                    '<input id="sale-price" type="text" inputmode="decimal" value="' + defaultPrice + '">' +
                '</div>' +
                '<div class="sale-preview" id="sale-preview"></div>' +
                '<div class="sale-err" id="sale-err"></div>' +
                '<div class="sale-actions">' +
                    '<button class="sale-btn ghost" id="sale-cancel">Отмена</button>' +
                    '<button class="sale-btn primary" id="sale-ok">Продать</button>' +
                '</div>' +
            '</div>';

        document.body.appendChild(overlay);

        const qtyEl = overlay.querySelector('#sale-qty');
        const priceEl = overlay.querySelector('#sale-price');
        const preview = overlay.querySelector('#sale-preview');
        const err = overlay.querySelector('#sale-err');

        function updatePreview() {
            const q = num(qtyEl.value);
            const p = num(priceEl.value);
            const cost = q * num(item.avgCost);
            const revenue = q * p;
            const profit = revenue - cost;
            const color = profit >= 0 ? '#00ff88' : '#ff5252';

            preview.innerHTML =
                'Выручка: <b>' + money(revenue) + '</b><br>' +
                'Себестоимость: <b>' + money(cost) + '</b><br>' +
                'Прибыль: <b style="color:' + color + ';">' + money(profit) + '</b>';
        }

        qtyEl.addEventListener('input', updatePreview);
        priceEl.addEventListener('input', updatePreview);
        updatePreview();

        const close = function () { overlay.remove(); };
        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) close();
        });
        overlay.querySelector('#sale-cancel').addEventListener('click', close);

        overlay.querySelector('#sale-ok').addEventListener('click', function () {
            const q = num(qtyEl.value);
            const p = num(priceEl.value);

            try {
                if (!(q > 0)) throw new Error('Количество должно быть больше нуля');
                if (q > stock) throw new Error('На складе только ' + qty(stock) + ' ' + (item.unit || ''));
                if (!(p > 0)) throw new Error('Укажите цену продажи');

                WhCore.post({
                    itemId: item.id,
                    type: 'sale',
                    qty: q,
                    salePrice: p,
                    source: 'manual',
                    note: 'Продажа'
                });

                close();
                if (typeof logStatus === 'function') {
                    logStatus('Продано: ' + item.name + ' ' + qty(q) + ' ' + (item.unit || '') +
                        ' · прибыль ' + money((p - num(item.avgCost)) * q));
                }
                if (typeof speak === 'function') speak('Продано');
            } catch (e2) {
                err.textContent = e2.message;
            }
        });

        setTimeout(function () {
            qtyEl.focus();
            qtyEl.select();
        }, 50);
    }

    /* --------------------------------------------------------
       Продажи в сводке WhCore
       -------------------------------------------------------- */
    function wrapSummary() {
        if (window.__salesSummaryWrapped) return;
        const original = window.WhCore && window.WhCore.summary;
        if (typeof original !== 'function') return;

        window.WhCore.summary = function (options) {
            const result = original.call(window.WhCore, options);
            const includeArchived = !!(options && options.includeArchived);
            const activeIds = new Set(
                window.WhCore.getItems().map(function (i) { return String(i.id); })
            );

            let revenue = 0, cost = 0;

            window.WhCore.getOps()
                .filter(function (o) {
                    return o.status !== 'voided' &&
                           o.type === 'sale' &&
                           (includeArchived || activeIds.has(String(o.itemId)));
                })
                .forEach(function (o) {
                    const q = Math.abs(Number(o.qty) || 0);
                    revenue += q * (Number(o.salePrice) || 0);
                    cost += q * (Number(o.unitCost) || 0);
                });

            result.sold = revenue;
            result.soldCost = cost;
            result.soldProfit = revenue - cost;
            return result;
        };

        window.__salesSummaryWrapped = true;
    }

    /* --------------------------------------------------------
       Карточка «Продажи» в финансах
       -------------------------------------------------------- */
    function wrapFinanceWindows() {
        /* Карточка «ПРОДАЖИ МАТЕРИАЛОВ» убрана:
           продажи показывает месячный P&L ниже. */
    }

    /* --------------------------------------------------------
       Строка продаж на главной
       -------------------------------------------------------- */
    function injectDashboardSales() {
        const box = document.getElementById('home-dashboard');
        if (!box || !window.WhCore) return;

        const actions = box.querySelector('.dash-actions');

        const period = localStorage.getItem('dash_period') === 'month' ? 'month' : 'object';
        const ops = WhCore.getOps().filter(function (o) {
            return o.status !== 'voided' && o.type === 'sale' && inPeriod(o.ts, period);
        });

        let revenue = 0, cost = 0;
        ops.forEach(function (o) {
            const q = Math.abs(Number(o.qty) || 0);
            revenue += q * (Number(o.salePrice) || 0);
            cost += q * (Number(o.unitCost) || 0);
        });

        const existing = box.querySelector('#dash-sales-line');

        if (revenue <= 0) {
            if (existing) existing.remove();
            return;
        }

        const html = 'Продажи: <b>' + moneyShort(revenue) +
            '</b> · себест. <b>' + moneyShort(cost) +
            '</b> · прибыль <b>' + moneyShort(revenue - cost) + '</b>';

        if (existing) {
            return;
        }

        const div = document.createElement('div');
        div.id = 'dash-sales-line';
        div.className = 'dash-note';
        div.style.color = '#ffd54a';
        div.innerHTML = html;

        if (actions) {
            actions.parentNode.insertBefore(div, actions);
        } else {
            const sections = box.querySelectorAll('.dash-section');
            const materials = sections[1] || sections[0];
            if (materials) {
                materials.insertAdjacentElement('afterend', div);
            } else {
                box.appendChild(div);
            }
        }
    }

    function watchDashboard() {
        const box = document.getElementById('home-dashboard');
        if (!box || box.dataset.salesWatch === '1') return;

        box.dataset.salesWatch = '1';

        const observer = new MutationObserver(function () {
            injectDashboardSales();
        });
        observer.observe(box, { childList: true, subtree: true });

        injectDashboardSales();
    }

    /* Дашборд создаётся позже, при открытии объекта.
       Следим за #view-home и подключаемся, когда появится #home-dashboard. */
    function watchForDashboard() {
        const home = document.getElementById('view-home');
        if (!home || home.dataset.salesHomeWatch === '1') return;

        home.dataset.salesHomeWatch = '1';

        const obs = new MutationObserver(function () {
            const box = document.getElementById('home-dashboard');
            if (box) watchDashboard();
        });
        obs.observe(home, { childList: true, subtree: true });

        watchDashboard();
    }

    /* --------------------------------------------------------
       P&L по продажам за выбранный месяц в финансах
       -------------------------------------------------------- */
    function injectSalesPnl() {
        const list = document.getElementById('finance-list');
        if (!list || !window.WhCore) return;

        const old = document.getElementById('fin-sales-pnl');
        if (old) old.remove();

        let sel = null;
        try {
            if (typeof financeViewMonth !== 'undefined' && financeViewMonth) {
                sel = financeViewMonth;
            }
        } catch (e) {}

        if (!sel) {
            const n = new Date();
            sel = {
                year: String(n.getFullYear()),
                month: String(n.getMonth() + 1).padStart(2, '0')
            };
        }

        const ops = WhCore.getOps().filter(function (o) {
            if (o.status === 'voided' || o.type !== 'sale') return false;
            const d = new Date(o.ts);
            if (isNaN(d)) return false;
            return String(d.getFullYear()) === String(sel.year) &&
                   String(d.getMonth() + 1).padStart(2, '0') === String(sel.month);
        });

        let revenue = 0, cost = 0;

        ops.forEach(function (o) {
            const q = Math.abs(Number(o.qty) || 0);
            revenue += q * (Number(o.salePrice) || 0);
            cost += q * (Number(o.unitCost) || 0);
        });

        if (revenue <= 0 && cost <= 0) return;

        const profit = revenue - cost;
        const margin = revenue > 0 ? Math.round(profit / revenue * 100) : 0;
        const monthName = (typeof MONTH_NAMES !== 'undefined' && MONTH_NAMES[sel.month])
            ? MONTH_NAMES[sel.month]
            : sel.month;

        const card = document.createElement('div');
        card.id = 'fin-sales-pnl';
        card.style.cssText = 'background:#1c1708;border:1px solid #ffd54a;border-radius:16px;padding:14px;margin-bottom:16px;';
        card.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
                '<div style="color:#ffd54a;font-size:12px;letter-spacing:.5px;">P&L ПО ПРОДАЖАМ · ' +
                    String(monthName).toUpperCase() + ' ' + sel.year +
                '</div>' +
                '<div style="color:' + (profit >= 0 ? '#00ff88' : '#ff5252') +
                    ';font-size:12px;font-weight:700;">маржа ' + margin + '%</div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">' +
                '<div style="background:rgba(0,194,255,.06);border-radius:10px;padding:8px 4px;text-align:center;min-width:0;">' +
                    '<div style="font-size:9px;color:#7d8a94;text-transform:uppercase;">Выручка</div>' +
                    '<div style="font-size:13px;font-weight:700;color:#2ea8ff;margin-top:3px;white-space:nowrap;">' +
                        moneyCell(revenue) +
                    '</div>' +
                '</div>' +
                '<div style="background:rgba(255,82,82,.06);border-radius:10px;padding:8px 4px;text-align:center;min-width:0;">' +
                    '<div style="font-size:9px;color:#7d8a94;text-transform:uppercase;">Себестоимость</div>' +
                    '<div style="font-size:13px;font-weight:700;color:#ff9800;margin-top:3px;white-space:nowrap;">' +
                        moneyCell(cost) +
                    '</div>' +
                '</div>' +
                '<div style="background:rgba(0,255,136,.06);border-radius:10px;padding:8px 4px;text-align:center;min-width:0;">' +
                    '<div style="font-size:9px;color:#7d8a94;text-transform:uppercase;">Маржа</div>' +
                    '<div style="font-size:13px;font-weight:700;color:' +
                        (profit >= 0 ? '#00ff88' : '#ff5252') + ';margin-top:3px;white-space:nowrap;">' +
                        moneyCell(profit) +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div style="font-size:9px;color:#6f7a82;text-align:right;margin-top:4px;">сум</div>';

        const first = list.firstElementChild;
        if (first && first.parentNode === list) {
            first.insertAdjacentElement('afterend', card);
        } else {
            list.insertBefore(card, list.firstChild);
        }
    }

    function wrapRenderFinance() {
        if (window.__salesPnlWrapped) return;
        const original = window.renderFinance;
        if (typeof original !== 'function') return;

        window.renderFinance = function () {
            original.apply(this, arguments);
            injectSalesPnl();
        };

        window.__salesPnlWrapped = true;
    }

        /* --------------------------------------------------------
           «−»: выбор между списанием на объект и продажей
           -------------------------------------------------------- */
        function openExpenseChoice(itemId) {
            if (!window.WhCore) return;
            injectStyles();

            const item = WhCore.getItem(itemId);
            if (!item) return;

            const stock = num(item.qty);
            if (stock <= 0) {
                window.alvAlert('На складе нет остатка', { title: 'Склад' });
                return;
            }

            const old = document.getElementById('expense-choice');
            if (old) old.remove();

            const overlay = document.createElement('div');
            overlay.id = 'expense-choice';
            overlay.className = 'sale-overlay';

            overlay.innerHTML =
                '<div class="sale-modal">' +
                    '<h3>Что сделать с материалом?</h3>' +
                    '<div class="sale-sub">' + esc(item.name) + '<br>' +
                        'Остаток: <b>' + qty(stock) + ' ' + esc(item.unit || '') + '</b> · ' +
                        'средняя себестоимость: <b>' + money(item.avgCost) + '</b>' +
                    '</div>' +
                    '<div style="display:flex;flex-direction:column;gap:10px;">' +
                        '<button class="sale-btn primary" id="exp-out" style="flex:none;width:100%;">' +
                            'Списать на объект<br>' +
                            '<span style="font-size:11px;font-weight:400;opacity:.8;">без денег, в себестоимость работ</span>' +
                        '</button>' +
                        '<button class="sale-btn ghost" id="exp-sell" style="flex:none;width:100%;border-color:#ffd54a;color:#ffd54a;">' +
                            'Продать<br>' +
                            '<span style="font-size:11px;font-weight:400;opacity:.8;">деньги +, прибыль = цена − себестоимость</span>' +
                        '</button>' +
                        '<button class="sale-btn ghost" id="exp-cancel" style="flex:none;width:100%;">Отмена</button>' +
                    '</div>' +
                '</div>';

            document.body.appendChild(overlay);

            const close = function () { overlay.remove(); };
            overlay.addEventListener('click', function (e) {
                if (e.target === overlay) close();
            });

            overlay.querySelector('#exp-cancel').addEventListener('click', close);
            overlay.querySelector('#exp-out').addEventListener('click', function () {
                close();
                WhCore.openDialog(itemId, 'out');
            });
            overlay.querySelector('#exp-sell').addEventListener('click', function () {
                close();
                openSellDialog(itemId);
            });
        }

        function wrapChangeWarehouseQty() {
            if (window.__salesQtyWrapped) return;
            const original = window.changeWarehouseQty;
            if (typeof original !== 'function') return;

            window.changeWarehouseQty = function (id, delta) {
                if (delta < 0) {
                    openExpenseChoice(id);
                    return;
                }
                original.apply(this, arguments);
            };

            window.__salesQtyWrapped = true;
        }


    /* --------------------------------------------------------
       Запуск
       -------------------------------------------------------- */
    function start() {
        injectStyles();
        injectSalePriceField();
        wrapAddWarehouseManual();
        wrapStartEditWarehouse();
        wrapRenderWarehouse();
        wrapSummary();
        wrapFinanceWindows();
        wrapRenderFinance();
        wrapChangeWarehouseQty();
        watchForDashboard();

        if (window.WhCore) {
            window.WhCore.openSellDialog = openSellDialog;
        }
    }

    /* Запускаем сразу: скрипт подключён после app.js,
       поэтому все функции уже существуют. */
    start();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    }

    setTimeout(start, 800);
})();