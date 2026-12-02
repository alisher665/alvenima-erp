(function () {
    'use strict';

    function fixRows() {
        if (window.innerWidth >= 520) return;

        document.querySelectorAll('#finance-list .finance-item').forEach(function (row) {
            row.style.alignItems = 'flex-start';
            row.style.flexWrap = 'wrap';

            const content = row.children[1];
            const right = row.children[2];
            if (!content || !right) return;

            content.style.flex = '1 1 100%';
            content.style.width = '100%';
            content.style.minWidth = '0';
            content.style.overflow = 'hidden';

            const title = content.firstElementChild;
            if (title) {
                title.style.whiteSpace = 'normal';
                title.style.overflowWrap = 'anywhere';
                title.style.lineHeight = '1.25';
            }

            right.style.width = '100%';
            right.style.justifyContent = 'flex-end';
            right.style.marginTop = '6px';
            right.style.flexShrink = '0';
            right.style.whiteSpace = 'nowrap';
        });
    }

    const original = window.renderFinance;
    if (typeof original === 'function') {
        window.renderFinance = function () {
            original.apply(this, arguments);
            fixRows();
        };
    }

    document.addEventListener('DOMContentLoaded', fixRows);
    window.addEventListener('resize', fixRows);
})();
