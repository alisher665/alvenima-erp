/* ============================================================
   ALVENIMA ERP — layout-fix.js
   Привязывает стрелку, микрофон и кнопки настроек
   к центральной колонке контента.
   Подключать последним, после back-button.js.
   ============================================================ */
(function () {
    'use strict';

    // Ширина центральной колонки. По скриншотам — 550 px.
    // Если у тебя другая — поменяй только это число.
    const CONTENT_WIDTH = 550;

    function injectStyles() {
        if (document.getElementById('layout-fix-style')) return;

        const style = document.createElement('style');
        style.id = 'layout-fix-style';
        style.textContent = `
@media (min-width: 700px) {
    #view-home .back-link {
        position: fixed !important;
        top: 20px !important;
        left: calc(50% - var(--app-col, 550px) / 2) !important;
        z-index: 900;
    }
}
`;
        document.head.appendChild(style);
    }

    function contentBox() {
        const vw = window.innerWidth;
        const col = vw < 700 ? vw : Math.min(CONTENT_WIDTH, vw - 24);
        return {
            left: (vw - col) / 2,
            right: (vw + col) / 2,
            width: col
        };
    }

    function fixSettingsButtons() {
        const box = contentBox();

        const settings = document.getElementById('view-settings');
        if (settings) settings.style.paddingBottom = '150px';

        document.querySelectorAll('button, .btn, a, [onclick], [class*="save"], [class*="backup"]')
            .forEach(function (el) {
                const text = (el.textContent || '').trim().toUpperCase();

                const isSave = text.indexOf('СОХРАНИТЬ НАСТРОЙКИ') !== -1;
                const isBackup = text.indexOf('СОЗДАТЬ БЭКАП') !== -1;

                if (!isSave && !isBackup) return;

                el.style.width = '100%';
                el.style.maxWidth = box.width + 'px';
                el.style.marginLeft = 'auto';
                el.style.marginRight = 'auto';
                el.style.display = 'block';
                el.style.boxSizing = 'border-box';

                if (window.getComputedStyle(el).position === 'fixed') {
                    el.style.left = '50%';
                    el.style.right = 'auto';
                    el.style.transform = 'translateX(-50%)';
                }
            });
    }

    function fixMic() {
        const mic = document.getElementById('floating-mic');
        if (!mic || mic.offsetWidth === 0) return;

        const box = contentBox();
        const rect = mic.getBoundingClientRect();

        let x = rect.left;
        let y = rect.top;

        const minX = box.left + 12;
        const maxX = box.right - mic.offsetWidth - 12;
        const minY = 20;
        const maxY = window.innerHeight - mic.offsetHeight - 20;

        if (maxX >= minX) x = Math.max(minX, Math.min(maxX, x));
        if (maxY >= minY) y = Math.max(minY, Math.min(maxY, y));

        mic.style.left = x + 'px';
        mic.style.top = y + 'px';
        mic.style.right = 'auto';
        mic.style.bottom = 'auto';
    }

    function fixLayout() {
        const box = contentBox();

        document.documentElement.style.setProperty('--app-col', box.width + 'px');

        fixSettingsButtons();
        fixMic();
    }

    function schedule() {
        requestAnimationFrame(function () {
            requestAnimationFrame(fixLayout);
        });
    }

    injectStyles();

    const originalSwitch = window.switchView;

    if (typeof originalSwitch === 'function') {
        window.switchView = function () {
            originalSwitch.apply(this, arguments);
            setTimeout(schedule, 80);
        };
    }

    window.addEventListener('resize', schedule);

    window.addEventListener('orientationchange', function () {
        setTimeout(schedule, 350);
    });

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(fixLayout, 500);
    });

    window.addEventListener('load', function () {
        setTimeout(fixLayout, 300);
    });
})();
