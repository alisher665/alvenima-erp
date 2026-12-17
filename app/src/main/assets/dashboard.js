/* ============================================================
   ALVENIMA ERP — dashboard.js (компактная версия)
   Главная объекта: деньги, материалы, остаток, предупреждения
   и общий журнал операций.

   Подключать ПОСЛЕ app.js и warehouse-core.js:
       <script src="app.js"></script>
       <script src="warehouse-core.js"></script>
       <script src="dashboard.js"></script>
       <script src="warehouse-archive.js"></script>
   ============================================================ */
(function () {
    'use strict';

    const PERIOD_KEY = 'dash_period';
    let period = localStorage.getItem(PERIOD_KEY) === 'month' ? 'month' : 'object';

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
    function money(n) {
        const cur = (typeof currencySymbol === 'function') ? currencySymbol() : '₽';
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + cur;
    }
    function qty(n) {
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 3 });
    }
    function inPeriod(iso, p) {
        if (p === 'object') return true;
        const d = new Date(iso);
        if (isNaN(d)) return false;
        const n = new Date();
        return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
    }

    function injectStyles() {
        if (document.getElementById('dash-style')) return;
        const st = document.createElement('style');
        st.id = 'dash-style';
        st.textContent = `
.dash-wrap{width:100%;max-width:520px;margin:0 auto 20px;padding:0 16px;box-sizing:border-box;}
.dash-period{display:flex;gap:8px;margin:4px 0 12px;}
.dash-chip{flex:1;padding:8px 10px;border-radius:10px;border:1px solid #333;background:#151515;color:#888;font-size:12px;font-weight:600;cursor:pointer;}
.dash-chip.active{border-color:#00c2ff;color:#00c2ff;background:#0d2430;}
.dash-section{background:#141414;border:1px solid #262626;border-radius:16px;padding:14px;margin-bottom:12px;}
.dash-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;min-width:0;}
.dash-title{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#cfd8de;font-weight:700;flex:0 0 auto;}
.dash-total{font-size:12px;color:#00c2ff;font-weight:700;min-width:0;max-width:65%;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dash-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.dash-kpi{background:#0f1418;border:1px solid #22303a;border-radius:12px;padding:10px 8px;text-align:center;cursor:pointer;min-width:0;overflow:hidden;}
.dash-kpi:active{transform:scale(.97);}
.dash-label{font-size:9px;color:#e8eef2;text-transform:uppercase;letter-spacing:.4px;line-height:1.2;min-height:20px;display:flex;align-items:center;justify-content:center;overflow-wrap:anywhere;}
.dash-value{font-size:15px;font-weight:800;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15;}
.dash-value.income{color:#00ff88;}
.dash-value.expense{color:#ff5252;}
.dash-value.stock{color:#2ea8ff;}
.dash-value.debt{color:#ffd54a;}
.dash-sub{font-size:9px;color:#c7d0d6;margin-top:3px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dash-note{font-size:11px;color:#7d8a94;margin-top:10px;line-height:1.5;cursor:pointer;}
.dash-note b{color:#cfd8de;}
.dash-alert{margin-bottom:12px;background:rgba(255,82,82,.08);border:1px solid rgba(255,82,82,.4);border-radius:14px;padding:12px 14px;display:flex;justify-content:space-between;gap:10px;align-items:center;cursor:pointer;}
.dash-alert-text{font-size:12px;color:#ffb3b3;line-height:1.4;}
.dash-alert-arrow{color:#ff5252;font-size:16px;}
.dash-actions{display:flex;gap:8px;margin-bottom:14px;}
.dash-action{flex:1;padding:12px 6px;border-radius:12px;border:1px solid #2e4a5a;background:#12212a;color:#00c2ff;font-size:12px;font-weight:700;cursor:pointer;}
.dash-action:active{transform:scale(.97);}
.dashflow-overlay{position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:100001;display:flex;align-items:center;justify-content:center;padding:12px;}
.dashflow-modal{background:#141414;border:1px solid #2c2c2c;border-radius:16px;width:100%;max-width:520px;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;color:#fff;}
.dashflow-head{padding:14px 16px;border-bottom:1px solid #262626;display:flex;justify-content:space-between;align-items:center;}
.dashflow-head h3{margin:0;font-size:17px;color:#00c2ff;}
.dashflow-close{background:none;border:none;color:#ff5252;font-size:20px;cursor:pointer;}
.dashflow-list{flex:1;overflow:auto;padding:0 16px;}
.dashflow-row{display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid #202020;cursor:pointer;}
.dashflow-row:last-child{border-bottom:none;}
.dashflow-row-main{flex:1;min-width:0;}
.dashflow-row-title{font-size:13px;color:#fff;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dashflow-row-sub{font-size:10px;color:#6f7a82;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dashflow-row-amount{font-size:13px;font-weight:700;white-space:nowrap;}
.dashflow-foot{padding:10px 16px;border-top:1px solid #262626;display:flex;justify-content:space-between;font-size:11px;color:#889;gap:10px;}
.dashflow-empty{padding:24px 0;text-align:center;color:#667;font-size:13px;}
.dash-total.income{color:#00ff88;}
.dash-total.expense{color:#ff5252;}
.dash-estate{background:#0f1418;border:1px solid #22303a;border-radius:12px;padding:10px;margin-top:10px;}
.dash-estate-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.dash-estate-cell{text-align:center;min-width:0;}
.dash-estate-label{font-size:9px;color:#e8eef2;text-transform:uppercase;letter-spacing:.3px;}
.dash-estate-value{font-size:12px;font-weight:800;color:#fff;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dash-estate-value.paid{color:#00ff88;}
.dash-estate-value.left{color:#ffd54a;}
.dash-progress{height:6px;background:#22303a;border-radius:99px;margin-top:10px;overflow:hidden;}
.dash-progress > div{height:100%;background:linear-gradient(90deg,#00c2ff,#00ff88);border-radius:99px;}
.dash-journal-btn{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:10px;padding:11px 14px;background:#12212a;border:1px solid #2e4a5a;border-radius:10px;color:#00c2ff;font-size:13px;font-weight:700;cursor:pointer;}
.dash-journal-btn:active{transform:scale(.99);}
.dash-journal-btn .arrow{font-size:16px;line-height:1;}
#dash-sales-line{font-size:12px !important;color:#fff !important;background:#0f1418;border:1px solid #22303a;border-radius:10px;padding:10px 12px;margin-top:10px;line-height:1.5;cursor:default;}
#dash-sales-line b{font-weight:800;}
#dash-sales-line b:nth-of-type(1){color:#00ff88;}
#dash-sales-line b:nth-of-type(2){color:#ffd54a;}
#dash-sales-line b:nth-of-type(3){color:#00ff88;}
.dash-wrap{margin-bottom:8px;}
.dash-section{padding:12px;margin-bottom:10px;}
.dash-grid{gap:6px;}
.radial-menu{max-width:520px;}
.radial-menu .radial-btn .text{font-size:13px;letter-spacing:.6px;}
.radial-menu .radial-btn .icon svg{width:36px;height:36px;}
`;
        document.head.appendChild(st);
    }

    function ensureBox() {
        const home = document.getElementById('view-home');
        if (!home) return null;

        const old1 = document.getElementById('home-stats-1');
        const old2 = document.getElementById('home-stats-2');
        if (old1) old1.style.display = 'none';
        if (old2) old2.style.display = 'none';

        let box = document.getElementById('home-dashboard');
        if (box) return box;

        box = document.createElement('div');
        box.id = 'home-dashboard';
        box.className = 'dash-wrap';

        const anchor = old2 || old1;
        if (anchor && anchor.parentNode) {
            anchor.parentNode.insertBefore(box, anchor.nextSibling);
        } else {
            const menu = home.querySelector('.radial-menu');
            if (menu) home.insertBefore(box, menu);
            else home.appendChild(box);
        }

        bind(box);
        return box;
    }

    function bind(box) {
        box.addEventListener('click', function (e) {
            const p = e.target.closest('[data-period]');
            if (p) {
                period = p.getAttribute('data-period') === 'month' ? 'month' : 'object';
                localStorage.setItem(PERIOD_KEY, period);
                render();
                return;
            }
            if (e.target.closest('[data-journal]')) {
                openJournal();
                return;
            }
            const g = e.target.closest('[data-go]');
            if (g) {
                switchView(g.getAttribute('data-go'));
                return;
            }
            const q = e.target.closest('[data-quick]');
            if (q) {
                const kind = q.getAttribute('data-quick');
                switchView(kind === 'payment' ? 'finance' : 'warehouse');
            }
        });
    }

    function data() {
        const fin = (typeof financeData !== 'undefined' && Array.isArray(financeData)) ? financeData : [];

        let income = 0, expense = 0, advances = 0, matSpent = 0;

        fin.forEach(function (r) {
            if (r.voided) return;
            if (!inPeriod(r.date, period)) return;
            const a = Number(r.amount) || 0;
            if (r.type === 'income') {
                income += a;
                if (r.bucket === 'work') advances += a;
            } else if (r.type === 'expense') {
                expense += a;
                if (r.bucket === 'materials') matSpent += a;
            }
        });

        let workPaid = 0;
        fin.forEach(function (r) {
            if (r.voided) return;
            if (r.type === 'income' && (r.bucket === 'work' || r.category === 'Работы (смета)')) {
                workPaid += Number(r.amount) || 0;
            }
        });

        const estSum = (typeof currentEstimate !== 'undefined' && Array.isArray(currentEstimate))
            ? currentEstimate.reduce(function (s, e) { return s + (Number(e.total) || 0); }, 0)
            : 0;

        let stockCost = 0;
        let items = [];

        if (window.WhCore) {
            stockCost = WhCore.summary().stockCost;
            items = WhCore.getItems();
        }

        const low = items
            .filter(function (i) { return i.trackQty !== false && Number(i.qty) <= 5; })
            .sort(function (a, b) { return (Number(a.qty) || 0) - (Number(b.qty) || 0); });

        let purchased = 0, consumed = 0, soldCost = 0;

        if (window.WhCore) {
            const ids = new Set(items.map(function (i) { return String(i.id); }));
            WhCore.getOps()
                .filter(function (o) {
                    return o.status !== 'voided' &&
                           ids.has(String(o.itemId)) &&
                           inPeriod(o.ts, period);
                })
                .forEach(function (o) {
                    const q = Math.abs(Number(o.qty) || 0);
                    const c = q * (Number(o.unitCost) || 0);
                    if (o.type === 'in') purchased += c;
                    else if (o.type === 'out') consumed += c;
                    else if (o.type === 'sale') soldCost += c;
                    else if (o.type === 'adjust' && Number(o.qty) < 0) consumed += c;
                });
        }

        return {
            income: income,
            expense: expense,
            balance: income - expense,
            advances: advances,
            matSpent: matSpent,
            workPaid: workPaid,
            estSum: estSum,
            stockCost: stockCost,
            positions: items.filter(function (i) { return Number(i.qty) > 0; }).length,
            purchased: purchased,
            consumed: consumed,
            soldCost: soldCost,
            low: low
        };
    }

    function kpi(label, value, cls, sub, attrs) {
        return '<div class="dash-kpi" ' + (attrs || '') + '>' +
            '<div class="dash-label">' + label + '</div>' +
            '<div class="dash-value ' + cls + '">' + value + '</div>' +
            (sub ? '<div class="dash-sub">' + sub + '</div>' : '') +
            '</div>';
    }

    function render() {
        const box = ensureBox();
        if (!box) return;

        if (!window.WhCore) {
            box.innerHTML = '<div class="dash-note" style="color:#ff5252;padding:16px;">' +
                'Модуль склада не загружен. Проверьте warehouse-core.js в assets.' +
                '</div>';
            return;
        }

        const d = data();
        const moneyTitle = period === 'month' ? 'Деньги за месяц' : 'Деньги';
        const balanceLabel = period === 'month' ? 'Разница' : 'Баланс';

        let html = '';

        html += '<div class="dash-period">' +
            '<button class="dash-chip ' + (period === 'object' ? 'active' : '') + '" data-period="object">Весь объект</button>' +
            '<button class="dash-chip ' + (period === 'month' ? 'active' : '') + '" data-period="month">Этот месяц</button>' +
        '</div>';

        const totalCls = d.balance > 0 ? ' income' : (d.balance < 0 ? ' expense' : '');
        html += '<div class="dash-section">' +
            '<div class="dash-head">' +
                '<div class="dash-title">' + moneyTitle + '</div>' +
                '<div class="dash-total' + totalCls + '">' + money(d.balance) + '</div>' +
            '</div>' +
            '<div class="dash-grid">' +
                kpi('Получено', money(d.income), 'income',
                    d.advances > 0 ? 'аванс ' + money(d.advances) : '', 'data-go="finance"') +
                kpi('Потрачено', money(d.expense), 'expense',
                    d.matSpent > 0 ? 'материалы ' + money(d.matSpent) : '', 'data-go="finance"') +
                kpi(balanceLabel, money(d.balance), d.balance >= 0 ? 'income' : 'expense', '', '') +
            '</div>';

        if (d.estSum > 0) {
            const paidPct = Math.max(0, Math.min(100, (d.workPaid / d.estSum) * 100));
            html += '<div class="dash-estate" data-go="smeta">' +
                '<div class="dash-estate-grid">' +
                    '<div class="dash-estate-cell"><div class="dash-estate-label">Смета</div>' +
                        '<div class="dash-estate-value">' + money(d.estSum) + '</div></div>' +
                    '<div class="dash-estate-cell"><div class="dash-estate-label">Оплачено</div>' +
                        '<div class="dash-estate-value paid">' + money(d.workPaid) + '</div></div>' +
                    '<div class="dash-estate-cell"><div class="dash-estate-label">Осталось</div>' +
                        '<div class="dash-estate-value left">' + money(d.estSum - d.workPaid) + '</div></div>' +
                '</div>' +
                '<div class="dash-progress"><div style="width:' + paidPct.toFixed(1) + '%;"></div></div>' +
            '</div>';
        }
        html += '</div>';

        html += '<div class="dash-section">' +
            '<div class="dash-head">' +
                '<div class="dash-title">Материалы</div>' +
                '<div class="dash-total">' + d.positions + ' поз.</div>' +
            '</div>' +
            '<div class="dash-grid">' +
                kpi('Закуплено', money(d.purchased), 'income', '', 'data-go="warehouse"') +
                                kpi('Списано', money(d.consumed), 'debt',
                                    d.soldCost > 0 ? 'продано ' + money(d.soldCost) : '', 'data-go="warehouse"') +
                kpi('Остаток', money(d.stockCost), Number(d.stockCost) > 0 ? 'stock' : 'expense', 'на складе', 'data-go="warehouse"') +
            '</div>' +
            '<button type="button" class="dash-journal-btn" data-journal="1">' +
                '<span>Движение по складу</span><span class="arrow">→</span>' +
            '</button>' +
        '</div>';

        if (d.low.length) {
            const it = d.low[0];
            const isOut = Number(it.qty) <= 0;
            const extra = d.low.length > 1 ? ' и ещё ' + (d.low.length - 1) : '';
            html += '<div class="dash-alert" data-go="warehouse">' +
                '<div class="dash-alert-text"><b>' +
                    (isOut ? 'Нет в наличии:' : 'Заканчивается:') + '</b> ' +
                    esc(it.name) + ' — ' + qty(it.qty) + ' ' + esc(it.unit || '') + extra +
                '</div>' +
                '<div class="dash-alert-arrow">→</div>' +
            '</div>';
        }

        box.innerHTML = html;
        fitDashboardAmounts(box);
    }

    function fitDashboardAmounts(box) {
        if (!box) return;
        box.querySelectorAll('.dash-value, .dash-total, .dash-estate-value').forEach(function (el) {
            el.style.fontSize = '';
            let size = parseFloat(window.getComputedStyle(el).fontSize) || 14;
            let guard = 0;
            while (el.scrollWidth > el.clientWidth + 1 && size > 9 && guard < 24) {
                size -= 0.5;
                el.style.fontSize = size + 'px';
                guard++;
            }
        });
    }

    function openJournal() {
        if (!window.WhCore) return;

        const old = document.getElementById('dash-journal-overlay');
        if (old) old.remove();

        const ops = WhCore.getOps()
            .filter(function (o) { return o.status !== 'voided'; })
            .sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });

        const labels = { in: 'Поступление', out: 'Списание', sale: 'Продажа', return: 'Возврат', adjust: 'Инвентаризация' };
        let inSum = 0, outSum = 0;

        const rows = ops.length ? ops.map(function (o) {
            const q = Math.abs(Number(o.qty) || 0);
            const cost = q * (Number(o.unitCost) || 0);
            if (o.type === 'in') inSum += cost;
            else if (o.type === 'out' || o.type === 'sale') outSum += cost;

            const isIn = o.type === 'in';
            const color = isIn ? '#2ea8ff' : '#ffd54a';
            const sign = isIn ? '+' : (o.type === 'adjust' && Number(o.qty) >= 0 ? '+' : '−');
            const dt = new Date(o.ts);
            const when = dt.toLocaleDateString('ru-RU') + ' ' +
                dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

            return '<div class="dashflow-row" data-item="' + o.itemId + '">' +
                '<div class="dashflow-row-main">' +
                    '<div class="dashflow-row-title">' + esc(o.name) + '</div>' +
                    '<div class="dashflow-row-sub">' + when + ' · ' + (labels[o.type] || o.type) +
                        ' · ' + qty(q) + ' ' + esc(o.unit || '') + '</div>' +
                    (o.note
                        ? '<div style="font-size:10px;color:#9aa;margin-top:2px;white-space:normal;overflow-wrap:anywhere;">' +
                          esc(o.note) + '</div>'
                        : '') +
                '</div>' +
                '<div class="dashflow-row-amount" style="color:' + color + ';">' +
                    sign + money(cost) +
                '</div>' +
            '</div>';
        }).join('') : '<div class="dashflow-empty">Операций пока нет</div>';

        const ov = document.createElement('div');
        ov.id = 'dash-journal-overlay';
        ov.className = 'dashflow-overlay';
        ov.innerHTML = '<div class="dashflow-modal">' +
            '<div class="dashflow-head">' +
                '<div><h3>Движение по складу</h3>' +
                    '<div style="font-size:11px;color:#777;margin-top:2px;">поступления, списания, продажи и инвентаризация</div>' +
                '</div>' +
                '<button class="dashflow-close" id="dash-journal-close">✕</button>' +
            '</div>' +
            '<div class="dashflow-list">' + rows + '</div>' +
            '<div class="dashflow-foot">' +
                '<div>Поступило: <b style="color:#2ea8ff;">' + money(inSum) + '</b></div>' +
                '<div>Списано: <b style="color:#ffd54a;">' + money(outSum) + '</b></div>' +
            '</div>' +
        '</div>';

        document.body.appendChild(ov);

        const close = function () { ov.remove(); };
        ov.addEventListener('click', function (e) {
            if (e.target === ov) { close(); return; }
            if (e.target.closest('#dash-journal-close')) { close(); return; }
            const row = e.target.closest('[data-item]');
            if (row) {
                const id = row.getAttribute('data-item');
                close();
                WhCore.openHistory(id);
            }
        });
    }

    window.renderHome = function () {
        const el = document.getElementById('current-object-name');
        if (el) el.innerText = (typeof currentObject !== 'undefined' && currentObject) ? currentObject : 'Не выбран';
        ensureBox();
        render();
    };

    window.updateStats = function () {
        render();
    };

    window.openMaterialFlow = openJournal;

    injectStyles();
    document.addEventListener('DOMContentLoaded', ensureBox);
    window.addEventListener('resize', function () {
        fitDashboardAmounts(document.getElementById('home-dashboard'));
    });
})();
