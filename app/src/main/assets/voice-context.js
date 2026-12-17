/* ============================================================
   ALVENIMA ERP — voice-context.js
   Подпись контекста микрофона + дополнительные голосовые команды.
   Подключать после app.js и voice-warehouse.js.
   ============================================================ */
(function () {
    'use strict';

    /* ========================================================
       1. Подпись контекста внутри кнопки микрофона (как было)
       ======================================================== */
    const LABELS = {
        home: 'Главная',
        smeta: 'Смета',
        finance: 'Финансы',
        diary: 'Дневник',
        reminders: 'Напом.',
        warehouse: 'Склад',
        reports: 'Отчёты',
        settings: 'Настр.',
        'price-works': 'Справ. работ',
        'price-materials': 'Справ. мат.',
        operations: 'Операции',
        cash: 'Касса',
        catalog: 'Товары',
        receipts: 'Чеки',
        tabs: 'Столы',
        shifts: 'Смены'
    };

    function injectStyles() {
        if (document.getElementById('voice-context-style')) return;
        const style = document.createElement('style');
        style.id = 'voice-context-style';
        style.textContent = `
.big-mic-btn::after {
    content: attr(data-context);
    position: absolute;
    left: 50%;
    bottom: 12px;
    transform: translateX(-50%);
    max-width: 58px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 1px 4px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.45);
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: 0.2px;
    pointer-events: none;
}

.big-mic-btn.recording::after {
    background: #ffb3b3;
    color: #000;
}

.big-mic-btn:not([data-context])::after {
    content: '';
    display: none;
}
`;
        document.head.appendChild(style);
    }

    function update(viewId) {
        const mic = document.getElementById('floating-mic');
        if (!mic) return;

        let current = viewId;
        if (!current) {
            try {
                current = (typeof currentMicMode !== 'undefined' && currentMicMode)
                    ? currentMicMode
                    : (typeof currentView !== 'undefined' ? currentView : '');
            } catch (e) {
                current = '';
            }
        }

        if (!current || current === 'objects' || current === 'splash' || !LABELS[current]) {
            mic.removeAttribute('data-context');
            return;
        }

        mic.setAttribute('data-context', LABELS[current]);
    }

    injectStyles();

    const originalSwitch = window.switchView;
    if (typeof originalSwitch === 'function') {
        window.switchView = function (viewId) {
            originalSwitch.apply(this, arguments);
            update(viewId);
        };
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () { update(); }, 500);
    });

    /* ========================================================
       2. Дополнительные голосовые команды
       ======================================================== */
    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function say(text) {
        try { if (typeof window.speak === 'function') window.speak(text); } catch (e) {}
    }

    function confirmVoiceAction(question, speech, action) {
        window.__voiceAsk = {
            resolver: function (text) {
                const t = String(text || '').toLowerCase().replace(/[.!?]+$/, '').trim();
                if (/^(да|подтверждаю|верно|удали|удалить|давай)$/.test(t)) {
                    window.__voiceAsk = null;
                    try {
                        action();
                    } catch (e) {
                        setStatus('⚠️ ' + e.message);
                        say('Ошибка');
                    }
                    return true;
                }
                if (/^(нет|отмена|не надо|стоп|передумал)$/.test(t)) {
                    window.__voiceAsk = null;
                    setStatus('Отменено.');
                    say('Отменено');
                    return true;
                }
                setStatus(question + ' Да или Нет.');
                say('Да или нет');
                return false;
            }
        };
        setStatus(question + ' Да или Нет.');
        say(speech || 'Подтвердите');
    }

    function cleanText(text) {
        return String(text || '').toLowerCase().replace(/ё/g, 'е')
            .replace(/[^а-я0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    /* ---------- Объекты ---------- */
    function objNorm(s) {
        return String(s || '').toLowerCase().replace(/ё/g, 'е')
            .replace(/[^а-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function objMatches(query) {
        if (typeof objectsList === 'undefined' || !Array.isArray(objectsList)) return [];
        const q = objNorm(query);
        if (!q) return [];
        const exact = objectsList.filter(function (o) { return objNorm(o) === q; });
        if (exact.length) return exact;
        return objectsList.filter(function (o) {
            const n = objNorm(o);
            return n.indexOf(q) !== -1 || q.indexOf(n) !== -1;
        });
    }

    function openObjectByName(name) {
        if (typeof window.selectObject === 'function') window.selectObject(name);
        setStatus('Открыт объект: ' + name);
        say('Открываю объект ' + name);
    }

    function askObjectChoice(matches) {
        window.__voiceAsk = {
            resolver: function (answer) {
                const cleanAnswer = String(answer || '').replace(/^\s*объект\s+/i, '').trim();
                const found = objMatches(cleanAnswer).filter(function (o) {
                    return matches.indexOf(o) !== -1;
                });

                if (found.length === 1) {
                    window.__voiceAsk = null;
                    openObjectByName(found[0]);
                    return true;
                }
                if (found.length > 1) {
                    setStatus('Уточните: ' + found.join(' или ') + '?');
                    say('Уточните название');
                    return false;
                }

                setStatus('Не понял. Скажите название объекта.');
                say('Назовите объект');
                return false;
            }
        };
        setStatus('Какой объект: ' + matches.join(' или ') + '?');
        say('Какой объект?');
    }

    function handleObjects(text) {
        const clean = cleanText(text);

        if (/^(?:покажи|открой|список)\s+(?:все\s+)?объект(?:ы|ов)?$/.test(clean) || clean === 'объекты') {
            if (typeof window.switchView === 'function') window.switchView('objects');
            setStatus('Список объектов.');
            say('Объекты');
            return true;
        }

        if (/^(личный режим|личное|личный блок|для себя)$/.test(clean)) {
            if (typeof window.selectPersonalMode === 'function') window.selectPersonalMode();
            setStatus('Открыт личный блок.');
            say('Личный блок');
            return true;
        }

        const openMatch = String(text).match(/^\s*(?:открой|открыть|покажи|показать|переключись на|перейди на|зайди в)\s+объект\s+(.+)$/i);
        if (openMatch) {
            const query = openMatch[1].replace(/[.!?]+$/, '').trim();
            const found = objMatches(query);

            if (!found.length) {
                setStatus('Объект «' + query + '» не найден.');
                say('Объект не найден');
            } else if (found.length === 1) {
                openObjectByName(found[0]);
            } else {
                askObjectChoice(found);
            }
            return true;
        }

        const createMatch = String(text).match(/^\s*(?:создай|создать|добавь|добавить|новый|заведи)\s+объект\s+(.+)$/i);
        if (createMatch) {
            let name = createMatch[1].replace(/[.!?]+$/, '').trim();
            if (!name) {
                setStatus('Название объекта?');
                say('Название объекта?');
                return true;
            }
            name = name.charAt(0).toUpperCase() + name.slice(1);

            const exactExisting = (typeof objectsList !== 'undefined' && Array.isArray(objectsList))
                ? objectsList.find(function (o) { return objNorm(o) === objNorm(name); })
                : null;

            if (exactExisting) {
                setStatus('Объект «' + exactExisting + '» уже есть. Открываю.');
                say('Объект уже есть');
                openObjectByName(exactExisting);
                return true;
            }

            confirmVoiceAction('Создать объект «' + name + '»?', 'Создать объект?', function () {
                if (typeof objectsList !== 'undefined' && Array.isArray(objectsList)) {
                    objectsList.push(name);
                    localStorage.setItem('my_objects', JSON.stringify(objectsList));
                }
                if (typeof window.selectObject === 'function') window.selectObject(name);
                setStatus('✅ Объект создан: ' + name);
                say('Объект создан');
            });
            return true;
        }

        return false;
    }

    /* ---------- Удаление последнего напоминания ---------- */
    function handleReminderLast(text) {
        if (typeof currentMicMode === 'undefined' || currentMicMode !== 'reminders') return false;
        const clean = cleanText(text);
        if (!/^(удали|удалить)\s+последн/.test(clean)) return false;

        if (typeof remindersData === 'undefined' || !remindersData.length) {
            setStatus('Напоминаний нет.');
            say('Напоминаний нет');
            return true;
        }

        const last = remindersData.slice().sort(function (a, b) {
            return Number(b.id) - Number(a.id);
        })[0];

        confirmVoiceAction(
            'Удалить напоминание «' + (last.text || '') + '»?',
            'Удалить напоминание?',
            function () {
                remindersData = remindersData.filter(function (r) { return r.id !== last.id; });
                localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
                renderReminders();
                setStatus('🗑 Напоминание удалено.');
                say('Удалено');
            }
        );
        return true;
    }

    /* ---------- Удаление последней записи с подтверждением ---------- */
    function handleDeleteLast(text) {
        const clean = cleanText(text);
        if (!/^(удали|удалить)\s+последн/.test(clean)) return false;

        const mode = (typeof currentMicMode !== 'undefined') ? currentMicMode : '';

        if (mode === 'smeta') {
            if (typeof currentEstimate === 'undefined' || !currentEstimate.length) {
                setStatus('Смета пуста.');
                say('Смета пуста');
                return true;
            }
            const removed = currentEstimate[currentEstimate.length - 1];
            confirmVoiceAction(
                'Удалить последнюю работу «' + (removed.name || '') + '»?',
                'Удалить последнюю работу?',
                function () {
                    currentEstimate = currentEstimate.filter(function (i) { return i.id !== removed.id; });
                    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
                    updateStats();
                    renderEstimate();
                    setStatus('🗑 Удалено: ' + (removed.name || 'работа'));
                    say('Удалено');
                }
            );
            return true;
        }

        if (mode === 'finance') {
            let removed = null;
            if (typeof financeData !== 'undefined') {
                for (let i = financeData.length - 1; i >= 0; i--) {
                    const r = financeData[i];
                    if (r.voided) continue;
                    if (isWarehouseLinkedFinance(r)) continue;
                    removed = r;
                    break;
                }
            }
            if (!removed) {
                setStatus('Нет записей, которые можно удалить.');
                say('Нечего удалять');
                return true;
            }
            confirmVoiceAction(
                'Удалить «' + (removed.category || 'запись') + '» на ' +
                    Number(removed.amount || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() + '?',
                'Удалить последнюю запись?',
                function () {
                    financeData = financeData.filter(function (r) { return r.id !== removed.id; });
                    localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
                    renderFinance();
                    setStatus('🗑 Удалено: ' + (removed.category || 'запись'));
                    say('Удалено');
                }
            );
            return true;
        }

        if (mode === 'diary') {
            if (typeof diaryData === 'undefined' || !diaryData.length) {
                setStatus('Дневник пуст.');
                say('Дневник пуст');
                return true;
            }
            const removed = diaryData[diaryData.length - 1];
            const shortText = String(removed.text || '').slice(0, 50);
            confirmVoiceAction(
                'Удалить последнюю запись «' + shortText + '»?',
                'Удалить последнюю запись?',
                function () {
                    diaryData = diaryData.filter(function (i) { return i.id !== removed.id; });
                    localStorage.setItem(getStorageKey('diary'), JSON.stringify(diaryData));
                    renderDiary();
                    setStatus('🗑 Последняя запись удалена.');
                    say('Удалено');
                }
            );
            return true;
        }

        if (mode === 'warehouse') {
            if (typeof window.WhCore === 'undefined') return false;
            const ops = window.WhCore.getOps().filter(function (o) { return o.status !== 'voided'; });
            if (!ops.length) {
                setStatus('Операций на складе нет.');
                say('Нечего отменять');
                return true;
            }
            const lastOp = ops.reduce(function (a, b) {
                return String(a.ts) > String(b.ts) ? a : b;
            });
            confirmVoiceAction(
                'Отменить последнюю операцию по складу?',
                'Отменить последнюю операцию?',
                function () {
                    try {
                        window.WhCore.voidOp(lastOp.id);
                        renderWarehouse();
                        updateStats();
                        setStatus('↩ Последняя операция отменена.');
                        say('Отменено');
                    } catch (e) {
                        setStatus('⚠️ ' + e.message);
                        say('Нельзя отменить');
                    }
                }
            );
            return true;
        }

        return false;
    }

    /* ---------- Фильтры финансов ---------- */
    function handleFinanceFilters(lower) {
        if (typeof currentMicMode === 'undefined' || currentMicMode !== 'finance') return false;
        const s = String(lower || '').toLowerCase().replace(/ё/g, 'е');

        const wantsExpense = /(покажи|показать|фильтр|только)\s+(расход|расходы|траты)/.test(s) ||
            /^(расходы|траты)$/.test(s);
        const wantsIncome = /(покажи|показать|фильтр|только)\s+(доход|доходы|приход|приходы|поступления)/.test(s) ||
            /^(доходы|приходы|поступления)$/.test(s);
        const wantsAll = /(покажи|показать)\s+(все|всё|все записи)/.test(s);

        if (!wantsExpense && !wantsIncome && !wantsAll) return false;

        const mode = wantsExpense ? 'expense' : (wantsIncome ? 'income' : 'all');
        if (typeof window.setFinanceFilter === 'function') window.setFinanceFilter(mode);

        const label = mode === 'expense' ? 'Показаны расходы'
            : (mode === 'income' ? 'Показаны доходы' : 'Показаны все записи');
        setStatus(label);
        say(label);
        return true;
    }

    /* ---------- Обёртки диспетчера ---------- */
    const originalProcess = window.processVoiceCommand;
    if (typeof originalProcess === 'function') {
        window.processVoiceCommand = function (text) {
            try {
                if (!window.__voiceAsk && !(typeof awaitingConfirm !== 'undefined' && awaitingConfirm)) {
                    if (handleReminderLast(text)) return;
                    if (handleDeleteLast(text)) return;
                    if (handleObjects(text)) return;
                }
            } catch (e) {
                console.error('voice extras:', e);
            }
            return originalProcess.call(this, text);
        };
    }

    const originalFinance = window.handleFinanceVoiceCommands;
    if (typeof originalFinance === 'function') {
        window.handleFinanceVoiceCommands = function (lower) {
            try {
                if (!window.__voiceAsk && handleFinanceFilters(lower)) return true;
            } catch (e) {
                console.error('finance filters:', e);
            }
            return originalFinance.call(this, lower);
        };
    }

    /* ---------- Шпаргалка ---------- */
    try {
        if (typeof VOICE_HELP === 'object' && VOICE_HELP) {
            VOICE_HELP.common = [
                ['Открой склад', 'перейти на склад'],
                ['Открой смету', 'перейти в смету'],
                ['Открой финансы', 'перейти в финансы'],
                ['Назад', 'на главную'],
                ['Помощь', 'открыть эту шпаргалку']
            ];
            VOICE_HELP.warehouse = [
                ['Добавь 20 мешков цемента по 500', 'приход с ценой'],
                ['Спиши 2 кг гвоздей', 'расход'],
                ['Продай 5 шт. цемента по 700', 'продажа'],
                ['Верни 3 рулона плёнки', 'возврат'],
                ['Инвентаризация цемент 18', 'пересчёт остатка'],
                ['Удали цемент', 'в архив, спросит подтверждение'],
                ['Верни цемент из архива', 'восстановить материал'],
                ['Очисти архив', 'удалить архивные карточки, спросит'],
                ['Переименуй цемент в цемент м500', 'новое название'],
                ['Перенеси цемент в категорию Материалы', 'смена категории'],
                ['Найди цемент', 'поиск по складу'],
                ['История цемента', 'операции по материалу'],
                ['Отслеживай цемент', 'включить или выключить предупреждения'],
                ['Покажи заканчивающиеся', 'фильтр остатков'],
                ['Покажи архив', 'архивные материалы'],
                ['Стоимость склада', 'сумма остатков'],
                ['Отправь PDF склада', 'поделиться PDF'],
                ['Очисти объект', 'удалить склад и финансы объекта, спросит']
            ];
            VOICE_HELP.smeta = [
                ['Добавь работу Штукатурка стен 20 м² по 450', 'дальше спросит раздел'],
                ['Добавь работу Стяжка пола 30 м² по 380', 'без раздела — спросит'],
                ['Сколько в смете', 'итог и количество позиций'],
                ['Удали работу Штукатурка', 'удалить позицию, спросит'],
                ['Перенеси Штукатурка в Черновые', 'перенести работу в раздел'],
                ['Убери раздел Черновые', 'удалить раздел, спросит'],
                ['Переименуй раздел Черновые в Подготовку', 'переименовать раздел'],
                ['Очисти поля', 'очистить форму'],
                ['Сохрани PDF сметы', 'сохранить файл'],
                ['Отправь PDF сметы', 'поделиться файлом'],
                ['Удали смету', 'очистить всё, спросит']
            ];
            VOICE_HELP.finance = [
                ['Аванс Ивану 5000', 'записать аванс (только на экране финансов)'],
                ['Добавь расход 5000 на материалы', 'записать расход'],
                ['Добавь приход 10000 от заказчика', 'записать доход'],
                ['Покажи расходы', 'фильтр расходов'],
                ['Покажи доходы', 'фильтр доходов'],
                ['Сколько я потратил за сегодня', 'озвучит расход и приход за период'],
                ['Сколько я заработал за месяц', 'озвучит приход и расход за период'],
                ['Удали последнюю', 'удалить последнюю запись, спросит']
            ];
            VOICE_HELP.diary = [
                ['Запиши в дневник залили стяжку', 'добавить запись'],
                ['Покажи дневник', 'открыть записи'],
                ['Удали последнюю', 'удалить последнюю запись, спросит']
            ];
            VOICE_HELP.reminders = [
                ['Напомни завтра в 10 позвонить заказчику', 'создать напоминание'],
                ['Покажи напоминания', 'открыть список'],
                ['Удали последнее напоминание', 'удалить последнее добавленное, спросит']
            ];
            VOICE_HELP.reports = [
                ['Сними фото', 'открыть камеру'],
                ['Добавь из галереи', 'выбрать фото из памяти'],
                ['Покажи за сегодня', 'фильтр за сегодня'],
                ['Покажи последнее фото', 'открыть последний снимок'],
                ['Следующее / Предыдущее', 'листать фото в просмотре'],
                ['Сколько фото', 'количество фото'],
                ['Отправь новые фото', 'отправить появившиеся после прошлой отправки'],
                ['Отправь фотоотчёт', 'поделиться PDF, спросит'],
                ['Сохрани фотоотчёт', 'сохранить PDF']
            ];
            VOICE_HELP.settings = [
                ['Открой настройки', 'перейти в настройки'],
                ['Разблокируй карманный режим', 'выключить блокировку экрана'],
                ['Помощь', 'показать команды']
            ];
            VOICE_HELP.objects = [
                ['Создай объект Дача', 'новый объект, спросит подтверждение'],
                ['Открой объект Дача', 'переключить объект'],
                ['Покажи объекты', 'список объектов'],
                ['Личный режим', 'открыть личный блок']
            ];
            VOICE_HELP.home = [
                ['Открой склад', 'перейти на склад'],
                ['Открой смету', 'перейти в смету'],
                ['Открой финансы', 'перейти в финансы'],
                ['Открой дневник', 'перейти в дневник'],
                ['Открой фотоотчёт', 'перейти к фото']
            ];
        }
    } catch (e) {
        console.error('voice help:', e);
    }

    /* Убираем старые три строки из «Как пользоваться» и добавляем подсказку */
    const originalHelp = window.openVoiceHelp;
    if (typeof originalHelp === 'function') {
        window.openVoiceHelp = function () {
            originalHelp.apply(this, arguments);

            const list = document.getElementById('voice-help-list');
            if (!list) return;

            list.querySelectorAll('div').forEach(function (node) {
                const t = String(node.textContent || '').trim();
                if (t.indexOf('Скажи команду') === 0 ||
                    t.indexOf('Отвечай на вопросы') === 0 ||
                    t.indexOf('Если сказали «Данные вставлены»') === 0) {
                    const row = node.parentNode;
                    if (row && row.parentNode) row.parentNode.removeChild(row);
                }
            });

            if (!document.getElementById('voice-help-confirm-note')) {
                const note = document.createElement('div');
                note.id = 'voice-help-confirm-note';
                note.style.cssText = 'color:#8a8a8a;font-size:12px;margin:10px 0 4px;line-height:1.4;';
                note.textContent = 'Перед удалением приложение спросит «Да» или «Нет».';
                list.appendChild(note);
            }
        };
    }
})();

/* ============================================================
   Защита от общей очистки полей:
   «Очисти архив» и «Очисти объект» на складе должны попадать
   в складской обработчик, а не очищать форму.
   ============================================================ */
(function () {
    'use strict';

    const previousProcess = window.processVoiceCommand;
    if (typeof previousProcess !== 'function') return;

    window.processVoiceCommand = function (text) {
        try {
            const mode = (typeof currentMicMode !== 'undefined') ? currentMicMode : '';
            const clean = String(text || '').toLowerCase().replace(/ё/g, 'е')
                .replace(/[^а-я0-9]/g, ' ').replace(/\s+/g, ' ').trim();

            if (mode === 'warehouse' &&
                /(очисти|очистить|сбрось|сбросить)/.test(clean) &&
                /(архив|объект|склад)/.test(clean) &&
                typeof window.parseWarehouseVoice === 'function') {
                window.parseWarehouseVoice(clean);
                return;
            }
        } catch (e) {
            console.error('warehouse clear:', e);
        }

        return previousProcess.apply(this, arguments);
    };
})();

/* ============================================================
   Финансы: «покажи расходы и доходы» = все записи.
   После фильтра прокручиваем экран к списку, чтобы не оставалась
   видна только форма ввода.
   ============================================================ */
(function () {
    'use strict';

    function scrollToFinanceList() {
        setTimeout(function () {
            const list = document.getElementById('finance-list');
            if (!list) return;
            try {
                list.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } catch (e) {
                try { list.scrollIntoView(); } catch (e2) {}
            }
        }, 90);
    }

    try {
        if (typeof VOICE_HELP === 'object' && VOICE_HELP && Array.isArray(VOICE_HELP.finance)) {
            VOICE_HELP.finance.push(['Покажи расходы и доходы', 'показать все записи']);
        }
    } catch (e) {}

    const previousFinance = window.handleFinanceVoiceCommands;
    if (typeof previousFinance !== 'function') return;

    window.handleFinanceVoiceCommands = function (lower) {
        try {
            const s = String(lower || '').toLowerCase().replace(/ё/g, 'е');
            const mode = (typeof currentMicMode !== 'undefined') ? currentMicMode : '';

            if (mode === 'finance') {
                const both = /(расход|траты).*(доход|приход)|(доход|приход).*(расход|траты)/.test(s);

                if (both) {
                    if (typeof window.setFinanceFilter === 'function') window.setFinanceFilter('all');

                    const statusEl = document.getElementById('status');
                    if (statusEl) statusEl.innerText = 'Показаны все записи: расходы и доходы';
                    if (typeof window.speak === 'function') window.speak('Показаны все записи');

                    scrollToFinanceList();
                    return true;
                }

                const isFilter = /(покажи|показать|фильтр|только)\s+(расход|расходы|траты|доход|доходы|приход|приходы|поступления|все|всё)/.test(s);

                const result = previousFinance.apply(this, arguments);
                if (isFilter && result === true) scrollToFinanceList();
                return result;
            }
        } catch (e) {
            console.error('finance scroll:', e);
        }

        return previousFinance.apply(this, arguments);
    };
})();

/* ============================================================
   Справочник голосовых команд — отдельный экран с поиском.
   Открывается кнопкой «📖 Все команды» в шпаргалке.
   ============================================================ */
(function () {
    'use strict';

    const GUIDE = [
        {
            s: 'Общие команды', icon: '🧭',
            note: 'Работают с любого экрана, если не указано иное.',
            items: [
                { t: 'Открыть экран', p: '«Открой склад», «Открой смету», «Открой финансы», «Открой дневник», «Открой напоминания», «Открой фотоотчёт», «Открой настройки»', d: 'Переход на нужный экран.' },
                { t: 'На главную', p: '«Назад», «Главная», «Меню»', d: 'Возврат на главный экран. Это не предыдущий экран, а именно главная.' },
                { t: 'Помощь', p: '«Помощь», «Команды», «Шпаргалка»', d: 'Открывает окно подсказок.' },
                { t: 'Очистить поля', p: '«Очисти», «Очисти поля»', d: 'Очищает форму текущего экрана. На складе не путать с «Очисти объект».' },
                { t: 'Удалить всё на экране', p: '«Удали смету», «Удали финансы», «Удали дневник», «Удали напоминания», «Удали склад»', d: 'Полная очистка раздела. Спросит «Да или Нет».', f: '⚠️' },
                { t: 'Удалить последнюю', p: '«Удали последнюю»', d: 'Последняя работа, финансовая запись, запись дневника или последняя операция склада. Спросит подтверждение.', f: '⚠️' },
                { t: 'PDF', p: '«Сохрани PDF сметы», «Отправь PDF склада», «Сохрани фотоотчёт»', d: 'Смета, склад и фотоотчёт. В браузере «Отправить» недоступно — только сохранить файл.' }
            ]
        },
        {
            s: 'Объекты', icon: '🏠',
            note: 'Можно сказать с главного экрана.',
            items: [
                { t: 'Список объектов', p: '«Покажи объекты», «Список объектов»', d: 'Открывает список объектов.' },
                { t: 'Открыть объект', p: '«Открой объект Дача»', d: 'Переключает объект. Если похожих несколько — спросит, какой именно.', f: '💬' },
                { t: 'Создать объект', p: '«Создай объект Дача»', d: 'Сначала спросит «Создать объект „Дача“?». После «Да» создаст и откроет.', f: '⚠️' },
                { t: 'Личный блок', p: '«Личный режим», «Личное»', d: 'Открывает личный блок без объекта.' }
            ]
        },
        {
            s: 'Смета', icon: '📐',
            note: 'Только на экране сметы.',
            items: [
                { t: 'Добавить работу', p: '«Добавь работу Штукатурка стен 20 м² по 450»', d: 'Спросит раздел. Ответь: «Черновые». Если автосохранение выключено — скажи «Сохрани».', f: '💬' },
                { t: 'Сохранить работу', p: '«Сохрани», «Добавь в смету»', d: 'Сохраняет заполненную форму.' },
                { t: 'Изменить работу', p: '«Открой работу Штукатурка», «Измени работу Штукатурка»', d: 'Спросит: количество, цена или раздел.', f: '💬' },
                { t: 'Удалить работу', p: '«Удали работу Штукатурка»', d: 'Спросит подтверждение.', f: '⚠️' },
                { t: 'Итог сметы', p: '«Сколько в смете», «Итого»', d: 'Количество позиций и общая сумма.' },
                { t: 'Создать раздел', p: '«Создай раздел Черновые»', d: 'Добавляет новый раздел.' },
                { t: 'Переименовать раздел', p: '«Переименуй раздел Черновые в Подготовку»', d: 'Меняет название раздела и у всех его работ.' },
                { t: 'Удалить раздел', p: '«Убери раздел Черновые»', d: 'Спросит подтверждение. Работы перейдут в «Без раздела».', f: '⚠️' },
                { t: 'Показать раздел', p: '«Покажи раздел Черновые», «Покажи разделы»', d: 'Количество позиций и сумма по разделу.' },
                { t: 'Перенести работу', p: '«Перенеси Штукатурка в Черновые»', d: 'Меняет раздел у одной работы.' },
                { t: 'Перенести всё без раздела', p: '«Перенеси все без раздела в Черновые»', d: 'Массовый перенос работ без раздела.' },
                { t: 'Очистить поля', p: '«Очисти»', d: 'Очищает форму работы.' },
                { t: 'Удалить смету', p: '«Удали смету»', d: 'Удаляет все позиции и разделы. Спросит подтверждение.', f: '⚠️' }
            ]
        },
        {
            s: 'Финансы', icon: '💰',
            note: 'Только на экране финансов, кроме итогов за период.',
            items: [
                { t: 'Аванс', p: '«Аванс Ивану 5000»', d: 'Только на экране финансов. Создаст категорию и спросит подтверждение.', f: '⚠️' },
                { t: 'Расход', p: '«Расход 3000 бензин»', d: 'Если раздел не понятен — спросит «Работы или материалы?».', f: '💬' },
                { t: 'Приход', p: '«Приход 10000 оплата заказчика»', d: 'Если раздел не понятен — спросит «Работы или материалы?».', f: '💬' },
                { t: 'Комментарий', p: '«Комментарий закупка на объект»', d: 'Вставляет текст в поле комментария.' },
                { t: 'Фильтр расходов', p: '«Покажи расходы»', d: 'Показывает только расходы и прокручивает к списку.' },
                { t: 'Фильтр доходов', p: '«Покажи доходы»', d: 'Показывает только доходы и прокручивает к списку.' },
                { t: 'Все записи', p: '«Покажи все», «Покажи расходы и доходы»', d: 'Снимает фильтр: видны и приход, и расход.' },
                { t: 'Итоги за период', p: '«Сколько я потратил за сегодня», «Сколько я заработал за месяц»', d: 'Понимает сегодня, вчера, неделю, месяц, год. Показывает сумму и количество записей. Работает и не на экране финансов.' },
                { t: 'Удалить запись', p: '«Удали 3000 бензин», «Удали последнюю»', d: 'Спросит подтверждение. Запись, связанную со складом, удалить нельзя.', f: '⚠️' },
                { t: 'Очистить финансы', p: '«Удали финансы»', d: 'Удаляет все записи. Спросит подтверждение.', f: '⚠️' },
                { t: 'Новая категория', p: '«Создай категорию Бензин»', d: 'Добавляет категорию в работы или материалы.', f: '💬' },
                { t: 'Переименовать категорию', p: '«Переименуй категорию Бензин в Топливо»', d: 'Меняет название категории у записей.' },
                { t: 'Удалить категорию', p: '«Удали категорию Топливо»', d: 'Убирает категорию из списка.' },
                { t: 'Открыть категорию', p: '«Открой категорию Бензин»', d: 'Показывает записи выбранной категории.' },
                { t: 'Раздел', p: '«Раздел материалы», «Перенеси в работы»', d: 'Переключает «Работы / Материалы» в форме.' }
            ]
        },
        {
            s: 'Склад', icon: '📦',
            note: 'Только на экране склада.',
            items: [
                { t: 'Приход', p: '«Добавь 20 мешков цемента по 500»', d: 'Если материал новый — спросит категорию.', f: '💬' },
                { t: 'Списание', p: '«Спиши 2 кг гвоздей»', d: 'Уменьшает остаток. Если не хватает — скажет, сколько есть.' },
                { t: 'Продажа', p: '«Продай 5 шт. цемента по 700»', d: 'Списывает и создаёт продажу. Если цена не названа — спросит.', f: '💬' },
                { t: 'Возврат', p: '«Верни 3 рулона плёнки»', d: 'Возвращает материал на склад.' },
                { t: 'Инвентаризация', p: '«Инвентаризация цемент 18»', d: 'Ставит фактический остаток.' },
                { t: 'Удалить материал', p: '«Удали цемент»', d: 'Убирает в архив. Спросит «Да или Нет».', f: '⚠️' },
                { t: 'Вернуть из архива', p: '«Верни цемент из архива»', d: 'Возвращает материал из архива в список.' },
                { t: 'Переименовать', p: '«Переименуй цемент в цемент м500»', d: 'Меняет название материала.' },
                { t: 'Сменить категорию', p: '«Перенеси цемент в категорию Материалы»', d: 'Переносит материал в другую категорию.' },
                { t: 'Поиск', p: '«Найди цемент»', d: 'Ищет по названию.' },
                { t: 'История', p: '«История цемента»', d: 'Открывает операции по материалу.' },
                { t: 'Отслеживание', p: '«Отслеживай цемент»', d: 'Включает или выключает предупреждения об остатке.' },
                { t: 'Фильтры', p: '«Покажи все», «Покажи заканчивающиеся», «Покажи отсутствующие»', d: 'Переключает фильтр остатков.' },
                { t: 'Архив', p: '«Покажи архив»', d: 'Показывает архивные материалы.' },
                { t: 'Стоимость склада', p: '«Стоимость склада»', d: 'Сумма остатков по закупочным ценам.' },
                { t: 'PDF склада', p: '«Сохрани PDF склада», «Отправь PDF склада»', d: 'Сохраняет или отправляет PDF.' },
                { t: 'Очистить поля', p: '«Очисти», «Очисти поля»', d: 'Очищает форму материала.' },
                { t: 'Очистить архив', p: '«Очисти архив»', d: 'Удаляет все архивные карточки. Спросит подтверждение.', f: '⚠️' },
                { t: 'Очистить объект', p: '«Очисти объект», «Очисти склад»', d: 'Удаляет склад и связанные финансы объекта. Спросит подтверждение.', f: '⚠️' },
                { t: 'Категории', p: '«Создай категорию Электрика», «Удали категорию Электрика», «Покажи категории»', d: 'Управление категориями склада.' },
                { t: 'Отменить последнюю операцию', p: '«Удали последнюю»', d: 'Отменяет последнюю складскую операцию. Спросит подтверждение.', f: '⚠️' }
            ]
        },
        {
            s: 'Дневник', icon: '📔',
            note: 'Только на экране дневника.',
            items: [
                { t: 'Добавить запись', p: '«Запиши в дневник залили стяжку»', d: 'Добавляет текст. Если автосохранение выключено — скажи «Сохрани».' },
                { t: 'Знаки препинания', p: '«точка», «запятая», «новая строка»', d: 'Вставляет знаки прямо в текст записи.' },
                { t: 'Сохранить', p: '«Сохрани»', d: 'Сохраняет надиктованное в дневник.' },
                { t: 'Удалить последнюю', p: '«Удали последнюю»', d: 'Удаляет последнюю запись. Спросит подтверждение.', f: '⚠️' },
                { t: 'Очистить дневник', p: '«Удали дневник»', d: 'Удаляет все записи. Спросит подтверждение.', f: '⚠️' }
            ]
        },
        {
            s: 'Напоминания', icon: '⏰',
            note: 'Только на экране напоминаний.',
            items: [
                { t: 'Напомнить завтра', p: '«Напомни завтра в 10 позвонить заказчику»', d: 'Создаёт напоминание на завтра.' },
                { t: 'Через время', p: '«Через 5 минут проверить бетон»', d: 'Минуты или часы от текущего времени.' },
                { t: 'Точное время', p: '«В 15:30 позвонить»', d: 'Сегодня; если время прошло — завтра.' },
                { t: 'Послезавтра', p: '«Напомни послезавтра в 9 ...»', d: 'Плюс два дня.' },
                { t: 'Удалить последнее', p: '«Удали последнее напоминание»', d: 'Удаляет последнее добавленное. Спросит подтверждение.', f: '⚠️' },
                { t: 'Очистить все', p: '«Удали напоминания»', d: 'Удаляет весь список. Спросит подтверждение.', f: '⚠️' }
            ]
        },
        {
            s: 'Фотоотчёт', icon: '📸',
            note: 'Только на экране фотоотчёта.',
            items: [
                { t: 'Камера', p: '«Сними фото», «Сделай фото»', d: 'Открывает камеру.' },
                { t: 'Галерея', p: '«Добавь из галереи»', d: 'Открывает выбор фото из памяти.' },
                { t: 'Подпись', p: '«Подпись залили стяжку»', d: 'Вставляет подпись до сохранения фото.' },
                { t: 'Сохранить фото', p: '«Сохрани», «Готово»', d: 'Сохраняет фото из предпросмотра.' },
                { t: 'Отменить фото', p: '«Отмена»', d: 'Закрывает предпросмотр без сохранения.' },
                { t: 'Переснять', p: '«Пересними», «Другое фото»', d: 'Открывает камеру или галерею заново.' },
                { t: 'Фильтр периода', p: '«Сегодня», «Неделя», «Месяц», «Все фото»', d: 'Меняет период в списке фото.' },
                { t: 'Последнее фото', p: '«Покажи последнее фото», «Покажи фото»', d: 'Открывает просмотр последнего снимка.' },
                { t: 'Фото за период', p: '«Покажи фото за сегодня»', d: 'Открывает последнее фото за выбранный период.' },
                { t: 'Листать', p: '«Следующее», «Предыдущее», «Закрой»', d: 'Работает, когда фото уже открыто.' },
                { t: 'Сколько фото', p: '«Сколько фото»', d: 'Всего и за сегодня.' },
                { t: 'Отправить', p: '«Отправь фотоотчёт», «Отправь все фото», «Отправь фото за сегодня», «Отправь новые фото», «Отправь последнее фото»', d: 'Спросит подтверждение. Если фото не выбраны — откроет выбор.', f: '⚠️' },
                { t: 'Сохранить PDF', p: '«Сохрани фотоотчёт»', d: 'Сохраняет PDF по выбранным фото или по периоду.' }
            ]
        },
        {
            s: 'Настройки', icon: '⚙️',
            note: 'Только на экране настроек.',
            items: [
                { t: 'Открыть настройки', p: '«Открой настройки»', d: 'Переход в настройки.' },
                { t: 'Карманный режим', p: '«Разблокируй карманный режим», «Выключи карман»', d: 'Снимает блокировку экрана.' }
            ]
        },
        {
            s: 'Только вручную', icon: '🖐',
            note: 'Голосом не сделает — не трать время.',
            items: [
                { t: 'Объекты', d: 'Удалить объект и переименовать объект — только руками.' },
                { t: 'Настройки', d: 'Сохранить настройки, тумблеры, валюта, логотип, компоненты, бэкап — только руками.' },
                { t: 'Финансы', d: 'Редактировать существующую запись и переключать месяцы — только руками.' },
                { t: 'Фотоотчёт', d: 'Мультивыбор, удаление фото, очистка отчёта, правка подписи у сохранённого фото, скачивание — только руками.' },
                { t: 'PDF фотоотчёта', d: 'Произвольный выбор фото для PDF — только руками.' },
                { t: 'Склад', d: 'Тумблер «Учитывать закупки в финансах», конверсии единиц, сворачивание категорий, точная правка цены — только руками.' },
                { t: 'Смета', d: '«Взять пример», выбор из справочника, изменение названия работы — только руками.' },
                { t: 'Напоминания', d: 'Точная дата в календаре и удаление конкретного напоминания — только руками.' },
                { t: 'Дневник', d: 'Удаление конкретной записи из середины — только руками.' }
            ]
        }
    ];

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function injectGuideStyles() {
        if (document.getElementById('voice-guide-style')) return;
        const st = document.createElement('style');
        st.id = 'voice-guide-style';
        st.textContent = `
#voice-guide {
    position: fixed;
    inset: 0;
    z-index: 10060;
    background: #0b0b0b;
    color: #fff;
    display: none;
    flex-direction: column;
}
#voice-guide.open { display: flex; }

.vg-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid #222;
    flex-shrink: 0;
}
.vg-back {
    background: #222;
    border: 1px solid #444;
    color: #00c2ff;
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.vg-title {
    font-size: 17px;
    font-weight: 700;
    color: #fff;
}
.vg-search-wrap {
    padding: 12px 16px 8px;
    flex-shrink: 0;
}
#voice-guide-search {
    width: 100%;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid #333;
    background: #151515;
    color: #fff;
    font-size: 14px;
    box-sizing: border-box;
    outline: none;
}
#voice-guide-search:focus { border-color: #00c2ff; }
.vg-legend {
    padding: 0 16px 8px;
    color: #8a8a8a;
    font-size: 11px;
    line-height: 1.4;
    flex-shrink: 0;
}
.vg-count {
    padding: 0 16px 8px;
    color: #00c2ff;
    font-size: 12px;
    font-weight: 700;
    flex-shrink: 0;
}
.vg-content {
    flex: 1;
    overflow-y: auto;
    padding: 0 16px 40px;
}
.vg-section { margin-bottom: 18px; }
.vg-section-title {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #0b0b0b;
    color: #00c2ff;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.8px;
    padding: 10px 0 6px;
    display: flex;
    justify-content: space-between;
    gap: 10px;
}
.vg-section-note {
    color: #777;
    font-size: 11px;
    font-weight: 400;
    letter-spacing: 0;
    margin: -2px 0 8px;
}
.vg-item {
    background: #151515;
    border: 1px solid #262626;
    border-radius: 12px;
    padding: 10px 12px;
    margin-bottom: 8px;
}
.vg-item-title {
    color: #fff;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
}
.vg-flags {
    font-size: 12px;
    margin-left: 4px;
}
.vg-phrase {
    color: #7fd4ff;
    font-size: 13px;
    line-height: 1.4;
    margin-top: 4px;
}
.vg-desc {
    color: #8a8a8a;
    font-size: 12px;
    line-height: 1.4;
    margin-top: 3px;
}
.vg-empty {
    display: none;
    text-align: center;
    color: #777;
    padding: 30px 10px;
    font-size: 14px;
}
.vg-help-btn {
    width: 100%;
    padding: 12px;
    margin: 4px 0 12px;
    border-radius: 10px;
    border: 1px solid #00c2ff;
    background: #0d2a33;
    color: #00c2ff;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
`;
        document.head.appendChild(st);
    }

    function ensureGuide() {
        injectGuideStyles();
        if (document.getElementById('voice-guide')) return;

        const div = document.createElement('div');
        div.id = 'voice-guide';
        div.innerHTML =
            '<div class="vg-header">' +
                '<button type="button" class="vg-back" onclick="closeVoiceGuide()">← Назад</button>' +
                '<div class="vg-title">Справочник команд</div>' +
            '</div>' +
            '<div class="vg-search-wrap">' +
                '<input id="voice-guide-search" type="search" placeholder="Поиск: удалить, склад, фото..." oninput="filterVoiceGuide(this.value)">' +
            '</div>' +
            '<div class="vg-legend">📱 — только на этом экране · ⚠️ — спросит подтверждение · 💬 — задаст вопрос</div>' +
            '<div class="vg-count" id="voice-guide-count"></div>' +
            '<div class="vg-content" id="voice-guide-content"></div>';

        document.body.appendChild(div);
        renderGuide();
    }

    function renderGuide() {
        const box = document.getElementById('voice-guide-content');
        if (!box) return;

        let total = 0;
        let html = '';

        GUIDE.forEach(function (sec) {
            html += '<section class="vg-section">';
            html += '<div class="vg-section-title"><span>' + esc(sec.icon + ' ' + sec.s) + '</span><span>' + sec.items.length + '</span></div>';
            if (sec.note) html += '<div class="vg-section-note">' + esc(sec.note) + '</div>';

            sec.items.forEach(function (it) {
                total++;
                const search = [sec.s, it.t, it.p || '', it.d || ''].join(' ').toLowerCase();
                html += '<article class="vg-item" data-search="' + esc(search) + '">';
                html += '<div class="vg-item-title">' + esc(it.t);
                if (it.f) html += ' <span class="vg-flags">' + esc(it.f) + '</span>';
                html += '</div>';
                if (it.p) html += '<div class="vg-phrase">' + esc(it.p) + '</div>';
                if (it.d) html += '<div class="vg-desc">' + esc(it.d) + '</div>';
                html += '</article>';
            });

            html += '</section>';
        });

        html += '<div class="vg-empty" id="voice-guide-empty">Ничего не найдено</div>';
        box.innerHTML = html;

        const count = document.getElementById('voice-guide-count');
        if (count) count.textContent = 'Всего команд: ' + total;
    }

    function filterVoiceGuide(query) {
        const q = String(query || '').toLowerCase().trim();
        const items = document.querySelectorAll('#voice-guide-content .vg-item');
        let visible = 0;

        items.forEach(function (item) {
            const hay = item.getAttribute('data-search') || '';
            const show = !q || hay.indexOf(q) !== -1;
            item.style.display = show ? '' : 'none';
            if (show) visible++;
        });

        document.querySelectorAll('#voice-guide-content .vg-section').forEach(function (sec) {
            const hasVisible = Array.prototype.some.call(sec.querySelectorAll('.vg-item'), function (i) {
                return i.style.display !== 'none';
            });
            sec.style.display = hasVisible ? '' : 'none';
        });

        const empty = document.getElementById('voice-guide-empty');
        if (empty) empty.style.display = visible ? 'none' : 'block';

        const count = document.getElementById('voice-guide-count');
        if (count) count.textContent = q ? ('Найдено: ' + visible) : ('Всего команд: ' + document.querySelectorAll('#voice-guide-content .vg-item').length);
    }

    function openVoiceGuide() {
        ensureGuide();
        if (typeof window.closeVoiceHelp === 'function') window.closeVoiceHelp();

        const guide = document.getElementById('voice-guide');
        if (guide) guide.classList.add('open');

        const input = document.getElementById('voice-guide-search');
        if (input) {
            input.value = '';
            filterVoiceGuide('');
            setTimeout(function () {
                try { input.focus(); } catch (e) {}
            }, 60);
        }

        const content = document.getElementById('voice-guide-content');
        if (content) content.scrollTop = 0;
    }

    function closeVoiceGuide() {
        const guide = document.getElementById('voice-guide');
        if (guide) guide.classList.remove('open');
    }

    window.openVoiceGuide = openVoiceGuide;
    window.closeVoiceGuide = closeVoiceGuide;
    window.filterVoiceGuide = filterVoiceGuide;

    /* Кнопка в шпаргалке */
    const previousHelp = window.openVoiceHelp;
    if (typeof previousHelp === 'function') {
        window.openVoiceHelp = function () {
            previousHelp.apply(this, arguments);

            const list = document.getElementById('voice-help-list');
            if (!list) return;

            if (!document.getElementById('voice-guide-open-btn')) {
                const btn = document.createElement('button');
                btn.id = 'voice-guide-open-btn';
                btn.type = 'button';
                btn.className = 'vg-help-btn';
                btn.textContent = '📖 Все команды';
                btn.style.cssText = 'width:100%;padding:12px;margin:4px 0 12px;border-radius:10px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:14px;font-weight:700;cursor:pointer;text-align:center;';
                btn.onclick = function () { window.openVoiceGuide(); };
                list.insertBefore(btn, list.firstChild);
            }
        };
    }

    /* Кнопка «Назад» Android закрывает справочник, а не приложение */
    function installGuideBack() {
        const prev = window.handleAndroidBack;
        if (typeof prev !== 'function' || prev.__vgWrapped) return;

        const wrapped = function () {
            const guide = document.getElementById('voice-guide');
            if (guide && guide.classList.contains('open')) {
                closeVoiceGuide();
                return true;
            }
            return prev.apply(this, arguments);
        };
        wrapped.__vgWrapped = true;
        window.handleAndroidBack = wrapped;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(installGuideBack, 0);
    });
    window.addEventListener('load', function () {
        installGuideBack();
        setTimeout(installGuideBack, 300);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeVoiceGuide();
    });
})();

/* ============================================================
   Сканер штрихкодов на складе.
   Кнопка «📷 Сканировать» + привязка кода к материалу.
   ============================================================ */
(function () {
    'use strict';

    let scanBusy = false;
    let pendingBarcode = null;
    let pendingTimer = null;

    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function whKey() {
        try {
            if (typeof getStorageKey === 'function') return getStorageKey('warehouse');
        } catch (e) {}
        return 'warehouse';
    }

    function getWhItems() {
        try {
            const data = JSON.parse(localStorage.getItem(whKey())) || [];
            return Array.isArray(data) ? data : [];
        } catch (e) {
            return [];
        }
    }

    function saveWhItems(items) {
        localStorage.setItem(whKey(), JSON.stringify(items));
    }

    function findItemByBarcode(code) {
        const c = String(code || '').trim();
        if (!c) return null;
        return getWhItems().find(function (i) {
            const one = String(i.barcode || '').trim();
            const many = Array.isArray(i.barcodes) ? i.barcodes.map(function (x) { return String(x).trim(); }) : [];
            return one === c || many.indexOf(c) !== -1;
        }) || null;
    }

    function setItemBarcode(itemId, code) {
        const c = String(code || '').trim();
        if (!c) return false;

        const items = getWhItems();
        const item = items.find(function (i) { return String(i.id) === String(itemId); });
        if (!item) return false;

        const duplicate = items.some(function (i) {
            if (String(i.id) === String(itemId)) return false;
            return String(i.barcode || '').trim() === c ||
                (Array.isArray(i.barcodes) && i.barcodes.map(function (x) { return String(x).trim(); }).indexOf(c) !== -1);
        });
        if (duplicate) {
            setStatus('Этот штрихкод уже привязан к другому материалу');
            return false;
        }

        if (item.barcode && String(item.barcode).trim() !== c) {
            setStatus('У материала уже есть другой штрихкод');
            return false;
        }

        item.barcode = c;
        saveWhItems(items);

        if (typeof renderWarehouse === 'function') {
            try { renderWarehouse(); } catch (e) {}
        }
        return true;
    }

    function clearPending() {
        pendingBarcode = null;
        if (pendingTimer) {
            clearTimeout(pendingTimer);
            pendingTimer = null;
        }
        const banner = document.getElementById('wh-barcode-banner');
        if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    }

    function setPending(code) {
        clearPending();
        pendingBarcode = { code: String(code || '').trim(), ts: Date.now() };
        pendingTimer = setTimeout(clearPending, 10 * 60 * 1000);
    }

    function getPending() {
        if (!pendingBarcode) return null;
        if (Date.now() - pendingBarcode.ts > 10 * 60 * 1000) {
            clearPending();
            return null;
        }
        return pendingBarcode;
    }

    function resetScanBusy() {
        scanBusy = false;
        const btn = document.getElementById('wh-scan-btn');
        if (btn) {
            btn.disabled = false;
            btn.textContent = '📷 Сканировать';
        }
    }

    function startBarcodeScan() {
        if (scanBusy) return;

        if (!window.AndroidApp || typeof window.AndroidApp.scanBarcode !== 'function') {
            window.alvAlert('Сканер доступен только в приложении');
            return;
        }

        scanBusy = true;
        const btn = document.getElementById('wh-scan-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '📷 Открываю...';
        }

        try {
            window.AndroidApp.scanBarcode();
        } catch (e) {
            resetScanBusy();
            window.alvAlert('Не удалось открыть сканер: ' + e.message);
            return;
        }

        setTimeout(resetScanBusy, 20000);
    }

    function showChoice(item, code) {
        const old = document.getElementById('barcode-choice-overlay');
        if (old) old.remove();

        const qty = Number(item.qty) || 0;
        const unit = item.unit || '';

        const overlay = document.createElement('div');
        overlay.id = 'barcode-choice-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:10070;display:flex;align-items:center;justify-content:center;padding:16px;';

        overlay.innerHTML =
            '<div style="width:100%;max-width:420px;background:#151515;border:1px solid #333;border-radius:16px;padding:16px;box-sizing:border-box;">' +
                '<div style="color:#00c2ff;font-size:16px;font-weight:700;margin-bottom:6px;">Материал найден</div>' +
                '<div style="color:#fff;font-size:16px;font-weight:700;">' + esc(item.name || '') + '</div>' +
                '<div style="color:#8a8a8a;font-size:12px;margin-top:4px;">Сейчас: ' + qty + ' ' + esc(unit) + '</div>' +
                '<div style="color:#666;font-size:11px;margin-top:4px;word-break:break-all;">Код: ' + esc(code) + '</div>' +
                '<div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">' +
                    '<button id="bc-income" style="padding:13px;border:none;border-radius:10px;background:#0d2a33;border:1px solid #00c2ff;color:#00c2ff;font-size:14px;font-weight:700;cursor:pointer;">📥 Приход</button>' +
                    '<button id="bc-open" style="padding:13px;border:1px solid #444;border-radius:10px;background:#222;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">✏️ Открыть карточку</button>' +
                    '<button id="bc-cancel" style="padding:11px;border:1px solid #444;border-radius:10px;background:#1a1a1a;color:#aaa;font-size:13px;font-weight:700;cursor:pointer;">Отмена</button>' +
                '</div>' +
            '</div>';

        document.body.appendChild(overlay);

        const close = function () { overlay.remove(); };

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) close();
        });

        overlay.querySelector('#bc-income').addEventListener('click', function () {
            close();
            if (window.WhCore && typeof window.WhCore.openDialog === 'function') {
                window.WhCore.openDialog(item.id, 'in');
            } else if (typeof window.startEditWarehouse === 'function') {
                window.startEditWarehouse(item.id);
            }
        });

        overlay.querySelector('#bc-open').addEventListener('click', function () {
            close();
            if (typeof window.startEditWarehouse === 'function') {
                window.startEditWarehouse(item.id);
            }
        });

        overlay.querySelector('#bc-cancel').addEventListener('click', close);
    }

    function showPendingBanner(code) {
        const old = document.getElementById('wh-barcode-banner');
        if (old) old.remove();

        const card = document.getElementById('wh-form-card');
        if (!card || !card.parentNode) {
            setStatus('Новый штрихкод: заполните форму материала');
            return;
        }

        const banner = document.createElement('div');
        banner.id = 'wh-barcode-banner';
        banner.style.cssText = 'background:#0d2a33;border:1px solid #00c2ff;border-radius:12px;padding:10px 12px;margin-bottom:12px;color:#bfeaff;font-size:13px;line-height:1.4;';
        banner.innerHTML =
            'Новый штрихкод <b>' + esc(code) + '</b>. Заполните название, количество и цену — код привяжется после сохранения. ' +
            '<button id="wh-barcode-cancel" type="button" style="margin-left:6px;background:none;border:none;color:#ff6b6b;font-size:12px;font-weight:700;cursor:pointer;">Отмена</button>';

        card.parentNode.insertBefore(banner, card);

        const cancel = banner.querySelector('#wh-barcode-cancel');
        if (cancel) cancel.addEventListener('click', clearPending);

        try {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (e) {
            try { card.scrollIntoView(); } catch (e2) {}
        }

        setTimeout(function () {
            const name = document.getElementById('wh-name');
            if (name) {
                try { name.focus(); } catch (e) {}
            }
        }, 250);
    }

    function handleBarcode(code) {
        const c = String(code || '').trim();
        if (!c) {
            setStatus('Пустой штрихкод');
            return;
        }

        const item = findItemByBarcode(c);
        if (item) {
            if (item.archived) {
                setStatus('Материал «' + (item.name || '') + '» в архиве. Сначала верните его из архива.');
                return;
            }
            showChoice(item, c);
            return;
        }

        clearPending();

        if (typeof window.cancelEditWarehouse === 'function') {
            try { window.cancelEditWarehouse(); } catch (e) {}
        }

        setPending(c);
        showPendingBanner(c);
        setStatus('Новый штрихкод: заполните материал');
    }

    window.onBarcodeScanned = function (code) {
        resetScanBusy();
        handleBarcode(code);
    };

    window.onBarcodeScanCanceled = function () {
        resetScanBusy();
    };

    window.startBarcodeScan = startBarcodeScan;

    /* Привязка нового кода после сохранения материала */
    const originalAdd = window.addWarehouseManual;
    if (typeof originalAdd === 'function' && !originalAdd.__barcodeWrapped) {
        window.addWarehouseManual = function () {
            const pending = getPending();
            let name = '';
            let unit = '';

            let nameEl = null;
            if (pending) {
                nameEl = document.getElementById('wh-name');
                const unitEl = document.getElementById('wh-unit');
                name = nameEl ? String(nameEl.value || '').trim() : '';
                unit = unitEl ? String(unitEl.value || '').trim() : '';
            }

            const result = originalAdd.apply(this, arguments);
            const nameAfter = nameEl ? String(nameEl.value || '').trim() : '';

            if (pending) {
                const editing = (typeof editingWarehouseId !== 'undefined' && editingWarehouseId !== null);

                if (editing || !name || nameAfter) {
                    clearPending();
                    return result;
                }

                let item = null;
                try {
                    if (window.WhCore && typeof window.WhCore.findByName === 'function') {
                        item = window.WhCore.findByName(name, unit);
                    }
                } catch (e) {}

                if (!item) {
                    const items = getWhItems();
                    item = items.find(function (i) {
                        return !i.archived && String(i.name || '').trim().toLowerCase() === name.toLowerCase();
                    }) || null;
                }

                if (item) {
                    if (setItemBarcode(item.id, pending.code)) {
                        setStatus('🔗 Штрихкод привязан: ' + item.name);
                        clearPending();
                    } else {
                        clearPending();
                    }
                }
            }

            return result;
        };
        window.addWarehouseManual.__barcodeWrapped = true;
    }

    function ensureScanButton() {
        const view = document.getElementById('view-warehouse');
        if (!view) return;
        if (document.getElementById('wh-scan-btn')) return;

        let target = null;
        view.querySelectorAll('.divider').forEach(function (d) {
            if (String(d.textContent || '').indexOf('ДОБАВИТЬ МАТЕРИАЛ') !== -1) target = d;
        });

        const row = document.createElement('div');
        row.id = 'wh-scan-row';
        row.style.cssText = 'margin-bottom:10px;';

        const btn = document.createElement('button');
        btn.id = 'wh-scan-btn';
        btn.type = 'button';
        btn.textContent = '📷 Сканировать штрихкод';
        btn.style.cssText = 'width:100%;background:#0d2a33;border:1px solid #00c2ff;color:#00c2ff;border-radius:10px;padding:11px;font-size:14px;font-weight:700;cursor:pointer;';
        btn.addEventListener('click', startBarcodeScan);
        row.appendChild(btn);

        if (target && target.parentNode) {
            target.parentNode.insertBefore(row, target.nextSibling);
        } else {
            const card = document.getElementById('wh-form-card');
            if (card && card.parentNode) card.parentNode.insertBefore(row, card);
        }
    }

    const previousSwitch = window.switchView;
    if (typeof previousSwitch === 'function' && !previousSwitch.__barcodeWrapped) {
        window.switchView = function (viewId) {
            const result = previousSwitch.apply(this, arguments);
            if (viewId === 'warehouse') {
                setTimeout(ensureScanButton, 0);
            } else if (pendingBarcode) {
                clearPending();
            }
            return result;
        };
        window.switchView.__barcodeWrapped = true;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(ensureScanButton, 300);
    });
    window.addEventListener('load', function () {
        setTimeout(ensureScanButton, 0);
    });
    setTimeout(ensureScanButton, 0);

    /* Андроид-назад сначала закрывает окно выбора материала */
    const previousBack = window.handleAndroidBack;
    if (typeof previousBack === 'function' && !previousBack.__barcodeWrapped) {
        window.handleAndroidBack = function () {
            const choice = document.getElementById('barcode-choice-overlay');
            if (choice) {
                choice.remove();
                return true;
            }
            return previousBack.apply(this, arguments);
        };
        window.handleAndroidBack.__barcodeWrapped = true;
    }
})();

/* ============================================================
   Голосовые команды вокруг сканера штрихкодов:
   «Сканируй», «Приход», «Карточка», «Отмена».
   ============================================================ */
(function () {
    'use strict';

    function clean(text) {
        return String(text || '').toLowerCase().replace(/ё/g, 'е')
            .replace(/[^а-я0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function say(text) {
        try { if (typeof window.speak === 'function') window.speak(text); } catch (e) {}
    }

    function click(id) {
        const el = document.getElementById(id);
        if (el) {
            el.click();
            return true;
        }
        return false;
    }

    function handleBarcodeVoice(text) {
        const c = clean(text);

        const overlay = document.getElementById('barcode-choice-overlay');
        if (overlay) {
            if (/^(приход|прими|оприходуй|добавь приход)/.test(c)) {
                if (click('bc-income')) { setStatus('Приход'); say('Приход'); return true; }
            }
            if (/^(карточк|карточку|открой карточку|открыть карточку|редактир|измени)/.test(c)) {
                if (click('bc-open')) { setStatus('Открываю карточку'); say('Карточка'); return true; }
            }
            if (/^(отмен|закрой|нет|стоп)/.test(c)) {
                if (click('bc-cancel')) { setStatus('Отменено'); say('Отменено'); return true; }
            }

            setStatus('Скажите: Приход, Карточка или Отмена.');
            say('Приход, карточка или отмена');
            return true;
        }

        const banner = document.getElementById('wh-barcode-banner');
        if (banner && /^(отмен|закрой|нет|стоп)/.test(c)) {
            if (click('wh-barcode-cancel')) {
                setStatus('Привязка штрихкода отменена');
                say('Отменено');
                return true;
            }
        }

        const mode = (typeof currentMicMode !== 'undefined') ? currentMicMode : '';
        if (mode === 'warehouse' && /^(сканир|сканер|открой сканер|запусти сканер)/.test(c)) {
            if (typeof window.startBarcodeScan === 'function') {
                window.startBarcodeScan();
                setStatus('Открываю сканер...');
                say('Сканер');
            } else {
                setStatus('Сканер недоступен');
                say('Сканер недоступен');
            }
            return true;
        }

        return false;
    }

    const previousProcess = window.processVoiceCommand;
    if (typeof previousProcess === 'function' && !previousProcess.__barcodeVoiceWrapped) {
        window.processVoiceCommand = function (text) {
            try {
                if (handleBarcodeVoice(text)) return;
            } catch (e) {
                console.error('barcode voice:', e);
            }
            return previousProcess.apply(this, arguments);
        };
        window.processVoiceCommand.__barcodeVoiceWrapped = true;
    }
})();

/* ============================================================
   Справочник штрихкодов: список материалов, поиск,
   привязка, замена и удаление кода.
   ============================================================ */
(function () {
    'use strict';

    let catalogScanMode = null;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function say(text) {
        try { if (typeof window.speak === 'function') window.speak(text); } catch (e) {}
    }

    function whKey() {
        try {
            if (typeof getStorageKey === 'function') return getStorageKey('warehouse');
        } catch (e) {}
        return 'warehouse';
    }

    function readItems() {
        try {
            const data = JSON.parse(localStorage.getItem(whKey())) || [];
            return Array.isArray(data) ? data : [];
        } catch (e) {
            return [];
        }
    }

    function writeItems(items) {
        localStorage.setItem(whKey(), JSON.stringify(items));
    }

    function codeOf(item) {
        if (!item) return '';
        if (item.barcode) return String(item.barcode).trim();
        if (Array.isArray(item.barcodes) && item.barcodes.length) {
            return String(item.barcodes[0] || '').trim();
        }
        return '';
    }

    function findByCode(code) {
        const c = String(code || '').trim();
        if (!c) return null;
        return readItems().find(function (i) {
            if (String(i.barcode || '').trim() === c) return true;
            return Array.isArray(i.barcodes) && i.barcodes.map(function (x) {
                return String(x).trim();
            }).indexOf(c) !== -1;
        }) || null;
    }

    function injectStyles() {
        if (document.getElementById('barcode-catalog-style')) return;
        const st = document.createElement('style');
        st.id = 'barcode-catalog-style';
        st.textContent = `
#barcode-catalog {
    position: fixed;
    inset: 0;
    z-index: 10065;
    background: #0b0b0b;
    color: #fff;
    display: none;
    flex-direction: column;
}
#barcode-catalog.open { display: flex; }

.cat-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid #222;
    flex-shrink: 0;
}
.cat-back {
    background: #222;
    border: 1px solid #444;
    color: #00c2ff;
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.cat-title {
    font-size: 17px;
    font-weight: 700;
    color: #fff;
}
.cat-search-wrap {
    padding: 12px 16px 6px;
    flex-shrink: 0;
}
#barcode-catalog-search {
    width: 100%;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid #333;
    background: #151515;
    color: #fff;
    font-size: 14px;
    box-sizing: border-box;
    outline: none;
}
#barcode-catalog-search:focus { border-color: #00c2ff; }
.cat-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 16px 8px;
    flex-shrink: 0;
}
#barcode-catalog-scan {
    padding: 9px 12px;
    border-radius: 10px;
    border: 1px solid #00c2ff;
    background: #0d2a33;
    color: #00c2ff;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
}
#barcode-catalog-count {
    color: #8a8a8a;
    font-size: 12px;
    text-align: right;
}
.cat-list {
    flex: 1;
    overflow-y: auto;
    padding: 0 16px 40px;
}
.cat-row {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #151515;
    border: 1px solid #262626;
    border-radius: 12px;
    padding: 10px 12px;
    margin-bottom: 8px;
}
.cat-main {
    min-width: 0;
    flex: 1;
}
.cat-name {
    color: #fff;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
}
.cat-meta {
    color: #8a8a8a;
    font-size: 12px;
    margin-top: 2px;
}
.cat-code {
    color: #7fd4ff;
    font-size: 12px;
    margin-top: 3px;
    word-break: break-all;
}
.cat-code.empty { color: #777; }
.cat-actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
}
.cat-actions button {
    background: #222;
    border: 1px solid #444;
    color: #00c2ff;
    border-radius: 8px;
    padding: 7px 8px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
}
.cat-actions button.cat-del {
    color: #ff6b6b;
}
.cat-row.highlight {
    outline: 2px solid #00c2ff;
    outline-offset: 1px;
}
.cat-empty {
    color: #777;
    text-align: center;
    padding: 30px 10px;
    font-size: 13px;
    line-height: 1.5;
}
`;
        document.head.appendChild(st);
    }

    function ensureCatalog() {
        injectStyles();
        if (document.getElementById('barcode-catalog')) return;

        const div = document.createElement('div');
        div.id = 'barcode-catalog';
        div.innerHTML =
            '<div class="cat-header">' +
                '<button type="button" class="cat-back" onclick="closeBarcodeCatalog()">← Назад</button>' +
                '<div class="cat-title">Справочник штрихкодов</div>' +
            '</div>' +
            '<div class="cat-search-wrap">' +
                '<input id="barcode-catalog-search" type="search" placeholder="Поиск по названию или коду..." oninput="filterBarcodeCatalog(this.value)">' +
            '</div>' +
            '<div class="cat-toolbar">' +
                '<button id="barcode-catalog-scan" type="button">📷 Сканировать код</button>' +
                '<span id="barcode-catalog-count"></span>' +
            '</div>' +
            '<div id="barcode-catalog-list" class="cat-list"></div>';

        document.body.appendChild(div);

        const list = document.getElementById('barcode-catalog-list');
        if (list) {
            list.addEventListener('click', function (e) {
                const btn = e.target.closest('button[data-act]');
                if (!btn) return;
                const row = btn.closest('.cat-row');
                if (!row) return;
                const id = row.getAttribute('data-id');
                if (btn.getAttribute('data-act') === 'scan') {
                    startCatalogScan({ type: 'attach', itemId: id });
                } else if (btn.getAttribute('data-act') === 'delete') {
                    removeCode(id);
                }
            });
        }

        const scanBtn = document.getElementById('barcode-catalog-scan');
        if (scanBtn) {
            scanBtn.addEventListener('click', function () {
                startCatalogScan({ type: 'search' });
            });
        }
    }

    function renderCatalog() {
        const list = document.getElementById('barcode-catalog-list');
        if (!list) return;

        const items = readItems()
            .filter(function (i) { return !i.archived; })
            .sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ru'); });

        if (!items.length) {
            list.innerHTML = '<div class="cat-empty">На складе пока нет материалов.<br>Добавьте материал — и привяжите к нему штрихкод.</div>';
            const count = document.getElementById('barcode-catalog-count');
            if (count) count.textContent = 'Материалов: 0';
            return;
        }

        let withCode = 0;
        let html = '';

        items.forEach(function (item) {
            const c = codeOf(item);
            if (c) withCode++;

            const search = [
                item.name || '',
                c || 'без кода',
                item.unit || '',
                item.category || ''
            ].join(' ').toLowerCase();

            html += '<div class="cat-row" data-id="' + esc(item.id) + '" data-search="' + esc(search) + '">' +
                '<div class="cat-main">' +
                    '<div class="cat-name">' + esc(item.name || '') + '</div>' +
                    '<div class="cat-meta">' + esc(item.unit || '') + ' · остаток: ' + (Number(item.qty) || 0) + '</div>' +
                    '<div class="cat-code' + (c ? '' : ' empty') + '">' + (c ? esc(c) : 'Код не привязан') + '</div>' +
                '</div>' +
                '<div class="cat-actions">' +
                    '<button type="button" data-act="scan">' + (c ? '📷 Изменить' : '📷 Привязать') + '</button>' +
                    (c ? '<button type="button" class="cat-del" data-act="delete">✕</button>' : '') +
                '</div>' +
            '</div>';
        });

        list.innerHTML = html;

        const count = document.getElementById('barcode-catalog-count');
        if (count) count.textContent = 'Материалов: ' + items.length + ' · с кодом: ' + withCode;

        const input = document.getElementById('barcode-catalog-search');
        filterBarcodeCatalog(input ? input.value : '');
    }

    function filterBarcodeCatalog(query) {
        const q = String(query || '').toLowerCase().trim();
        const list = document.getElementById('barcode-catalog-list');
        if (!list) return;

        const rows = list.querySelectorAll('.cat-row');
        let visible = 0;

        rows.forEach(function (row) {
            const hay = row.getAttribute('data-search') || '';
            const show = !q || hay.indexOf(q) !== -1;
            row.style.display = show ? '' : 'none';
            if (show) visible++;
        });

        const count = document.getElementById('barcode-catalog-count');
        if (count) {
            if (q) {
                count.textContent = 'Найдено: ' + visible;
            } else {
                const total = rows.length;
                let withCode = 0;
                rows.forEach(function (row) {
                    const codeEl = row.querySelector('.cat-code');
                    if (codeEl && !codeEl.classList.contains('empty')) withCode++;
                });
                count.textContent = 'Материалов: ' + total + ' · с кодом: ' + withCode;
            }
        }
    }

    function openBarcodeCatalog() {
        ensureCatalog();
        renderCatalog();

        const catalog = document.getElementById('barcode-catalog');
        if (catalog) catalog.classList.add('open');

        const menu = document.getElementById('wh-menu');
        if (menu) menu.classList.add('hidden');

        const input = document.getElementById('barcode-catalog-search');
        if (input) {
            input.value = '';
            filterBarcodeCatalog('');
        }
    }

    function closeBarcodeCatalog() {
        catalogScanMode = null;
        const catalog = document.getElementById('barcode-catalog');
        if (catalog) catalog.classList.remove('open');
    }

    function startCatalogScan(mode) {
        if (!window.AndroidApp || typeof window.AndroidApp.scanBarcode !== 'function') {
            window.alvAlert('Сканер доступен только в приложении');
            return;
        }
        if (typeof window.startBarcodeScan !== 'function') {
            window.alvAlert('Сканер не подключён');
            return;
        }

        catalogScanMode = mode || { type: 'search' };
        window.startBarcodeScan();
    }

    async function attachCode(itemId, code) {
        const c = String(code || '').trim();
        if (!c) return;

        const items = readItems();
        const item = items.find(function (i) { return String(i.id) === String(itemId); });
        if (!item) {
            window.alvAlert('Материал не найден');
            return;
        }

        const duplicate = items.find(function (i) {
            if (String(i.id) === String(itemId)) return false;
            return codeOf(i) === c ||
                (Array.isArray(i.barcodes) && i.barcodes.map(function (x) { return String(x).trim(); }).indexOf(c) !== -1);
        });

        if (duplicate) {
            window.alvAlert('Этот код уже привязан к «' + (duplicate.name || 'другому материалу') + '»');
            return;
        }

        const old = codeOf(item);
        if (old && old !== c) {
            if (!(await window.alvConfirm('Заменить штрихкод «' + old + '» на «' + c + '»?', { title: 'Штрихкод', ok: 'Заменить' }))) return;
        }
        if (old === c) {
            setStatus('Этот код уже привязан к «' + (item.name || '') + '»');
            return;
        }

        item.barcode = c;
        writeItems(items);
        renderCatalog();
        if (typeof renderWarehouse === 'function') {
            try { renderWarehouse(); } catch (e) {}
        }
        setStatus('🔗 Код привязан: ' + (item.name || ''));
        say('Код привязан');
    }

    async function removeCode(itemId) {
        const items = readItems();
        const item = items.find(function (i) { return String(i.id) === String(itemId); });
        if (!item) return;

        if (!(await window.alvConfirm('Убрать штрихкод у «' + (item.name || '') + '»?', { title: 'Штрихкод', ok: 'Убрать' }))) return;

        delete item.barcode;
        delete item.barcodes;
        writeItems(items);
        renderCatalog();
        if (typeof renderWarehouse === 'function') {
            try { renderWarehouse(); } catch (e) {}
        }
        setStatus('Штрихкод убран');
        say('Убрано');
    }

    function highlightItem(itemId) {
        const list = document.getElementById('barcode-catalog-list');
        if (!list) return;

        const input = document.getElementById('barcode-catalog-search');
        if (input && input.value) {
            input.value = '';
            filterBarcodeCatalog('');
        }

        const row = list.querySelector('.cat-row[data-id="' + String(itemId).replace(/"/g, '\\"') + '"]');
        if (!row) return;

        row.classList.add('highlight');
        try { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        catch (e) { try { row.scrollIntoView(); } catch (e2) {} }

        setTimeout(function () { row.classList.remove('highlight'); }, 2500);
    }

    function handleCatalogScan(mode, code) {
        const c = String(code || '').trim();
        if (!c) return;

        if (mode && mode.type === 'attach') {
            attachCode(mode.itemId, c);
            return;
        }

        const item = findByCode(c);
        if (item) {
            if (item.archived) {
                window.alvAlert('Этот код привязан к материалу в архиве: «' + (item.name || '') + '»');
                return;
            }
            highlightItem(item.id);
            setStatus('Найден: ' + (item.name || ''));
            return;
        }

        closeBarcodeCatalog();
        if (typeof window.__barcodePrevScanned === 'function') {
            window.__barcodePrevScanned(c);
        } else {
            setStatus('Код не привязан. Отсканируйте его на складе, чтобы создать материал.');
        }
    }

    function ensureCatalogMenu() {
        const menu = document.getElementById('wh-menu');
        if (!menu || document.getElementById('wh-barcodes-menu-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'wh-barcodes-menu-btn';
        btn.type = 'button';
        btn.textContent = '🏷 Справочник штрихкодов';
        btn.style.cssText = 'display:block;width:100%;text-align:left;background:none;border:none;color:#00c2ff;padding:10px 12px;font-size:14px;cursor:pointer;';
        btn.addEventListener('click', function () {
            menu.classList.add('hidden');
            openBarcodeCatalog();
        });
        menu.insertBefore(btn, menu.firstChild);
    }

    function ensureCatalogShortcut() {
        const row = document.getElementById('wh-scan-row');
        if (!row || document.getElementById('wh-catalog-btn')) return;

        const scanBtn = document.getElementById('wh-scan-btn');
        row.style.display = 'flex';
        row.style.gap = '8px';
        if (scanBtn) {
            scanBtn.style.flex = '2';
            scanBtn.style.width = 'auto';
        }

        const btn = document.createElement('button');
        btn.id = 'wh-catalog-btn';
        btn.type = 'button';
        btn.textContent = '🏷 Коды';
        btn.style.cssText = 'flex:1;background:#151515;border:1px solid #444;color:#00c2ff;border-radius:10px;padding:11px;font-size:13px;font-weight:700;cursor:pointer;';
        btn.addEventListener('click', openBarcodeCatalog);
        row.appendChild(btn);
    }

    window.openBarcodeCatalog = openBarcodeCatalog;
    window.closeBarcodeCatalog = closeBarcodeCatalog;
    window.filterBarcodeCatalog = filterBarcodeCatalog;

    /* Перехват результата сканера для справочника */
    const previousScanned = window.onBarcodeScanned;
    window.__barcodePrevScanned = previousScanned;

    window.onBarcodeScanned = function (code) {
        if (catalogScanMode) {
            const mode = catalogScanMode;
            catalogScanMode = null;
            if (typeof window.onBarcodeScanCanceled === 'function') {
                window.onBarcodeScanCanceled();
            }
            handleCatalogScan(mode, code);
            return;
        }
        if (typeof previousScanned === 'function') previousScanned(code);
    };

    const previousCanceled = window.onBarcodeScanCanceled;
    window.onBarcodeScanCanceled = function () {
        catalogScanMode = null;
        if (typeof previousCanceled === 'function') previousCanceled();
    };

    /* Кнопки в меню и рядом со сканером */
    const previousSwitch = window.switchView;
    if (typeof previousSwitch === 'function' && !previousSwitch.__barcodeCatalogWrapped) {
        window.switchView = function (viewId) {
            const result = previousSwitch.apply(this, arguments);
            if (viewId === 'warehouse') {
                setTimeout(function () {
                    ensureCatalogMenu();
                    ensureCatalogShortcut();
                }, 0);
            } else {
                closeBarcodeCatalog();
            }
            return result;
        };
        window.switchView.__barcodeCatalogWrapped = true;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () {
            ensureCatalogMenu();
            ensureCatalogShortcut();
        }, 350);
    });
    window.addEventListener('load', function () {
        setTimeout(function () {
            ensureCatalogMenu();
            ensureCatalogShortcut();
        }, 0);
    });
    setTimeout(function () {
        ensureCatalogMenu();
        ensureCatalogShortcut();
    }, 0);

    /* Android «Назад» закрывает справочник */
    function installCatalogBack() {
        const prev = window.handleAndroidBack;
        if (typeof prev !== 'function' || prev.__barcodeCatalogBack) return;

        const wrapped = function () {
            const catalog = document.getElementById('barcode-catalog');
            if (catalog && catalog.classList.contains('open')) {
                closeBarcodeCatalog();
                return true;
            }
            return prev.apply(this, arguments);
        };
        wrapped.__barcodeCatalogBack = true;
        window.handleAndroidBack = wrapped;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(installCatalogBack, 0);
    });
    window.addEventListener('load', function () {
        installCatalogBack();
        setTimeout(installCatalogBack, 350);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeBarcodeCatalog();
    });
})();

/* ============================================================
   Облачная копия: настройка WebDAV, сохранение, версии, восстановление.
   ============================================================ */
(function () {
    'use strict';

    let cloudBusy = false;
    let autoTried = false;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function setStatus(text, isError) {
        const el = document.getElementById('cloud-status');
        if (!el) return;
        el.textContent = text || '';
        el.style.color = isError ? '#ff6b6b' : '#8a8a8a';
    }

    function injectStyles() {
        if (document.getElementById('cloud-backup-style')) return;
        const st = document.createElement('style');
        st.id = 'cloud-backup-style';
        st.textContent = `
#cloud-backup-screen {
    position: fixed;
    inset: 0;
    z-index: 10068;
    background: #0b0b0b;
    color: #fff;
    display: none;
    flex-direction: column;
}
#cloud-backup-screen.open { display: flex; }

.cloud-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid #222;
    flex-shrink: 0;
}
.cloud-back {
    background: #222;
    border: 1px solid #444;
    color: #00c2ff;
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.cloud-title {
    font-size: 17px;
    font-weight: 700;
    color: #fff;
}
.cloud-content {
    flex: 1;
    overflow-y: auto;
    padding: 14px 16px 40px;
}
.cloud-note {
    background: #0d1f26;
    border: 1px solid #1f4a57;
    border-radius: 12px;
    color: #9fd8e8;
    font-size: 12px;
    line-height: 1.5;
    padding: 10px 12px;
    margin-bottom: 12px;
}
.cloud-card {
    background: #151515;
    border: 1px solid #262626;
    border-radius: 14px;
    padding: 14px;
    margin-bottom: 12px;
}
.cloud-label {
    color: #8a8a8a;
    font-size: 12px;
    margin: 10px 0 4px;
}
.cloud-label:first-child { margin-top: 0; }
.cloud-input {
    width: 100%;
    padding: 11px 12px;
    border-radius: 10px;
    border: 1px solid #333;
    background: #0f0f0f;
    color: #fff;
    font-size: 14px;
    box-sizing: border-box;
    outline: none;
}
.cloud-input:focus { border-color: #00c2ff; }
.cloud-warning {
    color: #ffb3b3;
    font-size: 11px;
    line-height: 1.4;
    margin-top: 10px;
}
.cloud-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
}
.cloud-btn {
    flex: 1;
    min-width: 140px;
    padding: 11px 12px;
    border-radius: 10px;
    border: 1px solid #444;
    background: #222;
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
}
.cloud-btn.primary {
    background: #0d2a33;
    border-color: #00c2ff;
    color: #00c2ff;
}
.cloud-btn.danger {
    border-color: #ff5a5a;
    color: #ff6b6b;
    background: #2a1010;
}
.cloud-btn:disabled { opacity: 0.5; cursor: wait; }
.cloud-status {
    color: #8a8a8a;
    font-size: 12px;
    line-height: 1.4;
    margin-top: 10px;
    min-height: 16px;
}
.cloud-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: #fff;
    font-size: 14px;
    font-weight: 700;
}
.cloud-versions-title {
    color: #00c2ff;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.8px;
    margin: 18px 0 8px;
}
.cloud-versions {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
.cloud-version {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #151515;
    border: 1px solid #262626;
    border-radius: 12px;
    padding: 10px 12px;
}
.cloud-version-main {
    flex: 1;
    min-width: 0;
}
.cloud-version-date {
    color: #fff;
    font-size: 13px;
    font-weight: 700;
}
.cloud-version-size {
    color: #8a8a8a;
    font-size: 11px;
    margin-top: 2px;
}
.cloud-version button {
    background: #222;
    border: 1px solid #444;
    color: #00c2ff;
    border-radius: 8px;
    padding: 7px 8px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
}
.cloud-version button.cloud-del {
    color: #ff6b6b;
}
.cloud-empty {
    color: #777;
    text-align: center;
    padding: 20px 10px;
    font-size: 13px;
}
`;
        document.head.appendChild(st);
    }

    function setSetupCollapsed(collapsed, login) {
        const setup = document.getElementById('cloud-setup-card');
        const summary = document.getElementById('cloud-connected-summary');
        const label = document.getElementById('cloud-connected-login');
        const note = document.getElementById('cloud-setup-note');

        if (collapsed) {
            if (setup) setup.style.display = 'none';
            if (note) note.style.display = 'none';
            if (summary) summary.style.display = 'block';
            if (label) label.textContent = (login ? login + ' · ' : '') + 'пароль сохранён';
        } else {
            if (setup) setup.style.display = 'block';
            if (note) note.style.display = 'block';
            if (summary) summary.style.display = 'none';
        }
    }

    function addPasswordToggle(inputId) {
        const input = document.getElementById(inputId);
        if (!input || document.getElementById(inputId + '-toggle')) return;

        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;';

        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);
        input.style.paddingRight = '48px';

        const btn = document.createElement('button');
        btn.id = inputId + '-toggle';
        btn.type = 'button';
        btn.textContent = '👁';
        btn.setAttribute('aria-label', 'Показать пароль');
        btn.style.cssText = 'position:absolute;right:6px;top:50%;transform:translateY(-50%);width:36px;height:36px;background:none;border:none;color:#8a8a8a;font-size:17px;cursor:pointer;';

        btn.addEventListener('click', function () {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            btn.textContent = show ? '🙈' : '👁';
            btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
        });

        wrap.appendChild(btn);
    }

    function ensureScreen() {
        injectStyles();
        if (document.getElementById('cloud-backup-screen')) return;

        const div = document.createElement('div');
        div.id = 'cloud-backup-screen';
        div.innerHTML =
            '<div class="cloud-header">' +
                '<button type="button" class="cloud-back" onclick="closeCloudBackup()">← Назад</button>' +
                '<div class="cloud-title">Облачная копия</div>' +
                '<button id="cloud-help-btn" type="button" style="margin-left:auto;width:34px;height:34px;border-radius:50%;border:1px solid #2e2e35;background:#151515;color:#00c2ff;font-size:18px;font-weight:700;cursor:pointer;">?</button>' +
            '</div>' +
            '<div class="cloud-content">' +
                '<div class="cloud-note" id="cloud-setup-note">' +
                    '<b>Яндекс.Диск:</b> адрес <b>https://webdav.yandex.ru</b>. Логин — полная почта, например <b>name@yandex.ru</b>. Пароль — <b>пароль приложения</b>, не обычный пароль от почты.<br>' +
                    'Создать: Яндекс ID → Безопасность → Пароли приложений.' +
                '</div>' +

                '<div id="cloud-connected-summary" class="cloud-card" style="display:none;">' +
                    '<div class="cloud-row">' +
                        '<div style="min-width:0;">' +
                            '<div style="color:#fff;font-size:14px;font-weight:700;">Облако подключено</div>' +
                            '<div id="cloud-connected-login" style="color:#8a8a8a;font-size:12px;margin-top:2px;word-break:break-all;"></div>' +
                        '</div>' +
                        '<div style="display:flex;gap:6px;flex-shrink:0;">' +
                            '<button id="cloud-edit-setup" type="button" class="cloud-btn" style="flex:0 0 auto;min-width:auto;padding:8px 10px;">Изменить</button>' +
                            '<button id="cloud-logout" type="button" style="flex:0 0 auto;min-width:auto;padding:8px 10px;background:#2a1010;border:1px solid #ff5a5a;color:#ff6b6b;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;">Выйти</button>' +
                        '</div>' +
                    '</div>' +
                '</div>' +

                '<div class="cloud-card" id="cloud-setup-card">' +
                    '<div class="cloud-row" style="margin-bottom:6px;">' +
                        '<span style="color:#00c2ff;font-size:12px;font-weight:700;">НАСТРОЙКИ ОБЛАКА</span>' +
                        '<button id="cloud-hide-setup" type="button" style="background:none;border:none;color:#8a8a8a;font-size:12px;cursor:pointer;">Скрыть</button>' +
                    '</div>' +
                    '<div class="cloud-label" style="margin-top:0;">Быстрый выбор облака</div>' +
                    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">' +
                        '<button type="button" data-cloud-preset="yandex" style="padding:7px 10px;border-radius:8px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:12px;font-weight:700;cursor:pointer;">Яндекс.Диск</button>' +
                        '<button type="button" data-cloud-preset="mailru" style="padding:7px 10px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Облако Mail.ru</button>' +
                        '<button type="button" data-cloud-preset="custom" style="padding:7px 10px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">Свой сервер</button>' +
                    '</div>' +
                    '<div class="cloud-label">Адрес WebDAV</div>' +
                    '<input id="cloud-url" class="cloud-input" type="url" value="https://webdav.yandex.ru" autocomplete="off">' +
                    '<div class="cloud-label">Логин</div>' +
                    '<input id="cloud-login" class="cloud-input" type="text" autocomplete="username">' +
                    '<div class="cloud-label">Пароль приложения</div>' +
                    '<input id="cloud-app-password" class="cloud-input" type="password" autocomplete="new-password">' +
                    '<div class="cloud-label">Пароль шифрования</div>' +
                    '<input id="cloud-backup-password" class="cloud-input" type="password" autocomplete="new-password">' +
                    '<div class="cloud-label">Повторите пароль шифрования</div>' +
                    '<input id="cloud-backup-password2" class="cloud-input" type="password" autocomplete="new-password">' +
                    '<div class="cloud-warning">Пароль шифрования нельзя восстановить. Если забыть его, копии не расшифруются.</div>' +
                    '<div class="cloud-buttons">' +
                        '<button id="cloud-save" type="button" class="cloud-btn primary">Сохранить настройки</button>' +
                        '<button id="cloud-test" type="button" class="cloud-btn">Проверить подключение</button>' +
                    '</div>' +
                    '<div class="cloud-buttons">' +
                        '<button id="cloud-reset-setup" type="button" class="cloud-btn danger">Удалить настройки облака</button>' +
                    '</div>' +
                '</div>' +

                '<div class="cloud-card">' +
                    '<div class="cloud-row">' +
                        '<span>Копировать раз в день</span>' +
                        '<label class="switch"><input type="checkbox" id="cloud-auto"><span class="slider round"></span></label>' +
                    '</div>' +
                    '<div class="cloud-buttons">' +
                        '<button id="cloud-now" type="button" class="cloud-btn primary">Сохранить в облако</button>' +
                        '<button id="cloud-refresh" type="button" class="cloud-btn">Обновить список</button>' +
                    '</div>' +
                    '<div id="cloud-status" class="cloud-status"></div>' +
                '</div>' +

                '<div class="cloud-versions-title">ВЕРСИИ</div>' +
                '<div id="cloud-versions" class="cloud-versions"><div class="cloud-empty">Загрузка...</div></div>' +
            '</div>';

        document.body.appendChild(div);

        addPasswordToggle('cloud-app-password');
        addPasswordToggle('cloud-backup-password');
        addPasswordToggle('cloud-backup-password2');

        document.querySelectorAll('[data-cloud-preset]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (typeof window.applyCloudPreset === 'function') {
                    window.applyCloudPreset(btn.getAttribute('data-cloud-preset'));
                }
            });
        });

        const editSetup = document.getElementById('cloud-edit-setup');
        if (editSetup) editSetup.addEventListener('click', function () {
            setSetupCollapsed(false, '');
            const card = document.getElementById('cloud-setup-card');
            if (card) {
                try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                catch (e) {}
            }
        });

        const hideSetup = document.getElementById('cloud-hide-setup');
        if (hideSetup) hideSetup.addEventListener('click', function () {
            const login = document.getElementById('cloud-login');
            setSetupCollapsed(true, login ? login.value.trim() : '');
        });

        const logoutBtn = document.getElementById('cloud-logout');
        if (logoutBtn) logoutBtn.addEventListener('click', logoutCloud);

        const resetBtn = document.getElementById('cloud-reset-setup');
        if (resetBtn) resetBtn.addEventListener('click', logoutCloud);

        const helpBtn = document.getElementById('cloud-help-btn');
        if (helpBtn) helpBtn.addEventListener('click', function () {
            if (typeof window.openCloudHelp === 'function') window.openCloudHelp();
        });

        const saveBtn = document.getElementById('cloud-save');
        if (saveBtn) saveBtn.addEventListener('click', saveConfig);

        const testBtn = document.getElementById('cloud-test');
        if (testBtn) testBtn.addEventListener('click', testCloud);

        const nowBtn = document.getElementById('cloud-now');
        if (nowBtn) nowBtn.addEventListener('click', backupNow);

        const refreshBtn = document.getElementById('cloud-refresh');
        if (refreshBtn) refreshBtn.addEventListener('click', loadVersions);

        const auto = document.getElementById('cloud-auto');
        if (auto) {
            auto.addEventListener('change', function () {
                localStorage.setItem('cloud_auto_daily', auto.checked ? '1' : '0');
                if (auto.checked) setStatus('Ежедневная копия включена');
                else setStatus('Ежедневная копия выключена');
            });
        }

        const versions = document.getElementById('cloud-versions');
        if (versions) {
            versions.addEventListener('click', function (e) {
                const btn = e.target.closest('button[data-act]');
                if (!btn) return;
                const name = btn.getAttribute('data-name');
                if (!name) return;
                if (btn.getAttribute('data-act') === 'restore') restoreVersion(name);
                else if (btn.getAttribute('data-act') === 'delete') deleteVersion(name);
            });
        }
    }

    function openCloudBackup() {
        ensureScreen();

        const screen = document.getElementById('cloud-backup-screen');
        if (screen) screen.classList.add('open');

        const auto = document.getElementById('cloud-auto');
        if (auto) auto.checked = localStorage.getItem('cloud_auto_daily') !== '0';

        setStatus('Проверяю настройки...');
        if (window.AndroidApp && typeof window.AndroidApp.cloudGetStatus === 'function') {
            window.AndroidApp.cloudGetStatus();
        } else {
            setStatus('Облако доступно только в приложении', true);
        }
    }

    function closeCloudBackup() {
        const screen = document.getElementById('cloud-backup-screen');
        if (screen) screen.classList.remove('open');
    }

    function syncCloudButtonWidth() {
        const btn = document.getElementById('cloud-open-btn');
        if (!btn) return;

        let backupBtn = null;
        document.querySelectorAll('button').forEach(function (b) {
            if (String(b.textContent || '').indexOf('Создать бэкап') !== -1) backupBtn = b;
        });
        if (!backupBtn) return;

        const rect = backupBtn.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;

        btn.style.width = Math.round(rect.width) + 'px';
        btn.style.maxWidth = Math.round(rect.width) + 'px';
        btn.style.marginLeft = 'auto';
        btn.style.marginRight = 'auto';
        btn.style.display = 'block';
    }

    function ensureSettingsButton() {
        const view = document.getElementById('view-settings');
        if (!view) return;

        if (document.getElementById('cloud-open-btn')) {
            setTimeout(syncCloudButtonWidth, 50);
            return;
        }

        const buttons = document.querySelectorAll('button');
        let backupBtn = null;
        let saveBtn = null;

        buttons.forEach(function (b) {
            const text = String(b.textContent || '');
            if (text.indexOf('Создать бэкап') !== -1) backupBtn = b;
            if (text.indexOf('Сохранить настройки') !== -1) saveBtn = b;
        });

        const btn = document.createElement('button');
        btn.id = 'cloud-open-btn';
        btn.type = 'button';
        btn.className = 'btn-add';
        btn.textContent = '☁️ Облачная копия';
        btn.style.cssText = 'background:#0d2a33;border:1px solid #00c2ff;color:#00c2ff;box-shadow:none;';
        btn.addEventListener('click', openCloudBackup);

        if (backupBtn && backupBtn.parentNode) {
            backupBtn.parentNode.insertBefore(btn, backupBtn);
        } else if (saveBtn && saveBtn.parentNode) {
            saveBtn.parentNode.insertBefore(btn, saveBtn.nextSibling);
        } else {
            const container = view.querySelector('.container') || document.querySelector('.container');
            if (container) container.appendChild(btn);
            else view.appendChild(btn);
        }

        setTimeout(syncCloudButtonWidth, 50);
    }

    window.addEventListener('resize', function () { setTimeout(syncCloudButtonWidth, 100); });
    window.addEventListener('orientationchange', function () { setTimeout(syncCloudButtonWidth, 250); });

    window.openCloudBackup = openCloudBackup;
    window.closeCloudBackup = closeCloudBackup;

    // Служебные ключи лицензии не попадают в облачную копию
    // и не затираются при восстановлении.
    function isLicenseStorageKey(key) {
        if (typeof window.isAlvenimaLicenseKey === 'function') {
            return window.isAlvenimaLicenseKey(key);
        }
        return key === 'alvenima_license_v1' || key === 'alvenima_install_id';
    }

    function collectSnapshot(includeReportFiles) {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || k.indexOf('cloud_') === 0) continue;
            if (isLicenseStorageKey(k)) continue;
            data[k] = localStorage.getItem(k);
        }
        // Фотоотчёты лежат файлами: при облачной копии кладём их в снимок.
        if (includeReportFiles && typeof window.getReportImagesForBackup === 'function') {
            try {
                const files = window.getReportImagesForBackup();
                if (files && Object.keys(files).length) {
                    data.__report_files = JSON.stringify(files);
                }
            } catch (e) {}
        }
        return JSON.stringify({
            app: 'ALVENIMA',
            version: 1,
            createdAt: new Date().toISOString(),
            data: data
        });
    }

    function setBusy(value) {
        cloudBusy = !!value;
        ['cloud-save', 'cloud-test', 'cloud-now', 'cloud-refresh', 'cloud-logout', 'cloud-reset-setup'].forEach(function (id) {
            const b = document.getElementById(id);
            if (b) b.disabled = cloudBusy;
        });
    }

    function saveConfig() {
        if (cloudBusy) return;

        const url = document.getElementById('cloud-url');
        const login = document.getElementById('cloud-login');
        const appPassword = document.getElementById('cloud-app-password');
        const p1 = document.getElementById('cloud-backup-password');
        const p2 = document.getElementById('cloud-backup-password2');

        const u = url ? url.value.trim() : '';
        const l = login ? login.value.trim() : '';
        const a = appPassword ? appPassword.value.trim() : '';
        const b1 = p1 ? p1.value : '';
        const b2 = p2 ? p2.value : '';

        if (!u || !l || !a) {
            setStatus('Заполните адрес, логин и пароль приложения', true);
            return;
        }
        if (b1.length < 6) {
            setStatus('Пароль шифрования — минимум 6 символов', true);
            return;
        }
        if (b1 !== b2) {
            setStatus('Пароли шифрования не совпадают', true);
            return;
        }
        if (!window.AndroidApp || typeof window.AndroidApp.cloudSaveConfig !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }

        setBusy(true);
        setStatus('Сохраняю настройки...');
        window.AndroidApp.cloudSaveConfig(u, l, a, b1);
    }

    function testCloud() {
        if (cloudBusy) return;
        if (!window.AndroidApp || typeof window.AndroidApp.cloudTest !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }
        setBusy(true);
        setStatus('Проверяю подключение...');
        window.AndroidApp.cloudTest();
    }

    function backupNow() {
        if (cloudBusy) return;
        if (!window.AndroidApp || typeof window.AndroidApp.cloudBackup !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }

        let json = '';
        try {
            json = collectSnapshot(true);
        } catch (e) {
            setStatus('Не удалось собрать данные: ' + e.message, true);
            return;
        }

        setBusy(true);
        setStatus('Собираю и шифрую копию...');
        window.AndroidApp.cloudBackup(json, false);
    }

    function loadVersions() {
        if (!window.AndroidApp || typeof window.AndroidApp.cloudListVersions !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }
        setBusy(true);
        setStatus('Загружаю список версий...');
        window.AndroidApp.cloudListVersions();
    }

    function formatSize(bytes) {
        const n = Number(bytes) || 0;
        if (n < 1024) return n + ' Б';
        if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' КБ';
        return (n / (1024 * 1024)).toFixed(1) + ' МБ';
    }

    function renderVersions(list) {
        const box = document.getElementById('cloud-versions');
        if (!box) return;

        if (!list || !list.length) {
            box.innerHTML = '<div class="cloud-empty">Версий пока нет. Нажмите «Сохранить в облако».</div>';
            return;
        }

        let html = '';
        list.forEach(function (v) {
            const name = String(v.name || '');
            html += '<div class="cloud-version">' +
                '<div class="cloud-version-main">' +
                    '<div class="cloud-version-date">' + esc(v.date || name) + '</div>' +
                    '<div class="cloud-version-size">' + formatSize(v.size) + '</div>' +
                '</div>' +
                '<button type="button" data-act="restore" data-name="' + esc(name) + '">Восстановить</button>' +
                '<button type="button" class="cloud-del" data-act="delete" data-name="' + esc(name) + '">✕</button>' +
            '</div>';
        });
        box.innerHTML = html;
    }

    async function restoreVersion(name) {
        if (cloudBusy) return;
        if (!name) return;
        if (!(await window.alvConfirm('Восстановить копию от ' + name + '?\nТекущие данные будут заменены.', { title: 'Восстановление', ok: 'Восстановить' }))) return;

        if (!window.AndroidApp || typeof window.AndroidApp.cloudRestore !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }

        setBusy(true);
        setStatus('Скачиваю и расшифровываю копию...');
        window.AndroidApp.cloudRestore(name);
    }

    async function applyRestore(dataString) {
        let payload;
        try {
            payload = JSON.parse(dataString || '{}');
        } catch (e) {
            setStatus('Копия повреждена: не удалось разобрать JSON', true);
            return;
        }

        const data = (payload && payload.data && typeof payload.data === 'object')
            ? payload.data
            : payload;

        if (!data || typeof data !== 'object') {
            setStatus('В копии нет данных', true);
            return;
        }

        // Фото из копии: сохраняем файлами и не пишем в localStorage.
        let reportFiles = null;
        if (data.__report_files) {
            try {
                const parsed = JSON.parse(data.__report_files);
                if (parsed && typeof parsed === 'object') reportFiles = parsed;
            } catch (e) {}
            delete data.__report_files;
        }

        if (!(await window.alvConfirm('Все текущие данные приложения будут заменены данными из копии. Продолжить?', { title: 'Восстановление', ok: 'Продолжить' }))) {
            setBusy(false);
            setStatus('Восстановление отменено');
            return;
        }

        try {
            localStorage.setItem('cloud_restore_backup_' + Date.now(), collectSnapshot());
        } catch (e) {}

        const remove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf('cloud_') !== 0 && !isLicenseStorageKey(k)) remove.push(k);
        }
        try {
            remove.forEach(function (k) { localStorage.removeItem(k); });

            Object.keys(data).forEach(function (k) {
                if (k.indexOf('cloud_') === 0) return;
                if (isLicenseStorageKey(k)) return;
                const v = data[k];
                if (v !== undefined && v !== null) localStorage.setItem(k, String(v));
            });

            if (reportFiles && window.AndroidApp && typeof window.AndroidApp.saveReportImage === 'function') {
                Object.keys(reportFiles).forEach(function (name) {
                    try {
                        window.AndroidApp.saveReportImage(String(reportFiles[name] || ''), String(name || ''));
                    } catch (e) {}
                });
            }
        } catch (e) {
            setStatus('Не удалось записать восстановленные данные: ' + e.message, true);
            setBusy(false);
            return;
        }

        setStatus('Восстановлено. Перезагружаю приложение...');
        setTimeout(function () { location.reload(); }, 700);
    }

    // Восстановление из локального файла (кнопка «Восстановить из файла»).
    window.restoreFromBackupText = function (text) {
        return applyRestore(text);
    };

    async function logoutCloud() {
        if (cloudBusy) return;
        if (!(await window.alvConfirm('Удалить настройки облака на этом телефоне?\nКопии в облаке останутся.', { title: 'Облако', ok: 'Удалить' }))) return;

        if (!window.AndroidApp || typeof window.AndroidApp.cloudClearConfig !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }

        setBusy(true);
        setStatus('Удаляю настройки облака...');
        window.AndroidApp.cloudClearConfig();
    }

    async function deleteVersion(name) {
        if (cloudBusy) return;
        if (!name) return;
        if (!(await window.alvConfirm('Удалить копию от ' + name + '?', { title: 'Облако', ok: 'Удалить' }))) return;

        if (!window.AndroidApp || typeof window.AndroidApp.cloudDeleteVersion !== 'function') {
            setStatus('Облако доступно только в приложении', true);
            return;
        }

        setBusy(true);
        setStatus('Удаляю версию...');
        window.AndroidApp.cloudDeleteVersion(name);
    }

    function showCloudModal(title, html, buttons) {
        const old = document.getElementById('cloud-result-modal');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'cloud-result-modal';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:10075;display:flex;align-items:center;justify-content:center;padding:16px;';

        const card = document.createElement('div');
        card.style.cssText = 'width:100%;max-width:440px;max-height:88vh;overflow-y:auto;background:#151515;border:1px solid #333;border-radius:16px;padding:16px;box-sizing:border-box;';

        let body = '<div style="color:#fff;font-size:18px;font-weight:700;margin-bottom:8px;">' + esc(title) + '</div>';
        body += '<div style="color:#c8c8c8;font-size:13px;line-height:1.5;">' + html + '</div>';
        body += '<div id="cloud-modal-buttons" style="display:flex;flex-direction:column;gap:8px;margin-top:14px;"></div>';

        card.innerHTML = body;
        overlay.appendChild(card);
        document.body.appendChild(overlay);

        const box = card.querySelector('#cloud-modal-buttons');
        (buttons || []).forEach(function (b) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = b.label || 'OK';
            btn.style.cssText = 'width:100%;padding:12px;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer;' +
                (b.primary
                    ? 'background:#0d2a33;border:1px solid #00c2ff;color:#00c2ff;'
                    : 'background:#222;border:1px solid #444;color:#aaa;');
            btn.addEventListener('click', function () {
                if (typeof b.action === 'function') {
                    try { b.action(); } catch (e) {}
                }
                if (b.close !== false) overlay.remove();
            });
            box.appendChild(btn);
        });
    }

    function cloudErrorInfo(message) {
        const m = String(message || '');
        const low = m.toLowerCase();

        if (/логин|парол|401|403/.test(low)) {
            return {
                title: 'Не подошёл логин или пароль',
                html: '<p>Яндекс не принял данные. Проверьте по порядку:</p>' +
                    '<ol style="padding-left:18px;margin:8px 0;">' +
                    '<li>Пароль создан именно для <b>«Файлы WebDAV»</b>, а не для почты.</li>' +
                    '<li>Логин — полная почта, как в Яндекс ID. Попробуйте и вариант без домена.</li>' +
                    '<li>В пароле нет пробелов. Нажмите 👁 и посмотрите.</li>' +
                    '<li>Для WebDAV нужен тариф <b>Яндекс 360</b>.</li>' +
                    '<li>Новый пароль иногда начинает работать через 2–3 часа.</li>' +
                    '</ol>' +
                    '<p>Если Windows подключается с этим паролем, а приложение нет — напишите разработчику.</p>'
            };
        }

        if (/интернет|unknownhost|связи|timeout|timed out/.test(low)) {
            return {
                title: 'Нет связи с облаком',
                html: '<p>Проверьте интернет и адрес:</p>' +
                    '<p><b>https://webdav.yandex.ru</b></p>' +
                    '<p>Попробуйте выключить и включить Wi-Fi или мобильный интернет.</p>'
            };
        }

        if (/404|адрес|папк/.test(low)) {
            return {
                title: 'Облако не нашло папку',
                html: '<p>Проверьте адрес:</p>' +
                    '<p><b>https://webdav.yandex.ru</b></p>' +
                    '<p>Без лишних путей и пробелов. Для Mail.ru или Nextcloud адрес будет другой.</p>'
            };
        }

        if (/409|создать папку/.test(low)) {
            return {
                title: 'Не удалось создать папку',
                html: '<p>Облако не разрешило создать папку ALVENIMA.</p>' +
                    '<p>Проверьте, что у аккаунта есть доступ к WebDAV и достаточно места.</p>'
            };
        }

        return {
            title: 'Не получилось подключиться',
            html: '<p>' + esc(m || 'Неизвестная ошибка') + '</p>' +
                '<p>Проверьте адрес, логин и пароль приложения. Если не поможет — напишите разработчику.</p>'
        };
    }

    function maybeAutoBackup(status) {
        if (autoTried) return;
        if (localStorage.getItem('cloud_auto_daily') === '0') return;
        if (!status || !status.configured) return;
        if (!window.AndroidApp || typeof window.AndroidApp.cloudBackup !== 'function') return;

        const last = Math.max(
            Number(localStorage.getItem('cloud_last_backup') || 0),
            Number(status.lastBackup || 0)
        );
        const today = new Date().toDateString();
        if (last && new Date(last).toDateString() === today) return;

        autoTried = true;
        try {
            const json = collectSnapshot(true);
            cloudBusy = true;
            window.AndroidApp.cloudBackup(json, true);
        } catch (e) {}
    }

    window.onCloudConfigResult = function (ok, message, data) {
        setBusy(false);

        if (!ok) {
            setSetupCollapsed(false, '');
            setStatus(message || 'Не удалось сохранить настройки', true);
            showCloudModal('Настройки не сохранены',
                '<p>' + esc(message || 'Проверьте заполнение полей.') + '</p>' +
                '<p>Поля не очищены — можно исправить и попробовать снова.</p>',
                [{ label: 'Понятно' }]);
            return;
        }

        setStatus('Настройки сохранены. Проверяю подключение...');

        if (window.AndroidApp && typeof window.AndroidApp.cloudTest === 'function') {
            setBusy(true);
            window.AndroidApp.cloudTest();
        } else {
            showCloudModal('Настройки сохранены',
                '<p>Теперь можно сделать первую копию.</p>',
                [{ label: 'Хорошо' }]);
        }
    };

    window.onCloudTestResult = function (ok, message, data) {
        setBusy(false);

        if (ok) {
            const app = document.getElementById('cloud-app-password');
            const p1 = document.getElementById('cloud-backup-password');
            const p2 = document.getElementById('cloud-backup-password2');
            const loginEl = document.getElementById('cloud-login');
            const loginValue = loginEl ? loginEl.value.trim() : '';
            if (app) app.value = '';
            if (p1) p1.value = '';
            if (p2) p2.value = '';

            setSetupCollapsed(true, loginValue);
            setStatus('Подключение работает. Настройки сохранены.');
            loadVersions();

            showCloudModal('Подключение работает',
                '<p>Настройки сохранены, облако доступно.</p>' +
                '<p>Сделаем первую копию?</p>',
                [
                    { label: 'Сохранить в облако', primary: true, action: function () { backupNow(); } },
                    { label: 'Позже' }
                ]);
            return;
        }

        setSetupCollapsed(false, '');
        const info = cloudErrorInfo(message || '');
        setStatus(info.title, true);
        showCloudModal(info.title, info.html, [
            { label: 'Повторить проверку', primary: true, action: function () { testCloud(); } },
            { label: 'Закрыть' }
        ]);
    };

    window.onCloudBackupResult = function (ok, message, data) {
        setBusy(false);
        const screen = document.getElementById('cloud-backup-screen');
        const visible = screen && screen.classList.contains('open');

        if (!ok) {
            setStatus(message || 'Копия не создана', true);
            if (visible) {
                showCloudModal('Копия не создана',
                    '<p>' + esc(message || 'Проверьте подключение и попробуйте снова.') + '</p>',
                    [
                        { label: 'Повторить', primary: true, action: function () { backupNow(); } },
                        { label: 'Закрыть' }
                    ]);
            }
            return;
        }

        localStorage.setItem('cloud_last_backup', String(Date.now()));
        const loginEl = document.getElementById('cloud-login');
        setSetupCollapsed(true, loginEl ? loginEl.value.trim() : '');
        setStatus('Копия создана' + (data ? ': ' + data : ''));
        loadVersions();

        if (visible) {
            showCloudModal('Копия создана',
                '<p>Файл <b>' + esc(data || '') + '</b> сохранён в облаке.</p>' +
                '<p>Теперь данные можно восстановить на новом телефоне.</p>',
                [{ label: 'Готово' }]);
        }
    };

    window.onCloudVersionsResult = function (ok, message, data) {
        setBusy(false);
        if (!ok) {
            setStatus(message || 'Не удалось получить версии', true);
            return;
        }

        let list = [];
        try { list = JSON.parse(data || '[]'); } catch (e) { list = []; }
        renderVersions(list);
        setStatus('Версий: ' + list.length);
    };

    window.onCloudRestoreResult = function (ok, message, data) {
        setBusy(false);
        if (!ok) {
            setStatus(message || 'Не удалось восстановить копию', true);
            return;
        }
        applyRestore(data);
    };

    window.onCloudDeleteResult = function (ok, message, data) {
        setBusy(false);
        setStatus(message || (ok ? 'Версия удалена' : 'Ошибка удаления'), !ok);
        if (ok) loadVersions();
    };

    function maybeShowCloudSetupTip() {
        if (localStorage.getItem('cloud_setup_tip_v1') === '1') return;

        const cloud = document.getElementById('cloud-backup-screen');
        if (cloud && cloud.classList.contains('open')) return;

        if (document.getElementById('model-prompt') ||
            document.getElementById('download-stage') ||
            document.getElementById('cloud-result-modal') ||
            document.getElementById('feature-tip-overlay')) {
            setTimeout(maybeShowCloudSetupTip, 5000);
            return;
        }

        localStorage.setItem('cloud_setup_tip_v1', '1');

        showCloudModal('Облачная копия не настроена',
            '<p>Сейчас все данные хранятся только в памяти телефона.</p>' +
            '<p>Настройте копию в облако, чтобы не потерять сметы, склад и фото при потере телефона.</p>',
            [
                {
                    label: 'Настроить',
                    primary: true,
                    action: function () {
                        if (typeof window.switchView === 'function') window.switchView('settings');
                        setTimeout(function () {
                            if (typeof window.openCloudBackup === 'function') window.openCloudBackup();
                        }, 350);
                    }
                },
                { label: 'Позже' }
            ]);
    }

    window.onCloudStatusResult = function (ok, message, data) {
        setBusy(false);

        if (!ok) {
            setStatus(message || 'Ошибка настроек', true);
            return;
        }

        let status = {};
        try { status = JSON.parse(data || '{}'); } catch (e) { status = {}; }

        const url = document.getElementById('cloud-url');
        const login = document.getElementById('cloud-login');
        if (url && status.url) url.value = status.url;
        if (login && status.login) login.value = status.login;

        const auto = document.getElementById('cloud-auto');
        if (auto) auto.checked = localStorage.getItem('cloud_auto_daily') !== '0';

        if (status.configured) {
            setSetupCollapsed(true, status.login || '');
            setStatus('Настройки сохранены. Можно делать копию.');
            loadVersions();
        } else {
            setSetupCollapsed(false, '');
            setStatus('Заполните адрес, логин, пароль приложения и пароль шифрования.');
            setTimeout(maybeShowCloudSetupTip, 4500);
        }

        maybeAutoBackup(status);
    };

    window.onCloudClearResult = function (ok, message, data) {
        setBusy(false);

        if (!ok) {
            setStatus(message || 'Не удалось удалить настройки', true);
            showCloudModal('Не удалось выйти',
                '<p>' + esc(message || 'Попробуйте ещё раз.') + '</p>',
                [{ label: 'Закрыть' }]);
            return;
        }

        ['cloud-login', 'cloud-app-password', 'cloud-backup-password', 'cloud-backup-password2']
            .forEach(function (id) {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });

        const url = document.getElementById('cloud-url');
        if (url) url.value = 'https://webdav.yandex.ru';

        localStorage.removeItem('cloud_last_backup');
        localStorage.removeItem('cloud_setup_tip_v1');
        localStorage.removeItem('cloud_wizard_seen_v1');
        autoTried = false;
        setSetupCollapsed(false, '');
        const versions = document.getElementById('cloud-versions');
        if (versions) {
            versions.innerHTML = '<div class="cloud-empty">Настройки удалены. Версии появятся после новой настройки.</div>';
        }

        setStatus('Настройки облака удалены. Можно настроить заново.');
        showCloudModal('Выход выполнен',
            '<p>Настройки удалены с телефона.</p><p>Копии в облаке остались — их можно подключить снова.</p>',
            [{ label: 'Понятно' }]);
    };

    function initCloud() {
        if (window.AndroidApp && typeof window.AndroidApp.cloudGetStatus === 'function') {
            window.AndroidApp.cloudGetStatus();
        }
    }

    const previousSwitch = window.switchView;
    if (typeof previousSwitch === 'function' && !previousSwitch.__cloudBackupWrapped) {
        window.switchView = function (viewId) {
            const result = previousSwitch.apply(this, arguments);
            if (viewId === 'settings') setTimeout(ensureSettingsButton, 0);
            return result;
        };
        window.switchView.__cloudBackupWrapped = true;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(ensureSettingsButton, 350);
        setTimeout(initCloud, 1500);
    });
    window.addEventListener('load', function () {
        setTimeout(ensureSettingsButton, 0);
        setTimeout(initCloud, 1200);
    });
    setTimeout(ensureSettingsButton, 0);

    function installCloudBack() {
        const prev = window.handleAndroidBack;
        if (typeof prev !== 'function' || prev.__cloudBackWrapped) return;

        const wrapped = function () {
            const screen = document.getElementById('cloud-backup-screen');
            if (screen && screen.classList.contains('open')) {
                closeCloudBackup();
                return true;
            }
            return prev.apply(this, arguments);
        };
        wrapped.__cloudBackWrapped = true;
        window.handleAndroidBack = wrapped;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(installCloudBack, 0);
    });
    window.addEventListener('load', function () {
        installCloudBack();
        setTimeout(installCloudBack, 350);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeCloudBackup();
    });
})();

