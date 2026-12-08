/* ============================================================
   ALVENIMA ERP — voice-warehouse.js
   Голосовые команды склада: приход, списание, продажа, возврат,
   инвентаризация, фильтры, поиск, история, архив, PDF.

   Подключать после app.js, warehouse-core.js, warehouse-archive.js:
       <script src="voice-warehouse.js"></script>
   ============================================================ */
(function () {
    'use strict';

    const UNIT_MAP = {
        'шт': 'шт.', 'штук': 'шт.', 'штука': 'шт.', 'штуки': 'шт.',
        'кг': 'кг', 'килограмм': 'кг', 'килограмма': 'кг', 'килограммов': 'кг',
        'г': 'г', 'грамм': 'г', 'грамма': 'г', 'граммов': 'г',
        'т': 'т', 'тонна': 'т', 'тонны': 'т', 'тонн': 'т',
        'м': 'м.', 'метр': 'м.', 'метра': 'м.', 'метров': 'м.', 'метры': 'м.',
        'погонный': 'пг.м', 'погонных': 'пг.м', 'погон': 'пг.м', 'пг': 'пг.м', 'пгм': 'пг.м', 'пог': 'пг.м', 'пог.м': 'пг.м', 'погм': 'пг.м',
        'м2': 'м2', 'м²': 'м2', 'квадрат': 'м2', 'квадрата': 'м2', 'квадратов': 'м2', 'квадраты': 'м2',
        'квадратный': 'м2', 'квадратных': 'м2',
        'м3': 'м3', 'м³': 'м3', 'куб': 'м3', 'куба': 'м3', 'кубов': 'м3', 'кубы': 'м3', 'кубический': 'м3', 'кубических': 'м3',
        'л': 'л.', 'литр': 'л.', 'литра': 'л.', 'литров': 'л.',
        'мешок': 'меш.', 'мешка': 'меш.', 'мешков': 'меш.', 'мешки': 'меш.', 'меш': 'меш.',
        'упаковка': 'уп.', 'упаковки': 'уп.', 'упаковок': 'уп.', 'уп': 'уп.',
        'пачка': 'уп.', 'пачки': 'уп.', 'пачек': 'уп.',
        'рулон': 'рул.', 'рулона': 'рул.', 'рулонов': 'рул.', 'рулоны': 'рул.',
        'лист': 'лист', 'листа': 'лист', 'листов': 'лист', 'листы': 'лист',
        'комплект': 'компл.', 'комплекта': 'компл.', 'комплектов': 'компл.', 'комплекты': 'компл.',
        'ведро': 'ведро', 'ведра': 'ведро', 'ведер': 'ведро', 'ведром': 'ведро',
        'банка': 'банка', 'банки': 'банка', 'банок': 'банка', 'банку': 'банка',
        'тонну': 'т', 'кило': 'кг', 'штуку': 'шт.'
    };

    const SKIP = new Set([
        'добавь', 'добавить', 'приход', 'купил', 'закупи', 'оприходуй', 'внеси',
        'спиши', 'списание', 'расход', 'израсходовал', 'использовал', 'потратил',
        'продай', 'продажа', 'реализуй', 'реализация',
        'верни', 'вернуть', 'возврат',
        'инвентаризация', 'пересчитай', 'остаток',
        'найди', 'поиск', 'найти', 'покажи', 'открой',
        'историю', 'история', 'архив', 'восстанови',
        'отслеживай', 'следи', 'не', 'удали', 'удалить',
        'материал', 'материалы', 'склад', 'склада', 'складе',
        'в', 'во', 'на', 'из', 'с', 'со', 'и', 'по', 'за',
        'цена', 'стоимость', 'категорию', 'категория',
        'мне', 'пожалуйста', 'нужно', 'надо',
        'все', 'что', 'это', 'эту', 'запись', 'операцию'
    ]);

    let pendingArchiveId = null;
    let pendingDeleteId = null;
    let pendingClearObject = false;
    let pendingCategoryDelete = null;
    let pendingClearArchive = false;

    function norm(s) {
        return String(s == null ? '' : s)
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[^а-я0-9.,\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function tokens(s) {
        return norm(s).split(' ').filter(Boolean);
    }

    function isNum(w) {
        return /^\d+([.,]\d+)?$/.test(w) ||
               (typeof NUMBERS_MAP !== 'undefined' && NUMBERS_MAP[w] !== undefined) ||
               w === 'полтора' || w === 'полторы' || w === 'половина';
    }

    function readNumber(tk, start) {
        const parts = [];
        let i = start;

        while (i < tk.length && isNum(tk[i])) {
            parts.push(tk[i]);
            i++;
        }

        if (!parts.length) return null;

        let value;
        if (/^\d+([.,]\d+)?$/.test(parts[0])) {
            value = parseFloat(parts[0].replace(',', '.'));
        } else if (parts[0] === 'полтора' || parts[0] === 'полторы') {
            value = 1.5;
        } else if (parts[0] === 'половина') {
            value = 0.5;
        } else {
            value = (typeof getNumber === 'function') ? getNumber(parts.join(' ')) : 0;
        }

        return { value: value, next: i };
    }

    function stem(w) {
        if (!w || w.length <= 4) return w;
        return w.replace(/(ами|ями|ов|ев|ах|ях|ой|ей|ый|ий|ая|яя|ые|ие|ом|ем|ам|ям|у|ю|а|я|ы|и|е|о|ь)$/, '');
    }

    function levenshtein(a, b) {
        a = String(a || '');
        b = String(b || '');
        if (a === b) return 0;
        if (!a.length) return b.length;
        if (!b.length) return a.length;

        const prev = [];
        for (let j = 0; j <= b.length; j++) prev[j] = j;

        for (let i = 1; i <= a.length; i++) {
            let last = prev[0];
            prev[0] = i;

            for (let j = 1; j <= b.length; j++) {
                const tmp = prev[j];
                prev[j] = Math.min(
                    prev[j] + 1,
                    prev[j - 1] + 1,
                    last + (a[i - 1] === b[j - 1] ? 0 : 1)
                );
                last = tmp;
            }
        }

        return prev[b.length];
    }

    function allItems(includeArchived) {
        let data = [];
        try {
            data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        } catch (e) {
            data = [];
        }
        if (!Array.isArray(data)) data = [];
        return data.filter(function (i) {
            return includeArchived || !i.archived;
        });
    }

    function findItem(query, includeArchived) {
        const q = norm(query);
        if (!q) return null;

        const items = allItems(includeArchived);
        const qStem = q.split(' ').map(stem).join(' ');

        let found = items.find(function (i) {
            return norm(i.name) === q;
        });
        if (found) return found;

        found = items.find(function (i) {
            return norm(i.name).split(' ').map(stem).join(' ') === qStem;
        });
        if (found) return found;

        found = items.find(function (i) {
            const n = norm(i.name);
            return q.length >= 3 && (n.indexOf(q) !== -1 || q.indexOf(n) !== -1);
        });
        if (found) return found;

        let best = null;
        let bestDist = 3;

        items.forEach(function (i) {
            const d = levenshtein(q, norm(i.name));
            if (d < bestDist) {
                bestDist = d;
                best = i;
            }
        });

        return bestDist <= 2 ? best : null;
    }

    function convertQty(item, qty, unit) {
        const target = unit || item.unit || 'шт.';
        if (!target || target === item.unit) return qty;

        const conv = (item.conversions || []).find(function (c) {
            return norm(c.unit) === norm(target);
        });

        if (conv && item.baseUnit) {
            if (item.unit === item.baseUnit) {
                return qty * (Number(conv.qty) || 1);
            }
            if (norm(target) === norm(item.baseUnit)) {
                return qty / (Number(conv.qty) || 1);
            }
        }

        return null;
    }

    function say(text) {
        if (typeof statusDiv !== 'undefined' && statusDiv) statusDiv.innerText = text;
        if (typeof speak === 'function') speak(text);
    }

    function parseSlots(tk) {
        let category = null;
        let cut = tk.length;

        const catIdx = tk.findIndex(function (w) {
            return w === 'категорию' || w === 'категория';
        });

        if (catIdx !== -1) {
            category = findVoiceCategory(tk.slice(catIdx + 1).join(' ')) || SYSTEM_CATEGORY;
            cut = catIdx;
        } else {
            const vIdx = tk.lastIndexOf('в');
            if (vIdx !== -1) {
                const cat = findVoiceCategory(tk.slice(vIdx + 1).join(' '));
                if (cat) {
                    category = cat;
                    cut = vIdx;
                }
            }
        }

        const body = tk.slice(0, cut);

        let price = 0;
        let priceAt = -1;

        for (let i = 0; i < body.length; i++) {
            if (body[i] === 'по' || body[i] === 'за' || body[i] === 'цена') {
                const r = readNumber(body, i + 1);
                if (r) {
                    price = r.value;
                    priceAt = i;
                }
                break;
            }
        }

        let qty = 0;
        let qtyAt = -1;
        let unit = '';

        for (let i = 0; i < body.length; i++) {
            if (priceAt !== -1 && i >= priceAt) break;

            if (isNum(body[i])) {
                const r = readNumber(body, i);
                if (r) {
                    qty = r.value;
                    qtyAt = i;
                    const u = body[r.next];
                    if (u && UNIT_MAP[u]) unit = UNIT_MAP[u];
                    break;
                }
            }
        }

        const nameWords = [];

        for (let i = 0; i < body.length; i++) {
            if (priceAt !== -1 && i >= priceAt) break;

            if (i === qtyAt) {
                const r = readNumber(body, i);
                if (r) i = r.next - 1;
                continue;
            }

            const w = body[i];
            if (SKIP.has(w)) continue;
            if (UNIT_MAP[w]) continue;
            if (isNum(w)) continue;

            nameWords.push(w);
        }

        return {
            name: nameWords.join(' ').trim(),
            qty: qty,
            hasQty: qtyAt !== -1,
            unit: unit,
            price: price,
            category: category
        };
    }

    function postIn(item, qty, unit, price) {
        const converted = convertQty(item, qty, unit);

        if (converted === null) {
            say('Единица не совпадает с карточкой. Укажите ' + (item.unit || 'ед.'));
            return;
        }

        const cost = price > 0 ? price : (Number(item.avgCost) || 0);

        try {
            WhCore.post({
                itemId: item.id,
                type: 'in',
                qty: converted,
                unitCost: cost,
                source: 'voice',
                note: 'Голос'
            });
            say('Принято ' + qty + ' ' + (unit || item.unit || '') + ' ' + item.name);
        } catch (e) {
            say(e.message);
        }
    }

    function materialPriceFromRef(name) {
        try {
            const list = JSON.parse(localStorage.getItem(getStorageKey('price_materials'))) || [];
            const key = String(name || '').trim().toLowerCase();
            return list.find(function (m) {
                return String(m.name || '').trim().toLowerCase() === key;
            }) || null;
        } catch (e) {
            return null;
        }
    }

    function rememberMaterialPrice(name, buy, sale, unit, category) {
        const cleanName = String(name || '').trim();
        if (!cleanName) return;
        const key = cleanName.toLowerCase();

        try {
            let list = JSON.parse(localStorage.getItem(getStorageKey('price_materials'))) || [];
            if (!Array.isArray(list)) list = [];
            let found = list.find(function (m) {
                return String(m.name || '').trim().toLowerCase() === key;
            });
            if (!found) {
                found = { id: 'pm_' + Date.now(), name: cleanName, unit: unit || 'шт.' };
                list.push(found);
            }
            if (buy > 0) found.price = buy;
            if (sale > 0) found.salePrice = sale;
            if (unit) found.unit = unit;
            if (category) found.category = category;
            localStorage.setItem(getStorageKey('price_materials'), JSON.stringify(list));
        } catch (e) {}

        try {
            if (typeof priceMaterials !== 'undefined' && Array.isArray(priceMaterials)) {
                let found = priceMaterials.find(function (m) {
                    return String(m.name || '').trim().toLowerCase() === key;
                });
                if (!found) {
                    found = { id: 'pm_' + Date.now(), name: cleanName, unit: unit || 'шт.' };
                    priceMaterials.push(found);
                }
                if (buy > 0) found.price = buy;
                if (sale > 0) found.salePrice = sale;
                if (unit) found.unit = unit;
                if (category) found.category = category;
                if (typeof persistPriceMaterials === 'function') persistPriceMaterials();
                if (typeof renderPriceMaterials === 'function') renderPriceMaterials();
            }
        } catch (e) {}
    }

    function ensureWhSaleField() {
        if (document.getElementById('wh-price')) return;
        const buy = document.getElementById('wh-buy-price');
        if (!buy) return;
        const box = buy.closest('.input-wrapper');
        if (!box) return;
        const wrap = document.createElement('div');
        wrap.className = 'input-wrapper';
        wrap.innerHTML = '<input type="text" inputmode="decimal" id="wh-price" placeholder=" ">' +
            '<label>Цена продажи 0 (<span class="cur-symbol">₽</span>)</label>';
        box.parentNode.insertBefore(wrap, box.nextSibling);
    }

    function setWhSelect(id, value) {
        const el = document.getElementById(id);
        if (!el) return;
        const v = String(value || '');
        if (!v) return;
        if (!Array.prototype.some.call(el.options, function (o) { return o.value === v; })) {
            const opt = document.createElement('option');
            opt.value = v;
            opt.textContent = v;
            el.appendChild(opt);
        }
        el.value = v;
    }

    function syncInFields(state) {
        try {
            const set = function (id, value) {
                const el = document.getElementById(id);
                if (el) el.value = value === undefined || value === null ? '' : value;
            };
            ensureWhSaleField();
            set('wh-name', state.name || '');
            setWhSelect('wh-category', state.category);
            set('wh-qty', state.qty > 0 ? state.qty : '');
            setWhSelect('wh-unit', state.unit);
            set('wh-buy-price', state.buy > 0 ? state.buy : '');
            set('wh-price', state.sale > 0 ? state.sale : '');
        } catch (e) {}
    }

    const IN_RING = ['category', 'qty', 'buy', 'sale'];

    function inFilled(state, key) {
        if (key === 'category') return !!String(state.category || '').trim();
        if (key === 'qty') return state.qty > 0;
        if (key === 'buy') return state.buy > 0;
        if (key === 'sale') return state.sale > 0;
        return false;
    }

    function inStartIndex(state) {
        let last = -1;
        IN_RING.forEach(function (key, i) {
            if (inFilled(state, key)) last = i;
        });
        return last >= 0 ? (last + 1) % IN_RING.length : 0;
    }

    function askInField(state, field) {
        const questions = {
            name: 'Какой материал?',
            category: 'В какую категорию?',
            qty: 'Сколько?',
            buy: 'Почем закупка?',
            sale: 'Почем продажа?'
        };

        window.__voiceAsk = {
            resolver: function (text) {
                const raw = norm(text).replace(/[.!?]+$/, '').trim();
                if (/^(отмена|отмени|отменить|стоп|не надо)$/.test(raw)) {
                    window.__voiceAsk = null;
                    say('Отменено');
                    return true;
                }

                let t = tokens(raw);

                if (field === 'name') {
                    if (!t.length) { say('Какой материал?'); return false; }
                    state.name = t.join(' ');
                } else if (field === 'category') {
                    const cat = findVoiceCategory(raw);
                    if (!cat || cat === SYSTEM_CATEGORY) {
                        say('Категория не найдена. Назовите категорию.');
                        return false;
                    }
                    state.category = cat;
                } else if (field === 'qty') {
                    if (t[0] === 'по' || t[0] === 'за') t = t.slice(1);
                    const n = readNumber(t, 0);
                    if (!n || !(n.value > 0)) { say('Сколько?'); return false; }
                    state.qty = n.value;
                    const u = t[n.next];
                    if (u && UNIT_MAP[u]) state.unit = UNIT_MAP[u];
                } else if (field === 'buy' || field === 'sale') {
                    if (t[0] === 'по' || t[0] === 'за') t = t.slice(1);
                    const n = readNumber(t, 0);
                    if (!n || !(n.value > 0)) {
                        say(field === 'buy' ? 'Почем закупка?' : 'Почем продажа?');
                        return false;
                    }
                    if (field === 'buy') state.buy = n.value;
                    else state.sale = n.value;
                }

                if (field !== 'name') {
                    state.ringIndex = (Number(state.ringIndex) || 0) + 1;
                }
                nextIn(state);
                return false;
            }
        };

        say(questions[field] || 'Повторите');
    }

    function nextIn(state) {
        syncInFields(state);
        if (!state.name) { askInField(state, 'name'); return; }

        if (state.ringIndex === undefined || state.ringIndex === null) {
            state.ringIndex = inStartIndex(state);
        }

        for (let step = 0; step < IN_RING.length; step++) {
            const key = IN_RING[state.ringIndex % IN_RING.length];
            if (!inFilled(state, key)) {
                askInField(state, key);
                return;
            }
            state.ringIndex = (state.ringIndex + 1) % IN_RING.length;
        }

        let item = state.item;
        if (!item) {
            item = WhCore.createItem({
                name: state.name,
                unit: state.unit || 'шт.',
                category: state.category || SYSTEM_CATEGORY,
                price: state.sale || 0
            });
        } else if (state.sale > 0) {
            WhCore.updateItemMeta(item.id, { price: state.sale });
        }

        postIn(item, state.qty, state.unit, state.buy);
        rememberMaterialPrice(item.name, state.buy, state.sale, item.unit || state.unit, state.category || item.category || '');
    }

    function handleIn(tk) {
        window.__voiceAsk = null;

        const p = parseSlots(tk);
        const state = {
            name: p.name || '',
            qty: p.qty || 0,
            unit: p.unit || '',
            category: p.category || '',
            buy: p.price || 0,
            sale: 0,
            item: p.name ? findItem(p.name, false) : null
        };

        if (state.item) {
            if (!(state.buy > 0)) {
                state.buy = Number(state.item.avgCost) || Number(state.item.buyPrice) || 0;
            }
            if (!(state.sale > 0)) {
                state.sale = Number(state.item.price) || 0;
            }
        }

        if (!state.category && state.item && state.item.category) {
            state.category = String(state.item.category).trim();
        }

        const ref = materialPriceFromRef(state.name || (state.item && state.item.name));
        if (ref) {
            if (!(state.buy > 0) && Number(ref.price) > 0) state.buy = Number(ref.price);
            if (!(state.sale > 0) && Number(ref.salePrice) > 0) state.sale = Number(ref.salePrice);
            if (!state.category && ref.category) state.category = String(ref.category).trim();
        }

        nextIn(state);
    }

    function handleOut(tk) {
        window.__voiceAsk = null;

        const p = parseSlots(tk);

        if (!p.name) {
            window.__voiceAsk = {
                resolver: function (text) {
                    const t = tokens(norm(text));
                    if (!t.length) { say('Какой материал списать?'); return false; }
                    handleOut(tk.concat(t));
                    return false;
                }
            };
            say('Какой материал списать?');
            return;
        }

        if (!(p.qty > 0)) {
            window.__voiceAsk = {
                resolver: function (text) {
                    const t = tokens(norm(text));
                    const n = readNumber(t, 0);
                    if (!n || !(n.value > 0)) { say('Сколько списать?'); return false; }
                    handleOut(tk.concat(t));
                    return false;
                }
            };
            say('Сколько списать?');
            return;
        }

        const item = findItem(p.name, false);
        if (!item) {
            say('Материал не найден');
            return;
        }

        const converted = convertQty(item, p.qty, p.unit);
        if (converted === null) {
            say('Единица не совпадает с карточкой. Укажите ' + (item.unit || 'ед.'));
            return;
        }

        if (converted > (Number(item.qty) || 0)) {
            say('На складе только ' + item.qty + ' ' + (item.unit || ''));
            return;
        }

        try {
            WhCore.post({
                itemId: item.id,
                type: 'out',
                qty: converted,
                source: 'voice',
                note: 'Голос'
            });
            say('Списано ' + p.qty + ' ' + (p.unit || item.unit || '') + ' ' + item.name);
        } catch (e) {
            say(e.message);
        }
    }

    function handleSale(tk) {
        window.__voiceAsk = null;

        const p = parseSlots(tk);

        if (!p.name) {
            window.__voiceAsk = {
                resolver: function (text) {
                    const t = tokens(norm(text));
                    if (!t.length) { say('Что продать?'); return false; }
                    handleSale(tk.concat(t));
                    return false;
                }
            };
            say('Что продать?');
            return;
        }

        if (!(p.qty > 0)) {
            window.__voiceAsk = {
                resolver: function (text) {
                    const t = tokens(norm(text));
                    const n = readNumber(t, 0);
                    if (!n || !(n.value > 0)) { say('Сколько продать?'); return false; }
                    handleSale(tk.concat(t));
                    return false;
                }
            };
            say('Сколько продать?');
            return;
        }

        const item = findItem(p.name, false);
        if (!item) {
            say('Материал не найден');
            return;
        }

        let price = p.price;
        if (!(price > 0)) price = Number(item.price) || 0;
        if (!(price > 0)) {
            window.__voiceAsk = {
                resolver: function (text) {
                    const t = tokens(norm(text));
                    const n = readNumber(t, 0);
                    if (!n || !(n.value > 0)) {
                        say('Назовите цену числом');
                        return false;
                    }
                    handleSale(tk.concat(['по', String(n.value)]));
                    return false;
                }
            };
            say('За сколько продать?');
            return;
        }

        const converted = convertQty(item, p.qty, p.unit);
        if (converted === null) {
            say('Единица не совпадает с карточкой. Укажите ' + (item.unit || 'ед.'));
            return;
        }

        try {
            WhCore.post({
                itemId: item.id,
                type: 'sale',
                qty: converted,
                salePrice: price,
                source: 'voice',
                note: 'Голос'
            });
            say('Продано ' + p.qty + ' ' + (p.unit || item.unit || '') + ' ' + item.name +
                ' по ' + price);
        } catch (e) {
            say(e.message);
        }
    }

    function handleReturn(tk) {
        const p = parseSlots(tk);

        if (!p.name) {
            say('Что вернуть?');
            return;
        }
        if (!(p.qty > 0)) {
            say('Сколько вернуть?');
            return;
        }

        const item = findItem(p.name, false);
        if (!item) {
            say('Материал не найден');
            return;
        }

        const converted = convertQty(item, p.qty, p.unit);
        if (converted === null) {
            say('Единица не совпадает с карточкой. Укажите ' + (item.unit || 'ед.'));
            return;
        }

        try {
            WhCore.post({
                itemId: item.id,
                type: 'return',
                qty: converted,
                source: 'voice',
                note: 'Голос'
            });
            say('Возврат ' + p.qty + ' ' + (p.unit || item.unit || '') + ' ' + item.name);
        } catch (e) {
            say(e.message);
        }
    }

    function handleAdjust(tk) {
        const p = parseSlots(tk);

        if (!p.name) {
            say('Какой материал пересчитать?');
            return;
        }

        const item = findItem(p.name, false);
        if (!item) {
            say('Материал не найден');
            return;
        }

        if (!p.hasQty) {
            if (tk.indexOf('остаток') !== -1) {
                say(item.name + ': ' + item.qty + ' ' + (item.unit || ''));
            } else {
                say('Сколько фактически?');
            }
            return;
        }

        const converted = convertQty(item, p.qty, p.unit);
        if (converted === null) {
            say('Единица не совпадает с карточкой. Укажите ' + (item.unit || 'ед.'));
            return;
        }

        try {
            WhCore.post({
                itemId: item.id,
                type: 'adjust',
                counted: converted,
                source: 'voice',
                note: 'Голос'
            });
            say('Остаток обновлён: ' + item.name + ' — ' + converted + ' ' + (item.unit || ''));
        } catch (e) {
            say(e.message);
        }
    }

    function afterCommand(tk, words) {
        return tk.filter(function (w) {
            return words.indexOf(w) === -1;
        }).join(' ').trim();
    }

    function handleSearch(tk) {
        const q = afterCommand(tk, ['найди', 'найти', 'поиск', 'материал', 'на', 'складе', 'склад', 'в']);
        const input = document.getElementById('wh-search');

        if (!q) {
            say('Что найти?');
            return;
        }
        if (input) {
            input.value = q;
            renderWarehouse();
        }
        say('Ищу ' + q);
    }

    function handleHistory(tk) {
        const q = afterCommand(tk, ['открой', 'покажи', 'историю', 'история', 'операций', 'материала', 'материал', 'по']);
        const item = findItem(q, true);

        if (item && window.WhCore) {
            WhCore.openHistory(item.id);
            say('История ' + item.name);
        } else {
            say('Материал не найден');
        }
    }

    function handleArchiveAsk(tk) {
        const q = afterCommand(tk, ['удали', 'удалить', 'в', 'архив', 'материал']);
        const item = findItem(q, false);

        if (!item) {
            say('Материал не найден');
            return;
        }

        pendingArchiveId = item.id;
        say('Удалить ' + item.name + ' в архив? Да или нет.');
    }

    function handleRestore(tk) {
        const q = afterCommand(tk, ['верни', 'вернуть', 'восстанови', 'из', 'архива', 'материал']);
        const item = findItem(q, true);

        if (item && item.archived && typeof restoreWarehouseItem === 'function') {
            restoreWarehouseItem(item.id);
            say('Возвращено из архива: ' + item.name);
        } else {
            say('В архиве не найдено');
        }
    }

    function handleTrack(tk) {
        const q = afterCommand(tk, ['отслеживай', 'следи', 'за', 'не', 'материал', 'остатком']);
        const item = findItem(q, false);

        if (!item) {
            say('Материал не найден');
            return;
        }

        toggleWarehouseTracking(item.id);
        say('Отслеживание: ' + item.name);
    }

    function handleDelete(tk) {
        const q = afterCommand(tk, ['удали', 'удалить', 'материал', 'материалы', 'со', 'склада', 'склад']);
        const item = findItem(q, false);

        if (!item) {
            say('Материал не найден');
            return;
        }

        pendingDeleteId = item.id;
        say('Убрать ' + item.name + ' в архив? Да или Нет.');
    }

    function handleRename(text) {
        const m = text.match(/^(?:переименуй|переименовать)\s+(.+)$/);
        if (!m) {
            say('Скажите: переименуй цемент в цемент м500');
            return;
        }

        const rest = m[1];
        const idx = rest.lastIndexOf(' в ');
        if (idx === -1) {
            say('Скажите: переименуй старое название в новое');
            return;
        }

        const oldName = rest.slice(0, idx).trim();
        const newName = rest.slice(idx + 3).trim();
        const item = findItem(oldName, false);

        if (!item || !newName) {
            say('Материал не найден');
            return;
        }

        if (window.WhCore) WhCore.updateItemMeta(item.id, { name: newName });
        say('Переименовано: ' + newName);
    }

    function handleSetCategory(text) {
        const m = text.match(/^(?:перенеси|перемести|положи)\s+(.+?)\s+в\s+категорию\s+(.+)$/);
        if (!m) {
            say('Скажите: перенеси цемент в категорию Материалы');
            return;
        }

        const item = findItem(m[1].trim(), false);
        if (!item) {
            say('Материал не найден');
            return;
        }

        const cat = findVoiceCategory(m[2].trim());
        if (!cat) {
            say('Категория не найдена');
            return;
        }
        if (window.WhCore) WhCore.updateItemMeta(item.id, { category: cat });
        say('Перенесено в ' + cat);
    }

    function handleClearArchive() {
        pendingClearArchive = true;
        say('Удалить все материалы из архива? Да или Нет.');
    }

    function handleClearObject() {
        pendingClearObject = true;
        say('Удалить склад? Да или Нет.');
    }

    function handleDeleteCategory(text) {
        const m = text.match(/(?:удали|удалить)\s+категорию\s+(.+)$/);
        if (!m) {
            say('Какую категорию удалить?');
            return;
        }

        const raw = m[1].trim();
        const cats = loadUserCategories();
        const cat = cats.find(function (c) {
            return normalizeCategoryName(c) === normalizeCategoryName(raw);
        }) || findVoiceCategory(raw);

        if (!cat || cat === SYSTEM_CATEGORY) {
            say('Категория не найдена');
            return;
        }

        pendingCategoryDelete = cat;
        say('Удалить категорию ' + cat + '? Да или Нет.');
    }

    function parseWarehouseVoice(lower) {
        const text = norm(lower);
        const tk = tokens(text);

        if (pendingDeleteId) {
            if (tk.indexOf('да') !== -1 || text.indexOf('подтверждаю') !== -1) {
                if (window.WhCore) WhCore.archiveItem(pendingDeleteId);
                pendingDeleteId = null;
                say('Убрано');
            } else if (tk.indexOf('нет') !== -1 || text.indexOf('отмена') !== -1) {
                pendingDeleteId = null;
                say('Отменено');
            } else {
                say('Скажите да или нет.');
            }
            return;
        }

        if (pendingClearArchive) {
            if (tk.indexOf('да') !== -1 || text.indexOf('подтверждаю') !== -1) {
                if (window.WhCore && typeof WhCore.purgeArchive === 'function') WhCore.purgeArchive();
                pendingClearArchive = false;
                say('Архив очищен');
            } else if (tk.indexOf('нет') !== -1 || text.indexOf('отмена') !== -1) {
                pendingClearArchive = false;
                say('Отменено');
            } else {
                say('Скажите да или нет.');
            }
            return;
        }

        if (pendingClearObject) {
            if (tk.indexOf('да') !== -1 || tk.indexOf('удали') !== -1 || tk.indexOf('удалить') !== -1 ||
                text.indexOf('подтверждаю') !== -1) {
                if (window.WhCore) WhCore.purgeObject();
                pendingClearObject = false;
                say('Склад удалён');
            } else if (tk.indexOf('нет') !== -1 || text.indexOf('отмена') !== -1) {
                pendingClearObject = false;
                say('Отменено');
            } else {
                say('Скажите да или нет.');
            }
            return;
        }

        if (pendingCategoryDelete) {
            if (tk.indexOf('да') !== -1 || text.indexOf('подтверждаю') !== -1) {
                const cat = pendingCategoryDelete;
                pendingCategoryDelete = null;

                let cats = loadUserCategories().filter(function (c) {
                    return String(c).toLowerCase() !== String(cat).toLowerCase();
                });
                saveUserCategories(cats);

                let data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
                data.forEach(function (it) {
                    if (String(it.category || '').trim().toLowerCase() === String(cat).toLowerCase()) {
                        it.category = SYSTEM_CATEGORY;
                    }
                });
                localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(data));

                if (typeof renderCategoryManagerList === 'function') renderCategoryManagerList();
                renderWarehouse();
                say('Категория удалена');
            } else if (tk.indexOf('нет') !== -1 || text.indexOf('отмена') !== -1) {
                pendingCategoryDelete = null;
                say('Отменено');
            } else {
                say('Скажите да или нет.');
            }
            return;
        }

        if (pendingArchiveId) {
            if (tk.indexOf('да') !== -1 || text.indexOf('подтверждаю') !== -1) {
                if (window.WhCore) WhCore.archiveItem(pendingArchiveId);
                pendingArchiveId = null;
                say('Материал в архиве');
            } else if (tk.indexOf('нет') !== -1 || text.indexOf('отмена') !== -1) {
                pendingArchiveId = null;
                say('Отменено');
            } else {
                say('Скажите да или нет.');
            }
            return;
        }

        if (typeof awaitingWhCategory !== 'undefined' && awaitingWhCategory) {
            const pending = awaitingWhCategory;
            awaitingWhCategory = null;

            if (tk.indexOf('отмена') !== -1 || tk.indexOf('нет') !== -1) {
                say('Отменено');
                return;
            }

            const cat = findVoiceCategory(text) || SYSTEM_CATEGORY;
            const item = WhCore.createItem({
                name: pending.name,
                unit: pending.unit || 'шт.',
                category: cat
            });

            WhCore.post({
                itemId: item.id,
                type: 'in',
                qty: pending.qty,
                unitCost: pending.buyPrice || 0,
                source: 'voice',
                note: 'Голос'
            });

            say('Добавлено: ' + pending.name + ' в ' + cat);
            return;
        }

        if (/(очисти|очистить|сбрось|сбросить|удали|удалить)\b/.test(text) &&
            text.indexOf('архив') !== -1 && /(все|всё|очист|сброс)/.test(text)) {
            handleClearArchive();
            return;
        }

        if (/(покажи|открой|список)\b/.test(text) && /категор/.test(text)) {
            openCategoryManager();
            say('Категории склада');
            return;
        }

        if (/(удали|удалить)\s+категорию/.test(text)) {
            handleDeleteCategory(text);
            return;
        }

        if (/(переименуй|переименовать)\b/.test(text)) {
            handleRename(text);
            return;
        }

        if (/(перенеси|перемести|положи)\b/.test(text) && text.indexOf('категор') !== -1) {
            handleSetCategory(text);
            return;
        }

        if (/(очисти|очистить|сбрось|сбросить)/.test(text) && /(склад|объект)/.test(text)) {
            handleClearObject();
            return;
        }

        if ((tk.indexOf('удали') !== -1 || tk.indexOf('удалить') !== -1) && text.indexOf('архив') === -1) {
            handleDelete(tk);
            return;
        }

        if (text.indexOf('из архива') !== -1 && (tk.indexOf('верни') !== -1 || tk.indexOf('восстанови') !== -1)) {
            handleRestore(tk);
            return;
        }

        if ((tk.indexOf('удали') !== -1 || tk.indexOf('удалить') !== -1) && text.indexOf('архив') !== -1) {
            handleArchiveAsk(tk);
            return;
        }

        if (tk.indexOf('архив') !== -1) {
            setWarehouseFilter('archive');
            say('Показан архив');
            return;
        }

        if (text.indexOf('заканчива') !== -1 || text.indexOf('мало осталось') !== -1 || text.indexOf('что заканчивается') !== -1) {
            setWarehouseFilter('low');
            say('Показаны заканчивающиеся материалы');
            return;
        }

        if (text.indexOf('нет в наличии') !== -1 || text.indexOf('отсутству') !== -1 || text.indexOf('что кончилось') !== -1) {
            setWarehouseFilter('out');
            say('Показаны отсутствующие материалы');
            return;
        }

        if (text.indexOf('покажи все') !== -1 || text.indexOf('все материалы') !== -1) {
            setWarehouseFilter('all');
            say('Показаны все материалы');
            return;
        }

        if (tk.indexOf('найди') !== -1 || tk.indexOf('найти') !== -1 || tk.indexOf('поиск') !== -1) {
            handleSearch(tk);
            return;
        }

        if (text.indexOf('истори') !== -1) {
            handleHistory(tk);
            return;
        }

        if (tk.indexOf('отслеживай') !== -1 || tk.indexOf('следи') !== -1) {
            handleTrack(tk);
            return;
        }

        if (text.indexOf('pdf') !== -1 && text.indexOf('склад') !== -1) {
            if (/(отправь|отправить|поделись|перешли|скинь)/.test(text) && typeof shareWarehousePDF === 'function') {
                shareWarehousePDF();
            } else {
                exportWarehousePDF();
            }
            return;
        }

        if (text.indexOf('стоимость') !== -1 && text.indexOf('склад') !== -1) {
            const s = WhCore.summary();
            say('Стоимость склада: ' + Number(s.stockCost).toLocaleString('ru-RU') + ' ' + currencySymbol());
            return;
        }

        if (tk.indexOf('помощь') !== -1 || text.indexOf('что ты умеешь') !== -1) {
            say('Скажите: добавь, спиши, продай, верни, инвентаризация, удали, переименуй, перенеси в категорию, найди, история, архив, очисти архив, стоимость, PDF.');
            return;
        }

        const hasWord = function (list) {
            return list.some(function (w) { return tk.indexOf(w) !== -1; });
        };

        if (hasWord(['продай', 'продать', 'продал', 'продала', 'продажа', 'продажи', 'реализуй', 'реализовал', 'реализовала', 'реализация'])) {
            handleSale(tk);
            return;
        }

        if (hasWord(['верни', 'вернуть', 'возврат', 'возврати', 'возвращать'])) {
            handleReturn(tk);
            return;
        }

        if (hasWord(['инвентаризация', 'инвентаризацию', 'пересчитай', 'пересчитать', 'пересчет', 'остаток', 'остатки', 'сверка'])) {
            handleAdjust(tk);
            return;
        }

        if (hasWord(['спиши', 'спишите', 'спишем', 'спишу', 'списывай', 'списываю',
                     'списать', 'списал', 'списала', 'списание',
                     'спеши', 'спешить', 'спешил', 'спешила', 'спешим',
                     'расход', 'расхода', 'израсходовал', 'израсходовала',
                     'использовал', 'использовала', 'израсходовано'])) {
            handleOut(tk);
            return;
        }

        if (hasWord(['добавь', 'добавить', 'добавил', 'добавила', 'приход', 'прихода',
                     'прими', 'принял', 'приняла', 'купил', 'купила', 'закупи', 'закупил', 'закупила', 'закупка',
                     'оприходуй', 'внеси', 'внести', 'запиши', 'записать', 'записал',
                     'получил', 'получила', 'поступило'])) {
            handleIn(tk);
            return;
        }

        statusDiv.innerText = 'Не разобрал. Например: «Добавь 5 мешков гипса по 100».';
        speak('Повтори');
    }

    window.parseWarehouseVoice = parseWarehouseVoice;
})();
