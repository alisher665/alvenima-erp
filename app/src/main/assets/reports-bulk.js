/* ============================================================
   ALVENIMA ERP — reports-bulk.js
   Массовое удаление фото в фотоотчёте.
   Подключать после app.js.
   ============================================================ */
(function () {
    'use strict';

    let selectionMode = false;
    const selected = new Set();

    function tiles() {
        return Array.prototype.slice.call(
            document.querySelectorAll('#rep-gallery [onclick^="openReportViewer"]')
        );
    }

    function tileId(tile) {
        const m = /openReportViewer\((\d+)\)/.exec(tile.getAttribute('onclick') || '');
        return m ? Number(m[1]) : null;
    }

    function updateBar() {
        const bar = document.getElementById('rep-bulk-bar');
        const toggle = document.getElementById('rep-select-toggle');
        const list = tiles();

        if (toggle) {
            toggle.textContent = selectionMode ? 'Отмена' : 'Выбрать';
            toggle.style.display = list.length ? 'inline-block' : 'none';
        }

        if (!bar) return;

        if (!selectionMode) {
            bar.style.display = 'none';
            return;
        }

        bar.style.display = 'flex';

        const del = bar.querySelector('#rep-bulk-delete');
        if (del) {
            del.textContent = 'Удалить (' + selected.size + ')';
            del.disabled = selected.size === 0;
            del.style.opacity = selected.size ? '1' : '0.45';
            del.style.cursor = selected.size ? 'pointer' : 'not-allowed';
        }
    }

    function applySelection() {
        tiles().forEach(function (tile) {
            const id = tileId(tile);
            if (id === null) return;

            const isSelected = selected.has(id);

            tile.style.outline = isSelected ? '3px solid #00c2ff' : 'none';
            tile.style.outlineOffset = isSelected ? '-3px' : '';

            let mark = tile.querySelector('.rep-select-mark');

            if (isSelected && !mark) {
                mark = document.createElement('div');
                mark.className = 'rep-select-mark';
                mark.textContent = '✓';
                mark.style.cssText =
                    'position:absolute;top:6px;right:6px;width:24px;height:24px;' +
                    'border-radius:50%;background:#00c2ff;color:#001018;' +
                    'font-size:14px;font-weight:bold;display:flex;align-items:center;' +
                    'justify-content:center;z-index:2;';
                tile.appendChild(mark);
            } else if (!isSelected && mark) {
                mark.remove();
            }
        });

        updateBar();
    }

    function ensureUI() {
        const gallery = document.getElementById('rep-gallery');
        if (!gallery) return;

        if (!document.getElementById('rep-select-toggle')) {
            const btn = document.createElement('button');
            btn.id = 'rep-select-toggle';
            btn.type = 'button';
            btn.textContent = 'Выбрать';
            btn.style.cssText =
                'margin-bottom:12px;padding:9px 14px;border-radius:10px;' +
                'border:1px solid #444;background:#151515;color:#00c2ff;' +
                'font-size:13px;font-weight:700;cursor:pointer;';

            btn.addEventListener('click', function () {
                selectionMode = !selectionMode;
                selected.clear();
                applySelection();
            });

            gallery.parentNode.insertBefore(btn, gallery);
        }

        if (!document.getElementById('rep-bulk-bar')) {
            const bar = document.createElement('div');
            bar.id = 'rep-bulk-bar';
            bar.style.cssText =
                'position:fixed;left:16px;right:16px;bottom:100px;z-index:10000;' +
                'display:none;gap:8px;background:#151515;border:1px solid #333;' +
                'border-radius:14px;padding:10px;box-shadow:0 8px 30px rgba(0,0,0,.6);';

            bar.innerHTML =
                '<button id="rep-bulk-all" style="flex:0 0 auto;padding:12px 10px;' +
                    'border-radius:10px;border:1px solid #444;background:#222;color:#00c2ff;' +
                    'font-weight:700;font-size:13px;cursor:pointer;">Все</button>' +
                '<button id="rep-bulk-delete" style="flex:1;padding:12px;' +
                    'border-radius:10px;border:none;background:#ff4444;color:#fff;' +
                    'font-weight:700;font-size:14px;cursor:pointer;">Удалить</button>' +
                '<button id="rep-bulk-cancel" style="flex:1;padding:12px;' +
                    'border-radius:10px;border:1px solid #444;background:#222;' +
                    'color:#aaa;font-weight:700;font-size:14px;cursor:pointer;">Отмена</button>';

            document.body.appendChild(bar);

            bar.querySelector('#rep-bulk-all').addEventListener('click', function () {
                tiles().forEach(function (tile) {
                    const id = tileId(tile);
                    if (id !== null) selected.add(id);
                });
                applySelection();
            });

            bar.querySelector('#rep-bulk-cancel').addEventListener('click', function () {
                selectionMode = false;
                selected.clear();
                applySelection();
            });

            bar.querySelector('#rep-bulk-delete').addEventListener('click', async function () {
                if (!selected.size) return;
                if (!(await window.alvConfirm('Удалить выбранные фото (' + selected.size + ')?', { title: 'Фотоотчёты', ok: 'Удалить' }))) return;

                var removedReports = reportsData.filter(function (i) {
                    return selected.has(i.id);
                });
                if (typeof deleteReportFile === 'function') {
                    removedReports.forEach(deleteReportFile);
                }
                reportsData = reportsData.filter(function (i) {
                    return !selected.has(i.id);
                });

                persistReports();
                selected.clear();
                selectionMode = false;
                renderReports();
                logStatus('Удалено выбранных фото');
            });
        }
    }

    document.addEventListener('click', function (e) {
        if (!selectionMode) return;

        const tile = e.target.closest('#rep-gallery [onclick^="openReportViewer"]');
        if (!tile) return;

        e.preventDefault();
        e.stopPropagation();

        const id = tileId(tile);
        if (id === null) return;

        if (selected.has(id)) selected.delete(id);
        else selected.add(id);

        applySelection();
    }, true);

    const originalRender = window.renderReports;
    if (typeof originalRender === 'function') {
        window.renderReports = function () {
            originalRender.apply(this, arguments);
            ensureUI();
            applySelection();
        };
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () {
            ensureUI();
            applySelection();
        }, 400);
    });
})();