/* ============================================================
   Подсказка после загрузки голосовой модели: что ещё умеет приложение.
   ============================================================ */
(function () {
    'use strict';

    function tipOpen() {
        return document.getElementById('feature-tip-overlay');
    }

    function anyOverlayOpen() {
        if (tipOpen()) return true;
        if (document.getElementById('cloud-result-modal')) return true;
        const cloud = document.getElementById('cloud-backup-screen');
        if (cloud && cloud.classList.contains('open')) return true;
        const guide = document.getElementById('voice-guide');
        if (guide && guide.classList.contains('open')) return true;
        const catalog = document.getElementById('barcode-catalog');
        if (catalog && catalog.classList.contains('open')) return true;
        return false;
    }

    function closeTip() {
        const el = tipOpen();
        if (el) el.remove();
    }

    function showFeatureTip() {
        if (localStorage.getItem('feature_tip_v1') === '1') return;
        if (anyOverlayOpen()) {
            setTimeout(showFeatureTip, 4000);
            return;
        }

        localStorage.setItem('feature_tip_v1', '1');

        const overlay = document.createElement('div');
        overlay.id = 'feature-tip-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:10080;display:flex;align-items:center;justify-content:center;padding:16px;';

        overlay.innerHTML =
            '<div style="width:100%;max-width:440px;background:#151515;border:1px solid #333;border-radius:16px;padding:16px;box-sizing:border-box;">' +
                '<div style="color:#00c2ff;font-size:18px;font-weight:700;margin-bottom:6px;">Голосовая модель готова!</div>' +
                '<div style="color:#c8c8c8;font-size:13px;line-height:1.5;">Теперь можно ещё:</div>' +
                '<div style="color:#e8e8e8;font-size:13px;line-height:1.6;margin-top:10px;">' +
                    '<div style="margin-bottom:6px;">📷 <b>Добавлять материалы по штрихкоду</b> — на экране склада кнопка «Сканировать».</div>' +
                    '<div style="margin-bottom:6px;">☁️ <b>Сохранять копии в облако</b> — Настройки → «Облачная копия».</div>' +
                    '<div>📸 <b>Делать фотоотчёты</b> с подписями и PDF.</div>' +
                '</div>' +
                '<div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">' +
                    '<button id="feature-tip-cloud" type="button" style="width:100%;padding:12px;border-radius:10px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:14px;font-weight:700;cursor:pointer;">Настроить облако</button>' +
                    '<button id="feature-tip-close" type="button" style="width:100%;padding:12px;border-radius:10px;border:1px solid #444;background:#222;color:#aaa;font-size:14px;font-weight:700;cursor:pointer;">Понятно</button>' +
                '</div>' +
            '</div>';

        document.body.appendChild(overlay);

        const cloudBtn = overlay.querySelector('#feature-tip-cloud');
        if (cloudBtn) cloudBtn.addEventListener('click', function () {
            closeTip();
            if (typeof window.switchView === 'function') window.switchView('settings');
            setTimeout(function () {
                if (typeof window.openCloudBackup === 'function') window.openCloudBackup();
            }, 350);
        });

        const closeBtn = overlay.querySelector('#feature-tip-close');
        if (closeBtn) closeBtn.addEventListener('click', closeTip);
    }

    const previousToggleMic = window.toggleMic;
    if (typeof previousToggleMic === 'function' && !previousToggleMic.__pendingMicWrapped) {
        window.toggleMic = function () {
            const notRecording = (typeof isRecording === 'undefined') ? true : !isRecording;
            const modelReady = !(window.AndroidApp && typeof window.AndroidApp.isModelReady === 'function')
                || window.AndroidApp.isModelReady();

            if (notRecording && !modelReady) {
                window.__pendingMicStart = true;
                try {
                    if (window.AndroidApp && window.AndroidApp.startVosk) window.AndroidApp.startVosk();
                } catch (e) {}
                const status = document.getElementById('status');
                if (status) status.innerText = 'Загружаю модель...';
                return;
            }

            window.__pendingMicStart = false;
            return previousToggleMic.apply(this, arguments);
        };
        window.toggleMic.__pendingMicWrapped = true;
    }

    const previousModelLoaded = window.onModelLoaded;
    window.onModelLoaded = function () {
        if (typeof previousModelLoaded === 'function') {
            try { previousModelLoaded.apply(this, arguments); } catch (e) {}
        }

        if (window.__pendingMicStart && typeof window.toggleMic === 'function') {
            window.__pendingMicStart = false;
            setTimeout(function () { window.toggleMic(); }, 300);
        }

        setTimeout(showFeatureTip, 900);
    };

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeTip();
    });
})();

