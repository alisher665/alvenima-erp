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
        'price-materials': 'Справ. мат.'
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
            alert('Сканер доступен только в приложении');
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
            alert('Не удалось открыть сканер: ' + e.message);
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
