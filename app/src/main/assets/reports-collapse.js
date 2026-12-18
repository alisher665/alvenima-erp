/* ============================================================
   ALVENIMA ERP — reports-collapse.js
   Сворачивает фотоотчёт по дням.
   Подключать последним.
   ============================================================ */
(function () {
    'use strict';

    const DATE_RE = /(\b\d{1,2}\s+(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)[а-яё]*\s*(?:\d{4})?)|(\b\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}\b)/i;

    // Какие дни были раскрыты — сохраняем между перерисовками (фильтры,
    // добавление фото), чтобы не «схлопывать» всё заново.
    const openDays = new Set();

    function injectStyles() {
        if (document.getElementById('reports-collapse-style')) return;

        const style = document.createElement('style');
        style.id = 'reports-collapse-style';
        style.textContent = `
.report-day-header {
    cursor: pointer;
    user-select: none;
    border-radius: 8px;
    transition: background 0.2s ease;
}

.report-day-header:hover {
    background: rgba(255, 255, 255, 0.03);
}

.report-day-body {
    overflow: hidden;
    max-height: 0;
    opacity: 0;
    transform: translateY(-6px);
    transition:
        max-height 0.38s cubic-bezier(0.4, 0, 0.2, 1),
        opacity 0.28s ease,
        transform 0.32s ease;
    will-change: max-height, opacity, transform;
}

@media (prefers-reduced-motion: reduce) {
    .report-day-body {
        transition: none;
    }
}

.report-day-caret {
    display: inline-block;
    margin-left: 8px;
    font-size: 12px;
    transition: transform 0.15s ease;
}

.report-day-header.open .report-day-caret {
    transform: rotate(90deg);
}

.report-day-count {
    margin-left: 8px;
    font-size: 11px;
    opacity: 0.65;
    font-weight: 400;
}
`;
        document.head.appendChild(style);
    }

    function isDateText(el) {
        if (!el || el.nodeType !== 1) return false;
        if (el.querySelector('img')) return false;

        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text || text.length > 80) return false;

        return DATE_RE.test(text);
    }

    function isGlobalAction(el) {
        if (!el || el.nodeType !== 1) return false;

        if (el.matches('.pdf-actions, .report-actions')) return true;

        const text = (el.textContent || '').toLowerCase();

        return !el.querySelector('img') &&
            (/\bpdf\b/.test(text) ||
                text.indexOf('отправить') !== -1 ||
                text.indexOf('сохранить') !== -1 ||
                text.indexOf('загрузить ещё') !== -1);
    }

    function hasBodyWithImages(header) {
        let node = header.nextElementSibling;

        while (node) {
            if (isDateText(node)) break;
            if (isGlobalAction(node)) break;

            if (node.matches('img') || (node.querySelector && node.querySelector('img'))) {
                return true;
            }

            node = node.nextElementSibling;
        }

        return false;
    }

    function collectBody(header) {
        const nodes = [];
        let node = header.nextElementSibling;

        while (node) {
            if (isDateText(node)) break;
            if (isGlobalAction(node)) break;

            nodes.push(node);
            node = node.nextElementSibling;
        }

        return nodes;
    }

    function countImages(nodes) {
        let count = 0;

        nodes.forEach(function (node) {
            if (node.matches('img')) {
                count += 1;
            } else if (node.querySelectorAll) {
                count += node.querySelectorAll('img').length;
            }
        });

        return count;
    }

    function ensureBody(header, nodes) {
        let body = header.nextElementSibling;

        if (body && body.classList.contains('report-day-body')) return body;

        body = document.createElement('div');
        body.className = 'report-day-body';
        header.parentNode.insertBefore(body, header.nextSibling);

        nodes.forEach(function (node) {
            body.appendChild(node);
        });

        return body;
    }

    function openBody(body) {
        body.style.maxHeight = body.scrollHeight + 'px';
        body.style.opacity = '1';
        body.style.transform = 'translateY(0)';

        clearTimeout(body._reportOpenTimer);
        body._reportOpenTimer = setTimeout(function () {
            body.style.maxHeight = 'none';
        }, 400);
    }

    function closeBody(body) {
        clearTimeout(body._reportOpenTimer);

        if (!body.style.maxHeight || body.style.maxHeight === 'none') {
            body.style.maxHeight = body.scrollHeight + 'px';
            void body.offsetHeight;
        }

        body.style.maxHeight = '0px';
        body.style.opacity = '0';
        body.style.transform = 'translateY(-6px)';
    }

    function setOpen(header, body, open, animate) {
        header.classList.toggle('open', open);
        header.setAttribute('aria-expanded', String(open));
        body.setAttribute('aria-hidden', String(!open));

        if (!animate) {
            body.style.transition = 'none';
        }

        if (open) {
            openBody(body);
        } else {
            closeBody(body);
        }

        if (!animate) {
            void body.offsetHeight;
            body.style.transition = '';
        }
    }

    function enhance() {
        const view = document.getElementById('view-reports');
        if (!view) return;

        const all = Array.from(view.querySelectorAll('*'));

        all.forEach(function (header) {
            if (!isDateText(header)) return;

            if (header.dataset.reportsCollapse === '1') {
                const body = header.nextElementSibling;

                if (body && body.classList.contains('report-day-body')) {
                    const count = header.querySelector('.report-day-count');
                    if (count) count.textContent = countImages([body]) + ' фото';

                    if (header.classList.contains('open')) {
                        if (body.style.maxHeight !== 'none') {
                            body.style.maxHeight = body.scrollHeight + 'px';
                        }
                    } else {
                        closeBody(body);
                    }
                }

                return;
            }

            if (!hasBodyWithImages(header)) return;

            const nodes = collectBody(header);
            if (!nodes.length) return;

            const imageCount = countImages(nodes);
            const body = ensureBody(header, nodes);

            const dateKey = (header.textContent || '').replace(/\s+/g, ' ').trim();
            header.dataset.reportDateKey = dateKey;

            header.dataset.reportsCollapse = '1';
            header.classList.add('report-day-header');
            header.setAttribute('role', 'button');
            header.setAttribute('tabindex', '0');

            const caret = document.createElement('span');
            caret.className = 'report-day-caret';
            caret.textContent = '▸';
            header.appendChild(caret);

            const count = document.createElement('span');
            count.className = 'report-day-count';
            count.textContent = imageCount + ' фото';
            header.appendChild(count);

            // Если день был раскрыт до перерисовки — оставляем его раскрытым.
            setOpen(header, body, openDays.has(dateKey), false);

            header.addEventListener('click', function (event) {
                if (event.target.closest('button, a, input, select')) return;

                const open = !header.classList.contains('open');
                if (open) openDays.add(header.dataset.reportDateKey || '');
                else openDays.delete(header.dataset.reportDateKey || '');
                setOpen(header, body, open, true);
            });

            header.addEventListener('keydown', function (event) {
                if (event.key !== 'Enter' && event.key !== ' ') return;

                event.preventDefault();
                const open = !header.classList.contains('open');
                if (open) openDays.add(header.dataset.reportDateKey || '');
                else openDays.delete(header.dataset.reportDateKey || '');
                setOpen(header, body, open, true);
            });
        });
    }

    let scheduled = false;

    function schedule() {
        if (scheduled) return;
        scheduled = true;

        // Сворачиваем до отрисовки кадра: иначе после перерисовки галереи
        // (фильтр «Все/Сегодня/...») все фото на мгновение видны.
        var run = function () {
            scheduled = false;
            enhance();
        };

        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(run);
        } else {
            setTimeout(run, 0);
        }
    }

    injectStyles();

    const observer = new MutationObserver(schedule);

    document.addEventListener('DOMContentLoaded', function () {
        const view = document.getElementById('view-reports');
        if (view) observer.observe(view, { childList: true, subtree: true });
        setTimeout(enhance, 700);
    });

    window.addEventListener('load', function () {
        const view = document.getElementById('view-reports');
        if (view) observer.observe(view, { childList: true, subtree: true });
        setTimeout(enhance, 400);
    });

    setInterval(enhance, 2500);
})();