/* ============================================================
   Первый запуск: скачать голосовую модель по мобильной сети.
   ============================================================ */
(function () {
    'use strict';

    function applyWifiOnly(value) {
        try {
            if (typeof settings !== 'undefined' && settings) {
                settings.componentsWifiOnly = !!value;
                localStorage.setItem('my_settings', JSON.stringify(settings));
            }
        } catch (e) {}

        const cb = document.getElementById('components-wifi-only');
        if (cb) cb.checked = !!value;

        try {
            if (window.AndroidApp && window.AndroidApp.setComponentsWifiOnly) {
                window.AndroidApp.setComponentsWifiOnly(!!value);
            }
        } catch (e) {}
    }

    function addMobileButton() {
        const prompt = document.getElementById('model-prompt');
        if (!prompt || document.getElementById('model-prompt-mobile')) return;

        const later = prompt.querySelector('#model-prompt-later');
        const dl = prompt.querySelector('#model-prompt-download');
        if (dl) dl.textContent = 'Скачать по Wi-Fi';

        const note = document.createElement('div');
        note.style.cssText = 'color:#ffd54a;font-size:12px;line-height:1.4;margin:0 0 8px;';
        note.textContent = 'Если вы не подключены к Wi-Fi, используйте кнопку ниже. Загрузка 44 МБ через мобильный интернет.';

        const btn = document.createElement('button');
        btn.id = 'model-prompt-mobile';
        btn.type = 'button';
        btn.textContent = 'Скачать по мобильной сети (44 МБ)';
        btn.style.cssText = 'width:100%;padding:12px;border-radius:12px;border:1px solid #ffb300;background:#2a2110;color:#ffd54a;font-size:13px;font-weight:700;cursor:pointer;margin-bottom:8px;';

        btn.addEventListener('click', async function () {
            if (!(await window.alvConfirm('Скачать голосовую модель 44 МБ по мобильной сети?', { title: 'Голосовая модель', ok: 'Скачать' }))) return;
            if (!window.AndroidApp || typeof window.AndroidApp.downloadComponent !== 'function') {
                window.alvAlert('Загрузка доступна только в приложении');
                return;
            }

            let wasWifiOnly = true;
            try {
                wasWifiOnly = (typeof settings === 'undefined' || !settings)
                    ? true
                    : (settings.componentsWifiOnly !== false);
            } catch (e) {}

            window.__modelPrevWifiOnly = wasWifiOnly;
            window.__modelMobileDownload = true;

            applyWifiOnly(false);

            setTimeout(function () {
                if (window.__modelMobileDownload) {
                    const restorePrev = window.__modelPrevWifiOnly !== false;
                    window.__modelMobileDownload = false;
                    window.__modelPrevWifiOnly = null;
                    applyWifiOnly(restorePrev);
                }
            }, 15 * 60 * 1000);

            const p = document.getElementById('model-prompt');
            if (p) p.remove();

            if (typeof window.showDownloadStage === 'function') window.showDownloadStage();

            try {
                window.AndroidApp.downloadComponent('vosk-ru');
            } catch (e) {
                window.alvAlert('Не удалось начать загрузку: ' + e.message);
            }
        });

        if (later && later.parentNode) {
            later.parentNode.insertBefore(note, later);
            later.parentNode.insertBefore(btn, later);
        } else {
            prompt.appendChild(note);
            prompt.appendChild(btn);
        }
    }

    const previousPrompt = window.__showModelPrompt;
    window.__showModelPrompt = function () {
        if (typeof previousPrompt === 'function') {
            try { previousPrompt.apply(this, arguments); } catch (e) {}
        }
        setTimeout(addMobileButton, 50);
    };

    function translateComponentError(error) {
        const m = String(error || '');
        const low = m.toLowerCase();

        if (/ssl handshake timed out|handshake timed out|ssl.*timeout/.test(low)) {
            return 'Не удалось соединиться с сервером. Проверьте интернет и попробуйте ещё раз.';
        }
        if (/timeout|timed out/.test(low)) {
            return 'Сервер не ответил. Проверьте интернет и попробуйте ещё раз.';
        }
        if (/unable to resolve host|unknownhost|no address/.test(low)) {
            return 'Нет связи с интернетом. Проверьте Wi-Fi или мобильные данные.';
        }
        if (/connection reset|connection refused|failed to connect/.test(low)) {
            return 'Не удалось подключиться к серверу. Попробуйте ещё раз.';
        }
        if (/http 5\d\d/.test(low)) {
            return 'Сервер временно недоступен. Попробуйте позже.';
        }
        if (/загрузка прервана \(код \d+\)/i.test(m)) {
            return 'Загрузка прервана. Проверьте интернет и свободное место.';
        }
        if (/[a-z]/i.test(m) && !/[а-яё]/i.test(m)) {
            return 'Не удалось скачать модель. Проверьте интернет и попробуйте ещё раз.';
        }
        return m || 'Не удалось скачать модель. Попробуйте ещё раз.';
    }

    const previousState = window.onComponentState;
    window.onComponentState = function (id, state, error) {
        const translated = state === 'error' ? translateComponentError(error) : error;
        if (typeof previousState === 'function') {
            try { previousState.call(this, id, state, translated); } catch (e) {}
        }

        if (id === 'vosk-ru' && window.__modelMobileDownload &&
            (state === 'installed' || state === 'error')) {
            window.__modelMobileDownload = false;
            const restore = window.__modelPrevWifiOnly !== false;
            window.__modelPrevWifiOnly = null;
            applyWifiOnly(restore);
        }
    };

    setTimeout(function () {
        if (document.getElementById('model-prompt')) addMobileButton();
    }, 800);
})();

