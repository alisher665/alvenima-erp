/* ============================================================
   ALVENIMA ERP — back-button.js
   Системная кнопка «Назад» и кнопки «← Назад» в приложении.
   Подключать последним, после всех модулей.
   ============================================================ */
(function () {
    'use strict';

    if (typeof window.switchView !== 'function') return;

    const originalSwitch = window.switchView;
    const stack = ['objects'];

    function currentViewId() {
        try {
            return (typeof currentView !== 'undefined' && currentView) ? currentView : 'objects';
        } catch (e) {
            return 'objects';
        }
    }

    function isVisible(el) {
        if (!el) return false;
        const st = window.getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden';
    }

    function closeTopOverlay() {
        const candidates = [
            '#sale-overlay',
            '#expense-choice',
            '#dash-journal-overlay',
            '#dash-flow-overlay',
            '#dash-picker-overlay',
            '#rep-viewer',
            '#category-modal',
            '#works-modal',
            '#materials-modal',
            '#voice-help-modal',
            '#rep-picker-modal',
            '#whWarnOverlay'
        ];

        for (let i = 0; i < candidates.length; i++) {
            const sel = candidates[i];
            const el = document.querySelector(sel);
            if (!isVisible(el)) continue;

            if (sel === '#category-modal' && typeof window.closeCategoryManager === 'function') {
                window.closeCategoryManager();
                return true;
            }
            if (sel === '#works-modal' && typeof window.closeWorksRef === 'function') {
                window.closeWorksRef();
                return true;
            }
            if (sel === '#materials-modal' && typeof window.closeMaterialsRef === 'function') {
                window.closeMaterialsRef();
                return true;
            }
            if (sel === '#voice-help-modal' && typeof window.closeVoiceHelp === 'function') {
                window.closeVoiceHelp();
                return true;
            }
            if (sel === '#rep-picker-modal' && typeof window.closeReportsPicker === 'function') {
                window.closeReportsPicker();
                return true;
            }
            if (sel === '#rep-viewer' && typeof window.closeReportViewer === 'function') {
                window.closeReportViewer();
                return true;
            }

            const btn = el.querySelector(
                '#sale-cancel, #exp-cancel, #picker-close, #flow-close, ' +
                '#dash-journal-close, #whWarnOk'
            );
            if (btn) {
                btn.click();
                return true;
            }

            el.remove();
            return true;
        }

        const core = document.querySelector('.whcore-overlay');
        if (isVisible(core)) {
            const btn = core.querySelector('#whcore-cancel, #whcore-close');
            if (btn) btn.click();
            else core.remove();
            return true;
        }

        return false;
    }

    // Закрыть любой свой диалог/лист (ops-overlay), который не попал
    // в список closeTopOverlay.
    function closeGenericOverlay() {
        const all = Array.prototype.slice.call(document.querySelectorAll('.ops-overlay'));
        const visible = all.filter(isVisible);
        if (!visible.length) return false;
        const el = visible[visible.length - 1];
        const close = el.querySelector('.ops-close');
        if (close) { close.click(); return true; }
        const cancel = el.querySelector('#whcore-cancel, #whcore-close, .ops-cancel');
        if (cancel) { cancel.click(); return true; }
        el.remove();
        return true;
    }

    // Нажать ту же «← Назад», что и на экране: она делает нужное
    // сохранение (например, касса сохраняет стол через exitTabMode).
    function clickScreenBack() {
        const v = currentViewId();
        const view = document.getElementById('view-' + v);
        if (!view) return false;
        const btn = view.querySelector('.ops-back');
        if (!btn || !isVisible(btn)) return false;
        btn.click();
        return true;
    }

    function goBack() {
        if (closeTopOverlay()) return true;
        if (closeGenericOverlay()) return true;
        if (clickScreenBack()) return true;

        if (stack.length > 1) {
            stack.pop();
            originalSwitch(stack[stack.length - 1]);
            return true;
        }

        const v = currentViewId();
        if (v !== 'objects' && v !== 'splash') {
            stack.length = 0;
            stack.push('objects');
            originalSwitch('objects');
            return true;
        }

        return false;
    }

    window.switchView = function (viewId) {
        const prev = currentViewId();
        originalSwitch(viewId);

        if (viewId !== prev) {
            const idx = stack.lastIndexOf(viewId);
            if (idx >= 0) {
                stack.length = idx + 1;
            } else {
                stack.push(viewId);
            }
        }
    };

    window.handleAndroidBack = goBack;

    /* Кнопки «← Назад» и «←» тоже идут через историю */
    document.addEventListener('click', function (e) {
        const back = e.target.closest('.back-btn, .back-link');
        if (!back) return;

        e.preventDefault();
        e.stopPropagation();
        goBack();
    }, true);

    document.addEventListener('DOMContentLoaded', function () {
        const v = currentViewId();
        if (v === 'splash' || !v) {
            stack.length = 0;
            stack.push('objects');
        } else if (stack[stack.length - 1] !== v) {
            stack.push(v);
        }
    });
})();
