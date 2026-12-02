/* ============================================================
   ALVENIMA ERP — warehouse-archive.js
   Фильтр «Архив» на складе: показывает архивные материалы,
   их историю и кнопку «Вернуть».

   Подключать ПОСЛЕ app.js, warehouse-core.js, dashboard.js:
       <script src="app.js"></script>
       <script src="warehouse-core.js"></script>
       <script src="dashboard.js"></script>
       <script src="warehouse-archive.js"></script>

   HTML править не нужно: кнопка «Архив» добавляется сама.
   ============================================================ */
(function () {
    'use strict';

    function injectStyles() {
        if (document.getElementById('wh-archive-style')) return;
        const st = document.createElement('style');
        st.id = 'wh-archive-style';
        st.textContent = `
.wh-archive-badge{display:inline-block;font-size:9px;color:#ff9800;border:1px solid rgba(255,152,0,.5);border-radius:8px;padding:1px 6px;margin-left:8px;vertical-align:middle;text-transform:uppercase;letter-spacing:.5px;}
.wh-restore-btn{background:#152015;border:1px solid #2e7d32;color:#66bb6a;border-radius:6px;padding:5px 9px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;}
.wh-restore-btn:active{transform:scale(.96);}
.wh-archive-empty{text-align:center;color:#777;padding:24px 12px;font-size:13px;line-height:1.5;}
`;
        document.head.appendChild(st);
    }

    function injectFilterButton() {
        const container = document.querySelector('.filter-container');
        if (!container) return;
        if (container.querySelector('[data-filter="archive"]')) return;

        const btn = document.createElement('button');
        btn.className = 'filter-btn';
        btn.setAttribute('data-filter', 'archive');
        btn.textContent = 'Архив';
        btn.addEventListener('click', function () {
            if (typeof window.setWarehouseFilter === 'function') {
                window.setWarehouseFilter('archive');
            }
        });
        container.appendChild(btn);
    }

    function esc(s) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(s);
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function money(n) {
        const cur = (typeof window.currencySymbol === 'function') ? window.currencySymbol() : '₽';
        return (Number(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + cur;
    }

    function archiveCard(item) {
        const qty = Number(item.qty) || 0;
        const unit = esc(item.unit || '');
        const archivedAt = item.archivedAt
            ? new Date(item.archivedAt).toLocaleDateString('ru-RU')
            : '';

        return '<div class="wh-card" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;background:#151515;border:1px solid #222;border-radius:8px;padding:10px;margin-bottom:8px;opacity:.92;">' +
            '<div class="wh-card-main" style="min-width:0;flex:1;">' +
                '<div class="wh-card-title" style="font-weight:bold;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;">' +
                    esc(item.name || '') +
                    '<span class="wh-archive-badge">архив</span>' +
                '</div>' +
                '<div class="wh-card-qty" style="font-size:13px;color:#777;">' +
                    qty + ' ' + unit +
                '</div>' +
                (archivedAt
                    ? '<div style="font-size:11px;color:#666;margin-top:2px;">В архиве с ' + archivedAt + '</div>'
                    : '') +
                (Number(item.avgCost) > 0
                    ? '<div style="font-size:11px;color:#666;margin-top:2px;">Средняя цена: ' + money(item.avgCost) + '</div>'
                    : '') +
            '</div>' +
            '<div class="wh-card-actions" style="display:flex;gap:4px;margin-left:auto;align-items:center;">' +
                '<button class="wh-btn" onclick="WhCore.openHistory(' + item.id + ')" style="background:#222;border:1px solid #444;color:#9aa;border-radius:6px;padding:5px 8px;cursor:pointer;" title="История операций">🕘</button>' +
                '<button class="wh-restore-btn" onclick="restoreWarehouseItem(' + item.id + ')">Вернуть</button>' +
            '</div>' +
        '</div>';
    }

    function renderArchiveList() {
        const box = document.getElementById('warehouse-list');
        if (!box) return;

        let all = [];
        try {
            all = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        } catch (e) { all = []; }
        if (!Array.isArray(all)) all = [];

        const queryEl = document.getElementById('wh-search');
        const query = queryEl ? queryEl.value.trim().toLowerCase() : '';

        let items = all.filter(function (i) { return i.archived; });

        if (query) {
            items = items.filter(function (i) {
                return String(i.name || '').toLowerCase().indexOf(query) !== -1 ||
                       String(i.category || '').toLowerCase().indexOf(query) !== -1;
            });
        }

        items.sort(function (a, b) {
            return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
        });

        const totalRow = document.getElementById('wh-total-row');
        if (totalRow) totalRow.style.display = 'none';

        const warn = document.getElementById('wh-warning-block');
        if (warn) warn.style.display = 'none';
        const out = document.getElementById('wh-out-block');
        if (out) out.style.display = 'none';

        if (!items.length) {
            box.innerHTML = '<div class="wh-archive-empty">' +
                (query ? 'В архиве ничего не найдено.' : 'Архив пуст. Сюда попадают материалы, удалённые крестиком.') +
                '</div>';
            if (typeof updateWarehouseEconomyUI === 'function') updateWarehouseEconomyUI();
            return;
        }

        box.innerHTML = items.map(archiveCard).join('');
        if (typeof updateWarehouseEconomyUI === 'function') updateWarehouseEconomyUI();
    }

    /* Возврат из архива: карточка снова становится активной,
       остаток остаётся таким, каким был (обычно 0). */
    window.restoreWarehouseItem = function (id) {
        let data = [];
        try {
            data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        } catch (e) { data = []; }
        if (!Array.isArray(data)) data = [];

        const item = data.find(function (i) { return String(i.id) === String(id); });
        if (!item) return;

        item.archived = false;
        delete item.archivedAt;
        localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(data));

        if (typeof window.setWarehouseFilter === 'function') {
            window.setWarehouseFilter('all');
        } else if (typeof window.renderWarehouse === 'function') {
            window.renderWarehouse();
        }

        if (typeof logStatus === 'function') {
            logStatus('Материал возвращён из архива: ' + (item.name || ''));
        }
    };

    /* Оборачиваем renderWarehouse: после обычного рендера,
       если выбран фильтр «Архив», подменяем список на архивный. */
    function wrapRenderWarehouse() {
        if (window.__whArchiveWrapped) return;
        const original = window.renderWarehouse;
        if (typeof original !== 'function') return;

        window.renderWarehouse = function () {
            original.apply(this, arguments);

            if (typeof warehouseFilterMode !== 'undefined' && warehouseFilterMode === 'archive') {
                renderArchiveList();
            }
        };

        window.__whArchiveWrapped = true;
    }

    function start() {
        injectStyles();
        injectFilterButton();
        wrapRenderWarehouse();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }

    /* На случай, если склад отрисуется раньше — повторная попытка */
    setTimeout(start, 600);
})();