/* ============================================================
   Отчёты: сначала озвучка, потом тяжёлая отрисовка экрана.
   ============================================================ */
(function () {
    'use strict';

    const previousNavigate = window.voiceNavigate;
    if (typeof previousNavigate !== 'function' || previousNavigate.__reportsVoiceWrapped) return;

    window.voiceNavigate = function (viewId, label) {
        if (viewId === 'reports') {
            const status = document.getElementById('status');
            if (status) status.innerText = 'Фотоотчёт';
            if (typeof window.speak === 'function') window.speak('Фотоотчёт');

            setTimeout(function () {
                if (typeof window.switchView === 'function') window.switchView('reports');
            }, 350);
            return;
        }

        return previousNavigate.apply(this, arguments);
    };

    window.voiceNavigate.__reportsVoiceWrapped = true;
})();

/* ============================================================
   Мастер настройки облака: 4 шага для первого раза.
   ============================================================ */
(function () {
    'use strict';

    let cwStep = 1;
    let cwProvider = 'yandex';

    function injectStyles() {
        if (document.getElementById('cloud-wizard-style')) return;
        const st = document.createElement('style');
        st.id = 'cloud-wizard-style';
        st.textContent = `
#cloud-wizard {
    position: fixed;
    inset: 0;
    z-index: 10085;
    background: #0b0b0b;
    color: #fff;
    display: none;
    flex-direction: column;
}
#cloud-wizard.open { display: flex; }
.cw-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid #222;
    flex-shrink: 0;
}
.cw-title { font-size: 17px; font-weight: 700; }
.cw-skip {
    background: none;
    border: none;
    color: #8a8a8a;
    font-size: 13px;
    cursor: pointer;
}
.cw-content {
    flex: 1;
    overflow-y: auto;
    padding: 18px 16px 40px;
}
.cw-step {
    color: #00c2ff;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.8px;
    margin-bottom: 8px;
}
.cw-h {
    color: #fff;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
    margin-bottom: 10px;
}
.cw-text {
    color: #c8c8c8;
    font-size: 14px;
    line-height: 1.55;
}
.cw-list {
    margin: 12px 0 0;
    padding-left: 18px;
    color: #c8c8c8;
    font-size: 13px;
    line-height: 1.6;
}
.cw-list li { margin-bottom: 6px; }
.cw-note {
    background: #0d1f26;
    border: 1px solid #1f4a57;
    border-radius: 12px;
    color: #9fd8e8;
    font-size: 12px;
    line-height: 1.5;
    padding: 10px 12px;
    margin-top: 14px;
}
.cw-buttons {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 22px;
}
.cw-btn {
    width: 100%;
    padding: 13px;
    border-radius: 10px;
    border: 1px solid #444;
    background: #222;
    color: #fff;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
}
.cw-btn.primary {
    background: #0d2a33;
    border-color: #00c2ff;
    color: #00c2ff;
}
.cw-btn.ghost {
    background: none;
    border: none;
    color: #8a8a8a;
    font-size: 13px;
}
`;
        document.head.appendChild(st);
    }

    function ensureWizard() {
        injectStyles();
        if (document.getElementById('cloud-wizard')) return;

        const div = document.createElement('div');
        div.id = 'cloud-wizard';
        div.innerHTML =
            '<div class="cw-header">' +
                '<div class="cw-title">Мастер настройки</div>' +
                '<button id="cw-skip" type="button" class="cw-skip">Пропустить</button>' +
            '</div>' +
            '<div class="cw-content" id="cw-content"></div>';

        document.body.appendChild(div);

        const skip = document.getElementById('cw-skip');
        if (skip) skip.addEventListener('click', closeWizard);
    }

    function renderStep() {
        const box = document.getElementById('cw-content');
        if (!box) return;

        if (cwStep === 1) {
            box.innerHTML =
                '<div class="cw-step">ШАГ 1 ИЗ 4</div>' +
                '<div class="cw-h">Что такое облачная копия</div>' +
                '<div class="cw-text">Это резервная копия всех данных приложения в вашем облаке: объекты, сметы, склад, финансы, дневник, напоминания и фотоотчёты.</div>' +
                '<ul class="cw-list">' +
                    '<li>Если телефон потеряется — данные можно восстановить.</li>' +
                    '<li>Копия создаётся вручную или раз в день при открытии приложения.</li>' +
                    '<li>Данные шифруются паролем, который придумываете вы.</li>' +
                '</ul>' +
                '<div class="cw-note">Нужен аккаунт Яндекс.Диска или другого облака с поддержкой WebDAV.</div>' +
                '<div class="cw-buttons">' +
                    '<button id="cw-next" type="button" class="cw-btn primary">Начать настройку</button>' +
                    '<button id="cw-later" type="button" class="cw-btn ghost">Настроить позже</button>' +
                '</div>';

            document.getElementById('cw-next').addEventListener('click', function () {
                cwStep = 2;
                renderStep();
            });
            document.getElementById('cw-later').addEventListener('click', closeWizard);
            return;
        }

        if (cwStep === 2) {
            box.innerHTML =
                '<div class="cw-step">ШАГ 2 ИЗ 4</div>' +
                '<div class="cw-h">Где хранить копию</div>' +
                '<div class="cw-text">Выберите облако. Адрес подставится сам, вводить его вручную не нужно.</div>' +
                '<div class="cw-buttons">' +
                    '<button id="cw-yandex" type="button" class="cw-btn primary">Яндекс.Диск</button>' +
                    '<button id="cw-mailru" type="button" class="cw-btn">Облако Mail.ru</button>' +
                    '<button id="cw-custom" type="button" class="cw-btn">Свой сервер (Nextcloud, NAS)</button>' +
                    '<button id="cw-back" type="button" class="cw-btn ghost">← Назад</button>' +
                '</div>' +
                '<div class="cw-note">Для Яндекс.Диска нужен тариф Яндекс 360. Для Mail.ru — пароль для внешнего приложения.</div>';

            document.getElementById('cw-yandex').addEventListener('click', function () {
                cwProvider = 'yandex';
                if (typeof window.applyCloudPreset === 'function') window.applyCloudPreset('yandex');
                cwStep = 3;
                renderStep();
            });
            document.getElementById('cw-mailru').addEventListener('click', function () {
                cwProvider = 'mailru';
                if (typeof window.applyCloudPreset === 'function') window.applyCloudPreset('mailru');
                cwStep = 3;
                renderStep();
            });
            document.getElementById('cw-custom').addEventListener('click', function () {
                cwProvider = 'custom';
                if (typeof window.applyCloudPreset === 'function') window.applyCloudPreset('custom');
                cwStep = 3;
                renderStep();
            });
            document.getElementById('cw-back').addEventListener('click', function () {
                cwStep = 1;
                renderStep();
            });
            return;
        }

        if (cwStep === 3) {
            let title = 'Где взять пароль';
            let content = '';

            if (cwProvider === 'mailru') {
                title = 'Пароль для Mail.ru';
                content =
                    '<div class="cw-text">Нужен <b>пароль для внешнего приложения</b>, не обычный пароль от почты.</div>' +
                    '<ol class="cw-list">' +
                        '<li>Откройте настройки почты Mail.ru.</li>' +
                        '<li>Безопасность → Способы входа → Пароли для внешних приложений.</li>' +
                        '<li>Создайте пароль, тип — <b>Полный доступ к Облаку</b>.</li>' +
                        '<li>Скопируйте пароль.</li>' +
                    '</ol>' +
                    '<div class="cw-note">Логин — полная почта, например name@mail.ru. Адрес уже подставлен: https://webdav.cloud.mail.ru.</div>';
            } else if (cwProvider === 'custom') {
                title = 'Данные вашего сервера';
                content =
                    '<div class="cw-text">Возьмите данные в вашем облаке или у администратора сервера.</div>' +
                    '<ul class="cw-list">' +
                        '<li>Адрес WebDAV — обычно начинается с https://</li>' +
                        '<li>Логин</li>' +
                        '<li>Пароль приложения или пароль WebDAV</li>' +
                    '</ul>' +
                    '<div class="cw-note">Для Nextcloud адрес часто такой: https://cloud.example.com/remote.php/dav/files/username/</div>';
            } else {
                content =
                    '<div class="cw-text">Обычный пароль от почты не подойдёт. Нужен <b>пароль приложения</b>.</div>' +
                    '<ol class="cw-list">' +
                        '<li>Откройте <b>id.yandex.ru</b>.</li>' +
                        '<li>Безопасность → Доступ к данным → Пароли приложений.</li>' +
                        '<li>Создать пароль → тип <b>Файлы WebDAV</b>.</li>' +
                        '<li>Название: <b>ALVENIMA</b>.</li>' +
                        '<li>Скопируйте пароль — он показывается один раз.</li>' +
                    '</ol>' +
                    '<div class="cw-note">Логин — полная почта, например name@yandex.ru.</div>';
            }

            box.innerHTML =
                '<div class="cw-step">ШАГ 3 ИЗ 4</div>' +
                '<div class="cw-h">' + title + '</div>' +
                content +
                '<div class="cw-buttons">' +
                    '<button id="cw-next" type="button" class="cw-btn primary">Я создал пароль</button>' +
                    '<button id="cw-back" type="button" class="cw-btn ghost">← Назад</button>' +
                '</div>';

            document.getElementById('cw-next').addEventListener('click', function () {
                cwStep = 4;
                renderStep();
            });
            document.getElementById('cw-back').addEventListener('click', function () {
                cwStep = 2;
                renderStep();
            });
            return;
        }

        box.innerHTML =
            '<div class="cw-step">ШАГ 4 ИЗ 4</div>' +
            '<div class="cw-h">Заполните данные</div>' +
            '<div class="cw-text">Сейчас откроется форма. Заполните:</div>' +
            '<ul class="cw-list">' +
                '<li><b>Логин</b> — полная почта, как в Яндекс ID.</li>' +
                '<li><b>Пароль приложения</b> — тот, что создали на прошлом шаге.</li>' +
                '<li><b>Пароль шифрования</b> — придумайте и запишите. Восстановить его нельзя.</li>' +
            '</ul>' +
            '<div class="cw-buttons">' +
                '<button id="cw-finish" type="button" class="cw-btn primary">Перейти к форме</button>' +
                '<button id="cw-back" type="button" class="cw-btn ghost">← Назад</button>' +
            '</div>';

        document.getElementById('cw-finish').addEventListener('click', function () {
            closeWizard();

            const setup = document.getElementById('cloud-setup-card');
            if (setup) setup.style.display = 'block';
            const summary = document.getElementById('cloud-connected-summary');
            if (summary) summary.style.display = 'none';
            const note = document.getElementById('cloud-setup-note');
            if (note) note.style.display = 'block';

            const url = document.getElementById('cloud-url');
            const login = document.getElementById('cloud-login');
            if (url && !url.value.trim()) {
                try { url.focus(); } catch (e) {}
            } else if (login) {
                try { login.focus(); } catch (e) {}
            }

            const card = document.getElementById('cloud-setup-card');
            if (card) {
                try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                catch (e) {}
            }
        });

        document.getElementById('cw-back').addEventListener('click', function () {
            cwStep = 3;
            renderStep();
        });
    }

    window.applyCloudPreset = function (type) {
        const url = document.getElementById('cloud-url');
        if (!url) return;

        if (type === 'yandex') {
            url.value = 'https://webdav.yandex.ru';
        } else if (type === 'mailru') {
            url.value = 'https://webdav.cloud.mail.ru';
        } else {
            url.value = '';
            try { url.focus(); } catch (e) {}
        }

        const login = document.getElementById('cloud-login');
        if (login) {
            login.placeholder = type === 'yandex'
                ? 'name@yandex.ru'
                : (type === 'mailru' ? 'name@mail.ru' : '');
        }
    };

    function showWizard() {
        ensureWizard();
        localStorage.setItem('cloud_wizard_seen_v1', '1');
        cwStep = 1;
        renderStep();
        const w = document.getElementById('cloud-wizard');
        if (w) w.classList.add('open');
    }

    function closeWizard() {
        const w = document.getElementById('cloud-wizard');
        if (w) w.classList.remove('open');
    }

    function ensureWizardButton() {
        const screen = document.getElementById('cloud-backup-screen');
        if (!screen || document.getElementById('cloud-wizard-open')) return;

        const content = screen.querySelector('.cloud-content');
        if (!content) return;

        const btn = document.createElement('button');
        btn.id = 'cloud-wizard-open';
        btn.type = 'button';
        btn.textContent = '🧭 Мастер настройки';
        btn.style.cssText = 'width:100%;padding:12px;margin-bottom:12px;border-radius:12px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:14px;font-weight:700;cursor:pointer;';
        btn.addEventListener('click', showWizard);
        content.insertBefore(btn, content.firstChild);
    }

    window.showCloudWizard = showWizard;
    window.closeCloudWizard = closeWizard;

    const previousOpen = window.openCloudBackup;
    if (typeof previousOpen === 'function') {
        window.openCloudBackup = function () {
            const result = previousOpen.apply(this, arguments);
            setTimeout(ensureWizardButton, 80);
            return result;
        };
    }

    const previousStatus = window.onCloudStatusResult;
    window.onCloudStatusResult = function (ok, message, data) {
        if (typeof previousStatus === 'function') {
            try { previousStatus.apply(this, arguments); } catch (e) {}
        }
        if (!ok) return;

        let status = {};
        try { status = JSON.parse(data || '{}'); } catch (e) { status = {}; }

        const screen = document.getElementById('cloud-backup-screen');
        const open = screen && screen.classList.contains('open');
        if (open && !status.configured && localStorage.getItem('cloud_wizard_seen_v1') !== '1') {
            setTimeout(showWizard, 450);
        }
    };

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(ensureWizardButton, 500);
    });
    setTimeout(ensureWizardButton, 0);

    function installWizardBack() {
        const prev = window.handleAndroidBack;
        if (typeof prev !== 'function' || prev.__cloudWizardBack) return;

        const wrapped = function () {
            const wizard = document.getElementById('cloud-wizard');
            if (wizard && wizard.classList.contains('open')) {
                closeWizard();
                return true;
            }
            return prev.apply(this, arguments);
        };
        wrapped.__cloudWizardBack = true;
        window.handleAndroidBack = wrapped;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(installWizardBack, 0);
    });
    window.addEventListener('load', function () {
        installWizardBack();
        setTimeout(installWizardBack, 350);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeWizard();
    });
})();

