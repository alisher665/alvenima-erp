/* ============================================================
   ALVENIMA ERP — voice-context.js
   Подпись контекста внутри кнопки микрофона.
   Подключать после app.js и voice-warehouse.js.
   ============================================================ */
(function () {
    'use strict';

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
})();
