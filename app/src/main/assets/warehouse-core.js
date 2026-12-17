/* ============================================================
   ALVENIMA ERP — warehouse-core.js
   Журнал операций склада (ledger) вместо правки остатков.

   Подключать ПОСЛЕ app.js:
       <script src="app.js"></script>
       <script src="warehouse-core.js"></script>

   Модель:
   - warehouse  — карточки материалов (кэш остатка и средней цены)
   - wh_ops     — журнал операций, единственный источник истины
   - finance    — деньги; закупка/продажа создают проводку со ссылкой opId

   Типы операций:
   in      — поступление (склад +, деньги −, если оплачено)
   out     — списание на объект (склад −, себестоимость +, денег 0)
   sale    — продажа материала (склад −, деньги +, себестоимость +)
   return  — возврат поставщику (склад −, деньги +)
   adjust  — инвентаризация (склад = факт, сумма корректируется)

   Отмена операции — voidOp(): запись получает status='voided',
   остаток и средняя цена пересчитываются заново, финансовая
   проводка помечается voided. Ничего не стирается.
   ============================================================ */
(function () {
    'use strict';

    /* --------------------------------------------------------
       Утилиты
       -------------------------------------------------------- */
    function num(v) {
        if (typeof v === 'number') return isFinite(v) ? v : 0;
        const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
        return isFinite(n) ? n : 0;
    }
    const r2 = n => Math.round((num(n) + Number.EPSILON) * 100) / 100;
    const r3 = n => Math.round((num(n) + Number.EPSILON) * 1000) / 1000;
    const nowIso = () => new Date().toISOString();
    const uid = p => (p || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

    function baseKey(base) {
        if (typeof getStorageKey === 'function') return getStorageKey(base);
        const obj = localStorage.getItem('current_object') || 'default';
        return obj + '_' + base;
    }
    function objId() {
        if (typeof finCurObjectId === 'function') return finCurObjectId();
        return localStorage.getItem('current_object') || null;
    }
    function read(base, fb) {
        try {
            const raw = localStorage.getItem(baseKey(base));
            if (raw === null) return fb;
            const v = JSON.parse(raw);
            return v == null ? fb : v;
        } catch (e) { return fb; }
    }
    function write(base, v) {
        localStorage.setItem(baseKey(base), JSON.stringify(v));
    }

    /* --------------------------------------------------------
       Данные
       -------------------------------------------------------- */
    function getItems() {
        const a = read('warehouse', []);
        return Array.isArray(a) ? a : [];
    }
    function saveItems(a) { write('warehouse', a); }

    function getOps() {
        const a = read('wh_ops', []);
        return Array.isArray(a) ? a : [];
    }
    function saveOps(a) { write('wh_ops', a); }

    function getFinance() {
        try {
            if (typeof financeData !== 'undefined' && Array.isArray(financeData)) return financeData;
        } catch (e) {}
        const a = read('finance', []);
        return Array.isArray(a) ? a : [];
    }
    function saveFinance(a) {
        try { if (typeof financeData !== 'undefined') financeData = a; } catch (e) {}
        write('finance', a);
    }

    function getItem(id) {
        return getItems().find(i => String(i.id) === String(id)) || null;
    }
    function findByName(name, unit) {
        const n = String(name || '').trim().toLowerCase();
        if (!n) return null;
        return getItems().find(i =>
            !i.archived &&
            String(i.name || '').trim().toLowerCase() === n &&
            (!unit || String(i.unit || '') === String(unit))
        ) || null;
    }
    function createItem(data) {
        const items = getItems();
        const item = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            name: String(data.name || '').trim(),
            category: data.category || 'Без категории',
            unit: data.unit || 'шт.',
            qty: 0, qtyBase: 0,
            avgCost: 0, stockValue: 0, buyPrice: 0,
            price: num(data.price),
            age18: !!data.age18,
            trackQty: data.trackQty !== false,
            archived: false,
            createdAt: nowIso()
        };
        items.push(item);
        saveItems(items);
        return item;
    }
    function updateItemMeta(id, fields) {
        const items = getItems();
        const it = items.find(i => String(i.id) === String(id));
        if (!it) return null;
        if (fields.name != null) it.name = String(fields.name).trim();
        if (fields.category != null) it.category = fields.category;
        if (fields.unit != null) it.unit = fields.unit;
        if (fields.price != null) it.price = num(fields.price);
        if (fields.trackQty != null) it.trackQty = !!fields.trackQty;
        if (fields.age18 != null) it.age18 = !!fields.age18;
        saveItems(items);
        refreshUI();
        return it;
    }

    /* --------------------------------------------------------
       Расчёт остатка и средней цены из операций
       -------------------------------------------------------- */
    function postedOps(itemId) {
        return getOps()
            .filter(o => o.status !== 'voided' && String(o.itemId) === String(itemId))
            .sort((a, b) => String(a.ts).localeCompare(String(b.ts)) || String(a.id).localeCompare(String(b.id)));
    }

    function computeFromOps(ops) {
        let qty = 0, value = 0, lastCost = 0;

        ops.forEach(o => {
            const q = Math.abs(num(o.qty));

            if (o.type === 'in') {
                const cost = num(o.unitCost);
                lastCost = cost;
                qty += q;
                value += q * cost;

            } else if (o.type === 'out' || o.type === 'sale' || o.type === 'return') {
                const avg = qty > 0 ? value / qty : (num(o.unitCost) || lastCost);
                const take = Math.min(q, Math.max(qty, 0));
                qty -= q;
                value -= take * avg;
                if (qty <= 0) value = Math.max(0, value);

            } else if (o.type === 'adjust') {
                const avg = qty > 0 ? value / qty : (num(o.unitCost) || lastCost);
                qty = num(o.counted);
                value = qty * avg;
            }
        });

        return {
            qty: r3(qty),
            value: r2(value),
            avgCost: qty > 0 ? r2(value / qty) : r2(lastCost)
        };
    }

    function applyComputedToItem(item, res) {
        item.qty = res.qty;
        item.qtyBase = res.qty;
        item.avgCost = res.avgCost;
        item.stockValue = r2(res.qty * res.avgCost);
        item.buyPrice = res.avgCost;   // совместимость со старым UI и PDF
    }

    /* --------------------------------------------------------
       Финансовые проводки
       -------------------------------------------------------- */
    let finSeq = 0;
    function nextFinId() {
        finSeq = (finSeq + 1) % 1000;
        return Date.now() * 1000 + finSeq;   // числовой id для inline-onclick
    }

    function addFinance(rec) {
        const arr = getFinance();
        const row = Object.assign({
            id: nextFinId(),
            date: nowIso(),
            objectId: objId(),
            source: 'warehouse',
            status: 'posted',
            voided: false
        }, rec);
        arr.push(row);
        saveFinance(arr);
        return row.id;
    }

    function financeLinkEnabled() {
        try {
            const s = JSON.parse(localStorage.getItem('my_settings')) || {};
            return s.linkWarehouseToFinance !== false;
        } catch (e) {
            return true;
        }
    }

    function voidFinance(financeId) {
        if (!financeId) return;
        const arr = getFinance();
        const row = arr.find(f => String(f.id) === String(financeId));
        if (!row || row.voided) return;
        row.voided = true;
        row.status = 'voided';
        row.voidedAt = nowIso();
        saveFinance(arr);
    }

    /* --------------------------------------------------------
       Проведение операции
       -------------------------------------------------------- */
    function post(input, options) {
        options = options || {};
        const type = input.type;

        if (['in', 'out', 'sale', 'return', 'adjust'].indexOf(type) === -1) {
            throw new Error('Неизвестный тип операции');
        }

        const items = getItems();
        const item = items.find(i => String(i.id) === String(input.itemId));
        if (!item) throw new Error('Материал не найден');
        if (item.archived) throw new Error('Материал находится в архиве');

        const current = computeFromOps(postedOps(item.id));
        let qty = r3(input.qty);
        let counted = null;

        if (type === 'adjust') {
            counted = r3(input.counted);
            if (counted < 0) throw new Error('Остаток не может быть отрицательным');
            qty = r3(counted - current.qty);
            if (Math.abs(qty) < 1e-9) throw new Error('Количество не изменилось');
        } else {
            if (!(qty > 0)) throw new Error('Количество должно быть больше нуля');
            if ((type === 'out' || type === 'sale' || type === 'return') &&
                qty > current.qty && !input.allowNegative) {
                throw new Error('На складе только ' + current.qty + ' ' + (item.unit || ''));
            }
        }

        const unitCost = type === 'in' ? r2(input.unitCost) : current.avgCost;
        const salePrice = type === 'sale' ? r2(input.salePrice) : null;

        const op = {
            id: uid('op'),
            objectId: objId(),
            ts: input.ts || nowIso(),
            type: type,
            itemId: item.id,
            name: item.name,
            unit: item.unit || 'шт.',
            qty: qty,
            counted: counted,
            unitCost: unitCost,
            salePrice: salePrice === null ? undefined : salePrice,
            amount: r2((type === 'sale' ? salePrice : unitCost) * Math.abs(qty)),
            source: input.source || 'manual',
            note: input.note || '',
            paid: input.paid !== false,
            status: 'posted'
        };

        const ops = getOps();
        ops.push(op);
        saveOps(ops);

        const res = computeFromOps(postedOps(item.id));
        applyComputedToItem(item, res);
        saveItems(items);

        /* справочник закупочных цен: приход с ценой автоматически попадает в базу материалов */
        if (type === 'in' && unitCost > 0 && typeof window.savePriceMaterialFromWarehouse === 'function') {
            try {
                window.savePriceMaterialFromWarehouse(item.name, unitCost, item.unit, 0, !!item.age18);
            } catch (e) {}
        }

        /* деньги */
        let financeId = null;

        if (financeLinkEnabled()) {
            const itemComment = item.name + ', ' + Math.abs(qty) + ' ' + (item.unit || '');

            if (type === 'in' && op.paid && unitCost > 0) {
                financeId = addFinance({
                    type: 'expense', bucket: 'materials',
                    category: 'Склад',
                    comment: itemComment,
                    amount: r2(qty * unitCost), opId: op.id
                });
            } else if (type === 'sale' && salePrice > 0) {
                financeId = addFinance({
                    type: 'income', bucket: 'materials',
                    category: 'Продажа',
                    comment: itemComment,
                    amount: r2(qty * salePrice), opId: op.id
                });
            } else if (type === 'return' && unitCost > 0) {
                financeId = addFinance({
                    type: 'income', bucket: 'materials',
                    category: 'Возврат',
                    comment: itemComment,
                    amount: r2(qty * unitCost), opId: op.id
                });
            }
        }

        if (financeId) {
            op.financeId = financeId;
            const all = getOps().map(o => (o.id === op.id ? op : o));
            saveOps(all);
        }

        if (!options.silent) refreshUI();
        return op;
    }

    /* --------------------------------------------------------
       Сторно операции
       -------------------------------------------------------- */
    function voidOp(id, force) {
        const ops = getOps();
        const op = ops.find(o => String(o.id) === String(id));
        if (!op || op.status === 'voided') return false;

        const prevStatus = op.status;
        op.status = 'voided';
        op.voidedAt = nowIso();

        const res = computeFromOps(
            ops.filter(o => o.status !== 'voided' && String(o.itemId) === String(op.itemId))
                .sort((a, b) => String(a.ts).localeCompare(String(b.ts)))
        );

        if (res.qty < -1e-6 && !force) {
            op.status = prevStatus;
            delete op.voidedAt;
            throw new Error('Нельзя отменить: материал уже израсходован');
        }

        saveOps(ops);

        const items = getItems();
        const item = items.find(i => String(i.id) === String(op.itemId));
        if (item) {
            applyComputedToItem(item, res);
            saveItems(items);
        }

        voidFinance(op.financeId);
        refreshUI();
        return true;
    }

    /* --------------------------------------------------------
       Архив / полная очистка объекта
       -------------------------------------------------------- */
    function archiveItem(id) {
        const item = getItem(id);
        if (!item) return;

        /* остаток списываем операцией, а не правкой числа */
        if (num(item.qty) > 0) {
            post({
                itemId: id,
                type: 'out',
                qty: num(item.qty),
                source: 'archive',
                note: 'Списание при архивации'
            }, { silent: true });
        }

        const items = getItems();
        const it = items.find(i => String(i.id) === String(id));
        if (it) {
            it.archived = true;
            it.archivedAt = nowIso();
            saveItems(items);
        }
        refreshUI();
    }

    function purgeArchive() {
        const items = getItems();
        const kept = items.filter(function (i) { return !i.archived; });
        if (kept.length === items.length) return;
        saveItems(kept);
        refreshUI();
    }

    function purgeObject() {
        saveItems([]);
        saveOps([]);
        saveFinance([]);
        try { localStorage.removeItem(baseKey('movements')); } catch (e) {}
        refreshUI();
    }

    /* --------------------------------------------------------
       Сводка
       -------------------------------------------------------- */
    function summary(options) {
        const includeArchived = !!(options && options.includeArchived);
        const allItems = getItems();
        const activeIds = new Set(
            allItems.filter(i => !i.archived).map(i => String(i.id))
        );

        const ops = getOps().filter(o =>
            o.status !== 'voided' &&
            (includeArchived || activeIds.has(String(o.itemId)))
        );

        let inQty = 0, inCost = 0;
        let outQty = 0, outCost = 0;
        let sold = 0;

        ops.forEach(o => {
            const q = Math.abs(num(o.qty));
            const cost = q * num(o.unitCost);

            if (o.type === 'in') {
                inQty += q;
                inCost += cost;
            } else if (o.type === 'out' || o.type === 'sale') {
                outQty += q;
                outCost += cost;
            } else if (o.type === 'adjust' && num(o.qty) < 0) {
                outQty += q;
                outCost += cost;
            } else if (o.type === 'return') {
                // возврат поставщику — не расход на объект
            }

            if (o.type === 'sale') sold += q * num(o.salePrice);
        });

        const items = allItems.filter(i => !i.archived);
        const stockQty = items.reduce((s, i) => s + num(i.qty), 0);
        const stockCost = items.reduce((s, i) => s + num(i.qty) * num(i.avgCost), 0);
        const stockSaleValue = items.reduce((s, i) =>
            s + num(i.qty) * (num(i.price) || num(i.avgCost) || num(i.buyPrice)), 0);

        /* Sales revenue net of discounts and customer refunds. */
        const fin = getFinance().filter(f => f && !f.voided);
        let salesRevenue = 0;
        fin.forEach(f => {
            if (f.type === 'income' && (f.category === 'Продажа' || f.category === 'Розница')) {
                salesRevenue += num(f.amount);
            } else if (f.type === 'expense' && f.category === 'Возврат') {
                salesRevenue -= num(f.amount);
            }
        });

        return {
            inQty: r3(inQty), inCost: r2(inCost),
            outQty: r3(outQty), outCost: r2(outCost),
            sold: r2(sold),
            stockQty: r3(stockQty), stockCost: r2(stockCost),
            stockSaleValue: r2(stockSaleValue),
            salesRevenue: r2(salesRevenue),
            planTotal: r2(salesRevenue + stockSaleValue)
        };
    }

    /* Совместимость со старой calculateWarehouseEconomy() */
    function economyLegacy() {
        const s = summary();
        return {
            totalInQty: s.inQty,
            totalInCost: s.inCost,
            totalOutQty: s.outQty,
            totalOutCost: s.outCost,
            currentStockQty: s.stockQty,
            currentStockCost: s.stockCost
        };
    }

    /* --------------------------------------------------------
       Миграция старого журнала movements → wh_ops
       Запускается один раз на объект.
       -------------------------------------------------------- */
    function migrate() {
        if (localStorage.getItem(baseKey('wh_ops')) !== null) return false;

        const items = getItems();
        const movements = read('movements', []);
        const ops = [];
        const byName = {};
        items.forEach(i => { byName[String(i.name || '').trim().toLowerCase()] = i; });

        (Array.isArray(movements) ? movements : []).forEach(m => {
            const item = items.find(i => m.itemId != null && String(i.id) === String(m.itemId))
                || byName[String(m.name || '').trim().toLowerCase()];
            if (!item) return;

            const q = Math.abs(num(m.qty));
            if (!(q > 0)) return;

            const ts = new Date(Number(m.id) || Date.now()).toISOString();
            ops.push({
                id: uid('op'),
                objectId: objId(),
                ts: ts,
                type: m.type === 'out' ? 'out' : 'in',
                itemId: item.id,
                name: item.name,
                unit: m.unit || item.unit || 'шт.',
                qty: q,
                unitCost: r2(num(m.buyPrice) || num(item.avgCost) || num(item.buyPrice)),
                amount: 0,
                source: 'migration',
                note: 'Импорт старого журнала',
                paid: true,
                status: 'posted'
            });
        });

        /* средняя цена для карточек, если её ещё нет */
        items.forEach(item => {
            if (!num(item.avgCost)) {
                const ins = ops.filter(o => String(o.itemId) === String(item.id) && o.type === 'in');
                const q = ins.reduce((s, o) => s + num(o.qty), 0);
                const v = ins.reduce((s, o) => s + num(o.qty) * num(o.unitCost), 0);
                item.avgCost = q > 0 ? r2(v / q) : r2(num(item.buyPrice));
            }
            item.buyPrice = num(item.avgCost);
        });

        /* выравниваем остаток каждого материала под текущий кэш */
        items.forEach(item => {
            const own = ops.filter(o => String(o.itemId) === String(item.id));
            const sum = own.reduce((s, o) => s + (o.type === 'in' ? num(o.qty) : -num(o.qty)), 0);
            const target = num(item.qty);

            if (Math.abs(target - sum) > 1e-6) {
                ops.push({
                    id: uid('op'),
                    objectId: objId(),
                    ts: nowIso(),
                    type: 'adjust',
                    itemId: item.id,
                    name: item.name,
                    unit: item.unit || 'шт.',
                    qty: r3(target - sum),
                    counted: r3(target),
                    unitCost: r2(num(item.avgCost) || num(item.buyPrice)),
                    amount: 0,
                    source: 'migration',
                    note: 'Сверка остатка при импорте',
                    paid: true,
                    status: 'posted'
                });
            }
        });

        saveOps(ops);
        saveItems(items);
        recalcAll();
        return true;
    }

    function recalcAll() {
        const items = getItems();
        items.forEach(item => {
            applyComputedToItem(item, computeFromOps(postedOps(item.id)));
        });
        saveItems(items);
        refreshUI();
    }

    /* --------------------------------------------------------
       Перерисовка
       -------------------------------------------------------- */
    let refreshLock = false;
    function refreshUI() {
        if (refreshLock) return;
        refreshLock = true;
        try {
            if (typeof renderWarehouse === 'function') renderWarehouse();
            if (typeof renderFinance === 'function') renderFinance();
            if (typeof updateStats === 'function') updateStats();
            if (typeof updateWarehouseEconomyUI === 'function') updateWarehouseEconomyUI();
        } finally {
            refreshLock = false;
        }
    }

    /* --------------------------------------------------------
       Диалоги операций
       -------------------------------------------------------- */
    const TITLES = {
        in: 'Поступление материала',
        out: 'Списание на объект',
        sale: 'Продажа материала',
        adjust: 'Инвентаризация'
    };

    function ensureStyles() {
        if (document.getElementById('whcore-style')) return;
        const st = document.createElement('style');
        st.id = 'whcore-style';
        st.textContent = `
.whcore-overlay{position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;}
.whcore-modal{background:#151515;border:1px solid #333;border-radius:16px;width:100%;max-width:420px;max-height:86vh;overflow:auto;padding:20px;color:#fff;font-family:inherit;box-shadow:0 20px 60px rgba(0,0,0,.65);}
.whcore-modal h3{margin:0 0 4px;font-size:18px;color:#00c2ff;}
.whcore-sub{color:#7d8790;font-size:12px;margin-bottom:14px;line-height:1.4;}
.whcore-field{margin-bottom:12px;}
.whcore-field label{display:block;font-size:12px;color:#9aa7b2;margin-bottom:5px;}
.whcore-field input{width:100%;padding:11px 12px;background:#0f0f0f;border:1px solid #333;border-radius:10px;color:#fff;font-size:15px;outline:none;}
.whcore-field input:focus{border-color:#00c2ff;}
.whcore-check{display:flex;gap:8px;align-items:center;color:#bbb;font-size:13px;margin:8px 0 14px;}
.whcore-actions{display:flex;gap:10px;margin-top:6px;}
.whcore-btn{flex:1;padding:12px;border-radius:10px;border:none;font-weight:700;font-size:14px;cursor:pointer;}
.whcore-btn.primary{background:linear-gradient(135deg,#00c2ff,#0077ff);color:#001018;}
.whcore-btn.ghost{background:#222;color:#aaa;border:1px solid #444;}
.whcore-err{color:#ff5252;font-size:12px;min-height:16px;margin-top:8px;}
.whcore-op{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #222;font-size:12px;}
.whcore-op b{color:#fff;font-weight:600;}
.whcore-op .muted{color:#777;}
.whcore-op .void{color:#ff5252;text-decoration:line-through;}
.whcore-op button{background:none;border:none;color:#ff5252;font-size:12px;cursor:pointer;padding:0;}
.whcore-history{max-height:46vh;overflow:auto;margin:4px 0 12px;padding-right:4px;}
`;
        document.head.appendChild(st);
    }

    function openDialog(itemId, type) {
        const item = getItem(itemId);
        if (!item) return;
        ensureStyles();

        const overlay = document.createElement('div');
        overlay.className = 'whcore-overlay';

        const isIn = type === 'in';
        const isSale = type === 'sale';
        const isAdjust = type === 'adjust';

        const priceBlock = isIn
            ? `<div class="whcore-field">
                 <label>Цена закупки за ${item.unit || 'ед.'}</label>
                 <input id="whcore-price" type="text" inputmode="decimal" value="${num(item.avgCost) || ''}" placeholder="0">
               </div>`
            : isSale
                ? `<div class="whcore-field">
                     <label>Цена продажи за ${item.unit || 'ед.'}</label>
                     <input id="whcore-price" type="text" inputmode="decimal" value="${num(item.price) || ''}" placeholder="0">
                   </div>`
                : '';

        const qtyBlock = isAdjust
            ? `<div class="whcore-field">
                 <label>Фактический остаток (${item.unit || 'ед.'})</label>
                 <input id="whcore-qty" type="text" inputmode="decimal" value="${num(item.qty)}">
               </div>`
            : `<div class="whcore-field">
                 <label>Количество (${item.unit || 'ед.'})</label>
                 <input id="whcore-qty" type="text" inputmode="decimal" value="1">
               </div>`;

        overlay.innerHTML = `
            <div class="whcore-modal" role="dialog" aria-modal="true">
                <h3>${TITLES[type] || 'Операция'}</h3>
                <div class="whcore-sub">${item.name}<br>
                    Остаток: <b>${num(item.qty)} ${item.unit || ''}</b> · средняя цена: ${num(item.avgCost).toLocaleString('ru-RU')}
                </div>
                ${qtyBlock}
                ${priceBlock}
                ${isIn ? '<label class="whcore-check"><input id="whcore-paid" type="checkbox" checked> Оплачено сразу</label>' : ''}
                <div class="whcore-field">
                    <label>Комментарий</label>
                    <input id="whcore-note" type="text" placeholder="необязательно">
                </div>
                <div class="whcore-err" id="whcore-err"></div>
                <div class="whcore-actions">
                    <button class="whcore-btn ghost" id="whcore-cancel">Отмена</button>
                    <button class="whcore-btn primary" id="whcore-ok">Провести</button>
                </div>
            </div>`;

        document.body.appendChild(overlay);

        const close = () => overlay.remove();
        overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
        overlay.querySelector('#whcore-cancel').addEventListener('click', close);
        setTimeout(() => {
            const q = overlay.querySelector('#whcore-qty');
            if (q) { q.focus(); q.select(); }
        }, 50);

        overlay.querySelector('#whcore-ok').addEventListener('click', () => {
            const err = overlay.querySelector('#whcore-err');
            const qty = num(overlay.querySelector('#whcore-qty').value);
            const priceEl = overlay.querySelector('#whcore-price');
            const price = priceEl ? num(priceEl.value) : 0;
            const paidEl = overlay.querySelector('#whcore-paid');
            const note = (overlay.querySelector('#whcore-note').value || '').trim();

            try {
                if (isAdjust) {
                    post({ itemId: item.id, type: 'adjust', counted: qty, note, source: 'manual' });
                } else if (isIn) {
                    post({ itemId: item.id, type: 'in', qty, unitCost: price, paid: paidEl ? paidEl.checked : true, note, source: 'manual' });
                } else if (isSale) {
                    post({ itemId: item.id, type: 'sale', qty, salePrice: price, note, source: 'manual' });
                } else {
                    post({ itemId: item.id, type: 'out', qty, note, source: 'manual' });
                }
                close();
                if (typeof logStatus === 'function') logStatus('Операция проведена');
            } catch (e) {
                err.textContent = e.message;
            }
        });
    }

    function openHistory(itemId) {
        const item = getItem(itemId);
        if (!item) return;
        ensureStyles();

        const overlay = document.createElement('div');
        overlay.className = 'whcore-overlay';

        const ops = getOps()
            .filter(o => String(o.itemId) === String(itemId))
            .sort((a, b) => String(b.ts).localeCompare(String(a.ts)));

        const labels = { in: 'Поступление', out: 'Списание', sale: 'Продажа', return: 'Возврат', adjust: 'Инвентаризация' };

        const rows = ops.length
            ? ops.map(o => {
                const isVoid = o.status === 'voided';
                const sign = o.type === 'in' ? '+' : (o.type === 'adjust' ? (num(o.qty) >= 0 ? '+' : '') : '−');
                const dt = new Date(o.ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
                return `<div class="whcore-op">
                    <div>
                        <b class="${isVoid ? 'void' : ''}">${labels[o.type] || o.type} ${sign}${Math.abs(num(o.qty))} ${o.unit || ''}</b>
                        <div class="muted">${dt} · ${num(o.unitCost).toLocaleString('ru-RU')} · ${o.source || ''}</div>
                        ${o.note ? `<div class="muted">${o.note}</div>` : ''}
                    </div>
                    <div style="text-align:right;white-space:nowrap;">
                        ${isVoid
                            ? '<span class="muted">отменена</span>'
                            : `<button data-op="${o.id}">отменить</button>`}
                    </div>
                </div>`;
            }).join('')
            : '<div class="muted" style="color:#777;padding:10px 0;">Операций пока нет</div>';

        overlay.innerHTML = `
            <div class="whcore-modal" role="dialog" aria-modal="true">
                <h3>История: ${item.name}</h3>
                <div class="whcore-sub">Остаток: <b>${num(item.qty)} ${item.unit || ''}</b> · средняя цена: ${num(item.avgCost).toLocaleString('ru-RU')}</div>
                <div class="whcore-history">${rows}</div>
                <div class="whcore-actions">
                    <button class="whcore-btn ghost" id="whcore-close">Закрыть</button>
                    <button class="whcore-btn primary" id="whcore-inv">Инвентаризация</button>
                </div>
            </div>`;

        document.body.appendChild(overlay);
        const close = () => overlay.remove();
        overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
        overlay.querySelector('#whcore-close').addEventListener('click', close);
        overlay.querySelector('#whcore-inv').addEventListener('click', () => {
            close();
            openDialog(item.id, 'adjust');
        });

        overlay.querySelectorAll('button[data-op]').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!(await window.alvConfirm('Отменить операцию? Остаток будет пересчитан, запись останется в истории.', { title: 'Отмена операции', ok: 'Отменить' }))) return;
                try {
                    voidOp(btn.getAttribute('data-op'));
                    close();
                    openHistory(item.id);
                } catch (e) {
                    window.alvAlert(e.message, { title: 'Ошибка' });
                }
            });
        });
    }

    /* --------------------------------------------------------
       Совместимость со старыми вызовами
       -------------------------------------------------------- */

    /* Голосовой парсер вызывает logMovement(type, item, qty).
       Переводим это в операцию, чтобы журнал не расходился. */
    window.logMovement = function (type, item, qty) {
        try {
            if (!item || !item.id) return;
            const items = getItems();
            let it = items.find(i => String(i.id) === String(item.id));
            if (!it) {
                it = Object.assign({}, item, { qty: 0, avgCost: num(item.buyPrice), archived: false });
                items.push(it);
                saveItems(items);
            }
            const op = post({
                itemId: it.id,
                type: type === 'out' ? 'out' : 'in',
                qty: Math.abs(num(qty)),
                unitCost: num(item.buyPrice) || num(it.avgCost),
                source: 'voice',
                note: 'Голосовая команда'
            }, { silent: true });

            const fresh = getItem(it.id);
            if (fresh) {
                item.qty = fresh.qty;
                item.avgCost = fresh.avgCost;
                item.buyPrice = fresh.buyPrice;
                item.stockValue = fresh.stockValue;
            }
            return op;
        } catch (e) {
            console.warn('WhCore.logMovement:', e.message);
        }
    };

    /* Проводку создаёт post(), отдельная запись не нужна */
    window.addWhFinanceRecord = function () {};

    /* --------------------------------------------------------
       Публичный API
       -------------------------------------------------------- */
    window.WhCore = {
        migrate: migrate,
        post: post,
        voidOp: voidOp,
        archiveItem: archiveItem,
        purgeArchive: purgeArchive,
        purgeObject: purgeObject,
        recalcAll: recalcAll,
        summary: summary,
        economyLegacy: economyLegacy,
        getItem: getItem,
        getItems: function () { return getItems().filter(i => !i.archived); },
        getOps: getOps,
        findByName: findByName,
        createItem: createItem,
        updateItemMeta: updateItemMeta,
        openDialog: openDialog,
        openHistory: openHistory,
        refreshUI: refreshUI,
        saveItemsRaw: saveItems
    };

    /* Миграция не запускается автоматически: на старте объект может
       быть ещё не выбран. Её вызывает renderWarehouse() после загрузки
       объекта — см. патч app.js. */
})();