/* ============================================================
   Шпаргалка: раздел «Облако».
   ============================================================ */
(function () {
    'use strict';

    function cloudHelpHtml() {
        return '' +
            '<div id="voice-help-cloud" style="margin-bottom:16px;">' +
                '<div style="color:#00c2ff;font-size:11px;font-weight:bold;letter-spacing:0.8px;margin-bottom:6px;">ОБЛАКО</div>' +

                '<div style="padding:8px 0;border-bottom:1px solid #1e1e1e;">' +
                    '<div style="color:#e8e8e8;font-size:14px;">Настроить облачную копию</div>' +
                    '<div style="color:#8a8a8a;font-size:12px;margin-top:2px;">Настройки → «Облачная копия» → «Мастер настройки»</div>' +
                '</div>' +
                '<div style="padding:8px 0;border-bottom:1px solid #1e1e1e;">' +
                    '<div style="color:#e8e8e8;font-size:14px;">Восстановить данные</div>' +
                    '<div style="color:#8a8a8a;font-size:12px;margin-top:2px;">«Облачная копия» → список версий → «Восстановить»</div>' +
                '</div>' +
                '<div style="padding:8px 0;border-bottom:1px solid #1e1e1e;">' +
                    '<div style="color:#e8e8e8;font-size:14px;">Выйти из облака</div>' +
                    '<div style="color:#8a8a8a;font-size:12px;margin-top:2px;">«Облачная копия» → «Выйти». Копии в облаке останутся.</div>' +
                '</div>' +

                '<details style="margin:6px 0;border-bottom:1px solid #1e1e1e;padding:2px 0;">' +
                    '<summary style="color:#00c2ff;font-size:13px;font-weight:700;cursor:pointer;padding:7px 0;">Яндекс.Диск</summary>' +
                    '<div style="color:#8a8a8a;font-size:12px;line-height:1.55;padding:0 0 8px 4px;">' +
                        '<div><b style="color:#e8e8e8;">Адрес:</b> https://webdav.yandex.ru</div>' +
                        '<div><b style="color:#e8e8e8;">Логин:</b> полная почта Яндекс ID</div>' +
                        '<div><b style="color:#e8e8e8;">Пароль:</b> пароль приложения «Файлы WebDAV»</div>' +
                        '<div><b style="color:#e8e8e8;">Где взять:</b> id.yandex.ru → Безопасность → Доступ к данным → Пароли приложений</div>' +
                        '<div><b style="color:#e8e8e8;">Важно:</b> нужен тариф Яндекс 360. Новый пароль иногда работает через 2–3 часа.</div>' +
                    '</div>' +
                '</details>' +

                '<details style="margin:6px 0;border-bottom:1px solid #1e1e1e;padding:2px 0;">' +
                    '<summary style="color:#00c2ff;font-size:13px;font-weight:700;cursor:pointer;padding:7px 0;">Облако Mail.ru</summary>' +
                    '<div style="color:#8a8a8a;font-size:12px;line-height:1.55;padding:0 0 8px 4px;">' +
                        '<div><b style="color:#e8e8e8;">Адрес:</b> https://webdav.cloud.mail.ru</div>' +
                        '<div><b style="color:#e8e8e8;">Логин:</b> полная почта, например name@mail.ru</div>' +
                        '<div><b style="color:#e8e8e8;">Пароль:</b> пароль для внешнего приложения, не обычный от почты</div>' +
                        '<div><b style="color:#e8e8e8;">Где взять:</b> настройки почты Mail.ru → Безопасность → Способы входа → Пароли для внешних приложений. Тип — «Полный доступ к Облаку».</div>' +
                    '</div>' +
                '</details>' +

                '<details style="margin:6px 0;border-bottom:1px solid #1e1e1e;padding:2px 0;">' +
                    '<summary style="color:#00c2ff;font-size:13px;font-weight:700;cursor:pointer;padding:7px 0;">Свой сервер (Nextcloud, NAS)</summary>' +
                    '<div style="color:#8a8a8a;font-size:12px;line-height:1.55;padding:0 0 8px 4px;">' +
                        '<div><b style="color:#e8e8e8;">Адрес:</b> адрес WebDAV от вашего сервера, обычно начинается с https://</div>' +
                        '<div><b style="color:#e8e8e8;">Логин:</b> ваш логин в облаке или Nextcloud</div>' +
                        '<div><b style="color:#e8e8e8;">Пароль:</b> пароль приложения или пароль WebDAV</div>' +
                        '<div><b style="color:#e8e8e8;">Nextcloud:</b> адрес часто такой: https://cloud.example.com/remote.php/dav/files/username/</div>' +
                    '</div>' +
                '</details>' +

                '<div style="padding:8px 0;border-bottom:1px solid #1e1e1e;">' +
                    '<div style="color:#e8e8e8;font-size:14px;">Почему не подключается</div>' +
                    '<div style="color:#8a8a8a;font-size:12px;margin-top:2px;">Проверьте тип пароля, Яндекс 360, пробелы в пароле. Для Mail.ru — пароль для внешнего приложения. Новый пароль иногда работает через 2–3 часа.</div>' +
                '</div>' +

            '</div>';
    }

    function openCloudHelp() {
        const old = document.getElementById('cloud-help-overlay');
        if (old) old.remove();

        const ov = document.createElement('div');
        ov.id = 'cloud-help-overlay';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:10090;display:flex;align-items:center;justify-content:center;padding:16px;';

        ov.innerHTML =
            '<div style="width:100%;max-width:440px;max-height:88vh;background:#151515;border:1px solid #333;border-radius:16px;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">' +
                    '<div style="color:#00c2ff;font-size:17px;font-weight:700;">Помощь: Облако</div>' +
                    '<button id="cloud-help-close" type="button" style="background:none;border:none;color:#ff6b6b;font-size:22px;cursor:pointer;">✕</button>' +
                '</div>' +
                '<div style="overflow-y:auto;padding-right:4px;">' + cloudHelpHtml() + '</div>' +
            '</div>';

        document.body.appendChild(ov);

        const close = function () { ov.remove(); };
        const btn = ov.querySelector('#cloud-help-close');
        if (btn) btn.addEventListener('click', close);
        ov.addEventListener('click', function (e) {
            if (e.target === ov) close();
        });
    }

    window.openCloudHelp = openCloudHelp;

    function installCloudHelpBack() {
        const prev = window.handleAndroidBack;
        if (typeof prev !== 'function' || prev.__cloudHelpBack) return;

        const wrapped = function () {
            const ov = document.getElementById('cloud-help-overlay');
            if (ov) {
                ov.remove();
                return true;
            }
            return prev.apply(this, arguments);
        };
        wrapped.__cloudHelpBack = true;
        window.handleAndroidBack = wrapped;
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(installCloudHelpBack, 0);
    });
    window.addEventListener('load', function () {
        installCloudHelpBack();
        setTimeout(installCloudHelpBack, 350);
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            const ov = document.getElementById('cloud-help-overlay');
            if (ov) ov.remove();
        }
    });
})();

/* ============================================================
   Шпаргалка: увеличение шрифта.
   ============================================================ */
(function () {
    'use strict';

    const KEY = 'help_zoom';
    let zoom = parseFloat(localStorage.getItem(KEY) || '1');
    if (!isFinite(zoom) || zoom < 0.8 || zoom > 1.6) zoom = 1;

    function applyZoom(list) {
        if (!list) return;
        list.style.zoom = String(zoom);
        list.style.width = (100 / zoom) + '%';
        const label = document.getElementById('voice-help-zoom-label');
        if (label) label.textContent = Math.round(zoom * 100) + '%';
        localStorage.setItem(KEY, String(zoom));
    }

    function addControls() {
        const list = document.getElementById('voice-help-list');
        if (!list) return;

        let bar = document.getElementById('voice-help-zoom');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'voice-help-zoom';
            bar.style.cssText = 'display:flex;align-items:center;gap:6px;position:sticky;top:0;z-index:3;background:#151515;padding:6px 0 10px;margin-bottom:4px;';
            list.insertBefore(bar, list.firstChild);
        }

        bar.innerHTML =
            '<button id="voice-help-zoom-out" type="button" style="width:38px;height:34px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">A−</button>' +
            '<span id="voice-help-zoom-label" style="color:#8a8a8a;font-size:12px;min-width:42px;text-align:center;"></span>' +
            '<button id="voice-help-zoom-in" type="button" style="width:38px;height:34px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">A+</button>' +
            '<button id="voice-help-zoom-reset" type="button" style="margin-left:auto;background:none;border:none;color:#8a8a8a;font-size:12px;cursor:pointer;">Сброс</button>';

        const out = bar.querySelector('#voice-help-zoom-out');
        const inc = bar.querySelector('#voice-help-zoom-in');
        const reset = bar.querySelector('#voice-help-zoom-reset');

        if (out) out.addEventListener('click', function () {
            zoom = Math.max(0.8, Math.round((zoom - 0.1) * 10) / 10);
            applyZoom(list);
        });
        if (inc) inc.addEventListener('click', function () {
            zoom = Math.min(1.6, Math.round((zoom + 0.1) * 10) / 10);
            applyZoom(list);
        });
        if (reset) reset.addEventListener('click', function () {
            zoom = 1;
            applyZoom(list);
        });

        applyZoom(list);
    }

    const previousHelp = window.openVoiceHelp;
    if (typeof previousHelp !== 'function') return;

    window.openVoiceHelp = function () {
        previousHelp.apply(this, arguments);
        setTimeout(addControls, 0);
    };
})();

/* ============================================================
   Справочник команд: увеличение шрифта.
   ============================================================ */
(function () {
    'use strict';

    const KEY = 'guide_zoom';
    let zoom = parseFloat(localStorage.getItem(KEY) || '1');
    if (!isFinite(zoom) || zoom < 0.8 || zoom > 1.6) zoom = 1;

    function applyZoom(content) {
        if (!content) return;
        content.style.zoom = String(zoom);
        content.style.width = (100 / zoom) + '%';
        const label = document.getElementById('guide-zoom-label');
        if (label) label.textContent = Math.round(zoom * 100) + '%';
        localStorage.setItem(KEY, String(zoom));
    }

    function addControls() {
        const content = document.getElementById('voice-guide-content');
        if (!content) return;

        let bar = document.getElementById('guide-zoom');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'guide-zoom';
            bar.style.cssText = 'display:flex;align-items:center;gap:6px;position:sticky;top:0;z-index:4;background:#0b0b0b;padding:6px 0 10px;margin-bottom:4px;';
            content.insertBefore(bar, content.firstChild);
        }

        bar.innerHTML =
            '<button id="guide-zoom-out" type="button" style="width:38px;height:34px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">A−</button>' +
            '<span id="guide-zoom-label" style="color:#8a8a8a;font-size:12px;min-width:42px;text-align:center;"></span>' +
            '<button id="guide-zoom-in" type="button" style="width:38px;height:34px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">A+</button>' +
            '<button id="guide-zoom-reset" type="button" style="margin-left:auto;background:none;border:none;color:#8a8a8a;font-size:12px;cursor:pointer;">Сброс</button>';

        const out = bar.querySelector('#guide-zoom-out');
        const inc = bar.querySelector('#guide-zoom-in');
        const reset = bar.querySelector('#guide-zoom-reset');

        if (out) out.addEventListener('click', function () {
            zoom = Math.max(0.8, Math.round((zoom - 0.1) * 10) / 10);
            applyZoom(content);
        });
        if (inc) inc.addEventListener('click', function () {
            zoom = Math.min(1.6, Math.round((zoom + 0.1) * 10) / 10);
            applyZoom(content);
        });
        if (reset) reset.addEventListener('click', function () {
            zoom = 1;
            applyZoom(content);
        });

        applyZoom(content);
    }

    const previousOpen = window.openVoiceGuide;
    if (typeof previousOpen !== 'function') return;

    window.openVoiceGuide = function () {
        previousOpen.apply(this, arguments);
        setTimeout(addControls, 0);
    };
})();

/* ============================================================
   Голос: десятичные количества — «5,5», «пять запятая пять»,
   «семь и три квадрата».
   ============================================================ */
(function () {
    'use strict';

    const FALLBACK_WORDS = [
        'ноль','один','одна','два','две','три','четыре','пять','шесть','семь','восемь','девять','десять',
        'одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать',
        'двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто',
        'сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот',
        'тысяча','тысячи','тысяч','полтора','полторы','половина'
    ];

    function numberWords() {
        try {
            if (typeof NUMBERS_MAP === 'object' && NUMBERS_MAP) return Object.keys(NUMBERS_MAP);
        } catch (e) {}
        return FALLBACK_WORDS;
    }

    function escRe(s) {
        return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function readNum(text) {
        try {
            if (typeof getNumber === 'function') return getNumber(String(text || ''));
        } catch (e) {}
        const n = parseFloat(String(text || '').replace(',', '.'));
        return isNaN(n) ? 0 : n;
    }

    function isNumWord(w) {
        const x = String(w || '').toLowerCase().replace(/[^а-яё0-9.,]/g, '');
        if (!x) return false;
        if (/^\d+(?:[.,]\d+)?$/.test(x)) return true;
        if (x === 'полтора' || x === 'полторы' || x === 'половина') return true;
        return typeof NUMBERS_MAP !== 'undefined' && NUMBERS_MAP[x] !== undefined;
    }

    function isSingleDigitWord(w) {
        const x = String(w || '').toLowerCase().replace(/[^а-яё0-9.,]/g, '');
        if (/^[0-9]$/.test(x)) return true;
        if (typeof NUMBERS_MAP === 'undefined') return false;
        const v = NUMBERS_MAP[x];
        return v !== undefined && v >= 0 && v <= 9;
    }

    function isPairStartWord(w) {
        const x = String(w || '').toLowerCase().replace(/[^а-яё0-9.,]/g, '');
        if (/^[0-9]+$/.test(x)) return true;
        return isSingleDigitWord(w);
    }

    function hasNumberBefore(whole, offset) {
        const before = String(whole || '').slice(0, offset).trim();
        if (!before) return false;
        const parts = before.split(/\s+/);
        return isNumWord(parts[parts.length - 1]);
    }

    function normalize(text) {
        let s = String(text || '');
        const words = numberWords().slice().sort(function (a, b) { return b.length - a.length; });
        const wordAlt = words.map(escRe).join('|');

        const token = String.raw`(?:\d+(?:[.,]\d+)?|` + wordAlt + String.raw`)`;
        const seq = String.raw`(?:` + token + String.raw`(?:\s+` + token + String.raw`)*)`;
        const unit = String.raw`(?=(?:квадрат|кв\.?|метр|погон|штук|шт\.?|мешк|мешок|рулон|банк|упаков|пачк|ведр|литр|кг|килограмм|тонн|комплект|компл))`;

        // «пять запятая пять», «5 точка 5», «пять целых пять десятых»
        try {
            const reDecimal = new RegExp(
                String.raw`(^|\s)(` + seq + String.raw`)\s+(запятая|точка|целых)\s+(` + seq + String.raw`)(?:\s+десятых)?`,
                'gi'
            );
            s = s.replace(reDecimal, function (m, pre, a, sep, b) {
                const A = readNum(a);
                const B = readNum(b);
                if (isFinite(A) && isFinite(B)) return pre + A + '.' + B;
                return m;
            });
        } catch (e) {}

        // «семь и три квадрата» / «семь и три десятых»
        try {
            const reAnd = new RegExp(
                String.raw`(^|\s)(` + seq + String.raw`)\s+и\s+(` + seq + String.raw`)(?:\s+десятых)?\s+` + unit,
                'gi'
            );
            s = s.replace(reAnd, function (m, pre, a, b) {
                const A = readNum(a);
                const B = readNum(b);
                if (isFinite(A) && isFinite(B)) return pre + A + '.' + B + ' ';
                return m;
            });
        } catch (e) {}

        // «семь и три» / «30 и 2» в конце фразы — десятичная запись.
        // Это общее правило для сметы, склада и финансов.
        try {
            const reDialog = new RegExp(
                String.raw`(^|\s)(` + seq + String.raw`)\s+и\s+(` + seq + String.raw`)\s*$`,
                'i'
            );
            s = s.replace(reDialog, function (m, pre, a, b) {
                const A = readNum(a);
                const B = readNum(b);
                if (isFinite(A) && isFinite(B)) return pre + A + '.' + B;
                return m;
            });
        } catch (e) {}

        // «5 5 квадрата», «пять пять квадрата» — два числа перед единицей
        try {
            const rePair = new RegExp(
                String.raw`(^|\s)(` + token + String.raw`)\s+(` + token + String.raw`)\s+` + unit,
                'gi'
            );
            s = s.replace(rePair, function (m, pre, a, b, offset, whole) {
                if (hasNumberBefore(whole, offset + String(pre).length)) return m;
                if (!isPairStartWord(a) || !isSingleDigitWord(b)) return m;
                const A = readNum(a);
                const B = readNum(b);
                if (isFinite(A) && isFinite(B)) return pre + A + '.' + B + ' ';
                return m;
            });
        } catch (e) {}

        return s;
    }

    const previousGetNumber = window.getNumber;
    if (typeof previousGetNumber === 'function' && !previousGetNumber.__decimalWrapped) {
        window.getNumber = function (str) {
            const m = String(str || '').match(/([0-9]+)[.,]([0-9]+)/);
            if (m) return parseFloat(m[1] + '.' + m[2]);
            return previousGetNumber.apply(this, arguments);
        };
        window.getNumber.__decimalWrapped = true;
    }

    const previousInput = window.handleVoiceInput;
    if (typeof previousInput !== 'function') return;

    function normalizeCancelCommand(text) {
        const t = String(text || '').toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[.,!?;:]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        if (/^(отмена|отмени|отменить|отмените|отменяю|отменяем)(\s+пожалуйста)?$/.test(t)) {
            return 'отмена';
        }
        if (/^(отмени|отмените|отменить)\s+(это|этот|ввод|действие|все|всё)(\s+пожалуйста)?$/.test(t)) {
            return 'отмена';
        }
        if (/^отмена\s+ввода$/.test(t)) return 'отмена';

        return text;
    }

    function normalizeDeleteCommand(text) {
        const t = String(text || '').toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[.,!?;:]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        if (/^(удали|удалить|очисти|очистить)\s+(склад|объект|объекта)(\s+объекта)?$/.test(t)) {
            return 'очисти объект';
        }
        if (/^(удали|удалить|очисти|очистить)\s+смету$/.test(t)) {
            return 'удали смету';
        }
        if (/^очистить\s+поля$/.test(t)) {
            return 'очисти поля';
        }
        return text;
    }

    window.handleVoiceInput = function (text) {
        return previousInput.call(this, normalize(normalizeDeleteCommand(normalizeCancelCommand(text))));
    };
})();


/* ============================================================
   Кольцо вопросов сметы: раздел → количество → цена → раздел…
   Заполненные поля пропускаются, незаполненные не пропускаются.
   ============================================================ */
(function () {
    'use strict';

    const ORDER = { section: 0, qty: 1, price: 2 };

    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function say(text) {
        try {
            if (typeof window.speak === 'function') window.speak(text);
        } catch (e) {}
    }

    function isMissing(field, draft) {
        if (typeof window.voiceFieldMissing === 'function') {
            return window.voiceFieldMissing(field, draft);
        }
        const v = draft ? draft[field.key] : undefined;
        if (v === undefined || v === null || v === '') return true;
        if (field.positive && !(Number(v) > 0)) return true;
        return false;
    }

    function finishDialog(dlg) {
        if (typeof window.finishVoiceDialog === 'function') {
            window.finishVoiceDialog(dlg);
            return;
        }
        window.__voiceAsk = null;
        window.__voiceDialog = null;
        if (dlg && dlg.spec && typeof dlg.spec.onDone === 'function') {
            dlg.spec.onDone(dlg.draft);
        }
    }

    function isSmetaSpec(spec) {
        if (!spec || !Array.isArray(spec.fields)) return false;
        const keys = spec.fields.map(function (f) { return f && f.key; });
        return keys.indexOf('section') !== -1 &&
            keys.indexOf('qty') !== -1 &&
            keys.indexOf('price') !== -1;
    }

    const previousStart = window.startVoiceDialog;
    const previousAsk = window.askNextVoiceField;
    if (typeof previousStart !== 'function' || typeof previousAsk !== 'function') return;
    if (previousStart.__ringWrapped) return;

    window.startVoiceDialog = function (spec) {
        if (isSmetaSpec(spec)) {
            spec.fields = spec.fields.slice().sort(function (a, b) {
                const ai = ORDER[a.key] === undefined ? 99 : ORDER[a.key];
                const bi = ORDER[b.key] === undefined ? 99 : ORDER[b.key];
                return ai - bi;
            });
            spec.__ring = true;

            let lastFilled = -1;
            spec.fields.forEach(function (f, i) {
                if (!isMissing(f, spec.draft || {})) lastFilled = i;
            });
            spec.__ringStart = lastFilled >= 0
                ? (lastFilled + 1) % spec.fields.length
                : 0;
        }
        return previousStart.call(this, spec);
    };
    window.startVoiceDialog.__ringWrapped = true;

    window.askNextVoiceField = function (dlg) {
        if (!dlg || !dlg.spec || !dlg.spec.__ring) {
            return previousAsk.call(this, dlg);
        }

        const fields = dlg.spec.fields || [];
        if (!fields.length) {
            finishDialog(dlg);
            return;
        }

        if (dlg.spec.__ringStart !== undefined) {
            dlg.index = dlg.spec.__ringStart;
            delete dlg.spec.__ringStart;
        }

        const total = fields.length;
        for (let checked = 0; checked < total; checked++) {
            const idx = ((dlg.index % total) + total) % total;
            const f = fields[idx];

            if (isMissing(f, dlg.draft)) {
                dlg.index = idx;
                window.__voiceAsk = {
                    smetaDialog: true,
                    resolver: function (text) {
                        return window.answerVoiceField(dlg, text);
                    }
                };
                setStatus('📝 ' + (f.question || ''));
                say(f.speak || f.question || '');
                return;
            }

            dlg.index = idx + 1;
        }

        finishDialog(dlg);
    };
})();


/* ============================================================
   Очистка всех полей текущего экрана + мгновенный перенос
   значений голосового диалога в поля формы.
   ============================================================ */
(function () {
    'use strict';

    const CLEAR_FIELDS = {
        smeta: ['work-name', 'work-qty', 'work-price', 'work-unit', 'work-section'],
        finance: ['fin-category', 'fin-amount', 'fin-comment', 'fin-type', 'fin-bucket'],
        warehouse: ['wh-name', 'wh-qty', 'wh-unit', 'wh-buy-price', 'wh-price', 'wh-category', 'wh-search', 'wh-base-unit', 'wh-factor'],
        diary: ['diary-input'],
        reminders: ['rem-text', 'rem-date', 'rem-time'],
        'price-works': ['pw-name', 'pw-price', 'pw-unit', 'pw-section'],
        'price-materials': ['pm-name', 'pm-price', 'pm-sale-price', 'pm-unit']
    };

    function setStatus(text) {
        const el = document.getElementById('status');
        if (el) el.innerText = text;
    }

    function say(text) {
        try {
            if (typeof window.speak === 'function') window.speak(text);
        } catch (e) {}
    }

    function setValue(id, value) {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.tagName === 'SELECT') {
            const v = value === undefined || value === null ? '' : String(value);
            const has = Array.from(el.options || []).some(function (o) { return o.value === v; });
            el.value = has ? v : '';
        } else {
            el.value = value === undefined || value === null ? '' : value;
        }
    }

    function clearScreenFields() {
        let mode = '';
        try {
            if (typeof currentMicMode !== 'undefined') mode = currentMicMode;
        } catch (e) {}

        const ids = CLEAR_FIELDS[mode] || [];
        ids.forEach(function (id) { setValue(id, ''); });

        if (mode === 'warehouse') {
            const link = document.getElementById('wh-link-finance');
            if (link) link.checked = false;
            const cl = document.getElementById('conversions-list');
            if (cl) cl.innerHTML = '';
            const il = document.getElementById('ingredients-list');
            if (il) il.innerHTML = '';
        }
    }

    function isClearFieldsCommand(text) {
        const t = String(text || '').toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[.!?,;:]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        if (!/(очист|сброс|сотр|стер)/.test(t)) return false;
        if (/(объект|склад|архив|смет|финанс|дневник|напомин|категор|материал|работ|истори|данн)/.test(t)) return false;
        return true;
    }

    const previousInput = window.handleVoiceInput;
    if (typeof previousInput === 'function' && !previousInput.__clearFieldsWrapped) {
        window.handleVoiceInput = function (text) {
            if (isClearFieldsCommand(text)) {
                window.__voiceAsk = null;
                window.__voiceDialog = null;
                clearScreenFields();
                setStatus('🧹 Поля очищены!');
                say('Очищено');
                return;
            }
            return previousInput.call(this, text);
        };
        window.handleVoiceInput.__clearFieldsWrapped = true;
    }

    const FIELD_IDS = {
        smeta: {
            name: 'work-name',
            qty: 'work-qty',
            price: 'work-price',
            unit: 'work-unit',
            section: 'work-section'
        }
    };

    const previousAnswer = window.answerVoiceField;
    if (typeof previousAnswer === 'function' && !previousAnswer.__syncFieldsWrapped) {
        window.answerVoiceField = function (dlg, text) {
            let answer = text;
            try {
                const f = dlg && dlg.spec && dlg.spec.fields ? dlg.spec.fields[dlg.index] : null;
                if (f && f.key === 'section') {
                    answer = String(text || '')
                        .replace(/^(в\s+)?раздел\s+/i, '')
                        .replace(/часов/gi, 'чистов');
                }
            } catch (e) {}

            const result = previousAnswer.call(this, dlg, answer);
            try {
                let screen = dlg && dlg.spec ? dlg.spec.screen : '';
                if (!screen) {
                    try {
                        if (typeof currentMicMode !== 'undefined') screen = currentMicMode;
                    } catch (e) {}
                }
                const map = FIELD_IDS[screen] || {};
                Object.keys(map).forEach(function (key) {
                    if (dlg && dlg.draft && dlg.draft[key] !== undefined && dlg.draft[key] !== null) {
                        setValue(map[key], dlg.draft[key]);
                    }
                });

                if (screen === 'smeta' && dlg && dlg.draft && dlg.draft.section) {
                    const sec = String(dlg.draft.section).trim();
                    if (sec && typeof loadEstimateSections === 'function' &&
                        typeof saveEstimateSections === 'function') {
                        const list = loadEstimateSections();
                        const has = list.some(function (s) {
                            return String(s).toLowerCase() === sec.toLowerCase();
                        });
                        if (!has) {
                            list.push(sec);
                            saveEstimateSections(list);
                            if (typeof renderEstimateSections === 'function') renderEstimateSections();
                            if (typeof scheduleVoiceGrammar === 'function') scheduleVoiceGrammar();
                        }
                    }
                }
            } catch (e) {}
            return result;
        };
        window.answerVoiceField.__syncFieldsWrapped = true;
    }

    function syncSpec(spec) {
        if (!spec || !spec.draft) return;
        const map = FIELD_IDS[spec.screen] || {};
        Object.keys(map).forEach(function (key) {
            if (spec.draft[key] !== undefined && spec.draft[key] !== null) {
                setValue(map[key], spec.draft[key]);
            }
        });
    }

    const previousStart = window.startVoiceDialog;
    if (typeof previousStart === 'function' && !previousStart.__syncDraftWrapped) {
        window.startVoiceDialog = function (spec) {
            const result = previousStart.call(this, spec);
            try { syncSpec(spec); } catch (e) {}
            return result;
        };
        window.startVoiceDialog.__syncDraftWrapped = true;
    }
})();


/* ============================================================
   Подсказки только по кнопке ▾: без автопоказа datalist.
   Материал, работа, категория финансов.
   ============================================================ */
(function () {
    'use strict';

    let panel = null;
    let activeInput = null;

    function isVisible(el) {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    }

    function closePanel() {
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
        activeInput = null;
    }

    function readArray(key) {
        try {
            const raw = JSON.parse(localStorage.getItem(getStorageKey(key)));
            return Array.isArray(raw) ? raw : [];
        } catch (e) {
            return [];
        }
    }

    function workGroups() {
        const list = (typeof priceWorks !== 'undefined' && Array.isArray(priceWorks))
            ? priceWorks : readArray('price_works');
        const groups = {};
        list.forEach(function (w) {
            const sec = String(w.section || '').trim() || 'Без раздела';
            if (!groups[sec]) groups[sec] = [];
            groups[sec].push(w);
        });
        return groups;
    }

    function materialGroups() {
        const list = (typeof priceMaterials !== 'undefined' && Array.isArray(priceMaterials))
            ? priceMaterials : readArray('price_materials');
        const groups = {};
        list.forEach(function (m) {
            const cat = String(m.category || '').trim() || 'Без категории';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(m);
        });
        return groups;
    }

    function financeGroups() {
        try {
            const all = loadFinanceSubcats();
            return {
                'Работы': all.work || [],
                'Материалы': all.materials || []
            };
        } catch (e) {
            return {};
        }
    }

    function makePanel(input, groups, onPick, kind) {
        closePanel();
        activeInput = input;

        const rect = input.getBoundingClientRect();
        panel = document.createElement('div');
        panel.id = 'ac-arrow-panel';
        panel.style.cssText = 'position:fixed;z-index:100000;background:#141414;border:1px solid #333;' +
            'border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.6);max-height:260px;overflow-y:auto;' +
            'padding:6px;box-sizing:border-box;';
        panel.style.left = Math.max(8, rect.left) + 'px';
        panel.style.width = Math.min(rect.width, window.innerWidth - 16) + 'px';
        const below = window.innerHeight - rect.bottom;
        if (below < 180 && rect.top > below) {
            panel.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
        } else {
            panel.style.top = (rect.bottom + 6) + 'px';
        }

        const keys = Object.keys(groups);
        let count = 0;

        keys.forEach(function (groupName) {
            const items = groups[groupName];
            if (!items || !items.length) return;

            const h = document.createElement('div');
            h.textContent = groupName;
            h.style.cssText = 'padding:7px 10px;color:#00ff88;font-size:12px;font-weight:700;';
            panel.appendChild(h);

            items.forEach(function (item) {
                const name = kind === 'finance' ? String(item || '') : String(item.name || '');
                if (!name) return;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.style.cssText = 'display:block;width:100%;text-align:left;background:none;border:none;' +
                    'color:#fff;padding:9px 10px;font-size:14px;border-radius:6px;cursor:pointer;';
                btn.onmouseenter = function () { btn.style.background = '#242424'; };
                btn.onmouseleave = function () { btn.style.background = 'none'; };

                if (kind === 'finance') {
                    btn.textContent = name;
                } else {
                    const price = Number(item.price) || 0;
                    const unit = item.unit ? ' / ' + item.unit : '';
                    btn.textContent = name + (price ? ' — ' + price + ' ' + currencySymbol() + unit : '');
                }

                btn.onclick = function (e) {
                    e.stopPropagation();
                    try { onPick(item, name); } catch (err) {}
                    closePanel();
                };
                panel.appendChild(btn);
                count++;
            });
        });

        if (!count) {
            const empty = document.createElement('div');
            empty.textContent = 'Нет данных';
            empty.style.cssText = 'padding:12px;color:#777;text-align:center;';
            panel.appendChild(empty);
        }

        document.body.appendChild(panel);
    }

    function openFor(input) {
        if (input.id === 'work-name') {
            makePanel(input, workGroups(), function (item) {
                if (typeof window.applyWorkFromBase === 'function') {
                    window.applyWorkFromBase(item.name, Number(item.price) || 0, item.unit || '', item.section || '');
                } else {
                    input.value = item.name || '';
                }
            }, 'work');
        } else if (input.id === 'wh-name') {
            makePanel(input, materialGroups(), function (item) {
                if (typeof window.applyMaterialFromBase === 'function') {
                    window.applyMaterialFromBase(item.name, Number(item.price) || 0, item.unit || '',
                        Number(item.salePrice) || 0, item.category || '');
                } else {
                    input.value = item.name || '';
                }
            }, 'material');
        } else if (input.id === 'work-section') {
            let list = [];
            try {
                if (typeof loadEstimateSections === 'function') list = loadEstimateSections();
            } catch (e) { list = []; }
            makePanel(input, { 'Разделы': list }, function (item, name) {
                input.value = name;
            }, 'finance');
        } else if (input.id === 'fin-category') {
            makePanel(input, financeGroups(), function (item, name) {
                input.value = name;
                try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
            }, 'finance');
        }
    }

    function setupInput(input) {
        if (!input || input.dataset.acArrow === '1') return;
        input.dataset.acArrow = '1';
        input.removeAttribute('list');
        input.setAttribute('autocomplete', 'off');
        input.style.paddingRight = '42px';

        if (input.id === 'work-name') {
            input.oninput = null;
            const old = document.getElementById('work-name-suggestions');
            if (old) old.style.display = 'none';
        }

        const wrap = input.closest('.input-wrapper') || input.parentNode;
        if (!wrap) return;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ac-arrow';
        btn.setAttribute('aria-label', 'Показать подсказки');
        btn.textContent = '▾';
        btn.style.cssText = 'position:absolute;right:8px;top:50%;transform:translateY(-50%);' +
            'width:30px;height:30px;border:none;background:transparent;color:#888;' +
            'font-size:18px;line-height:30px;padding:0;cursor:pointer;z-index:3;';

        btn.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (panel && activeInput === input) {
                closePanel();
            } else {
                openFor(input);
            }
        };

        wrap.appendChild(btn);
    }

    function setupAll() {
        ['wh-name', 'work-name', 'work-section', 'fin-category'].forEach(function (id) {
            const input = document.getElementById(id);
            if (isVisible(input)) setupInput(input);
        });
    }

    document.addEventListener('click', function (e) {
        if (!panel) return;
        if (panel.contains(e.target)) return;
        if (e.target.closest && e.target.closest('.ac-arrow')) return;
        closePanel();
    }, true);

    window.addEventListener('resize', closePanel);
    window.addEventListener('scroll', closePanel, true);

    const mo = new MutationObserver(function () {
        ['wh-name', 'work-name', 'work-section', 'fin-category'].forEach(function (id) {
            const input = document.getElementById(id);
            if (input && input.hasAttribute('list')) input.removeAttribute('list');
        });
    });
    mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['list'] });

    document.addEventListener('DOMContentLoaded', setupAll);
    window.addEventListener('load', setupAll);
    setInterval(setupAll, 1200);
})();


/* ============================================================
   Диагностика TTS и безопасная верхняя зона
   ============================================================ */
(function () {
    'use strict';

    const started = Date.now();

    function setSafeTop() {
        // Отступ сверху оставляем системному safe-area.
        // Принудительный сдвиг на высоту статус-бара давал двойной отступ
        // на телефонах, где контент уже расположен ниже строки состояния.
    }

    function removeBanner() {
        const old = document.getElementById('tts-warning');
        if (old) old.remove();
    }

    function showBanner(status) {
        const view = document.getElementById('view-settings');
        if (!view) return;
        if (document.getElementById('tts-warning')) return;

        const box = view.querySelector('.container') || view;
        const div = document.createElement('div');
        div.id = 'tts-warning';
        div.style.cssText = 'margin:0 0 14px;padding:12px 14px;border-radius:12px;' +
            'background:rgba(255,82,82,.1);border:1px solid rgba(255,82,82,.45);' +
            'color:#ffd6d6;font-size:13px;line-height:1.45;';

        const title = document.createElement('div');
        title.style.cssText = 'font-weight:700;color:#ff8a8a;margin-bottom:4px;';
        title.textContent = status === 'no_ru'
            ? 'Русский голос не установлен'
            : 'Озвучка пока не готова';

        const text = document.createElement('div');
        text.textContent = status === 'no_ru'
            ? 'Настройка «Озвучка» включена, но в системе нет русского голоса. Установите TTS-движок и русский голос.'
            : 'Система не подтвердила готовность синтеза речи. Проверьте настройки озвучки Android.';

        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';

        const setup = document.createElement('button');
        setup.type = 'button';
        setup.textContent = 'Настроить озвучку';
        setup.style.cssText = 'padding:9px 12px;border-radius:9px;border:1px solid #ff8a8a;' +
            'background:#2a1010;color:#fff;font-size:12px;font-weight:700;';
        setup.onclick = function () {
            try {
                if (window.AndroidApp && typeof window.AndroidApp.openTtsSettings === 'function') {
                    window.AndroidApp.openTtsSettings();
                }
            } catch (e) {}
        };

        const test = document.createElement('button');
        test.type = 'button';
        test.textContent = 'Проверить голос';
        test.style.cssText = 'padding:9px 12px;border-radius:9px;border:1px solid #555;' +
            'background:#1b1b1b;color:#fff;font-size:12px;font-weight:700;';
        test.onclick = function () {
            try {
                if (window.AndroidApp && typeof window.AndroidApp.testTts === 'function') {
                    window.AndroidApp.testTts();
                }
            } catch (e) {}
        };

        row.appendChild(setup);
        row.appendChild(test);
        div.appendChild(title);
        div.appendChild(text);
        div.appendChild(row);
        box.insertBefore(div, box.firstChild);
    }

    function check() {
        setSafeTop();
        if (!window.AndroidApp || typeof window.AndroidApp.getTtsStatus !== 'function') return;

        let status = '';
        try { status = String(window.AndroidApp.getTtsStatus() || ''); } catch (e) { return; }

        if (status === 'ready') {
            removeBanner();
            return;
        }

        if (status === 'initializing' && Date.now() - started < 6000) return;

        showBanner(status === 'no_ru' ? 'no_ru' : 'not_ready');
    }

    document.addEventListener('DOMContentLoaded', function () {
        setSafeTop();
        setTimeout(check, 1200);
    });
    window.addEventListener('load', function () {
        setSafeTop();
        setTimeout(check, 800);
    });
    setInterval(check, 2500);
})();
