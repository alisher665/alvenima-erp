/* ============================================================
   ALVENIMA ERP — app.js (clean build)
   Часть 1: ядро, состояние, объекты, навигация, микрофон
   ============================================================ */

/* ---------- Сообщение при переполнении памяти ----------
   localStorage вмещает около 5 МБ. Если запись не прошла из-за нехватки
   места, показываем понятное сообщение, а не теряем данные молча. */
(function () {
    if (typeof Storage === 'undefined') return;
    var nativeSetItem = Storage.prototype.setItem;
    var lastWarnAt = 0;
    Storage.prototype.setItem = function (key, value) {
        try {
            nativeSetItem.call(this, key, value);
        } catch (e) {
            var isQuota = e && (e.name === 'QuotaExceededError' ||
                e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
                e.code === 22 || e.code === 1014);
            if (isQuota && Date.now() - lastWarnAt > 15000) {
                lastWarnAt = Date.now();
                var text = 'Не сохранено: память приложения заполнена. '
                    + 'Удалите лишние фото в фотоотчёте или сделайте резервную копию.';
                if (typeof window.alvAlert === 'function') {
                    try { window.alvAlert(text, { title: 'Память заполнена', danger: true }); } catch (e2) {}
                } else {
                    try { alert(text); } catch (e2) {}
                }
            }
            throw e;
        }
    };
})();

/* ---------- Валюта (единая точка) ---------- */
const CURRENCY_LABELS = {
    RUB: '₽', KZT: '₸', UZS: 'сум', UAH: '₴', USD: '$', EUR: '€'
};

function currencySymbol() {
    try {
        if (typeof window.getCurrencySymbol === 'function') return window.getCurrencySymbol();
    } catch (e) {}
    const sel = document.getElementById('set-currency');
    const code = (sel && sel.value) || (settings && settings.currency) || 'RUB';
    return CURRENCY_LABELS[code] || '₽';
}

const UNIT_PLURALS = {
    'мешок': ['мешок', 'мешка', 'мешков'],
    'рулон': ['рулон', 'рулона', 'рулонов'],
    'литр': ['литр', 'литра', 'литров'],
    'тонна': ['тонна', 'тонны', 'тонн'],
    'упаковка': ['упаковка', 'упаковки', 'упаковок'],
    'ведро': ['ведро', 'ведра', 'ведер'],
    'банка': ['банка', 'банки', 'банок']
};

const TTS_UNIT_PATTERNS = [
    { re: /(\d+(?:[.,]\d+)?)\s*(?:меш\.?|мешок|мешка|мешков)(?=$|[^а-яёa-z])/gi, forms: ['мешок', 'мешка', 'мешков'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:рул\.?|рулон|рулона|рулонов)(?=$|[^а-яёa-z])/gi, forms: ['рулон', 'рулона', 'рулонов'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:л\.|литр|литра|литров)(?=$|[^а-яёa-z])/gi, forms: ['литр', 'литра', 'литров'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:уп\.|упаковка|упаковки|упаковок)(?=$|[^а-яёa-z])/gi, forms: ['упаковка', 'упаковки', 'упаковок'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:кг|килограмм|килограмма|килограммов)(?=$|[^а-яёa-z])/gi, forms: ['килограмм', 'килограмма', 'килограммов'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:г|грамм|грамма|граммов)(?=$|[^а-яёa-z])/gi, forms: ['грамм', 'грамма', 'граммов'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:т|тонна|тонны|тонн)(?=$|[^а-яёa-z])/gi, forms: ['тонна', 'тонны', 'тонн'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:шт\.?|штука|штуки|штук)(?=$|[^а-яёa-z])/gi, forms: ['штука', 'штуки', 'штук'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:компл\.?|комплект|комплекта|комплектов)(?=$|[^а-яёa-z])/gi, forms: ['комплект', 'комплекта', 'комплектов'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:лист|листа|листов)(?=$|[^а-яёa-z])/gi, forms: ['лист', 'листа', 'листов'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:ведро|ведра|ведер)(?=$|[^а-яёa-z])/gi, forms: ['ведро', 'ведра', 'ведер'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:банка|банки|банок)(?=$|[^а-яёa-z])/gi, forms: ['банка', 'банки', 'банок'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:м2|м²|кв\.?\s*м\.?)(?=$|[^а-яёa-z])/gi, forms: ['квадратный метр', 'квадратных метра', 'квадратных метров'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:м3|м³)(?=$|[^а-яёa-z])/gi, forms: ['кубический метр', 'кубических метра', 'кубических метров'] },
    { re: /(\d+(?:[.,]\d+)?)\s*(?:м\.\s*п\.?|пог\.?\s*м\.?|пг\.м)(?=$|[^а-яёa-z])/gi, forms: ['погонный метр', 'погонных метра', 'погонных метров'] },
    { re: /(\d+(?:[.,]\d+)?)\s*м\.(?=$|[^а-яёa-z])/gi, forms: ['метр', 'метра', 'метров'] }
];

function detectUnitFromText(text) {
    const tokens = String(text || '').toLowerCase().replace(/ё/g, 'е')
        .replace(/[^а-я0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

    const has = function (arr) {
        return tokens.some(function (t) { return arr.indexOf(t) !== -1; });
    };

    const T_M2 = ['квадрат', 'квадратов', 'квадрата', 'квадратный', 'квадратных', 'квадратную', 'кв', 'кв.', 'кв.м', 'кв.м.', 'м2', 'м²'];
    const T_MP = ['метр', 'метров', 'метра', 'погонный', 'погонных', 'погон', 'м.п.', 'м.п', 'мп', 'м', 'пг', 'пгм', 'пог', 'пог.м', 'погм'];
    const T_PCS = ['штук', 'штука', 'штуки', 'штуку', 'шт', 'шт.'];
    const T_SET = ['комплект', 'комплекта', 'комплектов', 'компл', 'компл.'];
    const T_BAG = ['мешок', 'мешка', 'мешков', 'мешки', 'мешке', 'мешком'];
    const T_ROLL = ['рулон', 'рулона', 'рулонов', 'рулоны', 'рулоне'];
    const T_L = ['литр', 'литра', 'литров', 'литры', 'л'];
    const T_KG = ['кг', 'килограмм', 'килограмма', 'килограммов', 'кило'];
    const T_TON = ['тонна', 'тонны', 'тонн', 'тонну'];
    const T_PACK = ['упаковка', 'упаковки', 'упаковок', 'пачка', 'пачки', 'пачек', 'уп'];
    const T_BUCKET = ['ведро', 'ведра', 'ведер', 'ведром'];
    const T_CAN = ['банка', 'банки', 'банок', 'банку'];

    if (has(T_M2)) return 'м²';
    if (has(T_MP)) return 'м.п.';
    if (has(T_PCS)) return 'шт.';
    if (has(T_SET)) return 'компл.';
    if (has(T_BAG)) return 'мешок';
    if (has(T_ROLL)) return 'рулон';
    if (has(T_L)) return 'литр';
    if (has(T_KG)) return 'кг';
    if (has(T_TON)) return 'тонна';
    if (has(T_PACK)) return 'упаковка';
    if (has(T_BUCKET)) return 'ведро';
    if (has(T_CAN)) return 'банка';
    return null;
}

function ruPlural(qty, forms) {
    const n = Math.abs(Number(qty) || 0);
    const a = n % 100;
    const b = n % 10;

    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
}

function unitLabel(unit, qty) {
    const forms = UNIT_PLURALS[unit];
    if (!forms) return unit;
    return ruPlural(qty, forms);
}

const ESTIMATE_UNITS = ['м²', 'м.п.', 'шт.'];

function setEstimateUnit(select, unit) {
    if (!select || !unit) return;
    const value = String(unit);
    if (!select.querySelector('option[value="' + value.replace(/"/g, '\\"') + '"]')) {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value;
        select.appendChild(opt);
    }
    select.value = value;
}

function updateCurrencySymbols() {
    const sym = currencySymbol();
    document.querySelectorAll('.cur-symbol').forEach(el => el.textContent = sym);
}

/* ---------- Текущий объект ---------- */
function finCurObjectId() {
    return (typeof currentObject !== 'undefined' && currentObject) ? currentObject : null;
}

/* ---------- FIX: выносим вложенные экраны на верхний уровень ---------- */
document.querySelectorAll('[id^="view-"] [id^="view-"]').forEach(function (nested) {
    document.body.appendChild(nested);
});

/* Микрофон тоже выносим на body, иначе он прячется вместе с #view-home */
(function () {
    const mic = document.getElementById('floating-mic');
    if (mic) document.body.appendChild(mic);
})();

/* ---------- DOM / состояние ---------- */
const statusDiv = document.getElementById('status');
let isRecording = false;
let worksRefQuery = '';
let materialsRefQuery = '';
let currentMicMode = 'splash';
let awaitingConfirm = false;
let pendingDeleteAction = null;
let wasRecordingBeforeTts = false;
let pendingItemId = null;
let currentView = null;
let warehouseFilterMode = 'all';
let editingWarehouseId = null;
let editingFinanceId = null;
let awaitingWhCategoryName = false;
let awaitingWhCategory = null;

const openAccordions = {
    smeta: new Set(),
    finance: new Set(),
    diary: new Set(),
    warehouse: new Set()
};

function clearAccordionState(screen) {
    if (openAccordions[screen]) openAccordions[screen].clear();
}

function logStatus(msg) {
    if (statusDiv) {
        statusDiv.innerText = msg;
        statusDiv.style.display = 'block';
    }
}

const MONTH_NAMES = { "01":"Январь","02":"Февраль","03":"Март","04":"Апрель","05":"Май","06":"Июнь","07":"Июль","08":"Август","09":"Сентябрь","10":"Октябрь","11":"Ноябрь","12":"Декабрь" };

/* ---------- Хранилище ---------- */
let objectsList   = JSON.parse(localStorage.getItem('my_objects')) || [];
let currentObject = localStorage.getItem('current_object') || '';
let settings      = JSON.parse(localStorage.getItem('my_settings')) || { company: '', phone: '', currency: 'RUB' };

let currentEstimate = [];
let financeData     = [];
let diaryData       = [];
let remindersData   = [];
let warehouseData   = [];
let priceWorks      = [];
let priceMaterials  = [];
let reportsData     = [];
// Кэш картинок фотоотчётов (dataURL): держим только последние
// REPORT_IMAGE_CACHE_LIMIT штук, чтобы не копить память за весь запуск.
let reportImageCache = {};
let reportImageCacheOrder = [];
const REPORT_IMAGE_CACHE_LIMIT = 24;
let reportsSelectMode = false;
let reportsSelected = new Set();

function getStorageKey(baseName) {
    let obj = currentObject ? currentObject : 'default';
    const scoped = ['warehouse', 'wh_ops', 'movements', 'finance', 'catalog', 'price_materials', 'retail_receipts', 'retail_open_tabs', 'retail_shifts', 'finance_cat_types',
        'wh_categories', 'wh_categories_seeded', 'suppliers', 'supplier_ops', 'safe_transfers', 'finance_subcats', 'finance_accounts_v2', 'staff'];
    let mode = 'foreman';
    if (scoped.indexOf(baseName) !== -1) {
        try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}
        const scopedKey = obj + '_' + baseName + '__' + mode;
        // Разовая миграция: раньше эти данные были общими для всех режимов.
        // Переносим их в текущий режим, чтобы остальные начали с чистого листа.
        try {
            const legacyKey = obj + '_' + baseName;
            const legacy = localStorage.getItem(legacyKey);
            if (legacy !== null && localStorage.getItem(scopedKey) === null) {
                localStorage.setItem(scopedKey, legacy);
                localStorage.removeItem(legacyKey);
            }
        } catch (e) {}
        return scopedKey;
    }
    return obj + '_' + baseName;
}

// Служебные ключи лицензии не участвуют в бэкапах и не удаляются
// вместе с объектами или очисткой данных.
function isLicenseStorageKey(key) {
    if (typeof window.isAlvenimaLicenseKey === 'function') {
        return window.isAlvenimaLicenseKey(key);
    }
    return key === 'alvenima_license_v1' || key === 'alvenima_install_id';
}

function renameObjectData(oldName, newName) {
    if (!oldName || oldName === newName) return;
    const oldPrefix = oldName + '_';
    const newPrefix = newName + '_';
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
    keys.forEach(key => {
        if (isLicenseStorageKey(key)) return;
        if (key.startsWith(oldPrefix)) {
            const value = localStorage.getItem(key);
            localStorage.removeItem(key);
            localStorage.setItem(newPrefix + key.slice(oldPrefix.length), value);
        }
    });
    objectsList = objectsList.map(n => n === oldName ? newName : n);
    localStorage.setItem('my_objects', JSON.stringify(objectsList));
    if (currentObject === oldName) {
        currentObject = newName;
        localStorage.setItem('current_object', newName);
    }
}

/* ---------- Настройки (единая модель: my_settings) ---------- */
function updateTtsHint() {
    const hint = document.getElementById('tts-hint');
    const cb = document.getElementById('setting-tts');
    if (!hint || !cb) return;
    hint.textContent = cb.checked
        ? 'Приложение называет записанное вслух'
        : 'Только вибрация: один толчок — сохранено, два — ошибка';
}

window.applyPocketMode = function (on) {
    try {
        if (window.AndroidApp && window.AndroidApp.setPocketMode) {
            window.AndroidApp.setPocketMode(!!on);
        }
        if (window.AndroidApp && window.AndroidApp.setScreenBrightness) {
            window.AndroidApp.setScreenBrightness(on ? 0.1 : -1);
        }
    } catch (e) {}

    let ov = document.getElementById('pocket-overlay');

    if (!on) {
        if (ov) ov.remove();
        document.body.style.overflow = '';
        return;
    }

    document.body.style.overflow = 'hidden';

    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'pocket-overlay';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:99999;' +
            'display:flex;flex-direction:column;align-items:center;justify-content:flex-start;' +
            'padding:40px 20px;box-sizing:border-box;';

        ov.innerHTML =
            '<div style="color:#00c2ff;font-size:14px;letter-spacing:1px;">🔒 КАРМАННЫЙ РЕЖИМ</div>' +
            '<div id="pocket-sub" style="color:#777;font-size:12px;margin-top:8px;text-align:center;"></div>' +
            '<button id="pocket-unlock" style="margin-top:30px;padding:14px 28px;border-radius:12px;' +
                'border:1px solid #444;background:#151515;color:#aaa;font-size:14px;cursor:pointer;">' +
                'Удерживайте 1,5 сек</button>';

        document.body.appendChild(ov);

        ov.addEventListener('touchstart', function () {
            try {
                if (window.AndroidApp && window.AndroidApp.setScreenBrightness) {
                    window.AndroidApp.setScreenBrightness(0.6);
                }
            } catch (e) {}

            if (ov._dimTimer) clearTimeout(ov._dimTimer);
            ov._dimTimer = setTimeout(function () {
                if (!settings.pocketMode) return;
                try {
                    if (window.AndroidApp && window.AndroidApp.setScreenBrightness) {
                        window.AndroidApp.setScreenBrightness(0.1);
                    }
                } catch (e) {}
            }, 4000);
        }, { passive: true });

        const btn = ov.querySelector('#pocket-unlock');
        let armTimer = null;
        let armed = false;

        const resetBtn = function () {
            armed = false;
            if (armTimer) clearTimeout(armTimer);
            armTimer = null;
            btn.textContent = 'Удерживайте 1,5 сек';
            btn.style.borderColor = '#444';
            btn.style.color = '#aaa';
        };

        btn.addEventListener('touchstart', function (e) {
            e.preventDefault();
            resetBtn();
            btn.textContent = 'Держите...';
            armTimer = setTimeout(function () {
                armed = true;
                btn.textContent = 'Отпустите';
                btn.style.borderColor = '#00c2ff';
                btn.style.color = '#00c2ff';
            }, 1500);
        }, { passive: false });

        btn.addEventListener('touchend', function (e) {
            e.preventDefault();
            if (armTimer) clearTimeout(armTimer);
            if (armed) {
                if (typeof window.onPocketKeyUnlock === 'function') {
                    window.onPocketKeyUnlock();
                }
            } else {
                resetBtn();
            }
        }, { passive: false });

        btn.addEventListener('touchcancel', resetBtn);
    }

    const sub = document.getElementById('pocket-sub');
    if (sub) {
        sub.textContent = settings.ttsEnabled === false
            ? 'Подтверждения — вибрацией'
            : 'Ответы голосом';
    }
};

window.onPocketKeyUnlock = function () {
    settings.pocketMode = false;
    localStorage.setItem('my_settings', JSON.stringify(settings));

    const cb = document.getElementById('setting-pocket-mode');
    if (cb) cb.checked = false;

    window.applyPocketMode(false);

    statusDiv.innerText = '🔓 Карманный режим выключен';
    speak('Разблокировано');
};

window.saveSettings = function () {
    settings.company  = document.getElementById('set-company').value;
    settings.phone    = document.getElementById('set-phone').value;
    settings.currency = document.getElementById('set-currency').value;

    const autosaveCb = document.getElementById('setting-autosave');
    if (autosaveCb) settings.autosave = autosaveCb.checked;

    const syncCb = document.getElementById('setting-link-wh');
    if (syncCb) settings.linkWarehouseToFinance = syncCb.checked;

    const gateCb = document.getElementById('setting-voice-gate');
    if (gateCb) settings.voiceGate = gateCb.checked;

    const pocketCb = document.getElementById('setting-pocket-mode');
    if (pocketCb) settings.pocketMode = pocketCb.checked;

    const ttsCb = document.getElementById('setting-tts');
    if (ttsCb) settings.ttsEnabled = ttsCb.checked;

    localStorage.setItem('my_settings', JSON.stringify(settings));
    updateCurrencySymbols();

    if (statusDiv) {
        statusDiv.innerText = 'Настройки сохранены!';
        statusDiv.style.color = 'lightgreen';
        setTimeout(() => { statusDiv.innerText = ''; }, 2000);
    }
};

/* ---------- Печать чеков на Bluetooth-принтере ---------- */
function getPrinterAddress() {
    try { return String(localStorage.getItem('printer_address') || '').trim(); } catch (e) { return ''; }
}
function getPrinterWidth() {
    try { return Number(localStorage.getItem('printer_width')) === 80 ? 80 : 58; } catch (e) { return 58; }
}
function savePrinterChoice() {
    const sel = document.getElementById('set-printer');
    if (!sel) return;
    try {
        if (sel.value) {
            const opt = sel.options[sel.selectedIndex];
            localStorage.setItem('printer_address', sel.value);
            localStorage.setItem('printer_name', opt ? String(opt.textContent || '') : '');
        } else {
            localStorage.removeItem('printer_address');
            localStorage.removeItem('printer_name');
        }
    } catch (e) {}
}
function savePrinterWidth() {
    const sel = document.getElementById('set-printer-width');
    if (sel) { try { localStorage.setItem('printer_width', sel.value); } catch (e) {} }
}
function doRefreshPrinterList() {
    const sel = document.getElementById('set-printer');
    if (!sel) return;
    if (!window.AndroidApp || typeof window.AndroidApp.listPairedPrinters !== 'function') {
        sel.innerHTML = '<option value="">Печать доступна только в приложении</option>';
        return;
    }
    let list = [];
    try { list = JSON.parse(window.AndroidApp.listPairedPrinters() || '[]'); } catch (e) { list = []; }
    const cur = getPrinterAddress();
    let savedName = '';
    try { savedName = String(localStorage.getItem('printer_name') || ''); } catch (e) {}
    let html = '<option value="">— не выбран —</option>';
    (Array.isArray(list) ? list : []).forEach(function (p) {
        const addr = String(p.address || '');
        const name = String(p.name || addr);
        if (!addr) return;
        html += '<option value="' + escapeHtml(addr) + '">' + escapeHtml(name) + '</option>';
    });
    const hasCur = (Array.isArray(list) ? list : []).some(function (p) { return String(p.address || '') === cur; });
    if (cur && !hasCur) {
        html += '<option value="' + escapeHtml(cur) + '">' + escapeHtml(savedName || cur) + '</option>';
    }
    sel.innerHTML = html;
    if (cur) sel.value = cur;
}
window.refreshPrinterList = function () {
    if (window.AndroidApp && typeof window.AndroidApp.requestBluetoothPermission === 'function') {
        window.AndroidApp.requestBluetoothPermission();
    }
    setTimeout(doRefreshPrinterList, 600);
};
var printerPendingAction = null;
function printerHasPermission() {
    try {
        if (!window.AndroidApp || typeof window.AndroidApp.getPrinterDiagnostics !== 'function') return true;
        const d = JSON.parse(window.AndroidApp.getPrinterDiagnostics() || '{}');
        return d.permission !== false;
    } catch (e) { return true; }
}
window.ensurePrinterPermission = function (action) {
    if (typeof action !== 'function') return;
    if (printerHasPermission()) { action(); return; }
    printerPendingAction = action;
    if (window.AndroidApp && typeof window.AndroidApp.requestBluetoothPermission === 'function') {
        window.AndroidApp.requestBluetoothPermission();
    } else {
        printerPendingAction = null;
        action();
    }
};
window.onBluetoothPermissionResult = function (ok) {
    if (ok) {
        setTimeout(doRefreshPrinterList, 300);
        const act = printerPendingAction;
        printerPendingAction = null;
        if (act) setTimeout(act, 350);
    } else {
        printerPendingAction = null;
        window.alvAlert('Без разрешения Bluetooth печать невозможна. Разрешите доступ в настройках телефона или нажмите «Обновить».', { title: 'Принтер' });
    }
    refreshPrinterDiagnostics();
};
window.sanitizePrinterText = function (text) {
    const map = {
        '₸': 'тг', '₴': 'грн', '€': 'евро', '−': '-',
        'ә': 'а', 'Ә': 'А', 'ғ': 'г', 'Ғ': 'Г', 'қ': 'к', 'Қ': 'К',
        'ң': 'н', 'Ң': 'Н', 'ө': 'о', 'Ө': 'О', 'ұ': 'у', 'Ұ': 'У',
        'ү': 'у', 'Ү': 'У', 'һ': 'х', 'Һ': 'Х', 'і': 'и', 'І': 'И',
        'ї': 'и', 'Ї': 'И', 'є': 'е', 'Є': 'Е', 'ґ': 'г', 'Ґ': 'Г',
        'ў': 'у', 'Ў': 'У'
    };
    return String(text == null ? '' : text)
        .replace(/\u00A0/g, ' ')
        .replace(/₽/g, 'руб.')
        .replace(/№/g, 'N')
        .replace(/×/g, 'x')
        .replace(/[«»]/g, '"')
        .replace(/…/g, '...')
        .replace(/[—–]/g, '-')
        .replace(/·/g, '|')
        .replace(/[₸₴€−әӘғҒқҚңҢөӨұҰүҮһҺіІїЇєЄґҐўЎ]/g, function (ch) { return map[ch] || ch; })
        .replace(/[^\x20-\x7E\u0400-\u04FF\n\r\t]/g, '');
};
window.wrapPrinterText = function (text, width) {
    width = Number(width) > 0 ? Number(width) : 32;
    const out = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach(function (line) {
        if (line.length <= width) { out.push(line); return; }
        let cur = '';
        line.split(/\s+/).forEach(function (word) {
            while (word.length > width) {
                if (cur) { out.push(cur); cur = ''; }
                out.push(word.slice(0, width));
                word = word.slice(width);
            }
            if (!cur) cur = word;
            else if ((cur + ' ' + word).length <= width) cur += ' ' + word;
            else { out.push(cur); cur = word; }
        });
        if (cur) out.push(cur);
    });
    return out.join('\n');
};
window.testPrinter = function () {
    const addr = getPrinterAddress();
    if (!addr) {
        window.alvAlert('Сначала выберите принтер и нажмите «Обновить».', { title: 'Принтер' });
        return;
    }
    if (!window.AndroidApp || typeof window.AndroidApp.printReceipt !== 'function') {
        window.alvAlert('Печать доступна только в приложении.', { title: 'Принтер' });
        return;
    }
    const send = function () {
        const text = 'ALVENIMA\nТЕСТ ПЕЧАТИ\n' + new Date().toLocaleString('ru-RU') + '\n\nПринтер подключён.';
        const width = getPrinterWidth() === 80 ? 48 : 32;
        window.AndroidApp.printReceipt(
            window.wrapPrinterText(window.sanitizePrinterText(text), width), addr);
    };
    if (typeof window.ensurePrinterPermission === 'function') window.ensurePrinterPermission(send);
    else send();
};

function printerLastResult() {
    try { return JSON.parse(localStorage.getItem('printer_last_result') || 'null'); } catch (e) { return null; }
}
let printerDiagShowList = false;

function refreshPrinterDiagnostics() {
    const box = document.getElementById('printer-diag');
    if (!box || box.style.display === 'none') return;
    if (!window.AndroidApp || typeof window.AndroidApp.getPrinterDiagnostics !== 'function') {
        box.innerHTML = '<div style="color:#ff9b9b;">Диагностика появится после пересборки APK.</div>';
        return;
    }
    let d = {};
    try { d = JSON.parse(window.AndroidApp.getPrinterDiagnostics() || '{}'); } catch (e) { d = { error: e.message }; }
    const last = printerLastResult();
    let savedName = '';
    try { savedName = String(localStorage.getItem('printer_name') || ''); } catch (e) {}
    const addr = getPrinterAddress();
    const btText = d.available === false ? 'нет адаптера' : (d.enabled ? 'включён' : 'выключен');
    const btColor = (d.available === false || !d.enabled) ? '#ff6b6b' : '#00ff88';
    const rows = [
        ['Android', 'API ' + String(d.sdk || '—'), '#ffffff'],
        ['Ширина бумаги', getPrinterWidth() + ' мм', '#ffffff'],
        ['Bluetooth', btText, btColor],
        ['Разрешение', d.permission ? 'выдано' : 'не выдано', d.permission ? '#00ff88' : '#ff6b6b'],
        ['Спарено устройств', String(d.pairedCount || 0), '#ffffff'],
        ['Выбранный принтер', addr ? (savedName || addr) : 'не выбран', addr ? '#ffffff' : '#ffd54a'],
        ['Последняя печать', last ? (last.ok ? 'успешно' : 'ошибка: ' + String(last.message || '')) : 'ещё не было',
            last ? (last.ok ? '#00ff88' : '#ff6b6b') : '#8a949c']
    ];
    let html = rows.map(function (r) {
        return '<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid #242424;">' +
            '<span style="color:#8a949c;">' + escapeHtml(r[0]) + '</span>' +
            '<b style="color:' + r[2] + ';text-align:right;overflow-wrap:anywhere;">' + escapeHtml(r[1]) + '</b></div>';
    }).join('');
    const paired = Array.isArray(d.paired) ? d.paired : [];
    if (paired.length) {
        html += '<button type="button" id="printer-diag-toggle" style="width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid #2e4a5a;background:#12212a;color:#9fe8ff;font-size:12px;font-weight:700;cursor:pointer;">' +
            (printerDiagShowList ? 'Скрыть список' : 'Показать список (' + paired.length + ')') + '</button>';
        if (printerDiagShowList) {
            html += '<div style="margin-top:6px;color:#8a949c;text-transform:uppercase;font-size:10px;letter-spacing:.5px;">Спаренные</div>' +
                paired.map(function (p) {
                    return '<div style="padding:3px 0;overflow-wrap:anywhere;">• ' + escapeHtml(p.name || p.address || '') +
                        ' <span style="color:#667;">' + escapeHtml(p.address || '') + '</span></div>';
                }).join('');
        }
    }
    if (d.error) {
        html += '<div style="margin-top:8px;color:#ff9b9b;">Ошибка диагностики: ' + escapeHtml(d.error) + '</div>';
    }
    box.innerHTML = html;
    const toggle = box.querySelector('#printer-diag-toggle');
    if (toggle) {
        toggle.onclick = function () {
            printerDiagShowList = !printerDiagShowList;
            refreshPrinterDiagnostics();
        };
    }
}
window.showPrinterDiagnostics = function () {
    const box = document.getElementById('printer-diag');
    if (!box) return;
    printerDiagShowList = false;
    box.style.display = 'block';
    refreshPrinterDiagnostics();
};
window.refreshPrinterDiagnostics = refreshPrinterDiagnostics;
window.onPrinterResult = function (ok, message) {
    try {
        localStorage.setItem('printer_last_result', JSON.stringify({
            ok: !!ok, message: String(message || ''), ts: Date.now()
        }));
    } catch (e) {}
    refreshPrinterDiagnostics();
    if (typeof window.onReceiptPrintResult === 'function') {
        const cb = window.onReceiptPrintResult;
        window.onReceiptPrintResult = null;
        try { cb(!!ok, String(message || '')); } catch (e) {}
    }
};

function loadSettingsUI() {
    document.getElementById('set-company').value = settings.company || '';
    document.getElementById('set-phone').value = settings.phone || '';
    const printerSel = document.getElementById('set-printer');
    if (printerSel) {
        printerSel.onchange = savePrinterChoice;
        const savedPrinter = getPrinterAddress();
        if (savedPrinter) {
            let savedName = '';
            try { savedName = String(localStorage.getItem('printer_name') || ''); } catch (e) {}
            printerSel.innerHTML = '<option value="' + escapeHtml(savedPrinter) + '">' +
                escapeHtml(savedName || savedPrinter) + '</option>';
        }
        setTimeout(doRefreshPrinterList, 200);
    }
    const printerWidthSel = document.getElementById('set-printer-width');
    if (printerWidthSel) {
        printerWidthSel.value = String(getPrinterWidth());
        printerWidthSel.onchange = savePrinterWidth;
    }
    const curSel = document.getElementById('set-currency');
    if (curSel) {
        const val = settings.currency || 'RUB';
        curSel.value = Array.from(curSel.options).some(o => o.value === val) ? val : 'RUB';
    }
    const autosaveCb = document.getElementById('setting-autosave');
    if (autosaveCb) autosaveCb.checked = settings.autosave || false;

    const gateCb = document.getElementById('setting-voice-gate');
    if (gateCb) {
        gateCb.checked = settings.voiceGate || false;
        if (!gateCb.dataset.bound) {
            gateCb.dataset.bound = '1';
            gateCb.addEventListener('change', function () {
                settings.voiceGate = this.checked;
                localStorage.setItem('my_settings', JSON.stringify(settings));
                statusDiv.innerText = this.checked ? '🎙 Голосовой шлюз включён' : '🎙 Голосовой шлюз выключен';
                setTimeout(() => { statusDiv.innerText = ''; }, 2000);
            });
        }
    }

    const pocketCb = document.getElementById('setting-pocket-mode');
    if (pocketCb) {
        pocketCb.checked = settings.pocketMode || false;
        if (!pocketCb.dataset.bound) {
            pocketCb.dataset.bound = '1';
            pocketCb.addEventListener('change', function () {
                settings.pocketMode = this.checked;
                localStorage.setItem('my_settings', JSON.stringify(settings));
                window.applyPocketMode(this.checked);
                statusDiv.innerText = this.checked ? '📵 Карманный режим включён' : '📵 Карманный режим выключен';
                setTimeout(() => { statusDiv.innerText = ''; }, 2000);
            });
        }
    }

    const ttsCb = document.getElementById('setting-tts');
    if (ttsCb) {
        ttsCb.checked = settings.ttsEnabled !== false;
        updateTtsHint();
        if (!ttsCb.dataset.bound) {
            ttsCb.dataset.bound = '1';
            ttsCb.addEventListener('change', function () {
                settings.ttsEnabled = this.checked;
                localStorage.setItem('my_settings', JSON.stringify(settings));
                updateTtsHint();
                if (settings.pocketMode) window.applyPocketMode(true);
                statusDiv.innerText = this.checked
                    ? '🔊 Озвучка включена'
                    : '🔇 Озвучка выключена. Подтверждения — вибрацией';
                setTimeout(() => { statusDiv.innerText = ''; }, 2500);
                try {
                    if (window.AndroidApp && window.AndroidApp.vibrate) {
                        window.AndroidApp.vibrate(this.checked ? 25 : 60);
                    }
                } catch (e) {}
            });
        }
    }

    const appVersionEl = document.getElementById('app-version-label');
    if (appVersionEl) {
        let appVer = '';
        try {
            if (window.AndroidApp && typeof window.AndroidApp.getAppVersion === 'function') {
                appVer = String(window.AndroidApp.getAppVersion() || '');
            }
        } catch (e) {}
        appVersionEl.textContent = appVer || '—';
    }
    if (typeof loadLogo === 'function') loadLogo();
    updateCurrencySymbols();

    if (settings.pocketMode === true) window.applyPocketMode(true);
}

/* ---------- Компоненты (модели) ---------- */
const DEFAULT_COMPONENTS = [
    {
        id: 'vosk-ru',
        title: 'Русская модель — малая',
        description: '45 МБ · быстрая, для команд',
        size: 87100000,
        version: '0.22',
        state: 'builtin'
    },
];

let componentsState = [];

function componentMb(bytes) {
    return Math.max(1, Math.round(Number(bytes || 0) / 1048576)) + ' МБ';
}

function loadComponentsState() {
    try {
        if (window.AndroidApp && window.AndroidApp.getComponents) {
            const arr = JSON.parse(window.AndroidApp.getComponents());
            if (Array.isArray(arr) && arr.length) {
                componentsState = arr;
                return;
            }
        }
    } catch (e) {}

    componentsState = DEFAULT_COMPONENTS.map(function (c) {
        return {
            id: c.id,
            title: c.title,
            description: c.description,
            size: c.size,
            version: c.version,
            state: c.state || 'not_installed',
            progress: 0
        };
    });
}

function renderComponents() {
    const box = document.getElementById('components-list');
    if (!box) return;

    if (!componentsState.length) {
        box.innerHTML = '<div style="color:#666;font-size:13px;text-align:center;padding:8px 0;">Компоненты не найдены</div>';
        return;
    }

    box.innerHTML = componentsState.map(function (c) {
        const state = c.state || 'unknown';
        const downloading = state === 'downloading';
        const unpacking = state === 'unpacking';
        const installed = state === 'installed' || state === 'builtin';
        const builtin = state === 'builtin';

        let statusText = 'Не установлено';
        let statusColor = '#888';

        if (builtin) { statusText = 'Встроена в приложение'; statusColor = '#00c2ff'; }
        else if (state === 'installed') { statusText = 'Установлено'; statusColor = '#00ff88'; }
        else if (state === 'verifying') { statusText = 'Проверка файлов…'; statusColor = '#ffd54a'; }
        else if (downloading) { statusText = 'Скачивание ' + Math.round(Number(c.progress) || 0) + '%'; statusColor = '#00c2ff'; }
        else if (unpacking) { statusText = 'Распаковка ' + Math.round(Number(c.progress) || 0) + '%'; statusColor = '#00c2ff'; }
        else if (state === 'error') { statusText = c.error || 'Ошибка загрузки'; statusColor = '#ff4444'; }
        else if (state === 'update_available') { statusText = 'Доступно обновление'; statusColor = '#ffd54a'; }

        let actions = '';

        if (downloading || unpacking) {
            actions = '<div style="height:6px;background:#222;border-radius:3px;overflow:hidden;margin-top:8px;">' +
                '<div style="width:' + Math.max(0, Math.min(100, Number(c.progress) || 0)) + '%;height:100%;background:#00c2ff;"></div></div>';
        } else if (builtin) {
            actions = '<button onclick="componentAction(\'' + c.id + '\', \'download\')" style="margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:12px;cursor:pointer;">Скачать заново</button>';
        } else if (installed) {
            actions = '<button onclick="componentAction(\'' + c.id + '\', \'remove\')" style="margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #444;background:#151515;color:#ff6b6b;font-size:12px;cursor:pointer;">Удалить</button>';
        } else if (state === 'update_available') {
            actions = '<button onclick="componentAction(\'' + c.id + '\', \'download\')" style="margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #ffd54a;background:#1a1a10;color:#ffd54a;font-size:12px;cursor:pointer;">Обновить</button>';
        } else {
            actions = '<button onclick="componentAction(\'' + c.id + '\', \'download\')" style="margin-top:8px;padding:8px 12px;border-radius:8px;border:1px solid #00c2ff;background:#0d2a33;color:#00c2ff;font-size:12px;cursor:pointer;">Скачать</button>';
        }

        return '<div style="background:#151515;border:1px solid #333;border-radius:10px;padding:12px;">' +
            '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">' +
                '<div style="min-width:0;">' +
                    '<div style="color:#fff;font-size:14px;font-weight:bold;">' + c.title + '</div>' +
                    '<div style="color:#777;font-size:12px;margin-top:2px;">' + c.description + '</div>' +
                '</div>' +
                '<div style="color:#666;font-size:12px;white-space:nowrap;">' + componentMb(c.size) + '</div>' +
            '</div>' +
            '<div style="color:' + statusColor + ';font-size:12px;margin-top:8px;">' + statusText + '</div>' +
            actions +
        '</div>';
    }).join('');

    const space = document.getElementById('components-space');
    if (space) {
        const used = componentsState
            .filter(function (c) { return c.state === 'installed' || c.state === 'builtin'; })
            .reduce(function (sum, c) { return sum + (Number(c.size) || 0); }, 0);
        space.textContent = 'Занято компонентами: ' + componentMb(used);
    }
}

window.componentAction = async function (id, action) {
    try {
        if (!window.AndroidApp) return;

        if (action === 'download' && window.AndroidApp.downloadComponent) {
            window.AndroidApp.downloadComponent(id);
            const item = componentsState.find(function (c) { return c.id === id; });
            if (item) { item.state = 'downloading'; item.progress = 0; renderComponents(); }
            return;
        }

        if (action === 'remove' && window.AndroidApp.removeComponent) {
            if (!(await window.alvConfirm('Удалить компонент? Голосовые функции могут стать недоступны.', { title: 'Компонент', ok: 'Удалить' }))) return;
            window.AndroidApp.removeComponent(id);
        }
    } catch (e) {}
};

window.onComponentProgress = function (id, percent) {
    const item = componentsState.find(function (c) { return c.id === id; });
    if (!item) return;
    item.state = 'downloading';
    item.progress = Number(percent) || 0;
    renderComponents();
};

window.onComponentUnpack = function (id, percent) {
    const item = componentsState.find(function (c) { return c.id === id; });
    if (item) {
        item.state = 'unpacking';
        item.progress = Number(percent) || 0;
        renderComponents();
    }

    if (id === 'vosk-ru') {
        window.showDownloadStage();
        setStageProgress(percent);
        const t = document.getElementById('dl-text');
        if (t) t.textContent = 'Распаковка модели: ' + Math.round(Number(percent) || 0) + '%';
    }
};

window.onComponentState = function (id, state, error) {
    const item = componentsState.find(function (c) { return c.id === id; });
    if (!item) return;
    item.state = state;
    item.progress = 0;
    item.error = error || '';
    renderComponents();
};

document.addEventListener('DOMContentLoaded', function () {
    const wifiCb = document.getElementById('components-wifi-only');
    if (wifiCb) {
        wifiCb.checked = settings.componentsWifiOnly !== false;
        wifiCb.addEventListener('change', function () {
            settings.componentsWifiOnly = this.checked;
            localStorage.setItem('my_settings', JSON.stringify(settings));
            try {
                if (window.AndroidApp && window.AndroidApp.setComponentsWifiOnly) {
                    window.AndroidApp.setComponentsWifiOnly(this.checked);
                }
            } catch (e) {}
            statusDiv.innerText = this.checked ? '📶 Загрузка только по Wi-Fi' : '📶 Разрешена загрузка по мобильной сети';
            setTimeout(function () { statusDiv.innerText = ''; }, 2000);
        });
    }

    loadComponentsState();
    renderComponents();
});

/* ---------- Первый запуск: предложение скачать модель ---------- */
(function () {
    function voskState() {
        try {
            if (window.AndroidApp && window.AndroidApp.getComponents) {
                const arr = JSON.parse(window.AndroidApp.getComponents() || '[]');
                const c = arr.find(function (x) { return x.id === 'vosk-ru'; });
                if (c && (c.state === 'installed' || c.state === 'builtin')) return c.state;
                if (c && c.state) return c.state;
            }
        } catch (e) {}

        const c = (typeof componentsState !== 'undefined')
            ? componentsState.find(function (x) { return x.id === 'vosk-ru'; })
            : null;

        return c ? c.state : 'unknown';
    }

    function hideModelPrompt() {
        const el = document.getElementById('model-prompt');
        if (el) el.remove();
    }

    function showModelPrompt() {
        if (document.getElementById('model-prompt')) return;

        const ov = document.createElement('div');
        ov.id = 'model-prompt';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:99998;' +
            'display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;';

        ov.innerHTML =
            '<div style="width:100%;max-width:420px;background:#151515;border:1px solid #333;border-radius:16px;padding:20px;box-sizing:border-box;">' +
                '<div style="color:#00c2ff;font-size:18px;font-weight:bold;margin-bottom:8px;">Нужна модель распознавания</div>' +
                '<div style="color:#aaa;font-size:13px;line-height:1.5;margin-bottom:6px;">' +
                    'Для голосовых команд приложению нужна русская модель. Размер 44 МБ, скачивается один раз.' +
                '</div>' +
                '<div style="color:#777;font-size:12px;margin-bottom:14px;">После загрузки всё работает без интернета.</div>' +
                '<div id="model-prompt-bar-wrap" style="display:none;height:8px;background:#222;border-radius:4px;overflow:hidden;margin-bottom:6px;">' +
                    '<div id="model-prompt-bar" style="width:0%;height:100%;background:#00c2ff;"></div>' +
                '</div>' +
                '<div id="model-prompt-pct" style="display:none;color:#888;font-size:12px;margin-bottom:10px;">0%</div>' +
                '<div id="model-prompt-error" style="display:none;color:#ff6b6b;font-size:12px;margin-bottom:10px;"></div>' +
                '<button id="model-prompt-download" style="width:100%;padding:14px;border-radius:12px;border:none;' +
                    'background:linear-gradient(135deg,#00c2ff,#0077ff);color:#001018;font-size:15px;font-weight:bold;' +
                    'cursor:pointer;margin-bottom:8px;">Скачать модель</button>' +
                '<button id="model-prompt-later" style="width:100%;padding:12px;border-radius:12px;border:1px solid #444;' +
                    'background:#222;color:#aaa;font-size:14px;cursor:pointer;">Позже</button>' +
            '</div>';

        document.body.appendChild(ov);

        const dl = ov.querySelector('#model-prompt-download');
        const later = ov.querySelector('#model-prompt-later');
        const barWrap = ov.querySelector('#model-prompt-bar-wrap');
        const pct = ov.querySelector('#model-prompt-pct');
        const err = ov.querySelector('#model-prompt-error');

        dl.addEventListener('click', function () {
            dl.disabled = true;
            dl.textContent = 'Скачивание…';
            barWrap.style.display = 'block';
            pct.style.display = 'block';
            err.style.display = 'none';
                if (window.showDownloadStage) window.showDownloadStage();
                hideModelPrompt();

            try {
                if (window.AndroidApp && window.AndroidApp.downloadComponent) {
                    window.AndroidApp.downloadComponent('vosk-ru');
                } else {
                    err.style.display = 'block';
                    err.textContent = 'Загрузка доступна только в приложении.';
                }
            } catch (e) {
                err.style.display = 'block';
                err.textContent = 'Не удалось начать загрузку.';
            }
        });

        later.addEventListener('click', function () {
            hideModelPrompt();
            statusDiv.innerText = 'Модель не установлена. Голосовые команды недоступны.';
            setTimeout(function () { statusDiv.innerText = ''; }, 3000);
        });
    }

    window.__showModelPrompt = showModelPrompt;

    function injectStageStyle() {
        if (document.getElementById('dl-stage-style')) return;
        const st = document.createElement('style');
        st.id = 'dl-stage-style';
        st.textContent =
            '@keyframes dlRing{to{stroke-dashoffset:0}}' +
            '@keyframes dlPulse{0%,100%{box-shadow:0 0 0 0 rgba(0,194,255,0.35)}50%{box-shadow:0 0 0 20px rgba(0,194,255,0)}}' +
            '@keyframes dlSheen{0%{transform:translateX(-130%) rotate(18deg)}100%{transform:translateX(230%) rotate(18deg)}}' +
            '@keyframes dlFlash{0%{transform:scale(1)}40%{transform:scale(1.25);text-shadow:0 0 26px #00c2ff}100%{transform:scale(1);text-shadow:none}}' +
            '@keyframes dlSpark{0%{opacity:0;transform:translate(0,0) scale(0.4)}25%{opacity:1}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1)}}' +
            '@keyframes dlFade{0%{opacity:1}100%{opacity:0}}' +
            '@keyframes dlOut{0%{transform:translateY(0);opacity:1}100%{transform:translateY(90px);opacity:0}}' +
            '.dl-card{position:relative;overflow:hidden;text-align:center;padding:36px 40px;max-width:360px;' +
            'background:linear-gradient(165deg,#0e1c24 0%,#0a1218 55%,#060a0d 100%);' +
            'border:1px solid rgba(0,194,255,0.45);border-radius:24px;' +
            'box-shadow:0 26px 80px rgba(0,194,255,0.2);animation:dlPulse 1.9s ease-in-out infinite;}' +
            '.dl-sheen{position:absolute;top:-40%;left:0;width:45%;height:180%;' +
            'background:linear-gradient(90deg,transparent,rgba(255,255,255,0.07),transparent);' +
            'animation:dlSheen 2.8s ease-in-out infinite;pointer-events:none;}' +
            '.dl-ring-wrap{position:relative;width:164px;height:164px;margin:0 auto;}' +
            '.dl-ring{transform:rotate(-90deg);}' +
            '.dl-ring-bg{fill:none;stroke:rgba(0,194,255,0.14);stroke-width:8;}' +
            '.dl-ring-fg{fill:none;stroke:#00c2ff;stroke-width:8;stroke-linecap:round;' +
            'stroke-dasharray:402;stroke-dashoffset:402;transition:stroke-dashoffset 0.4s ease;' +
            'filter:drop-shadow(0 0 7px rgba(0,194,255,0.7));}' +
            '.dl-pct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
            'color:#e6f7ff;font-size:40px;font-weight:800;letter-spacing:1px;}' +
            '.dl-text{color:#8fb6c6;font-size:14px;margin-top:20px;min-height:20px;}' +
            '.dl-spark{position:absolute;left:50%;top:50%;width:6px;height:6px;border-radius:50%;' +
            'background:#00c2ff;box-shadow:0 0 10px #00c2ff;opacity:0;}';
        document.head.appendChild(st);
    }

    window.showDownloadStage = function () {
        if (document.getElementById('download-stage')) return;
        injectStageStyle();

        const ov = document.createElement('div');
        ov.id = 'download-stage';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,9,0.97);z-index:99999;' +
            'display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;';

        ov.innerHTML =
            '<div id="dl-card" class="dl-card">' +
                '<div class="dl-sheen"></div>' +
                '<div class="dl-ring-wrap" id="dl-spark-zone">' +
                    '<svg class="dl-ring" width="164" height="164" viewBox="0 0 164 164">' +
                        '<circle class="dl-ring-bg" cx="82" cy="82" r="64"></circle>' +
                        '<circle class="dl-ring-fg" id="dl-ring" cx="82" cy="82" r="64"></circle>' +
                    '</svg>' +
                    '<div class="dl-pct" id="dl-pct">0%</div>' +
                '</div>' +
                '<div class="dl-text" id="dl-text">Скачиваю модель…</div>' +
            '</div>';

        document.body.appendChild(ov);
    };

    function setStageProgress(percent) {
        const p = Math.max(0, Math.min(100, Number(percent) || 0));
        const pct = document.getElementById('dl-pct');
        const ring = document.getElementById('dl-ring');
        if (pct) pct.textContent = Math.round(p) + '%';
        if (ring) ring.style.strokeDashoffset = String(402 * (1 - p / 100));
    }

    window.finishDownloadStage = function () {
        window.showDownloadStage();
        setStageProgress(100);
        speak('Модель установлена');

        setTimeout(function () {
            const pct = document.getElementById('dl-pct');
            const zone = document.getElementById('dl-spark-zone');
            if (pct) pct.style.animation = 'dlFlash 0.8s ease-out';

            if (zone) {
                const dirs = [[-70, -58], [76, -50], [-84, 20], [90, 28], [-44, 80], [50, 84], [-14, -92], [22, 94]];
                dirs.forEach(function (d, i) {
                    const s = document.createElement('span');
                    s.className = 'dl-spark';
                    s.style.setProperty('--dx', d[0] + 'px');
                    s.style.setProperty('--dy', d[1] + 'px');
                    s.style.animation = 'dlSpark 0.8s ease-out ' + (i * 0.04) + 's forwards';
                    zone.appendChild(s);
                });
            }
        }, 700);

        setTimeout(function () {
            const pct = document.getElementById('dl-pct');
            const text = document.getElementById('dl-text');
            if (pct) pct.style.opacity = '0';
            if (text) {
                text.textContent = 'Перезагружаю…';
                text.style.color = '#e6f7ff';
                text.style.animation = 'dlFade 2.2s ease-in forwards';
            }
        }, 1700);

        setTimeout(function () {
            const card = document.getElementById('dl-card');
            if (card) card.style.animation = 'dlOut 1.4s ease-in forwards';
        }, 3300);

        setTimeout(function () {
            try {
                if (window.AndroidApp && window.AndroidApp.restartApp) {
                    window.AndroidApp.restartApp();
                } else {
                    statusDiv.innerText = 'Перезапустите приложение вручную.';
                }
            } catch (e) {
                statusDiv.innerText = 'Перезапустите приложение вручную.';
            }
        }, 5000);
    };

    const prevProgress = window.onComponentProgress;
    window.onComponentProgress = function (id, percent) {
        if (typeof prevProgress === 'function') prevProgress(id, percent);
        if (id !== 'vosk-ru') return;

        window.showDownloadStage();
        setStageProgress(percent);

        if (Number(percent) >= 100) {
            const stageText = document.getElementById('dl-text');
            if (stageText) stageText.textContent = 'Распаковываю модель… Это может занять несколько минут.';

            let tries = 0;
            const waitInstall = setInterval(function () {
                tries++;

                try {
                    const arr = JSON.parse(window.AndroidApp.getComponents() || '[]');
                    const vosk = arr.find(function (x) { return x.id === id; });

                    if (vosk && vosk.state === 'installed') {
                        clearInterval(waitInstall);
                        window.finishDownloadStage();
                        return;
                    }
                } catch (e) {}

                if (tries > 1800) clearInterval(waitInstall);
            }, 500);
        }
    };

    const prevState = window.onComponentState;
    window.onComponentState = function (id, state, error) {
        if (typeof prevState === 'function') prevState(id, state, error);
        if (id !== 'vosk-ru') return;

        if (state === 'unpacking') {
            window.showDownloadStage();
            setStageProgress(0);
            const t = document.getElementById('dl-text');
            if (t) t.textContent = 'Распаковка модели…';
            return;
        }

                if (state === 'builtin') {
                    hideModelPrompt();
                    return;
                }

        if (state === 'installed') {
            hideModelPrompt();

            try {
                if (window.AndroidApp && window.AndroidApp.preloadModel) {
                    window.AndroidApp.preloadModel();
                }
            } catch (e) {}
            window.startModelWatch();
            window.finishDownloadStage();
            return;
        }

        if (state === 'error') {
            const text = document.getElementById('dl-text');
            const pct = document.getElementById('dl-pct');
            if (text) text.textContent = error || 'Ошибка загрузки';
            if (pct) pct.style.color = '#ff6b6b';
        }
    };

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () {
            if (window.AndroidApp && window.AndroidApp.isModelReady) {
                window.startModelWatch();
            }
        }, 600);
    });
})();

/* ---------- Экспорт/импорт бэкапа ---------- */
window.exportData = function () {
    let backupData = {};
    for (let i = 0; i < localStorage.length; i++) {
        let key = localStorage.key(i);
        if (isLicenseStorageKey(key)) continue;
        backupData[key] = localStorage.getItem(key);
    }
    if (typeof window.getReportImagesForBackup === 'function') {
        try {
            let reportFiles = window.getReportImagesForBackup();
            if (reportFiles && Object.keys(reportFiles).length) {
                backupData.__report_files = JSON.stringify(reportFiles);
            }
        } catch (e) {}
    }

    let jsonStr = JSON.stringify(backupData, null, 2);

    let d = new Date();
    let pad = n => (n < 10 ? '0' + n : '' + n);
    let stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
    let fileName = 'ALVENIMA_BACKUP_' + stamp + '.json';

    statusDiv.innerText = '⏳ Сохраняю бэкап...';
    statusDiv.style.color = '#00c2ff';

    if (window.AndroidApp && window.AndroidApp.saveBackupToDownloads) {
        try {
            window.AndroidApp.saveBackupToDownloads(jsonStr, fileName);
        } catch (e) {
            statusDiv.innerText = '❌ Ошибка вызова Java: ' + e.message;
            statusDiv.style.color = '#ff4444';
        }
    } else {
        try {
            let blob = new Blob([jsonStr], { type: 'application/json' });
            let url = URL.createObjectURL(blob);
            let a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            statusDiv.innerText = '✅ Бэкап сохранён (браузер): ' + fileName;
            statusDiv.style.color = '#00ff88';
        } catch (e) {
            statusDiv.innerText = '❌ Ошибка бэкапа: ' + e.message;
            statusDiv.style.color = '#ff4444';
        }
    }
};

/* ---------- Восстановление из локального файла ---------- */
window.pickBackupFile = function () {
    var input = document.getElementById('backup-file-input');
    if (!input) return;
    input.value = '';
    input.click();
};

window.handleBackupFile = function (event) {
    var input = event && event.target;
    var file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 250 * 1024 * 1024) {
        if (window.alvAlert) window.alvAlert('Файл копии слишком большой', { title: 'Восстановление' });
        return;
    }
    var reader = new FileReader();
    reader.onload = function (ev) {
        var text = String((ev.target && ev.target.result) || '');
        if (typeof window.restoreFromBackupText !== 'function') {
            var msg = 'Восстановление из файла недоступно в этой версии';
            if (window.alvAlert) window.alvAlert(msg, { title: 'Восстановление' });
            else alert(msg);
            return;
        }
        window.restoreFromBackupText(text);
    };
    reader.onerror = function () {
        var msg = 'Не удалось прочитать файл';
        if (window.alvAlert) window.alvAlert(msg, { title: 'Восстановление' });
        else alert(msg);
    };
    reader.readAsText(file);
};

window.onBackupSaved = function (ok, info) {
    statusDiv.innerText = (ok ? '✅ ' : '❌ ') + info;
    statusDiv.style.color = ok ? '#00ff88' : '#ff4444';
    setTimeout(() => { statusDiv.innerText = ''; statusDiv.style.color = ''; }, 5000);
};

window.clearAllAppData = async function () {
    if (typeof window.alvOwnerCheck === 'function' && !(await window.alvOwnerCheck())) return;
    if (await window.alvConfirm('ВНИМАНИЕ! Это удалит ВСЕ объекты, сметы и настройки. Вы уверены?', { title: 'Удаление всех данных', ok: 'Удалить' })) {
        const keep = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (isLicenseStorageKey(key)) keep[key] = localStorage.getItem(key);
        }
        localStorage.clear();
        Object.keys(keep).forEach(key => localStorage.setItem(key, keep[key]));
        location.reload();
    }
};

/* ---------- Объекты (splash) ---------- */
function escapeHtml(t) {
    return (t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderSplash() {
    const container = document.getElementById('objects-list-container');
    if (!container) return;

    if (objectsList.length === 0) {
        container.innerHTML = '<p style="color:#666;text-align:center;margin-bottom:20px;">Нет добавленных объектов.<br>Нажмите кнопку ниже.</p>';
        return;
    }

    let html = '';
    objectsList.forEach((obj, index) => {
        html += `
        <div style="display:flex; gap:10px; width:100%;">
            <div class="object-btn" data-name="${escapeHtml(obj)}" data-index="${index}"
                 style="flex:1; cursor:pointer; user-select:none; -webkit-user-select:none;">
                <input type="text" class="object-name-input" value="${escapeHtml(obj)}" readonly
                       style="flex:1;background:transparent;border:none;color:#fff;font-size:18px;font-weight:bold;outline:none;padding:0;min-width:0;pointer-events:none;">
                <span class="arrow">→</span>
            </div>
            <button class="object-del" data-name="${escapeHtml(obj)}"
                    style="background:#ff4444;border:none;border-radius:12px;width:50px;color:white;font-size:20px;cursor:pointer;">✕</button>
        </div>`;
    });
    container.innerHTML = html;

    container.querySelectorAll('.object-btn').forEach(function (btn) {
        const input = btn.querySelector('.object-name-input');
        const name = btn.getAttribute('data-name');
        const idx = Number(btn.getAttribute('data-index'));

        let holdTimer = null;
        let editing = false;
        let moved = false;

        const cancelHold = function () {
            if (holdTimer) clearTimeout(holdTimer);
            holdTimer = null;
        };

        btn.addEventListener('touchstart', function () {
            moved = false;
            cancelHold();
            holdTimer = setTimeout(function () {
                editing = true;
                input.readOnly = false;
                input.style.pointerEvents = 'auto';
                input.focus();
                input.select();
            }, 600);
        }, { passive: true });

        btn.addEventListener('touchmove', function () {
            moved = true;
            cancelHold();
        }, { passive: true });

        btn.addEventListener('touchend', function (e) {
            cancelHold();
            if (editing) e.preventDefault();
        });

        btn.addEventListener('click', function (e) {
            if (editing) {
                e.stopPropagation();
                return;
            }
            if (moved) return;
            selectObject(name);
        });

        input.addEventListener('blur', function () {
            editing = false;
            input.readOnly = true;
            input.style.pointerEvents = 'none';
        });

        input.addEventListener('change', function () {
            saveAddressChange(idx, input.value);
        });
    });

    container.querySelectorAll('.object-del').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            deleteObject(btn.getAttribute('data-name'));
        });
    });
}

window.deleteObject = async function (name) {
    if (await window.alvConfirm(`Вы уверены, что хотите удалить объект "${name}" и ВСЕ его данные?`, { title: 'Удаление объекта', ok: 'Удалить' })) {
        let keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            let key = localStorage.key(i);
            if (isLicenseStorageKey(key)) continue;
            if (key.startsWith(name + '_')) keysToRemove.push(key);
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
        objectsList = objectsList.filter(obj => obj !== name);
        localStorage.setItem('my_objects', JSON.stringify(objectsList));
        if (currentObject === name) {
            currentObject = '';
            localStorage.removeItem('current_object');
        }
        renderSplash();
    }
};

window.addNewObjectPrompt = async function () {
    let name = await window.alvPrompt('Введите адрес или название объекта:', '', { title: 'Новый объект' });
    if (name && name.trim() !== '') {
        name = name.trim();
        if (!objectsList.includes(name)) {
            objectsList.push(name);
            localStorage.setItem('my_objects', JSON.stringify(objectsList));
        }
        selectObject(name);
    }
};

window.saveAddressChange = function (index, newName) {
    const oldName = objectsList[index];
    newName = (newName || '').trim();
    if (!newName || newName === oldName) return;

    if (objectsList.includes(newName)) {
        logStatus('❌ Объект с таким названием уже существует');
        renderSplash();
        return;
    }

    renameObjectData(oldName, newName);
    renderSplash();
    logStatus('✅ Объект переименован: ' + newName);
};

/* ---------- Загрузка данных объекта ---------- */
function normalizeFinanceCategory(category, bucket) {
    let c = String(category || '').trim();
    if (!c) return c;

    c = c.charAt(0).toUpperCase() + c.slice(1);

    if (bucket === 'materials' && c.toLowerCase() === 'аванс') {
        return 'Аванс на материалы';
    }
    return c;
}

/* ---------- Финансы: подкатегории ---------- */
function financeSubcatsKey() {
    return getStorageKey('finance_subcats');
}

function loadFinanceSubcats() {
    try {
        const raw = JSON.parse(localStorage.getItem(financeSubcatsKey())) || {};
        return {
            work: Array.isArray(raw.work) ? raw.work.slice() : [],
            materials: Array.isArray(raw.materials) ? raw.materials.slice() : []
        };
    } catch (e) {
        return { work: [], materials: [] };
    }
}

function saveFinanceSubcats(data) {
    localStorage.setItem(financeSubcatsKey(), JSON.stringify(data));
}

function isSystemFinanceCategory(name) {
    return /^(склад|продажа|возврат)\s*:/i.test(String(name || '').trim());
}

function migrateFinanceSubcats() {
    if (typeof financeData === 'undefined' || !Array.isArray(financeData)) return;

    const data = loadFinanceSubcats();
    let changed = false;

    // Убираем старые служебные подкатегории вида «Склад: Цемент»,
    // которые накопились от записей склада.
    ['work', 'materials'].forEach(function (bucket) {
        const before = data[bucket].length;
        data[bucket] = data[bucket].filter(function (c) {
            return !isSystemFinanceCategory(c);
        });
        if (data[bucket].length !== before) changed = true;
    });

    financeData.forEach(function (r) {
        if (!r || r.voided) return;
        const bucket = r.bucket === 'materials' ? 'materials' : 'work';
        const name = String(r.category || '').trim();
        if (!name) return;
        if (isSystemFinanceCategory(name)) return;

        const exists = data[bucket].some(function (c) {
            return c.toLowerCase() === name.toLowerCase();
        });

        if (!exists) {
            data[bucket].push(name);
            const types = loadFinanceCatTypes();
            if (!types[financeCatTypeKey(bucket, name)]) {
                types[financeCatTypeKey(bucket, name)] = r.type === 'income' ? 'income' : 'expense';
                saveFinanceCatTypes(types);
            }
            changed = true;
        }
    });

    if (changed) saveFinanceSubcats(data);
}

function financeCatTypesKey() {
    return getStorageKey('finance_cat_types');
}
function loadFinanceCatTypes() {
    try { return JSON.parse(localStorage.getItem(financeCatTypesKey())) || {}; }
    catch (e) { return {}; }
}
function saveFinanceCatTypes(obj) {
    try { localStorage.setItem(financeCatTypesKey(), JSON.stringify(obj || {})); } catch (e) {}
}
function financeCatTypeKey(bucket, name) {
    return String(bucket) + '|' + String(name || '').trim().toLowerCase();
}

function renderFinanceSubcats() {
    const input = document.getElementById('fin-category');
    const bucketEl = document.getElementById('fin-bucket');
    if (!input || !bucketEl) return;

    const typeEl = document.getElementById('fin-type');
    if (typeEl && typeEl.dataset.bound !== '1') {
        typeEl.dataset.bound = '1';
        typeEl.addEventListener('change', renderFinanceSubcats);
    }

    const bucket = bucketEl.value === 'materials' ? 'materials' : 'work';
    const curType = typeEl ? typeEl.value : '';
    const types = loadFinanceCatTypes();
    const list = (loadFinanceSubcats()[bucket] || []).filter(function (c) {
        if (isSystemFinanceCategory(c)) return false;
        const t = types[financeCatTypeKey(bucket, c)];
        return !t || !curType || t === curType;
    });

    const dl = document.getElementById('fin-subcats');
    if (dl) {
        dl.innerHTML = list.map(function (c) {
            return '<option value="' + String(c).replace(/"/g, '&quot;') + '"></option>';
        }).join('');
    }

    let box = document.getElementById('fin-subcats-list');
    if (!box) {
        box = document.createElement('div');
        box.id = 'fin-subcats-list';
        box.style.cssText = 'display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;';
        const wrapper = input.parentNode;
        wrapper.parentNode.insertBefore(box, wrapper.nextSibling);
    }

    const current = String(input.value || '').trim().toLowerCase();

    box.innerHTML = list.map(function (c) {
        const active = String(c).toLowerCase() === current;
        const safe = String(c)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

        return '<button type="button" data-sub="' + safe + '" style="padding: 6px 12px; border-radius: 16px; font-size: 12px; cursor: pointer;' +
            'border: 1px solid ' + (active ? '#00c2ff' : '#444') + ';' +
            'background: ' + (active ? '#0d2a33' : '#151515') + ';' +
            'color: ' + (active ? '#00c2ff' : '#aaa') + ';">' + safe + '</button>';
    }).join('');

    if (box.dataset.bound !== '1') {
        box.dataset.bound = '1';
        box.addEventListener('click', function (e) {
            const btn = e.target.closest('button[data-sub]');
            if (!btn) return;

            const name = btn.getAttribute('data-sub');
            input.value = name;

            const b = bucketEl.value === 'materials' ? 'materials' : 'work';
            const norm = function (v) {
                return String(v || '').toLowerCase().replace(/ё/g, 'е').trim();
            };

            const rows = financeData.filter(function (r) {
                if (!r || r.voided) return false;
                if ((r.bucket || 'work') !== b) return false;
                return norm(r.category) === norm(name);
            }).sort(function (a, c) {
                const da = new Date(a.date || a.ts || 0).getTime();
                const dc = new Date(c.date || c.ts || 0).getTime();
                return da - dc;
            });

            if (rows.length) {
                fillFinanceFields(rows[rows.length - 1]);
            } else {
                renderFinanceSubcats();
                statusDiv.innerText = '«' + name + '»: записей пока нет.';
            }
        });
    }
}

window.addFinanceSubcat = async function () {
    if (!document.getElementById('fin-category')) return;
    const input = document.getElementById('fin-category');
    const bucketEl = document.getElementById('fin-bucket');
    if (!input || !bucketEl) return;

    let name = String(input.value || '').trim();
    if (!name) name = ((await window.alvPrompt('Название категории:', '', { title: 'Новая категория' })) || '').trim();
    if (!name) return;

    name = name.charAt(0).toUpperCase() + name.slice(1);
    const bucket = bucketEl.value === 'materials' ? 'materials' : 'work';
    const data = loadFinanceSubcats();

    if (data[bucket].some(function (c) { return c.toLowerCase() === name.toLowerCase(); })) {
        statusDiv.innerText = 'Такая категория уже есть.';
        return;
    }

    data[bucket].push(name);
    saveFinanceSubcats(data);

    const typeSel = document.getElementById('fin-type');
    const types = loadFinanceCatTypes();
    types[financeCatTypeKey(bucket, name)] = typeSel && typeSel.value === 'income' ? 'income' : 'expense';
    saveFinanceCatTypes(types);
    input.value = name;
    renderFinanceSubcats();
    statusDiv.innerText = '✅ Категория добавлена: ' + name;
    speak('Добавлено');
};

window.deleteFinanceSubcat = async function () {
    if (!document.getElementById('fin-category')) return;
    const input = document.getElementById('fin-category');
    const bucketEl = document.getElementById('fin-bucket');
    if (!input || !bucketEl) return;

    const name = String(input.value || '').trim();
    if (!name) {
        statusDiv.innerText = 'Выберите категорию для удаления.';
        return;
    }

    const bucket = bucketEl.value === 'materials' ? 'materials' : 'work';
    const data = loadFinanceSubcats();
    const idx = data[bucket].findIndex(function (c) {
        return c.toLowerCase() === name.toLowerCase();
    });

    if (idx === -1) {
        statusDiv.innerText = 'Такой категории нет в списке этого раздела.';
        return;
    }

    if (!(await window.alvConfirm('Удалить категорию "' + data[bucket][idx] + '" из списка?\nЗаписи и суммы останутся.', { title: 'Удаление категории', ok: 'Удалить' }))) return;

    data[bucket].splice(idx, 1);
    saveFinanceSubcats(data);

    const types = loadFinanceCatTypes();
    delete types[financeCatTypeKey(bucket, name)];
    saveFinanceCatTypes(types);
    input.value = '';
    renderFinanceSubcats();
    statusDiv.innerText = '🗑 Категория удалена из списка.';
    speak('Удалено');
};

document.addEventListener('focusin', function (e) {
    if (e.target && e.target.id === 'fin-category') {
        migrateFinanceSubcats();
        renderFinanceSubcats();
    }
});

document.addEventListener('DOMContentLoaded', function () {
    const bucketEl = document.getElementById('fin-bucket');
    if (bucketEl) {
        bucketEl.addEventListener('change', function () {
            renderFinanceSubcats();
        });
    }
});

function migrateFinanceAccounts() {
    const flag = getStorageKey('finance_accounts_v2');
    try { if (localStorage.getItem(flag) === '1') return; } catch (e) {}
    let changed = false;
    (financeData || []).forEach(function (r) {
        if (!r || r.voided || r.account) return;
        const c = String(r.comment || '').toLowerCase();
        r.account = c.indexOf('карта') !== -1 || c.indexOf('card') !== -1 ? 'card' : 'cash';
        changed = true;
    });
    if (changed) {
        try { localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData)); } catch (e) {}
    }
    try { localStorage.setItem(flag, '1'); } catch (e) {}
}

function loadObjectData() {
    currentEstimate = JSON.parse(localStorage.getItem(getStorageKey('estimate')))  || [];
    financeData     = JSON.parse(localStorage.getItem(getStorageKey('finance')))   || [];

    if (!Array.isArray(financeData)) financeData = [];
    try { migrateFinanceAccounts(); } catch (e) {}

        let financeLabelsChanged = false;
        financeData.forEach(r => {
            if (r.bucket === 'materials' &&
                String(r.category || '').trim().toLowerCase() === 'аванс') {
                r.category = 'Аванс на материалы';
                financeLabelsChanged = true;
            }
        });
        if (financeLabelsChanged) {
            localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
        }

    diaryData       = JSON.parse(localStorage.getItem(getStorageKey('diary')))     || [];
    remindersData   = JSON.parse(localStorage.getItem(getStorageKey('reminders'))) || [];
    warehouseData   = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    loadPriceWorks();
    renderPriceWorks();
    loadPriceMaterials();
    renderPriceMaterials();
    loadReports();
    renderEstimate();
    renderFinance();
    renderDiary();
    renderReminders();
    renderWarehouse();
    renderReports();
    startReportsMigration();
    migrateMovements();
}

window.selectObject = function (name) {
    currentObject = name;
    localStorage.setItem('current_object', currentObject);
    loadObjectData();
    switchView('home');
    statusDiv.innerText = 'Открыт объект: ' + currentObject;
    statusDiv.style.color = 'lightgreen';
    setTimeout(() => { statusDiv.innerText = ''; }, 2000);
};

window.selectPersonalMode = function () {
    currentObject = 'Личный блок';
    localStorage.setItem('current_object', currentObject);
    loadObjectData();
    switchView('home');
    statusDiv.innerText = 'Открыт Личный блок';
    statusDiv.style.color = 'lightgreen';
    setTimeout(() => { statusDiv.innerText = ''; }, 2000);
};

/* ---------- Переключение экранов ---------- */
window.switchView = function (viewId) {
    if (currentMicMode === 'smeta')   clearAccordionState('smeta');
    if (currentMicMode === 'finance') clearAccordionState('finance');
    if (currentMicMode === 'diary')   clearAccordionState('diary');

    document.querySelectorAll('[id^="view-"]').forEach(el => el.classList.add('hidden'));
    const target = document.getElementById('view-' + viewId);
    if (!target) { logStatus('Экран не найден: ' + viewId); return; }
    target.classList.remove('hidden');


    // Новый экран открываем с верхней кромки, иначе кнопка «Назад»
    // остаётся выше видимой области после прокрутки предыдущего экрана.
    try {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
    } catch (e) {}

    currentMicMode = viewId;
    currentView = viewId;

    if (viewId === 'smeta')      { renderEstimate(); renderEstimateSections(); }
    if (viewId === 'finance')    renderFinance();
    if (viewId === 'diary')      renderDiary();
    if (viewId === 'warehouse')  {
        migrateMovements();
        renderWarehouse();
    }
    if (viewId === 'reports')    renderReports();
    if (viewId === 'home')       { renderHome(); updateStats(); }
    if (viewId === 'objects')    renderSplash();
    if (viewId === 'settings')   loadSettingsUI();

    const micBtn = document.getElementById('floating-mic');
    if (micBtn) {
        if (viewId === 'splash' || viewId === 'objects') {
            micBtn.classList.add('hidden');
        } else {
            micBtn.classList.remove('hidden');
            if (isRecording) {
                micBtn.classList.add('recording');
                micBtn.innerText = '🛑';
            } else {
                micBtn.classList.remove('recording');
                micBtn.innerText = '🎤';
            }
        }
    }

    statusDiv.innerText = '';

    const objectName = currentObject || 'Не выбран';
    ['badge-smeta','badge-finance','badge-diary','badge-reminders','badge-warehouse','badge-settings']
        .forEach(id => { const el = document.getElementById(id); if (el) el.innerText = objectName; });

};

function renderHome() {
    const el = document.getElementById('current-object-name');
    if (el) el.innerText = currentObject || 'Не выбран';
}

/* ============================================================
   Часть 2: микрофон, TTS, голосовые команды
   ============================================================ */

const micBtn = document.getElementById('floating-mic');
let isDragging = false;
let hasMoved = false;
let startX, startY, initialX, initialY;

if (micBtn) {
    const isMobile = window.innerWidth < 600;
    const keyX = isMobile ? 'mic_x_mobile' : 'mic_x';
    const keyY = isMobile ? 'mic_y_mobile' : 'mic_y';

    const savedX = localStorage.getItem(keyX);
    const savedY = localStorage.getItem(keyY);

    if (savedX && savedY) {
        const maxX = Math.max(0, window.innerWidth - micBtn.offsetWidth - 8);
        const maxY = Math.max(0, window.innerHeight - micBtn.offsetHeight - 8);
        const x = Math.min(Math.max(8, parseInt(savedX, 10) || 0), maxX);
        const y = Math.min(Math.max(8, parseInt(savedY, 10) || 0), maxY);

        micBtn.style.left = x + 'px';
        micBtn.style.top = y + 'px';
        micBtn.style.bottom = 'auto';
        micBtn.style.right = 'auto';
    } else {
        micBtn.style.left = 'auto';
        micBtn.style.top = 'auto';
        micBtn.style.bottom = '24px';
        micBtn.style.right = '18px';
    }

    micBtn.addEventListener('touchstart', (e) => {
        isDragging = true;
        hasMoved = false;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        initialX = micBtn.offsetLeft;
        initialY = micBtn.offsetTop;
        micBtn.style.transition = 'none';
    });

    micBtn.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        hasMoved = true;
        const touch = e.touches[0];
        let dx = touch.clientX - startX;
        let dy = touch.clientY - startY;
        let newX = initialX + dx;
        let newY = initialY + dy;
        const maxW = window.innerWidth - micBtn.offsetWidth;
        const maxH = window.innerHeight - micBtn.offsetHeight;
        newX = Math.max(0, Math.min(newX, maxW));
        newY = Math.max(0, Math.min(newY, maxH));
        micBtn.style.left = newX + 'px';
        micBtn.style.top = newY + 'px';
        micBtn.style.bottom = 'auto';
        micBtn.style.right = 'auto';
        e.preventDefault();
    });

micBtn.addEventListener('touchend', (e) => {
    isDragging = false;
    micBtn.style.transition = 'transform 0.1s, background 0.3s';

    if (hasMoved) {
        const isMobile = window.innerWidth < 600;

        localStorage.setItem(
            isMobile ? 'mic_x_mobile' : 'mic_x',
            micBtn.style.left.replace('px', '')
        );
        localStorage.setItem(
            isMobile ? 'mic_y_mobile' : 'mic_y',
            micBtn.style.top.replace('px', '')
        );
    } else {
        if (currentMicMode !== 'splash' && currentMicMode !== 'objects') {
            e.preventDefault();
            toggleMic();
        }
    }
});
}

/* ---------- TTS ---------- */
/* ---------- Подготовка текста для TTS ---------- */
function prepareTtsText(text) {
    if (text === null || text === undefined) return '';

    let s = String(text);

    // Эмодзи и служебные символы
    s = s.replace(/[\uD83C-\uDBFF\uDC00-\uDFFF\u2600-\u27BF\uFE0F\u200D\u20E3]/g, ' ');

    // Тире и маркеры -> пауза
    s = s.replace(/[—–]/g, ', ');
    s = s.replace(/→/g, ', ');
    s = s.replace(/[•·]/g, ', ');

    // Единицы: сначала с числом и правильным падежом
    TTS_UNIT_PATTERNS.forEach(function (item) {
        s = s.replace(item.re, function (match, num) {
            return num + ' ' + ruPlural(parseFloat(String(num).replace(',', '.')), item.forms);
        });
    });

    // Единицы без числа
    s = s.replace(/(^|[\s(])меш\.?(?=$|[\s.,;:!?)])/gi, '$1мешок ');
    s = s.replace(/(^|[\s(])рул\.?(?=$|[\s.,;:!?)])/gi, '$1рулон ');
    s = s.replace(/(^|[\s(])уп\.?(?=$|[\s.,;:!?)])/gi, '$1упаковка ');
    s = s.replace(/(^|[\s(])л\.(?=$|[\s.,;:!?)])/gi, '$1литр ');
    s = s.replace(/(^|[\s(])кг(?=$|[\s.,;:!?)])/gi, '$1килограмм ');
    s = s.replace(/(^|[\s(])пг\.м(?=$|[\s.,;:!?)])/gi, '$1погонных метров ');

    // Единицы площади и объёма
    s = s.replace(/м²/gi, ' квадратных метров ');
    s = s.replace(/м2/gi, ' квадратных метров ');
    s = s.replace(/м³/gi, ' кубических метров ');
    s = s.replace(/м3/gi, ' кубических метров ');
    s = s.replace(/(^|[\s(])кв\.?\s*м\.?(?=$|[\s.,;:!?)])/gi, '$1квадратных метров ');
    s = s.replace(/м\.\s*п\./gi, ' погонных метров ');
    s = s.replace(/пог\.?\s*м\.?/gi, ' погонных метров ');
    s = s.replace(/(^|[\s(])шт\.?(?=$|[\s.,;:!?)])/gi, '$1штук ');
    s = s.replace(/(^|[\s(])компл\.?(?=$|[\s.,;:!?)])/gi, '$1комплектов ');

    // Деньги и проценты
    s = s.replace(/₽/g, ' рублей ');
    s = s.replace(/\$/g, ' долларов ');
    s = s.replace(/€/g, ' евро ');
    s = s.replace(/%/g, ' процентов ');
    s = s.replace(/№/g, ' номер ');
    s = s.replace(/(^|[\s(])руб\.?(?=$|[\s.,;:!?)])/gi, '$1рублей ');
    s = s.replace(/(^|[\s(])тыс\.?(?=$|[\s.,;:!?)])/gi, '$1тысяч ');

    // Сокращения
    s = s.replace(/PDF/gi, ' пэ-дэ-эф ');
    s = s.replace(/ИНН/gi, ' и-эн-эн ');
    s = s.replace(/ОГРН/gi, ' о-гэ-эр-эн ');

    // Markdown и скобки
    s = s.replace(/[*_`#]/g, ' ');
    s = s.replace(/[\[\]{}]/g, ' ');

    // Спорные ударения (комбинируемый акут)
    s = s.replace(/(^|[^а-яёa-z])убрано(?=$|[^а-яёa-z])/gi, '$1у́брано');
    s = s.replace(/(^|[^а-яёa-z])убрана(?=$|[^а-яёa-z])/gi, '$1у́брана');
    s = s.replace(/(^|[^а-яёa-z])убраны(?=$|[^а-яёa-z])/gi, '$1у́браны');
    s = s.replace(/(^|[^а-яёa-z])убрать(?=$|[^а-яёa-z])/gi, '$1убра́ть');
    s = s.replace(/(^|[^а-яёa-z])убран(?=$|[^а-яёa-z])/gi, '$1у́бран');

    // Пробелы и знаки
    s = s.replace(/\s+/g, ' ');
    s = s.replace(/\s+([.,;:!?])/g, '$1');

    return s.trim();
}

function speak(text) {
    if (settings.ttsEnabled === false) {
        try {
            if (window.AndroidApp && window.AndroidApp.vibrate) {
                const msg = String(text || '');
                const isError = /(не понял|не найдено|нет фото|не хватает|нечего|сколько|какая цена|ошибк|пусто|не распознала)/i.test(msg);

                window.AndroidApp.vibrate(40);

                if (isError) {
                    setTimeout(function () {
                        try { window.AndroidApp.vibrate(70); } catch (e) {}
                    }, 160);
                }
            }
        } catch (e) {}
        return;
    }

    const clean = prepareTtsText(text);
    if (!clean) return;

    if (isRecording && window.AndroidApp && window.AndroidApp.stopVosk) {
        wasRecordingBeforeTts = true;
        window.AndroidApp.stopVosk();
        isRecording = false;
        if (micBtn) { micBtn.classList.remove('recording'); micBtn.innerText = '🎤'; }
    }
    if (window.AndroidApp && window.AndroidApp.speak) window.AndroidApp.speak(clean);
}

window.onTtsDone = function () {
    if (wasRecordingBeforeTts) {
        wasRecordingBeforeTts = false;
        if (window.AndroidApp && window.AndroidApp.startVosk) {
            window.AndroidApp.startVosk();
            isRecording = true;
            if (micBtn) { micBtn.classList.add('recording'); micBtn.innerText = '🛑'; }
            statusDiv.innerText = 'Слушаю...';
        }
    }
};

window.onModelLoaded = () => { statusDiv.innerText = 'Модель готова!'; setTimeout(() => { statusDiv.innerText = ''; }, 2000); };
window.onVoskResult  = (text) => { if (text && text.trim() !== '') statusDiv.innerText = 'Вы сказали: ' + text; };

window.toggleMic = () => {
    if (!isRecording) {
        if (window.AndroidApp) window.AndroidApp.startVosk();
        isRecording = true;
        if (micBtn) { micBtn.classList.add('recording'); micBtn.innerText = '🛑'; }
        statusDiv.innerText = 'Говорите...';
    } else {
        if (window.AndroidApp) window.AndroidApp.stopVosk();
        isRecording = false;
        if (micBtn) { micBtn.classList.remove('recording'); micBtn.innerText = '🎤'; }
        statusDiv.innerText = 'Обработка...';
    }
};

/* ---------- Словари чисел / единиц ---------- */
const NUMBERS_MAP = {
    "ноль":0,"один":1,"одна":1,"два":2,"две":2,"три":3,"четыре":4,"пять":5,"шесть":6,"семь":7,"восемь":8,"девять":9,"десять":10,
    "одиннадцать":11,"двенадцать":12,"тринадцать":13,"четырнадцать":14,"пятнадцать":15,"шестнадцать":16,"семнадцать":17,"восемнадцать":18,"девятнадцать":19,
    "двадцать":20,"тридцать":30,"сорок":40,"пятьдесят":50,"шестьдесят":60,"семьдесят":70,"восемьдесят":80,"девяносто":90,
    "сто":100,"двести":200,"триста":300,"четыреста":400,"пятьсот":500,"шестьсот":600,"семьсот":700,"восемьсот":800,"девятьсот":900,
    "тысяча":1000,"тысячи":1000,"тысяч":1000,"миллион":1000000,"миллиона":1000000,"миллионов":1000000
};
const UNITS_MAP = {
    "квадрат":"м²","квадратов":"м²","квадрата":"м²","кв":"м²","м2":"м²",
    "метр":"м.п.","метров":"м.п.","метра":"м.п.","погонных":"м.п.",
    "штука":"шт.","штук":"шт.","штуки":"шт.","шт":"шт.",
    "комплект":"компл.","комплектов":"компл."
};


/* ---------- Голосовой словарь (грамматика Vosk) ---------- */
let voiceGrammarTimer = null;

function scheduleVoiceGrammar() {
    if (voiceGrammarTimer) clearTimeout(voiceGrammarTimer);
    voiceGrammarTimer = setTimeout(buildVoiceGrammar, 1200);
}

function buildVoiceGrammar() {
    if (window.VOICE_GRAMMAR_ENABLED !== true) return;
    try {
        if (!window.AndroidApp || typeof window.AndroidApp.setVoiceGrammar !== 'function') return;

        const words = {};
        const add = function (value) {
            String(value || '').toLowerCase().replace(/ё/g, 'е').split(/[^а-я0-9]+/).forEach(function (w) {
                if (!w) return;
                if (/^\d+$/.test(w)) return;
                if (w.length < 2) return;
                words[w] = 1;
            });
        };

        const base = 'добавь удали убери переименуй покажи открой закрой перенеси перемести положи создай новый измени исправь ' +
            'сколько потратил потратила получил получила расход приход доход аванс зарплата ' +
            'категория подкатегория раздел работа позиция смета смете смету сметы склад финансы отчёт фото ' +
            'напоминание напомни сохрани сохранить отмена стоп потом цена стоимость количество сумма комментарий ' +
            'работы материалы электрика демонтаж монтаж черновые отделочные продажа возврат инвентаризация';
        base.split(' ').forEach(add);

        loadEstimateSections().forEach(add);
        (currentEstimate || []).forEach(function (i) { add(i.name); add(i.section); });

        const sub = loadFinanceSubcats();
        sub.work.forEach(add);
        sub.materials.forEach(add);

        (financeData || []).forEach(function (i) { add(i.category); });
        (objectsList || []).forEach(add);

        Object.keys(NUMBERS_MAP || {}).forEach(add);

        const list = Object.keys(words).slice(0, 500);
        list.push('[unk]');

        window.AndroidApp.setVoiceGrammar(JSON.stringify(list));
    } catch (e) {}
}

/*---------- Буфер голосового ввода ---------- */
let voiceBuffer = '';
let voiceTimer = null;

window.onVoicePartial = function (text) {
    statusDiv.innerText = '🎙 ' + text;
    statusDiv.style.color = '#888';
};

window.handleVoiceInput = (text) => {
    voiceBuffer += ' ' + text;
    statusDiv.innerText = 'Слушаю: ' + voiceBuffer.trim();
    if (voiceTimer) clearTimeout(voiceTimer);
    voiceTimer = setTimeout(() => {
        const finalText = voiceBuffer.trim();
        voiceBuffer = '';
        try {
            if (handleFinanceVoiceCommands(finalText.toLowerCase())) return;
            if (handleSmetaDialogAnswer(finalText)) return;
        } catch (e) {
            statusDiv.innerText = '⚠️ Ошибка команды: ' + e.message;
        }
        processVoiceCommand(finalText);
    }, 1200);
};

/* ---------- Универсальный парсер чисел ---------- */
function getNumber(str) {
    if (!str) return 0;
    let arr = str.split(' ');
    let result = 0;
    let current = 0;
    for (let w of arr) {
        let cleanW = w.replace(/[^а-яё0-9]/g, '');
        if (!cleanW) continue;

        if (cleanW === 'полтора' || cleanW === 'полторы') {
            current += 1.5;
            continue;
        }
        if (cleanW === 'половина' || cleanW === 'половиной' || cleanW === 'споловиной') {
            current += 0.5;
            continue;
        }

        if (cleanW.match(/^\d+$/)) {
            current += parseFloat(cleanW);
        } else if (NUMBERS_MAP[cleanW] !== undefined) {
            const val = NUMBERS_MAP[cleanW];
            if (val >= 1000) {
                if (current === 0) current = 1;
                result += current * val;
                current = 0;
            } else {
                current += val;
            }
        }
    }
    return result + current;
}

/* ---------- Главный диспетчер ---------- */
function voiceNavigate(viewId, label) {
    switchView(viewId);
    statusDiv.innerText = label;
    speak(label);
}

/* Подтверждение голосом перед нежелательным действием */
function confirmVoiceAction(question, speech, action) {
    window.__voiceAsk = {
        resolver: function (text) {
            const t = String(text || '').toLowerCase().replace(/[.!?]+$/, '').trim();
            if (/^(да|подтверждаю|верно|удали|удалить|давай)$/.test(t)) {
                window.__voiceAsk = null;
                try { action(); } catch (e) { statusDiv.innerText = '⚠️ ' + e.message; speak('Ошибка'); }
                return true;
            }
            if (/^(нет|отмена|не надо|стоп|передумал)$/.test(t)) {
                window.__voiceAsk = null;
                statusDiv.innerText = 'Отменено.';
                speak('Отменено');
                return true;
            }
            statusDiv.innerText = question + ' Да или Нет.';
            speak('Да или нет');
            return false;
        }
    };
    statusDiv.innerText = question + ' Да или Нет.';
    speak(speech || 'Подтвердите');
}

function processVoiceCommand(text) {
    let lower = text.toLowerCase().replace(/,/g, '.');
        lower = lower.replace(/полторы?\s+тысяч[аи]?/g, ' 1500 ');
        lower = lower.replace(/полторы?\s+миллион[а]?/g, ' 1500000 ');
        lower = lower.replace(/([а-яё]+|\d+)\s+с\s+половиной\s+тысяч[аи]?/g, function (m, num) {
            return ' ' + Math.round((getNumber(num) + 0.5) * 1000) + ' ';
        });
        lower = lower.replace(/([а-яё]+|\d+)\s+с\s+половиной\s+миллион[а]?/g, function (m, num) {
            return ' ' + Math.round((getNumber(num) + 0.5) * 1000000) + ' ';
        });
        lower = lower.replace(/([а-яё]+|\d+)\s+с\s+половиной/g, function (m, num) {
            return ' ' + (getNumber(num) + 0.5) + ' ';
        });
        lower = lower.replace(/а\s+част\w*/g, 'очисти')
                     .replace(/а\s+чест\w*/g, 'очисти')
                     .replace(/о\s+част\w*/g, 'очисти');

    lower = lower.replace(/сколько\s+(?:в\s+)?(смерти|смерть|смерте|смертью|смете|сметы|смета|смет)(?=$|[^а-яё])/g, 'сколько в смете');

    let cleanText = lower.replace(/[^а-яё0-9]/g, ' ').replace(/\s+/g, ' ').trim();

    if (/^(помощь|команды|шпаргалка|что ты умеешь)/.test(cleanText)) {
        openVoiceHelp();
        speak('Помощь');
        return;
    }

    /* --- Подтверждение удаления --- */
    if (awaitingConfirm) {
        const words = cleanText.split(' ');
        const hasNo  = words.includes('нет') || cleanText.includes('отмена');
        const hasYes = words.includes('да')  || cleanText.includes('подтверждаю');

        if (hasNo) {
            statusDiv.innerText = '❌ Отменено.'; speak('Отменено');
            awaitingConfirm = false; pendingDeleteAction = null; pendingItemId = null;
            return;
        }
        if (hasYes) {
            if (pendingDeleteAction === 'smeta') {
                currentEstimate = [];
                localStorage.setItem(getStorageKey('estimate'), '[]');
                if (typeof saveEstimateSections === 'function') saveEstimateSections([]);
                if (typeof renderEstimateSections === 'function') renderEstimateSections();
                renderEstimate();
            } else if (pendingDeleteAction === 'finance') {
                financeData = []; localStorage.setItem(getStorageKey('finance'), '[]'); renderFinance();
            } else if (pendingDeleteAction === 'reminders') {
                remindersData = []; localStorage.setItem(getStorageKey('reminders'), '[]'); renderReminders();
            } else if (pendingDeleteAction === 'warehouse') {
                WhCore.purgeObject();
            } else if (pendingDeleteAction === 'warehouse_item') {
                if (pendingItemId != null) WhCore.archiveItem(pendingItemId);
            } else if (pendingDeleteAction === 'finance_item') {
                financeData = financeData.filter(i => i.id !== pendingItemId);
                localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
                renderFinance();
            }
            statusDiv.innerText = '✅ Удалено!'; speak('Удалено');
            updateStats();
            awaitingConfirm = false; pendingDeleteAction = null; pendingItemId = null;
            return;
        }
        awaitingConfirm = false; pendingDeleteAction = null; pendingItemId = null;
        statusDiv.innerText = 'Отменено.'; speak('Отменено');
    }
    /* --- Ответ на предыдущий вопрос --- */
    if (window.__voiceAsk) {
        const ask = window.__voiceAsk;

        if (/^(отмена|нет|не надо|стоп)$/.test(cleanText)) {
            window.__voiceAsk = null;
            statusDiv.innerText = 'Отменено.';
            speak('Отменено');
            return;
        }

        const startsNew = /^(запиши|записать|добавь|добавить|внеси|внести|приход|расход|купил|купила|спиши|спеши|продай|верни|инвентаризац|пересчитай|покажи|открой|перейди|найди|отправь|сохрани|удали|очисти|создай|подпись|снять|камера|галерея)(\s|$)/.test(cleanText);

        if (!startsNew) {
            let answered = false;
            try {
                answered = ask.resolver(cleanText, lower) === true;
            } catch (e) {
                answered = false;
            }

            if (answered) {
                window.__voiceAsk = null;
            }
            return;
        }

        window.__voiceAsk = null;
    }

    /* --- Создание категории склада --- */
    if (awaitingWhCategoryName) {
        awaitingWhCategoryName = false;
        if (cleanText.includes('отмена')) {
            statusDiv.innerText = '❌ Отменено.'; speak('Отменено');
        } else {
            addUserCategoryVoice(cleanText);
        }
        return;
    }
    if (cleanText.includes('категор')) {
        const catCmd = cleanText.match(/(?:создай|добавь|сделай|новая)\s+(?:категорию|категория|категор)\s*(.*)$/);
        if (catCmd) {
            const name = catCmd[1].trim();
            if (!name) {
                awaitingWhCategoryName = true;
                statusDiv.innerText = '📂 Название категории? Скажите его сейчас.';
                speak('Название категории?');
            } else {
                addUserCategoryVoice(name);
            }
            return;
        }
    }

        /* --- Голосовая разблокировка карманного режима --- */
        if (/(разблокир|разблок|сними блок|выключи карман)/.test(cleanText)) {
            if (settings.pocketMode) {
                settings.pocketMode = false;
                localStorage.setItem('my_settings', JSON.stringify(settings));

                const pocketCb = document.getElementById('setting-pocket-mode');
                if (pocketCb) pocketCb.checked = false;

                if (typeof window.applyPocketMode === 'function') window.applyPocketMode(false);

                statusDiv.innerText = '🔓 Карманный режим выключен';
                speak('Разблокировано');
            } else {
                statusDiv.innerText = 'Карманный режим и так выключен.';
            }
            return;
        }

        /* --- Голосовой шлюз (шумная стройка) --- */
        if (settings.voiceGate === true) {
            const gateRe = /^(запиши|записать|добавь|добавить|внеси|внести|приход|расход|купил|купила|закупи|закуп|спиши|списать|продай|продать|верни|вернуть|инвентаризация|пересчитай|покажи|показать|открой|открыть|перейди|зайти|зайди|найди|найти|поиск|истори|архив|стоимость|сколько|отправь|отправить|поделись|перешли|скинь|сохрани|сохранить|скачай|удали|удалить|очисти|очистить|сбрось|создай|сделай|подпись|подпиши|напиши|переименуй|снять|сними|сфот|камера|галерея|закрой|закрыть|да|нет|отмена|стоп|помощь|главная|меню|домой)(\s|$)/;

            let gatePass = gateRe.test(cleanText);

            if (!gatePass) {
                const gateWords = [];
                try {
                    loadEstimateSections().forEach(function (x) { gateWords.push(x); });
                    (currentEstimate || []).forEach(function (i) { gateWords.push(i.name); gateWords.push(i.section); });

                    const sub = loadFinanceSubcats();
                    sub.work.forEach(function (x) { gateWords.push(x); });
                    sub.materials.forEach(function (x) { gateWords.push(x); });
                    (financeData || []).forEach(function (i) { gateWords.push(i.category); });
                } catch (e) {}

                gatePass = gateWords.some(function (w) {
                    const v = String(w || '').toLowerCase().replace(/ё/g, 'е').trim();
                    if (!v) return false;

                    const parts = v.split(/\s+/);
                    return parts.every(function (part) {
                        if (part.length < 3) return true;
                        const stem = part.length >= 4 ? part.slice(0, part.length - 1) : part;
                        return cleanText.indexOf(stem) !== -1;
                    });
                });
            }

            if (!gatePass) {
                statusDiv.innerText = '🎙 Фон пропущен';
                return;
            }
        }

    /* --- Очистка полей и отмена ввода --- */
    const isCancelCmd = /^(отмена|отмени|отменить)$/.test(cleanText);
    const warehouseWideClear = currentMicMode === 'warehouse' && /(архив|объект|склад)/.test(cleanText);
    const isClearCmd = !warehouseWideClear && (
        /(очисти|очистить|сбрось|сбросить)/.test(cleanText) ||
        (isCancelCmd && !window.__pendingReportsSend &&
            (currentMicMode === 'smeta' || currentMicMode === 'finance' || currentMicMode === 'diary' ||
             currentMicMode === 'reminders' || currentMicMode === 'warehouse')));

    if (isClearCmd) {
        if (currentMicMode === 'smeta') {
            document.getElementById('work-name').value = '';
            document.getElementById('work-qty').value  = '';
            document.getElementById('work-price').value = '';
        } else if (currentMicMode === 'finance') {
            document.getElementById('fin-category').value = '';
            document.getElementById('fin-amount').value   = '';
        } else if (currentMicMode === 'diary') {
            document.getElementById('diary-input').value = '';
        } else if (currentMicMode === 'reminders') {
            document.getElementById('rem-text').value = '';
            document.getElementById('rem-date').value = '';
            document.getElementById('rem-time').value = '';
        } else if (currentMicMode === 'warehouse') {
            const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
            setVal('wh-name', '');
            setVal('wh-qty', '');
            setVal('wh-price', '');
            setVal('wh-buy-price', '');
            const cl = document.getElementById('conversions-list'); if (cl) cl.innerHTML = '';
            const il = document.getElementById('ingredients-list'); if (il) il.innerHTML = '';
            const te = document.getElementById('wh-type'); if (te) te.value = 'material';
        }

        if (isCancelCmd) {
            statusDiv.innerText = 'Отменено.';
            speak('Отменено');
        } else {
            statusDiv.innerText = '🧹 Поля очищены!';
            speak('Очищено');
        }
        return;
    }

    /* --- Объекты: список, выбор, создание --- */
    const objNorm = function (s) {
        return String(s || '').toLowerCase().replace(/ё/g, 'е')
            .replace(/[^а-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    };
    const objMatches = function (query) {
        const q = objNorm(query);
        if (!q) return [];
        const exact = objectsList.filter(function (o) { return objNorm(o) === q; });
        if (exact.length) return exact;
        return objectsList.filter(function (o) {
            const n = objNorm(o);
            return n.indexOf(q) !== -1 || q.indexOf(n) !== -1;
        });
    };
    const openObjectByName = function (name) {
        selectObject(name);
        statusDiv.innerText = 'Открыт объект: ' + name;
        speak('Открываю объект ' + name);
    };
    const askObjectChoice = function (matches) {
        window.__voiceAsk = {
            resolver: function (answer) {
                const cleanAnswer = String(answer || '').replace(/^\s*объект\s+/i, '').trim();
                const found = objMatches(cleanAnswer);
                const hit = found.find(function (o) { return matches.indexOf(o) !== -1; }) || found[0];
                if (hit) {
                    window.__voiceAsk = null;
                    openObjectByName(hit);
                    return true;
                }
                statusDiv.innerText = 'Не понял. Скажите название объекта.';
                speak('Назовите объект');
                return false;
            }
        };
        statusDiv.innerText = 'Какой объект: ' + matches.join(' или ') + '?';
        speak('Какой объект?');
    };

    if (/^(?:покажи|открой|список)\s+(?:все\s+)?объект(?:ы|ов)?$/.test(cleanText) || cleanText === 'объекты') {
        switchView('objects');
        statusDiv.innerText = 'Список объектов.';
        speak('Объекты');
        return;
    }

    if (/^(личный режим|личное|личный блок|для себя)$/.test(cleanText)) {
        selectPersonalMode();
        statusDiv.innerText = 'Открыт личный блок.';
        speak('Личный блок');
        return;
    }

    const openObjMatch = String(text).match(/^\s*(?:открой|открыть|переключись на|перейди на|зайди в)\s+объект\s+(.+)$/i);
    if (openObjMatch) {
        const query = openObjMatch[1].replace(/[.!?]+$/, '').trim();
        const found = objMatches(query);
        if (!found.length) {
            statusDiv.innerText = 'Объект «' + query + '» не найден.';
            speak('Объект не найден');
        } else if (found.length === 1) {
            openObjectByName(found[0]);
        } else {
            askObjectChoice(found);
        }
        return;
    }

    const createObjMatch = String(text).match(/^\s*(?:создай|создать|добавь|добавить|новый)\s+объект\s+(.+)$/i);
    if (createObjMatch) {
        let name = createObjMatch[1].replace(/[.!?]+$/, '').trim();
        if (!name) {
            statusDiv.innerText = 'Название объекта?';
            speak('Название объекта?');
            return;
        }
        name = name.charAt(0).toUpperCase() + name.slice(1);

        const exactExisting = objectsList.find(function (o) { return objNorm(o) === objNorm(name); });
        if (exactExisting) {
            statusDiv.innerText = 'Объект «' + exactExisting + '» уже есть. Открываю.';
            speak('Объект уже есть');
            openObjectByName(exactExisting);
            return;
        }

        confirmVoiceAction('Создать объект «' + name + '»?', 'Создать объект?', function () {
            objectsList.push(name);
            localStorage.setItem('my_objects', JSON.stringify(objectsList));
            selectObject(name);
            statusDiv.innerText = '✅ Объект создан: ' + name;
            speak('Объект создан');
        });
        return;
    }

    /* --- Навигация --- */
    if (/(главная|меню|назад)/.test(cleanText)) { voiceNavigate(currentObject ? 'home' : 'objects', currentObject ? 'Главная' : 'Объекты'); return; }

    const navVerb = /(открой|открыть|откройте|перейди|перейти|зайди|зайти|покажи|показать)/.test(cleanText);
    const navSkip = /(архив|истори|заканчива|отсутств|поиск|найди|найти|отслежива|следи)/.test(cleanText);

    if (!navSkip && (cleanText === 'смета' || (navVerb && /смет/.test(cleanText)))) {
        voiceNavigate('smeta', 'Смета'); return;
    }
    if (!navSkip && (cleanText === 'финансы' || (navVerb && /(финанс|деньг)/.test(cleanText)))) {
        voiceNavigate('finance', 'Финансы'); return;
    }
    if (!navSkip && (cleanText === 'дневник' || (navVerb && /дневник/.test(cleanText)))) {
        voiceNavigate('diary', 'Дневник'); return;
    }
    if (!navSkip && (cleanText === 'напоминания' || (navVerb && /напомин/.test(cleanText)))) {
        voiceNavigate('reminders', 'Напоминания'); return;
   }
        if (!navSkip && (/^(склад|вклад|в клад)$/.test(cleanText) ||
           (navVerb && /(склад|вклад|в клад)/.test(cleanText)))) {
        voiceNavigate('warehouse', 'Склад'); return;
    }
    if (!navSkip && (cleanText === 'настройки' || (navVerb && /настройк/.test(cleanText)))) {
        voiceNavigate('settings', 'Настройки'); return;
    }
    if (!navSkip && (/^отч[её]т(ы|ов)?$/.test(cleanText) || (navVerb && /отч[её]т/.test(cleanText)))) {
        voiceNavigate('reports', 'Отчёты'); return;
    }

    /* --- Удалить последнее напоминание --- */
    if (currentMicMode === 'reminders' && /^(удали|удалить)\s+последн/.test(cleanText)) {
        if (!remindersData.length) {
            statusDiv.innerText = 'Напоминаний нет.';
            speak('Напоминаний нет');
            return;
        }
        const lastReminder = remindersData.slice().sort(function (a, b) {
            return Number(b.id) - Number(a.id);
        })[0];
        confirmVoiceAction(
            'Удалить напоминание «' + (lastReminder.text || '') + '»?',
            'Удалить напоминание?',
            function () {
                remindersData = remindersData.filter(function (r) { return r.id !== lastReminder.id; });
                localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
                renderReminders();
                statusDiv.innerText = '🗑 Напоминание удалено.';
                speak('Удалено');
            }
        );
        return;
    }

    /* --- Удаление раздела --- */
    const isDeleteSmeta     = /удал(ить|и)?\s+смет[уа]/.test(cleanText);
    const isDeleteFin       = /удал(ить|и)?\s+финанс[ыа]/.test(cleanText);
    const isDeleteDiary     = /удал(ить|и)?\s+дневник[а]?/.test(cleanText);
    const isDeleteReminders = /удал(ить|и)?\s+напоминани[яй]/.test(cleanText);
    const isDeleteWarehouse = /удал(ить|и)?\s+склад/.test(cleanText);

    if (isDeleteSmeta || isDeleteFin || isDeleteDiary || isDeleteReminders || isDeleteWarehouse) {
        awaitingConfirm = true;
        pendingDeleteAction = isDeleteSmeta ? 'smeta'
            : isDeleteFin ? 'finance'
            : isDeleteDiary ? 'diary'
            : isDeleteReminders ? 'reminders'
            : 'warehouse';
        speak('Вы уверены?');
        statusDiv.innerText = "⚠️ Удалить всё? Скажите 'Да' или 'Нет'.";
        return;
    }

        /* --- Отчёты: выбор фото для отправки и сохранения --- */
        if (currentMicMode === 'reports') {
            const sendReportsSubset = function (ids, share) {
                const saved = reportsData;
                reportsData = reportsData.filter(function (i) { return ids.indexOf(Number(i.id)) !== -1; });

                let done;
                try {
                    done = share ? sendPhotosReport(ids) : exportReportsPDF(ids);
                } catch (e) {
                    reportsData = saved;
                    statusDiv.innerText = 'Ошибка отправки: ' + e.message;
                    return;
                }

                Promise.resolve(done).finally(function () {
                    reportsData = saved;
                });

                if (share) {
                    localStorage.setItem(getStorageKey('reports_last_sent'), String(Date.now()));
                }

                statusDiv.innerText = share
                    ? '📤 Отправляю ' + ids.length + ' фото...'
                    : '💾 Сохраняю ' + ids.length + ' фото...';
                speak(share ? 'Отправляю' : 'Сохраняю');
            };

            const isSendWord = /(отправ|подел|перешл|скин|сохран|скачай)/.test(cleanText);
            const isPhotoWord = /(фото|снимк|кадр|отч[её]т)/.test(cleanText);

            if (window.__pendingReportsSend) {
                const pending = window.__pendingReportsSend;

                if (/^(да|подтверждаю|отправляй|давай|конечно)/.test(cleanText)) {
                    window.__pendingReportsSend = null;
                    sendReportsSubset(pending.ids, pending.share);
                    return;
                }

                if (/^(нет|отмена|не надо|стоп|закрой|закрыть|передумал)/.test(cleanText)) {
                    window.__pendingReportsSend = null;
                    statusDiv.innerText = 'Отправка отменена.';
                    speak('Отменено');
                    return;
                }

                window.__pendingReportsSend = null;
            }

            if (isSendWord && isPhotoWord) {
                const share = /(отправ|подел|перешл|скин)/.test(cleanText);
                const allPhotos = reportsData.filter(function (i) { return i.type === 'photo'; });

                if (!allPhotos.length) {
                    statusDiv.innerText = 'Фото пока нет.';
                    speak('Нет фото');
                    return;
                }

                let subset = null;
                let label = '';

                if (/вс[её]/.test(cleanText) && !/(сегодня|недел|месяц)/.test(cleanText)) {
                    subset = allPhotos.slice();
                    label = 'все фото';
                } else if (/(сегодня|недел|месяц)/.test(cleanText)) {
                    const nowTs = Date.now();
                    const startOfDay = new Date();
                    startOfDay.setHours(0, 0, 0, 0);
                    const weekAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
                    const nowDate = new Date();

                    subset = allPhotos.filter(function (i) {
                        const ts = Number(i.timestamp || 0);
                        if (/сегодня/.test(cleanText)) return ts >= startOfDay.getTime();
                        if (/недел/.test(cleanText)) return ts >= weekAgo;
                        const d = new Date(ts);
                        return d.getFullYear() === nowDate.getFullYear() && d.getMonth() === nowDate.getMonth();
                    });
                    label = /сегодня/.test(cleanText) ? 'за сегодня'
                        : (/недел/.test(cleanText) ? 'за неделю' : 'за месяц');
                } else if (/(это|текущ)/.test(cleanText) && window.__reportViewerList) {
                    const list = window.__reportViewerList || [];
                    const idx = window.__reportViewerIndex || 0;
                    const curId = list[idx];

                    subset = allPhotos.filter(function (i) { return Number(i.id) === Number(curId); });
                    label = 'это фото';
                } else if (/последн/.test(cleanText)) {
                    const last = allPhotos.reduce(function (a, b) {
                        return Number(a.id) > Number(b.id) ? a : b;
                    });
                    subset = [last];
                    label = 'последнее фото';
                } else {
                    const lastSent = Number(localStorage.getItem(getStorageKey('reports_last_sent'))) || 0;
                    subset = allPhotos.filter(function (i) { return Number(i.timestamp || 0) > lastSent; });
                    label = 'новые фото';
                }

                if (!subset || !subset.length) {
                    statusDiv.innerText = 'Нечего отправлять: ' + label + ' нет.';
                    speak('Нет фото для отправки');
                    return;
                }

                const ids = subset.map(function (i) { return Number(i.id); });

                if (share) {
                    window.__pendingReportsSend = { ids: ids, share: true };
                    statusDiv.innerText = '📤 ' + subset.length + ' фото (' + label + '). Скажите «Да» или «Нет».';
                    speak(subset.length + ' фото. Отправляю?');
                    return;
                }

                sendReportsSubset(ids, false);
            }
        }

    /* --- PDF: сохранить или отправить --- */
    const pdfProbe = lower + ' ' + cleanText;
    const pdfTokens = pdfProbe.replace(/[^а-яa-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const pdfAction = /(сохран|отправ|подел|перешл|скин|скача|скачай)/.test(cleanText);

    const pdfSkel = function (s) {
        return String(s).replace(/[аеёиоуыэюяй]/g, '');
    };

    const pdfLevenshtein = function (a, b) {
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
                prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
                last = tmp;
            }
        }
        return prev[b.length];
    };

    let isPdfCommand = false;
    for (let i = 0; i < pdfTokens.length && !isPdfCommand; i++) {
        for (let n = 1; n <= 3 && i + n <= pdfTokens.length; n++) {
            const raw = pdfTokens.slice(i, i + n).join('');
            if (raw === 'pdf' || raw === 'пдф' || raw === 'файл' || raw === 'документ') {
                isPdfCommand = true;
                break;
            }
            const sk = pdfSkel(raw);
            if (sk.length < 2 || sk.length > 5) continue;
            if (sk.length === 2 && !(sk[0] === 'п' && sk[1] === 'ф')) continue;
            const sim = 1 - pdfLevenshtein(sk, 'пдф') / Math.max(sk.length, 3);
            if (sim >= 0.8 || (pdfAction && sim >= 0.6) || (sk.length >= 3 && sim >= 0.65)) {
                isPdfCommand = true;
                break;
            }
        }
    }

    const pdfByObject =
        (pdfAction && currentMicMode === 'smeta' && /смет/.test(cleanText)) ||
        (pdfAction && currentMicMode === 'reports' && /отч[её]т/.test(cleanText)) ||
        (pdfAction && currentMicMode === 'warehouse' && /склад/.test(cleanText));

    if (isPdfCommand || pdfByObject) {
        const wantsShare = /(отправ|подел|перешл|скин)/.test(cleanText);

        if (currentMicMode === 'smeta') {
            if (wantsShare && typeof shareEstimate === 'function') shareEstimate();
            else if (typeof downloadPDF === 'function') downloadPDF();
            statusDiv.innerText = wantsShare ? 'Отправляю PDF сметы...' : 'Сохраняю PDF сметы...';
            speak(wantsShare ? 'Отправляю' : 'Сохраняю');
            return;
        }

        if (currentMicMode === 'reports') {
            if (wantsShare && typeof openReportsPicker === 'function' && !reportsSelected.size) {
                openReportsPicker('send');
                statusDiv.innerText = 'Выберите фото для отправки.';
                speak('Выберите фото');
                return;
            }
            if (wantsShare && typeof sendPhotosReport === 'function') sendPhotosReport();
            else if (typeof exportReportsPDF === 'function') exportReportsPDF();
            statusDiv.innerText = wantsShare ? 'Отправляю фотоотчёт...' : 'Сохраняю фотоотчёт...';
            speak(wantsShare ? 'Отправляю' : 'Сохраняю');
            return;
        }

        if (currentMicMode === 'warehouse') {
            if (wantsShare && typeof shareWarehousePDF === 'function') {
                statusDiv.innerText = 'Отправляю PDF склада...';
                speak('Отправляю');
                shareWarehousePDF();
            } else {
                statusDiv.innerText = 'Сохраняю PDF склада...';
                speak('Сохраняю');
                if (typeof exportWarehousePDF === 'function') exportWarehousePDF();
            }
            return;
        }

        if (currentMicMode === 'finance') {
            statusDiv.innerText = 'PDF финансов пока нет.';
            speak('PDF финансов пока нет');
            return;
        }

        statusDiv.innerText = 'PDF доступен в смете, отчётах и на складе.';
        speak('Откройте смету, отчёты или склад');
        return;
    }

    /* --- Отчёты: просмотр, предпросмотр, камера, галерея, подпись, фильтры --- */
    if (currentMicMode === 'reports') {
        const repViewer = document.getElementById('rep-viewer');
        const repViewerOpen = repViewer && repViewer.style.display !== 'none' && repViewer.innerHTML.trim() !== '';

        if (repViewerOpen) {
            if (/(закрой|закрыть|убери)/.test(cleanText)) {
                if (typeof closeReportViewer === 'function') closeReportViewer();
                statusDiv.innerText = 'Фото закрыто.';
                speak('Закрыто');
                return;
            }

            if (/(следующ|дальше|вперёд)/.test(cleanText)) {
                if (typeof showReportOffset === 'function') showReportOffset(1);
                statusDiv.innerText = 'Следующее фото.';
                speak('Дальше');
                return;
            }

            if (/предыдущ/.test(cleanText)) {
                if (typeof showReportOffset === 'function') showReportOffset(-1);
                statusDiv.innerText = 'Предыдущее фото.';
                speak('Назад');
                return;
            }
        }

        const repOverlay = document.getElementById('rep-preview-overlay');

        if (repOverlay) {
            const repOverlayCaption = repOverlay.querySelector('#rep-preview-caption');

            if (/^(подпись|подпиши|подписать)(\s|$)/.test(cleanText)) {
                const capText = cleanText.replace(/^(подпись|подпиши|подписать)\s*/, '').trim();
                if (repOverlayCaption && capText) {
                    repOverlayCaption.value = capText.charAt(0).toUpperCase() + capText.slice(1);
                    statusDiv.innerText = '📝 Подпись добавлена.';
                    speak('Подпись добавлена');
                } else {
                    statusDiv.innerText = '📝 Что написать в подписи?';
                    speak('Что написать в подписи');
                }
                return;
            }

            if (/(сохран|готово|^ок$)/.test(cleanText)) {
                const repSaveBtn = repOverlay.querySelector('#rep-preview-save');
                if (repSaveBtn) repSaveBtn.click();
                statusDiv.innerText = '✅ Фото сохранено.';
                speak('Сохранено');
                return;
            }

            if (/(пересня|заново|повтори|другое фото)/.test(cleanText)) {
                const repRetakeBtn = repOverlay.querySelector('#rep-preview-retake');
                if (repRetakeBtn) repRetakeBtn.click();
                statusDiv.innerText = '📸 Пересъёмка...';
                speak('Переснимаем');
                return;
            }

            if (/(отмен|не надо|удали|убери|закрой)/.test(cleanText)) {
                const repCancelBtn = repOverlay.querySelector('#rep-preview-cancel');
                if (repCancelBtn) repCancelBtn.click();
                statusDiv.innerText = 'Отменено.';
                speak('Отменено');
                return;
            }
        }

        if (/^(подпись|подпиши|подписать)(\s|$)/.test(cleanText)) {
            const cap = cleanText.replace(/^(подпись|подпиши|подписать)\s*/, '').trim();
            const capEl = document.getElementById('rep-caption');
            if (capEl && cap) {
                capEl.value = cap.charAt(0).toUpperCase() + cap.slice(1);
                statusDiv.innerText = '📝 Подпись добавлена.';
                speak('Подпись добавлена');
            } else {
                statusDiv.innerText = '📝 Что написать в подписи?';
                speak('Что написать в подписи');
            }
            return;
        }

        const repShowVerb = /(покажи|показать|открой|открыть)/.test(cleanText);
        const repPhotoWord = /(фото|снимк|кадр)/.test(cleanText);

        if (repShowVerb && repPhotoWord && /(сегодня|недел|месяц)/.test(cleanText)) {
            let repPeriod = 'today';
            if (/недел/.test(cleanText)) repPeriod = 'week';
            else if (/месяц/.test(cleanText)) repPeriod = 'month';

            if (typeof setReportsFilter === 'function') setReportsFilter(repPeriod);

            const repNowTs = Date.now();
            const repStartOfDay = new Date();
            repStartOfDay.setHours(0, 0, 0, 0);
            const repWeekAgo = repNowTs - 7 * 24 * 60 * 60 * 1000;
            const repNowDate = new Date();

            const repPeriodPhotos = reportsData.filter(function (i) {
                if (i.type !== 'photo') return false;
                const ts = Number(i.timestamp || 0);
                if (repPeriod === 'today') return ts >= repStartOfDay.getTime();
                if (repPeriod === 'week') return ts >= repWeekAgo;
                const d = new Date(ts);
                return d.getFullYear() === repNowDate.getFullYear() && d.getMonth() === repNowDate.getMonth();
            });

            if (!repPeriodPhotos.length) {
                statusDiv.innerText = 'За этот период фото нет.';
                speak('За этот период фото нет');
                return;
            }

            const repPeriodLast = repPeriodPhotos.reduce(function (a, b) {
                return (Number(a.id) > Number(b.id)) ? a : b;
            });

            if (typeof openReportViewer === 'function') openReportViewer(repPeriodLast.id);
            statusDiv.innerText = '🖼 Открываю все фото за период.';
            speak('Открываю фото за период');
            return;
        }

        const repWantsGallery = /(галере|из файлов|из памяти|выбери фото|выбрать фото|добавь фото|добавить фото)/.test(cleanText);
        const repWantsCamera = /(сня|сним|сфот|фотограф|камер)/.test(cleanText) ||
            /(сделай|сделать)\s+фото/.test(cleanText) || cleanText === 'фото';

        if (repWantsCamera && !repWantsGallery) {
            if (typeof captureMedia === 'function') captureMedia('camera');
            statusDiv.innerText = '📸 Открываю камеру...';
            speak('Камера');
            return;
        }

        if (repWantsGallery) {
            if (typeof captureMedia === 'function') captureMedia('gallery');
            statusDiv.innerText = '🖼 Открываю галерею...';
            speak('Галерея');
            return;
        }

        if (/(сегодня|за сегодня)/.test(cleanText)) {
            if (typeof setReportsFilter === 'function') setReportsFilter('today');
            statusDiv.innerText = '📅 Фильтр: сегодня.';
            speak('Сегодня');
            return;
        }

        if (/недел/.test(cleanText)) {
            if (typeof setReportsFilter === 'function') setReportsFilter('week');
            statusDiv.innerText = '📅 Фильтр: неделя.';
            speak('Неделя');
            return;
        }

        if (/месяц/.test(cleanText)) {
            if (typeof setReportsFilter === 'function') setReportsFilter('month');
            statusDiv.innerText = '📅 Фильтр: месяц.';
            speak('Месяц');
            return;
        }

        if (/(вс[её] фото|вс[её] снимки|покажи вс[её]|вс[её] отч[её]ты)/.test(cleanText)) {
            if (typeof setReportsFilter === 'function') setReportsFilter('all');
            statusDiv.innerText = '📅 Фильтр: все фото.';
            speak('Все фото');
            return;
        }

        if (/(покажи|открой|открыть)\s+(это\s+)?фото|фото\s+покажи/.test(cleanText)) {
            const repPhotos = reportsData.filter(function (i) { return i.type === 'photo'; });
            if (!repPhotos.length) {
                statusDiv.innerText = 'Фото пока нет.';
                speak('Нет фото');
                return;
            }
            if (typeof setReportsFilter === 'function') setReportsFilter('all');
            const repLast = repPhotos.reduce(function (a, b) {
                return (Number(a.id) > Number(b.id)) ? a : b;
            });
            if (typeof openReportViewer === 'function') openReportViewer(repLast.id);
            statusDiv.innerText = '🖼 Открыто последнее фото.';
            speak('Открыто последнее фото');
            return;
        }

        if (/последн/.test(cleanText) && /(фото|снимок|кадр)/.test(cleanText)) {
            const repPhotos = reportsData.filter(function (i) { return i.type === 'photo'; });
            if (!repPhotos.length) {
                statusDiv.innerText = 'Фото пока нет.';
                speak('Нет фото');
                return;
            }
            const repLast = repPhotos.reduce(function (a, b) {
                return (Number(a.id) > Number(b.id)) ? a : b;
            });
            if (typeof openReportViewer === 'function') openReportViewer(repLast.id);
            statusDiv.innerText = '🖼 Открыто последнее фото.';
            speak('Открыто последнее фото');
            return;
        }

        if (/сколько/.test(cleanText) && /(фото|снимк)/.test(cleanText)) {
            const repPhotos = reportsData.filter(function (i) { return i.type === 'photo'; });
            const repToday = new Date().toLocaleDateString('ru-RU');
            const repTodayCount = repPhotos.filter(function (i) { return i.date === repToday; }).length;
            statusDiv.innerText = '📸 Фото: ' + repPhotos.length + ', за сегодня: ' + repTodayCount;
            speak('Фото ' + repPhotos.length + ', за сегодня ' + repTodayCount);
            return;
        }
    }

    /* --- Удалить последнюю запись (с подтверждением) --- */
    if (/^(удали|удалить)\s+последн/.test(cleanText)) {
        if (currentMicMode === 'smeta') {
            if (!currentEstimate.length) { statusDiv.innerText = 'Смета пуста.'; speak('Смета пуста'); return; }
            const removed = currentEstimate[currentEstimate.length - 1];
            confirmVoiceAction('Удалить последнюю работу «' + (removed.name || '') + '»?', 'Удалить последнюю работу?', function () {
                currentEstimate = currentEstimate.filter(function (i) { return i.id !== removed.id; });
                localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
                updateStats(); renderEstimate();
                statusDiv.innerText = '🗑 Удалено: ' + (removed.name || 'работа'); speak('Удалено');
            });
            return;
        }

        if (currentMicMode === 'finance') {
            let removed = null;
            for (let i = financeData.length - 1; i >= 0; i--) {
                const r = financeData[i];
                if (r.voided) continue;
                if (isWarehouseLinkedFinance(r)) continue;
                removed = r; break;
            }
            if (!removed) { statusDiv.innerText = 'Нет записей, которые можно удалить.'; speak('Нечего удалять'); return; }
            confirmVoiceAction('Удалить «' + (removed.category || 'запись') + '» на ' +
                Number(removed.amount || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() + '?',
                'Удалить последнюю запись?', function () {
                    financeData = financeData.filter(function (r) { return r.id !== removed.id; });
                    localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
                    renderFinance();
                    statusDiv.innerText = '🗑 Удалено: ' + (removed.category || 'запись'); speak('Удалено');
                });
            return;
        }

        if (currentMicMode === 'diary') {
            if (!diaryData.length) { statusDiv.innerText = 'Дневник пуст.'; speak('Дневник пуст'); return; }
            const removed = diaryData[diaryData.length - 1];
            const shortText = String(removed.text || '').slice(0, 50);
            confirmVoiceAction('Удалить последнюю запись «' + shortText + '»?', 'Удалить последнюю запись?', function () {
                diaryData = diaryData.filter(function (i) { return i.id !== removed.id; });
                localStorage.setItem(getStorageKey('diary'), JSON.stringify(diaryData));
                renderDiary();
                statusDiv.innerText = '🗑 Последняя запись удалена.'; speak('Удалено');
            });
            return;
        }

        if (currentMicMode === 'warehouse') {
            const ops = WhCore.getOps().filter(function (o) { return o.status !== 'voided'; });
            if (!ops.length) { statusDiv.innerText = 'Операций на складе нет.'; speak('Нечего отменять'); return; }
            const lastOp = ops.reduce(function (a, b) { return String(a.ts) > String(b.ts) ? a : b; });
            confirmVoiceAction('Отменить последнюю операцию по складу?', 'Отменить последнюю операцию?', function () {
                try {
                    WhCore.voidOp(lastOp.id); renderWarehouse(); updateStats();
                    statusDiv.innerText = '↩ Последняя операция отменена.'; speak('Отменено');
                } catch (e) { statusDiv.innerText = '⚠️ ' + e.message; speak('Нельзя отменить'); }
            });
            return;
        }

        statusDiv.innerText = 'На этом экране удалять нечего.'; speak('Нечего удалять'); return;
    }

    /* --- Делегирование парсерам --- */
    if (currentMicMode === 'smeta')          parseSmetaVoice(lower);
    else if (currentMicMode === 'finance')   parseFinanceVoice(lower);
    else if (currentMicMode === 'diary')     parseDiaryVoice(lower);
    else if (currentMicMode === 'reminders') parseReminderVoice(lower);
    else if (currentMicMode === 'warehouse') parseWarehouseVoice(lower);

}

/* ============================================================
   Часть 3: парсеры голоса (смета, финансы, дневник, напоминания)
   ============================================================ */
   /* ============================================================
      Голосовой диалог: общий сборщик полей
      ============================================================ */
   window.__voiceDialog = null;

   function voiceFieldMissing(field, draft) {
       const v = draft[field.key];
       if (v === undefined || v === null || v === '') return true;
       if (field.positive && !(Number(v) > 0)) return true;
       return false;
   }

   function askNextVoiceField(dlg) {
       if (!dlg || !dlg.spec) return;

       const fields = dlg.spec.fields || [];

       while (dlg.index < fields.length && !voiceFieldMissing(fields[dlg.index], dlg.draft)) {
           dlg.index++;
       }

       if (dlg.index >= fields.length) {
           finishVoiceDialog(dlg);
           return;
       }

       const f = fields[dlg.index];

       window.__voiceAsk = {
           resolver: function (text) {
               return answerVoiceField(dlg, text);
           }
       };

       statusDiv.innerText = '📝 ' + (f.question || '');
       speak(f.speak || f.question || '');
   }

   function answerVoiceField(dlg, text) {
       if (!dlg || !dlg.spec) return false;

       const f = dlg.spec.fields[dlg.index];
       if (!f) return false;

       let val = null;
       try {
           val = f.parse ? f.parse(text) : String(text || '').trim();
       } catch (e) {
           val = null;
       }

       const bad = val === null || val === undefined || val === '' ||
           (f.positive && !(Number(val) > 0));

       if (bad) {
           statusDiv.innerText = '📝 ' + (f.retry || f.question || 'Повторите.');
           speak(f.retrySpeak || f.speak || f.question || 'Повторите');
           return false;
       }

       dlg.draft[f.key] = val;
       dlg.index++;
       askNextVoiceField(dlg);
       return false;
   }

   function finishVoiceDialog(dlg) {
       window.__voiceAsk = null;
       window.__voiceDialog = null;

       if (dlg.spec && typeof dlg.spec.onDone === 'function') {
           dlg.spec.onDone(dlg.draft);
       }
   }

   function startVoiceDialog(spec) {
       const dlg = {
           spec: spec,
           draft: spec.draft ? spec.draft : {},
           index: 0
       };

       window.__voiceDialog = dlg;
       askNextVoiceField(dlg);
   }


/* ---------- Смета: управление позициями голосом ---------- */
function scrollToSmetaForm() {
    const el = document.getElementById('work-name');
    if (!el) return;
    const card = el.closest('.form-card') || el;
    try {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
        try { card.scrollIntoView(); } catch (e2) {}
    }
}

function handleSmetaDialogAnswer(text) {
    if (!window.__voiceAsk || window.__voiceAsk.smetaDialog !== true) return false;

    const t = String(text || '').trim();

    if (/^(отмена|отмени|стоп)$/i.test(t)) {
        window.__voiceAsk = null;
        statusDiv.innerText = 'Отменено.';
        speak('Отменено');
        return true;
    }

    const ask = window.__voiceAsk;
    let answered = false;
    try { answered = ask.resolver(t) === true; } catch (e) { answered = false; }
    if (answered && window.__voiceAsk === ask) window.__voiceAsk = null;
    return true;
}

function handleSmetaManageCommands(lower) {
    const txt = String(lower || '').toLowerCase().replace(/ё/g, 'е').trim();
    const items = currentEstimate || [];

    function norm(v) { return String(v || '').toLowerCase().replace(/ё/g, 'е').trim(); }

    function wordSame(a, b) {
        if (a === b) return true;
        const n = Math.min(a.length, b.length);
        if (n < 4) return false;
        return a.slice(0, n - 1) === b.slice(0, n - 1);
    }

    function same(a, b) {
        const x = norm(a);
        const y = norm(b);
        if (!x || !y) return false;
        if (x === y) return true;

        const xw = x.split(/\s+/);
        const yw = y.split(/\s+/);

        if (xw.length === yw.length) {
            let ok = true;
            for (let i = 0; i < xw.length; i++) {
                if (!wordSame(xw[i], yw[i])) { ok = false; break; }
            }
            if (ok) return true;
        }

        if (x.indexOf(y) === 0 || y.indexOf(x) === 0) return true;

        const xs = x.replace(/\s+/g, '');
        const ys = y.replace(/\s+/g, '');
        if (xs === ys) return true;
        if (xs.indexOf(ys) === 0 || ys.indexOf(xs) === 0) return true;

        const n = Math.min(xs.length, ys.length);
        if (n >= 4 && xs.slice(0, n - 1) === ys.slice(0, n - 1)) return true;
        return false;
    }

    function extractName(text) {
        let s = String(text || '').replace(/[«»"]/g, ' ');
        s = s.replace(/^.*?(работу|работа|работы|позицию|позиция|позиции)\s*/, '');
        s = s.replace(/^(по|за|на)\s+/, '');
        return s.trim();
    }

    function findItem(name) {
        const n = norm(name);
        if (!n) return null;
        let best = null;
        items.forEach(function (it) {
            if (same(it.name, n)) {
                if (!best || norm(it.name).length < norm(best.name).length) best = it;
            }
        });
        return best;
    }

    function readNum(text) {
        const t = String(text || '').toLowerCase().replace(/[^а-яё0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return 0;
        if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
        const v = getNumber(t);
        return v > 0 ? v : 0;
    }

    function matchSection(name) {
        const list = loadEstimateSections();
        const n = norm(name);
        const found = list.find(function (s) { return same(s, n); });
        return found || null;
    }

    if (/(создай|новый|добавь)\s+раздел\s+(.+)$/.test(txt)) {
        const m = txt.match(/(?:создай|новый|добавь)\s+раздел\s+(.+)$/);
        let name = String(m[1] || '').replace(/[«»"]/g, '').trim();

        if (name && !/\d/.test(name) && name.split(/\s+/).length <= 5) {
            name = name.charAt(0).toUpperCase() + name.slice(1);
            const list = loadEstimateSections();

            if (list.some(function (s) { return s.toLowerCase() === name.toLowerCase(); })) {
                statusDiv.innerText = 'Раздел «' + name + '» уже есть.';
                speak('Такой раздел уже есть');
            } else {
                list.push(name);
                saveEstimateSections(list);
                renderEstimateSections();
                statusDiv.innerText = '✅ Раздел добавлен: ' + name;
                speak('Раздел добавлен');
            }
            return true;
        }
    }

    if (/переименуй\s+раздел/.test(txt)) {
        const m = txt.match(/переименуй\s+раздел\s+(.+?)\s+в\s+(.+)$/);
        if (m) {
            const oldN = m[1].replace(/[«»"]/g, '').trim();
            let newN = m[2].replace(/[«»"]/g, '').trim();
            newN = newN.charAt(0).toUpperCase() + newN.slice(1);

            const list = loadEstimateSections();
            const idx = list.findIndex(function (s) { return s.toLowerCase() === oldN.toLowerCase(); });

            if (idx === -1) {
                statusDiv.innerText = 'Раздел «' + oldN + '» не найден.';
                speak('Не найден');
                return true;
            }

            list[idx] = newN;
            saveEstimateSections(list);

            currentEstimate.forEach(function (it) {
                if (String(it.section || '').toLowerCase() === oldN.toLowerCase()) it.section = newN;
            });
            localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));

            renderEstimateSections();
            renderEstimate();
            statusDiv.innerText = '✏️ Раздел переименован: ' + newN;
            speak('Переименовано');
            return true;
        }
    }

    if (/(убери|удали)\s+раздел/.test(txt)) {
        const m = txt.match(/(?:убери|удали)\s+раздел\s+(.+)$/);
        const name = m ? m[1].replace(/[«»"]/g, '').trim() : '';

        const list = loadEstimateSections();
        const idx = list.findIndex(function (s) { return s.toLowerCase() === name.toLowerCase(); });

        if (idx === -1) {
            statusDiv.innerText = 'Раздел «' + name + '» не найден.';
            speak('Не найден');
            return true;
        }

        const canonical = list[idx];
        const affected = currentEstimate.filter(function (it) {
            return String(it.section || '').toLowerCase() === name.toLowerCase();
        }).length;

        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(да|убери|удали|удалить|подтверждаю|верно)$/.test(t)) {
                    const list2 = loadEstimateSections().filter(function (s) { return s.toLowerCase() !== name.toLowerCase(); });
                    saveEstimateSections(list2);

                    currentEstimate.forEach(function (it) {
                        if (String(it.section || '').toLowerCase() === name.toLowerCase()) it.section = '';
                    });
                    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));

                    renderEstimateSections();
                    renderEstimate();
                    window.__voiceAsk = null;
                    statusDiv.innerText = '🗑 Раздел убран: ' + canonical + '. Работы — в «Без раздела».';
                    speak('Раздел убран');
                    return true;
                }
                if (/^(нет|отмена|не надо|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                statusDiv.innerText = 'Убрать раздел «' + canonical + '»? Да или Нет.';
                speak('Да или нет');
                return false;
            }
        };

        statusDiv.innerText = 'Убрать раздел «' + canonical + '»? Работы (' + affected + ') перейдут в «Без раздела». Да или Нет.';
        speak('Убрать раздел?');
        return true;
    }

    if (/(покажи|открой)\s+раздел/.test(txt)) {
        const m = txt.match(/(?:покажи|открой)\s+раздел\s*(.*)$/);
        const name = m ? m[1].replace(/[«»"]/g, '').trim() : '';

        if (!name) {
            const list = loadEstimateSections();
            statusDiv.innerText = list.length ? ('Разделы: ' + list.join(', ')) : 'Разделов пока нет.';
            speak('Разделы');
            return true;
        }

        const target = matchSection(name);
        const secName = target || name;
        const items = currentEstimate.filter(function (it) {
            return same(it.section, secName);
        });
        const sum = items.reduce(function (a, i) { return a + Number(i.total || 0); }, 0);

        if (!items.length) {
            const noSec = (currentEstimate || []).filter(function (it) {
                return !String(it.section || '').trim();
            }).length;
            statusDiv.innerText = 'Раздел «' + secName + '»: 0 позиций.' +
                (noSec ? ' Без раздела: ' + noSec + '.' : '');
            speak('Раздел пуст');
            return true;
        }

        statusDiv.innerText = 'Раздел «' + secName + '»: ' + items.length + ' поз. на ' +
            sum.toLocaleString('ru-RU') + ' ' + currencySymbol();
        speak('Раздел ' + secName + ': ' + items.length + ' позиций');
        return true;
    }

    if (/^(открой|покажи|измени|редактир)/.test(txt) && !/раздел/.test(txt) && !/работ|позиц/.test(txt)) {
        const m = txt.match(/^(?:открой|покажи|измени|редактир\w*)\s+(.+)$/);
        if (m) {
            const name = m[1].replace(/[«»"]/g, '').trim();
            const item = findItem(name);

            if (item) {
                startEstimateEdit(item);
                return true;
            }

            statusDiv.innerText = 'Работа «' + name + '» не найдена.';
            speak('Не найдена');
            return true;
        }
    }

    if (/(перенеси|перемести|положи)\s+(все\s+)?без\s+раздела\s+в\s+(.+)$/.test(txt)) {
        const m = txt.match(/(?:перенеси|перемести|положи)\s+(?:все\s+)?без\s+раздела\s+в\s+(.+)$/);
        let secName = String(m[1] || '').replace(/[«»"]/g, '').trim();

        if (secName) {
            let target = matchSection(secName);

            if (!target) {
                target = secName.charAt(0).toUpperCase() + secName.slice(1);
                const list = loadEstimateSections();
                list.push(target);
                saveEstimateSections(list);
                renderEstimateSections();
            }

            let moved = 0;
            currentEstimate.forEach(function (it) {
                if (!String(it.section || '').trim()) { it.section = target; moved++; }
            });

            localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
            renderEstimate();

            statusDiv.innerText = '✅ В раздел «' + target + '» перенесено работ: ' + moved;
            speak('Перенесено ' + moved);
            return true;
        }
    }

    if (/(перенеси|перемести|положи)\s+/.test(txt)) {
        const m = txt.match(/(?:перенеси|перемести|положи)\s+(?:работу\s+|позицию\s+)?(.+?)\s+в\s+(.+)$/);

        if (m) {
            const itemName = m[1].replace(/[«»"]/g, '').trim();
            let secName = m[2].replace(/[«»"]/g, '').trim();

            const item = findItem(itemName);

            if (!item) {
                statusDiv.innerText = 'Работа «' + itemName + '» не найдена.';
                speak('Не найдена');
                return true;
            }

            let target = matchSection(secName);

            if (!target) {
                target = secName.charAt(0).toUpperCase() + secName.slice(1);
                const list = loadEstimateSections();
                list.push(target);
                saveEstimateSections(list);
                renderEstimateSections();
            }

            item.section = target;
            localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
            renderEstimate();

            statusDiv.innerText = '✅ «' + item.name + '» → раздел «' + target + '»';
            speak('Перенесено в ' + target);
            return true;
        }
    }

    if (/(итого|сколько всего|сумма сметы|сколько в смете)/.test(txt)) {
        const sum = items.reduce(function (a, i) { return a + Number(i.total || 0); }, 0);
        statusDiv.innerText = 'Смета: ' + items.length + ' поз. на ' + sum.toLocaleString('ru-RU') + ' ' + currencySymbol();
        speak('В смете ' + items.length + ' позиций на ' + sum);
        return true;
    }

    if (/(удали|удалить|убери)/.test(txt) && /(работ|позиц)/.test(txt)) {
        const name = extractName(txt);
        const item = findItem(name);

        if (!item) {
            statusDiv.innerText = 'Работа «' + name + '» не найдена.';
            speak('Не найдена');
            return true;
        }

        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(да|удали|удалить|подтверждаю|верно)$/.test(t)) {
                    currentEstimate = currentEstimate.filter(function (i) { return i.id !== item.id; });
                    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
                    renderEstimate();
                    if (typeof updateStats === 'function') updateStats();
                    window.__voiceAsk = null;
                    statusDiv.innerText = '🗑 Удалено: ' + item.name;
                    speak('Удалено');
                    return true;
                }
                if (/^(нет|отмена|не надо|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                statusDiv.innerText = 'Удалить «' + item.name + '»? Да или Нет.';
                speak('Да или нет');
                return false;
            }
        };
        statusDiv.innerText = 'Удалить «' + item.name + '»? Да или Нет.';
        speak('Удалить?');
        return true;
    }

    if (/(покажи|открой|измени|редактир)/.test(txt) && /(работ|позиц)/.test(txt)) {
        const name = extractName(txt);
        const item = findItem(name);

        if (!item) {
            statusDiv.innerText = 'Работа «' + name + '» не найдена.';
            speak('Не найдена');
            return true;
        }

        startEstimateEdit(item);
        return true;
    }

    return false;
}

function startEstimateEdit(item) {
    const nameEl = document.getElementById('work-name');
    const qtyEl = document.getElementById('work-qty');
    const priceEl = document.getElementById('work-price');
    const unitEl = document.getElementById('work-unit');
    const sectionEl = document.getElementById('work-section');

    if (nameEl) nameEl.value = item.name || '';
    if (qtyEl) qtyEl.value = item.qty || '';
    if (priceEl) priceEl.value = item.price || '';
    if (unitEl) setEstimateUnit(unitEl, item.unit || '');
    if (sectionEl) sectionEl.value = item.section || '';

    scrollToSmetaForm();

    const draft = {
        qty: Number(item.qty) || 0,
        price: Number(item.price) || 0,
        section: String(item.section || '')
    };

    function readNum(text) {
        const t = String(text || '').toLowerCase().replace(/[^а-яё0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return 0;
        if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
        const v = getNumber(t);
        return v > 0 ? v : 0;
    }

    function save() {
        item.qty = draft.qty;
        item.price = draft.price;
        item.section = draft.section;
        item.total = draft.qty * draft.price;

        localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
        renderEstimate();
        if (typeof updateStats === 'function') updateStats();

        window.__voiceAsk = null;
        statusDiv.innerText = '✅ Сохранено: ' + item.name + ' — ' +
            draft.qty + ' × ' + draft.price.toLocaleString('ru-RU') + ' ' + currencySymbol() +
            ' = ' + item.total.toLocaleString('ru-RU');
        speak('Сохранено');

        if (nameEl) nameEl.value = '';
        if (qtyEl) qtyEl.value = '';
        if (priceEl) priceEl.value = '';
        if (sectionEl) sectionEl.value = '';
    }

    function confirmChange(what) {
        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(да|сохрани|сохранить|подтверждаю|верно|ага)$/.test(t)) { save(); return true; }
                if (/^(нет|отмена|не надо|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                statusDiv.innerText = 'Сохранить? Да или Нет.';
                speak('Да или нет');
                return false;
            }
        };
        statusDiv.innerText = what + ' Сохранить? Да или Нет.';
        speak('Сохранить?');
    }

    function askQty() {
        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                const v = readNum(text);
                if (!(v > 0)) {
                    statusDiv.innerText = 'Какое количество?';
                    speak('Какое количество?');
                    return false;
                }
                draft.qty = v;
                if (qtyEl) qtyEl.value = v;
                confirmChange('Количество: ' + v + '.');
                return false;
            }
        };
        statusDiv.innerText = 'Какое количество? Сейчас ' + draft.qty + '.';
        speak('Какое количество?');
    }

    function askPrice() {
        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                const v = readNum(text);
                if (!(v > 0)) {
                    statusDiv.innerText = 'Какая цена?';
                    speak('Какая цена?');
                    return false;
                }
                draft.price = v;
                if (priceEl) priceEl.value = v;
                confirmChange('Цена: ' + v.toLocaleString('ru-RU') + ' ' + currencySymbol() + '.');
                return false;
            }
        };
        statusDiv.innerText = 'Какая цена? Сейчас ' + draft.price.toLocaleString('ru-RU') + ' ' + currencySymbol() + '.';
        speak('Какая цена?');
    }

    function askSection() {
        window.__voiceAsk = {
            smetaDialog: true,
            resolver: function (text) {
                let t = String(text || '').trim().replace(/^в\s+/i, '');
                if (!t) {
                    statusDiv.innerText = 'В какой раздел?';
                    speak('В какой раздел?');
                    return false;
                }

                const list = loadEstimateSections();
                const low = t.toLowerCase();
                let target = list.find(function (s) { return String(s).toLowerCase() === low; });

                if (!target) {
                    target = list.find(function (s) { return String(s).toLowerCase().indexOf(low) === 0; });
                }

                if (!target) {
                    target = t.charAt(0).toUpperCase() + t.slice(1);
                    list.push(target);
                    saveEstimateSections(list);
                    renderEstimateSections();
                }

                draft.section = target;
                if (sectionEl) sectionEl.value = target;
                confirmChange('Раздел: ' + target + '.');
                return false;
            }
        };
        statusDiv.innerText = 'В какой раздел? Сейчас «' + (draft.section || 'Без раздела') + '».';
        speak('В какой раздел?');
    }

    window.__voiceAsk = {
        smetaDialog: true,
        resolver: function (text) {
            const t = String(text || '').toLowerCase();
            if (/(отмена|стоп|не надо)/.test(t)) {
                window.__voiceAsk = null;
                statusDiv.innerText = 'Отменено.';
                speak('Отменено');
                return true;
            }
            if (/(колич|сколько)/.test(t)) { askQty(); return false; }
            if (/(цен|стоим)/.test(t)) { askPrice(); return false; }
            if (/(раздел|работ|материал)/.test(t)) { askSection(); return false; }
            statusDiv.innerText = 'Что изменить: количество, цену или раздел?';
            speak('Количество, цену или раздел?');
            return false;
        }
    };

    statusDiv.innerText = '«' + item.name + '»: ' + draft.qty + ' ' + unitLabel(item.unit, draft.qty) +
        ' по ' + draft.price.toLocaleString('ru-RU') + ' ' + currencySymbol() +
        '. Что изменить: количество, цену или раздел?';
    speak('Что изменить: количество, цену или раздел?');
}

function parseSmetaVoice(lower) {
    if (handleSmetaManageCommands(lower)) return;

    const txt = String(lower || '').toLowerCase().replace(/ё/g, 'е');
    const tokens = txt.replace(/[^а-я0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

    const nameEl = document.getElementById('work-name');
    const qtyEl = document.getElementById('work-qty');
    const priceEl = document.getElementById('work-price');
    const unitEl = document.getElementById('work-unit');
    const sectionEl = document.getElementById('work-section');

    function isNumTok(t) {
        return /^\d+([.,]\d+)?$/.test(t) ||
            (typeof NUMBERS_MAP !== 'undefined' && NUMBERS_MAP[t] !== undefined) ||
            t === 'полтора' || t === 'полторы' || t === 'половина';
    }

    function groupValue(g) {
        if (g.length === 1) {
            const t = g[0];
            if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
            if (t === 'полтора' || t === 'полторы') return 1.5;
            if (t === 'половина') return 0.5;
        }
        return getNumber(g.join(' '));
    }

    const groups = [];
    const numIdx = {};
    for (let i = 0; i < tokens.length;) {
        if (!isNumTok(tokens[i])) { i++; continue; }
        const start = i;
        const g = [];
        while (i < tokens.length && isNumTok(tokens[i])) { g.push(tokens[i]); numIdx[i] = true; i++; }
        groups.push({ start: start, end: i - 1, value: groupValue(g) });
    }

    const SAVE_WORDS = ['сохрани', 'сохранить', 'добавь', 'добавить', 'запиши', 'записать', 'внеси', 'готово'];
    const isSaveOnly = !groups.length && tokens.length > 0 && tokens.every(function (t) {
        return SAVE_WORDS.indexOf(t) !== -1 || t === 'в' || t === 'смету' || t === 'работу';
    });

    if (isSaveOnly) {
        const q = parseFloat(String(qtyEl.value).replace(',', '.'));
        const p = parseFloat(String(priceEl.value).replace(',', '.'));
        if (nameEl.value.trim() && !isNaN(q) && !isNaN(p)) {
            const shortSave = nameEl.value.trim().split(' ').slice(0, 3).join(' ');
            const saveUnit = unitEl ? String(unitEl.value || '').trim() : '';
            const spokenUnit = saveUnit ? unitLabel(saveUnit, q) : '';
            addToEstimate();
            statusDiv.innerText = '✅ Добавлено в смету!';
            speak(shortSave + ' ' + q + (spokenUnit ? ' ' + spokenUnit : '') + ' по ' + p);
        } else {
            statusDiv.innerText = '⚠️ Не хватает названия, количества или цены.';
            speak('Не хватает данных');
        }
        return;
    }

    const PRICE_MARKERS = ['по', 'за', 'цена', 'цену', 'ценой', 'цене', 'цены',
        'стоимость', 'стоимостью', 'стоимости', 'почем',
        'расценка', 'расценке', 'расценку', 'тариф', 'тарифу',
        'стоит', 'стоят', 'обойдется', 'выходит', 'получается'];

    const PRICE_FILLER = ['рублей', 'рубль', 'рубля', 'руб',
        'единицу', 'штуку', 'штуке', 'метр', 'метра', 'метру',
        'квадрат', 'квадрата', 'квадрату', 'кв', 'м2', 'м²',
        'комплект', 'комплекту'];

    let priceGroup = null;
    for (let i = 0; i < groups.length; i++) {
        let j = groups[i].start - 1;
        while (j >= 0 && PRICE_FILLER.indexOf(tokens[j]) !== -1) j--;
        if (j >= 0 && PRICE_MARKERS.indexOf(tokens[j]) !== -1) { priceGroup = groups[i]; break; }
    }

    let qtyGroup = null;
    if (priceGroup) {
        for (let i = 0; i < groups.length; i++) {
            if (groups[i].end < priceGroup.start) { qtyGroup = groups[i]; break; }
        }
        if (!qtyGroup) {
            for (let i = 0; i < groups.length; i++) {
                if (groups[i] !== priceGroup) { qtyGroup = groups[i]; break; }
            }
        }
    } else if (groups.length >= 2) {
        qtyGroup = groups[0];
        priceGroup = groups[groups.length - 1];
    } else if (groups.length === 1) {
        qtyGroup = groups[0];
    }

    const T_M2 = ['квадрат', 'квадратов', 'квадрата', 'квадратный', 'квадратных', 'квадратную', 'кв', 'кв.', 'кв.м', 'кв.м.', 'м2', 'м²'];
    const T_MP = ['метр', 'метров', 'метра', 'погонный', 'погонных', 'погон', 'м.п.', 'м.п', 'мп', 'м', 'пг', 'пгм', 'пог', 'пог.м', 'погм'];
    const T_PCS = ['штук', 'штука', 'штуки', 'штуку', 'шт', 'шт.'];
    const T_SET = ['комплект', 'комплекта', 'комплектов', 'компл', 'компл.'];
    const T_BAG = ['мешок', 'мешка', 'мешков', 'мешки', 'мешке', 'мешком'];
    const T_ROLL = ['рулон', 'рулона', 'рулонов', 'рулоны', 'рулоне'];
    const T_L = ['литр', 'литра', 'литров', 'литры', 'л'];
    const T_KG = ['кг', 'килограмм', 'килограмма', 'килограммов', 'кило'];
    const T_TON = ['тонна', 'тонны', 'тонн', 'тонну'];
    const T_PACK = ['упаковка', 'упаковки', 'упаковок', 'пачка', 'пачки', 'пачек', 'уп'];
    const T_BUCKET = ['ведро', 'ведра', 'ведер', 'ведром'];
    const T_CAN = ['банка', 'банки', 'банок', 'банку'];
    const hasTok = function (arr) {
        return tokens.some(function (t) { return arr.indexOf(t) !== -1; });
    };

    let unit = null;
    if (hasTok(T_M2)) unit = 'м²';
    else if (hasTok(T_MP)) unit = 'м.п.';
    else if (hasTok(T_PCS)) unit = 'шт.';
    else if (hasTok(T_SET)) unit = 'компл.';
    else if (hasTok(T_BAG)) unit = 'мешок';
    else if (hasTok(T_ROLL)) unit = 'рулон';
    else if (hasTok(T_L)) unit = 'литр';
    else if (hasTok(T_KG)) unit = 'кг';
    else if (hasTok(T_TON)) unit = 'тонна';
    else if (hasTok(T_PACK)) unit = 'упаковка';
    else if (hasTok(T_BUCKET)) unit = 'ведро';
    else if (hasTok(T_CAN)) unit = 'банка';

    const STOP = ['добавь', 'добавить', 'внеси', 'запиши', 'записать', 'сохрани', 'сохранить',
        'работу', 'работа', 'работы', 'работ', 'в', 'во', 'на', 'смету', 'смета', 'сметы', 'смете',
        'по', 'за', 'цена', 'цену', 'ценой', 'цене', 'цены',
        'стоимость', 'стоимостью', 'стоимости', 'почем',
        'расценка', 'расценке', 'расценку', 'тариф', 'тарифу',
        'стоит', 'стоят', 'обойдется', 'выходит', 'получается', 'единицу',
        'рублей', 'рубль', 'рубля', 'руб',
        'штук', 'штука', 'штуки', 'штуку',
        'квадрат', 'квадратов', 'квадрата', 'квадратный', 'квадратных', 'квадратную', 'кв',
        'метр', 'метров', 'метра', 'погонный', 'погонных', 'погонных', 'погонный',
        'комплект', 'комплектов', 'м2', 'м3', 'м²', 'итого'];

    const nameWords = [];
    tokens.forEach(function (t, idx) {
        if (numIdx[idx]) return;
        if (STOP.indexOf(t) !== -1) return;
        nameWords.push(t);
    });

    let finalName = nameWords.join(' ').trim();
    if (!finalName) {
        statusDiv.innerText = '⚠️ Не понял название работы.';
        speak('Не понял название');
        return;
    }
    finalName = finalName.charAt(0).toUpperCase() + finalName.slice(1);

    let qty = qtyGroup ? qtyGroup.value : 0;
    let price = priceGroup ? priceGroup.value : 0;

    const savedPrices = JSON.parse(localStorage.getItem(getStorageKey('prices'))) || {};
    const savedPrice = Number(savedPrices[finalName.trim().toLowerCase()]) || 0;

    if (!price && savedPrice) price = savedPrice;

    let savedSection = '';
    try {
        if (typeof priceWorks !== 'undefined' && Array.isArray(priceWorks)) {
            const workKey = finalName.trim().toLowerCase();
            const foundWork = priceWorks.find(function (w) {
                return String(w.name || '').trim().toLowerCase() === workKey;
            });
            if (foundWork) {
                if (!price && Number(foundWork.price) > 0) price = Number(foundWork.price);
                if (foundWork.section) savedSection = String(foundWork.section).trim();
            }
        }
    } catch (e) {}

    if (sectionEl && !String(sectionEl.value || '').trim() && savedSection) {
        sectionEl.value = savedSection;
    }

    nameEl.value = finalName;
    if (unit && ESTIMATE_UNITS.indexOf(unit) === -1) unit = null;
    if (unit && unitEl) setEstimateUnit(unitEl, unit);

    function readAnswerNumber(text) {
        const t = String(text || '').replace(/[^а-я0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return 0;
        if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
        const v = getNumber(t);
        return v > 0 ? v : 0;
    }

    function finishSmeta(q, p, sec) {
        if (q > 0) qtyEl.value = q;
        if (p > 0) priceEl.value = p;
        if (sec && sectionEl) sectionEl.value = sec;

        if (settings.autosave === true) {
            const shortSave = finalName.split(' ').slice(0, 3).join(' ');
            const spokenUnit = unitEl ? unitEl.value : unit;
            addToEstimate();
            statusDiv.innerText = '✅ Автосохранено в Смету!';
            speak(shortSave + ' ' + q + ' ' + (spokenUnit ? unitLabel(spokenUnit, q) : '') + ' по ' + p);
        } else {
            statusDiv.innerText = '📝 В поля. Скажите «Сохрани».';
            speak('Данные вставлены');
        }
    }

    startVoiceDialog({
        screen: 'smeta',
        fields: [
            {
                key: 'qty',
                required: true,
                positive: true,
                question: 'Сколько?',
                speak: 'Сколько?',
                retry: 'Назовите количество числом.',
                retrySpeak: 'Сколько?',
                parse: function (text) {
                    const v = readAnswerNumber(text);
                    if (v > 0 && qtyEl) qtyEl.value = v;

                    const u = detectUnitFromText(text);
                    if (u && ESTIMATE_UNITS.indexOf(u) !== -1 && unitEl) setEstimateUnit(unitEl, u);

                    return v;
                }
            },
            {
                key: 'price',
                required: true,
                positive: true,
                question: 'Какая цена за единицу?',
                speak: 'Какая цена?',
                retry: 'Назовите цену числом.',
                retrySpeak: 'Какая цена?',
                parse: function (text) {
                    const v = readAnswerNumber(text);
                    if (v > 0 && priceEl) priceEl.value = v;
                    return v;
                }
            },
            {
                key: 'section',
                required: true,
                question: 'В какой раздел?',
                speak: 'В какой раздел?',
                retry: 'Назовите раздел.',
                retrySpeak: 'В какой раздел?',
                parse: function (text) {
                    let t = String(text || '').trim().replace(/^в\s+/i, '');
                    if (!t) return '';
                    const list = loadEstimateSections();
                    const low = t.toLowerCase();
                    const exact = list.find(function (s) { return String(s).toLowerCase() === low; });
                    if (exact) return exact;
                    const pref = list.find(function (s) { return String(s).toLowerCase().indexOf(low) === 0; });

                    let result = t.charAt(0).toUpperCase() + t.slice(1);
                    if (exact) result = exact;
                    else if (pref) result = pref;

                    if (sectionEl) sectionEl.value = result;
                    return result;
                }
            }
        ],
        draft: {
            name: finalName,
            qty: qty,
            price: price,
            unit: unit,
            section: sectionEl ? String(sectionEl.value || '').trim() : ''
        },
        onDone: function (d) {
            finishSmeta(d.qty, d.price, d.section);
        }
    });
}

function isWarehouseLinkedFinance(record) {
    if (!record) return false;
    if (record.source === 'warehouse' || record.opId) return true;

    const cat = String(record.category || '').toLowerCase();
    return cat.startsWith('склад:') ||
           cat.startsWith('продажа:') ||
           cat.startsWith('возврат:');
}


/* ---------- Финансы: цепочка после создания подкатегории ---------- */
function startFinanceEntryFlow(category, bucket, isNew) {
    if (!document.getElementById('fin-type')) return;
    const draft = {
        category: category,
        bucket: bucket || 'work',
        amount: 0,
        type: '',
        comment: ''
    };

    const RING = ['category', 'amount', 'type', 'comment'];
    const filled = {
        category: !!String(category || '').trim(),
        amount: false,
        type: false,
        comment: false
    };
    let ringIndex = 0;

    function nextFinance() {
        for (let step = 0; step < RING.length; step++) {
            const key = RING[ringIndex % RING.length];
            if (!filled[key]) {
                if (key === 'category') { askCategory(); return; }
                if (key === 'amount') { askAmount(); return; }
                if (key === 'type') { askType(); return; }
                if (key === 'comment') { askComment(); return; }
            }
            ringIndex = (ringIndex + 1) % RING.length;
        }
        askConfirm();
    }

    function readMoney(text) {
        const t = String(text || '').toLowerCase().replace(/[^а-яё0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return 0;
        if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
        const v = getNumber(t);
        return v > 0 ? v : 0;
    }

    function setAsk(question, speech, resolver) {
        window.__voiceAsk = { finDialog: true, resolver: resolver };
        statusDiv.innerText = question;
        speak(speech || question);
    }

    function saveEntry() {
        window.__voiceAsk = null;

        const typeEl = document.getElementById('fin-type');
        const catEl = document.getElementById('fin-category');
        const amtEl = document.getElementById('fin-amount');
        const comEl = document.getElementById('fin-comment');
        const bEl = document.getElementById('fin-bucket');

        if (typeEl) typeEl.value = draft.type || 'expense';
        if (catEl) catEl.value = draft.category;
        if (amtEl) amtEl.value = draft.amount;
        if (comEl) comEl.value = draft.comment || '';
        if (bEl) bEl.value = draft.bucket;

        if (typeof addFinanceManual === 'function') addFinanceManual();

        statusDiv.innerText = '✅ Записано: ' + draft.category + ' — ' +
            draft.amount.toLocaleString('ru-RU') + ' ' + currencySymbol();
        speak('Записано');
    }

    function askConfirm() {
        const typeLabel = draft.type === 'income' ? 'приход' : 'расход';
        const commentPart = draft.comment ? ', ' + draft.comment : '';
        setAsk(
            draft.category + ', ' + typeLabel + ', ' + draft.amount.toLocaleString('ru-RU') +
                ' ' + currencySymbol() + commentPart + '. Сохранить? Да или Нет.',
            'Сохранить?',
            function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(да|сохрани|сохранить|подтверждаю|запиши|верно|ага)$/.test(t)) {
                    saveEntry();
                    return true;
                }
                if (/^(нет|не надо|отмена|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено. Запись не добавлена.';
                    speak('Отменено');
                    return true;
                }
                statusDiv.innerText = 'Сохранить? Да или Нет.';
                speak('Да или нет');
                return false;
            }
        );
    }

    function askComment() {
        setAsk(
            'Комментарий? Скажите текст или «Нет».',
            'Комментарий? Или нет',
            function (text) {
                const t = String(text || '').trim();
                if (/^(нет|не надо|без комментария|пропусти|пропустить|потом)$/i.test(t)) {
                    draft.comment = '';
                } else {
                    draft.comment = t.charAt(0).toUpperCase() + t.slice(1);
                }
                const comEl = document.getElementById('fin-comment');
                if (comEl) comEl.value = draft.comment || '';
                filled.comment = true;
                ringIndex = (ringIndex + 1) % RING.length;
                nextFinance();
                return false;
            }
        );
    }

    function askType() {
        if (draft.type) {
            filled.type = true;
            ringIndex = (ringIndex + 1) % RING.length;
            nextFinance();
            return;
        }
        setAsk(
            'Приход или расход?',
            'Приход или расход?',
            function (text) {
                const t = String(text || '').toLowerCase();
                if (/(приход|доход|получ|заработ|аванс)/.test(t)) {
                    draft.type = 'income';
                    const typeEl = document.getElementById('fin-type');
                    if (typeEl) typeEl.value = 'income';
                    filled.type = true;
                    ringIndex = (ringIndex + 1) % RING.length;
                    nextFinance();
                    return false;
                }
                if (/(расход|потрат|истрат|куп|оплат|заплат|отдал|выплат)/.test(t)) {
                    draft.type = 'expense';
                    const typeEl = document.getElementById('fin-type');
                    if (typeEl) typeEl.value = 'expense';
                    filled.type = true;
                    ringIndex = (ringIndex + 1) % RING.length;
                    nextFinance();
                    return false;
                }
                statusDiv.innerText = 'Приход или расход?';
                speak('Приход или расход?');
                return false;
            }
        );
    }

    function askCategory() {
        setAsk(
            'Какая категория?',
            'Какая категория?',
            function (text) {
                const value = String(text || '').trim();
                if (!value) { statusDiv.innerText = 'Какая категория?'; speak('Какая категория?'); return false; }
                draft.category = value.charAt(0).toUpperCase() + value.slice(1);
                const catEl = document.getElementById('fin-category');
                if (catEl) catEl.value = draft.category;
                filled.category = true;
                ringIndex = (ringIndex + 1) % RING.length;
                nextFinance();
                return false;
            }
        );
    }

    function askAmount() {
        if (typeof switchView === 'function' && currentMicMode !== 'finance') {
            switchView('finance');
        }

        const catEl0 = document.getElementById('fin-category');
        if (catEl0) catEl0.value = draft.category;
        scrollToFinanceForm();

        setAsk(
            (isNew ? 'Категория «' + draft.category + '» создана. ' : 'Категория «' + draft.category + '» уже есть. ') +
                'Назовите сумму или скажите «Потом».',
            'Сумма? Или потом',
            function (text) {
                const t = String(text || '').toLowerCase().replace(/[.!?]+$/, '').trim();
                if (/(^|\s)(потом|позже|не сейчас)(\s|$)/.test(t) || /^(не надо|нет|отмена|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Категория «' + draft.category + '» ' +
                        (isNew ? 'создана.' : 'уже была.') + ' Запись не добавлял.';
                    speak('Хорошо');
                    return true;
                }
                const v = readMoney(text);
                if (!(v > 0)) {
                    statusDiv.innerText = 'Назовите сумму числом или скажите «Потом».';
                    speak('Сумма?');
                    return false;
                }
                draft.amount = v;
                const amtEl = document.getElementById('fin-amount');
                if (amtEl) amtEl.value = v;
                filled.amount = true;
                ringIndex = (ringIndex + 1) % RING.length;
                nextFinance();
                return false;
            }
        );
    }

    ringIndex = filled.category ? 1 : 0;
    nextFinance();
}


/* ---------- Финансы: показать категорию в форме ---------- */
function openFinanceCategory(name, bucket) {
    if (typeof switchView === 'function') switchView('finance');

    const bEl = document.getElementById('fin-bucket');
    if (bEl) bEl.value = bucket === 'materials' ? 'materials' : 'work';

    if (typeof renderFinanceSubcats === 'function') renderFinanceSubcats();

    const cEl = document.getElementById('fin-category');
    if (cEl) cEl.value = name;

    scrollToFinanceForm();
}

/* ---------- Финансы: просмотр и правка категории ---------- */
function startFinanceCategoryEdit(category, bucket) {
    if (!document.getElementById('fin-type')) return;
    const cat = String(category || '').trim();
    const b = bucket === 'materials' ? 'materials' : 'work';

    function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').trim(); }
    function plural(n, one, few, many) {
        const a = Math.abs(n) % 100;
        const bb = a % 10;
        if (a > 10 && a < 20) return many;
        if (bb > 1 && bb < 5) return few;
        if (bb === 1) return one;
        return many;
    }

    const rows = financeData.filter(function (r) {
        if (!r || r.voided) return false;
        if ((r.bucket || 'work') !== b) return false;
        return norm(r.category) === norm(cat);
    }).sort(function (a, c) {
        const da = new Date(a.date || a.ts || 0).getTime();
        const dc = new Date(c.date || c.ts || 0).getTime();
        return da - dc;
    });

    if (!rows.length) {
        statusDiv.innerText = '«' + cat + '»: записей нет. Назовите сумму или скажите «Отмена».';
        speak('Записей нет. Сумма?');
        startFinanceEntryFlow(cat, b, false);
        return;
    }

    const rec = rows[rows.length - 1];

    if (typeof isWarehouseLinkedFinance === 'function' && isWarehouseLinkedFinance(rec)) {
        statusDiv.innerText = '«' + cat + '»: последняя запись связана со складом. Правьте через склад.';
        speak('Запись связана со складом');
        return;
    }

    const draft = {
        amount: Number(rec.amount || 0),
        comment: String(rec.comment || ''),
        type: rec.type === 'income' ? 'income' : 'expense',
        bucket: rec.bucket === 'materials' ? 'materials' : 'work'
    };

    fillFinanceFields(rec);

    function readMoney(text) {
        const t = String(text || '').toLowerCase().replace(/[^а-яё0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t) return 0;
        if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
        const v = getNumber(t);
        return v > 0 ? v : 0;
    }

    function save() {
        rec.amount = draft.amount;
        rec.comment = draft.comment;
        rec.type = draft.type;
        rec.bucket = draft.bucket;

        localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
        if (typeof renderFinance === 'function') renderFinance();
        if (typeof updateStats === 'function') updateStats();

        window.__voiceAsk = null;
        statusDiv.innerText = '✅ Сохранено: «' + cat + '» — ' +
            draft.amount.toLocaleString('ru-RU') + ' ' + currencySymbol();
        speak('Сохранено');
    }

    function confirmChange(what) {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(да|сохрани|сохранить|подтверждаю|верно|ага)$/.test(t)) { save(); return true; }
                if (/^(нет|отмена|не надо|стоп)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                statusDiv.innerText = 'Сохранить? Да или Нет.';
                speak('Да или нет');
                return false;
            }
        };
        statusDiv.innerText = what + ' Сохранить? Да или Нет.';
        speak('Сохранить?');
    }

    function askAmount() {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase().trim();
                if (/^(отмена|стоп|не надо)$/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                const v = readMoney(text);
                if (!(v > 0)) {
                    statusDiv.innerText = 'Какая сумма?';
                    speak('Какая сумма?');
                    return false;
                }
                draft.amount = v;
                confirmChange('Сумма: ' + v.toLocaleString('ru-RU') + ' ' + currencySymbol() + '.');
                return false;
            }
        };
        statusDiv.innerText = 'Какая сумма? Сейчас ' +
            draft.amount.toLocaleString('ru-RU') + ' ' + currencySymbol() + '.';
        speak('Какая сумма?');
    }

    function askComment() {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').trim();
                if (/^(отмена|стоп)$/i.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                if (/^(нет|убери|без комментария|очисти)$/i.test(t)) {
                    draft.comment = '';
                } else {
                    draft.comment = t.charAt(0).toUpperCase() + t.slice(1);
                }
                confirmChange(draft.comment ? ('Комментарий: «' + draft.comment + '».') : 'Комментарий убран.');
                return false;
            }
        };
        statusDiv.innerText = 'Какой комментарий? Сейчас: ' + (draft.comment || 'нет') + '.';
        speak('Какой комментарий?');
    }

    function askType() {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase();
                if (/(приход|доход|получ)/.test(t)) { draft.type = 'income'; confirmChange('Тип: приход.'); return false; }
                if (/(расход|потрат|истрат)/.test(t)) { draft.type = 'expense'; confirmChange('Тип: расход.'); return false; }
                statusDiv.innerText = 'Приход или расход?';
                speak('Приход или расход?');
                return false;
            }
        };
        statusDiv.innerText = 'Приход или расход?';
        speak('Приход или расход?');
    }

    function askSection() {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase();
                const vb = financeVoiceCfg();
                if (vb.workRe.test(t)) { draft.bucket = 'work'; confirmChange('Раздел: ' + vb.work + '.'); return false; }
                if (vb.matRe.test(t)) { draft.bucket = 'materials'; confirmChange('Раздел: ' + vb.mat + '.'); return false; }
                statusDiv.innerText = vb.question;
                speak(vb.question);
                return false;
            }
        };
        const vbNow = financeVoiceCfg();
        statusDiv.innerText = 'Сейчас раздел: ' + (draft.bucket === 'materials' ? vbNow.mat : vbNow.work) +
            '. ' + vbNow.question;
        speak(vbNow.question);
    }

    function menu() {
        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const t = String(text || '').toLowerCase();
                if (/(отмена|стоп|не надо|хватит)/.test(t)) {
                    window.__voiceAsk = null;
                    statusDiv.innerText = 'Отменено.';
                    speak('Отменено');
                    return true;
                }
                if (/(сумм|цен|стоим)/.test(t)) { askAmount(); return false; }
                if (/коммент/.test(t)) { askComment(); return false; }
                if (/(тип|приход|расход|доход)/.test(t)) {
                    if (/(приход|доход|получ)/.test(t)) { draft.type = 'income'; confirmChange('Тип: приход.'); return false; }
                    if (/(расход|потрат|истрат)/.test(t)) { draft.type = 'expense'; confirmChange('Тип: расход.'); return false; }
                    askType();
                    return false;
                }
                const vbEdit = financeVoiceCfg();
                if (/(раздел)/.test(t) || vbEdit.workRe.test(t) || vbEdit.matRe.test(t)) {
                    if (vbEdit.workRe.test(t)) { draft.bucket = 'work'; confirmChange('Раздел: ' + vbEdit.work + '.'); return false; }
                    if (vbEdit.matRe.test(t)) { draft.bucket = 'materials'; confirmChange('Раздел: ' + vbEdit.mat + '.'); return false; }
                    askSection();
                    return false;
                }
                statusDiv.innerText = 'Что изменить: сумму, комментарий, тип или раздел?';
                speak('Сумму, комментарий, тип или раздел?');
                return false;
            }
        };

        const typeLabel = draft.type === 'income' ? 'приход' : 'расход';
        const commentPart = draft.comment ? ', «' + draft.comment + '»' : '';
        statusDiv.innerText = '«' + cat + '»: ' + rows.length + ' ' +
            plural(rows.length, 'запись', 'записи', 'записей') +
            '. Последняя — ' + typeLabel + ' ' + draft.amount.toLocaleString('ru-RU') + ' ' +
            currencySymbol() + commentPart + '. Что изменить: сумму, комментарий, тип или раздел?';
        speak('Что изменить: сумму, комментарий, тип или раздел?');
    }

    menu();
}

/* ---------- Финансы: команды подкатегорий, комментария и раздела ---------- */
function handleFinanceVoiceCommands(lower) {
    if (window.__voiceAsk && window.__voiceAsk.finDialog === true) {
        const t = String(lower || '').trim();
        if (/^(отмена|отмени|стоп)$/.test(t)) {
            window.__voiceAsk = null;
            statusDiv.innerText = 'Отменено.';
            speak('Отменено');
            return true;
        }
        if (/^(открой|открыть|перейди|перейти|покажи|показать|главная|меню|назад|смета|финансы|склад|дневник|напоминания|отч[её]ты|настройки)/.test(t)) {
            window.__voiceAsk = null;
            return false;
        }
        const ask = window.__voiceAsk;
        let answered = false;
        try { answered = ask.resolver(t) === true; } catch (e) { answered = false; }
        if (answered && window.__voiceAsk === ask) window.__voiceAsk = null;
        return true;
    }

    const finRaw = String(lower || '').toLowerCase().replace(/ё/g, 'е')
        .replace(/под\s+категор/g, 'подкатегор')
        .replace(/пере\s+имен/g, 'переимен');

    if (currentMicMode === 'warehouse' && /категор/.test(finRaw) && !/подкатегор/.test(finRaw)) {
        return false;
    }
    const bucketEl = document.getElementById('fin-bucket');

    if (currentMicMode === 'finance') {
        const wantsExpense = /(покажи|показать|фильтр|только)\s+(расход|расходы|траты)/.test(finRaw) ||
            /^(расходы|траты)$/.test(finRaw);
        const wantsIncome = /(покажи|показать|фильтр|только)\s+(доход|доходы|приход|приходы|поступления)/.test(finRaw) ||
            /^(доходы|приходы|поступления)$/.test(finRaw);
        const wantsAll = /(покажи|показать)\s+(все|всё|все записи)/.test(finRaw);

        if (wantsExpense || wantsIncome || wantsAll) {
            const mode = wantsExpense ? 'expense' : (wantsIncome ? 'income' : 'all');
            if (typeof setFinanceFilter === 'function') setFinanceFilter(mode);
            const label = mode === 'expense' ? 'Показаны расходы'
                : (mode === 'income' ? 'Показаны доходы' : 'Показаны все записи');
            statusDiv.innerText = label;
            speak(label);
            return true;
        }
    }

    if (currentMicMode !== 'finance' &&
        /^(?:выдай|выплати|запиши|добавь|внеси)?\s*аванс\b/.test(finRaw)) {
        statusDiv.innerText = 'Аванс записывается в финансах. Скажите «Открой финансы».';
        speak('Откройте финансы');
        return true;
    }

    /* --- Аванс одной фразой: «Аванс Ивану 5000» --- */
    const advanceMatch1 = finRaw.match(/^(?:выдай|выплати|запиши|добавь|внеси)?\s*аванс\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s*(?:руб\w*)?$/);
    const advanceMatch2 = finRaw.match(/^(?:выдай|выплати|запиши|добавь|внеси)?\s*аванс\s+(\d+(?:[.,]\d+)?)\s+(.+)$/);

    if (advanceMatch1 || advanceMatch2) {
        let personRaw = advanceMatch1 ? advanceMatch1[1] : advanceMatch2[2];
        const amountRaw = advanceMatch1 ? advanceMatch1[2] : advanceMatch2[1];
        const amount = parseFloat(String(amountRaw).replace(',', '.'));

        personRaw = String(personRaw || '').replace(/\s+/g, ' ').trim();

        if (personRaw && amount > 0) {
            const isMaterials = /материал/.test(personRaw);
            const person = personRaw.replace(/\s*(на\s+)?материал\w*/g, '').trim();
            const category = isMaterials
                ? 'Аванс на материалы'
                : 'Аванс ' + (person ? person.charAt(0).toUpperCase() + person.slice(1) : '');
            const bucket = isMaterials ? 'materials' : 'work';

            const subcats = loadFinanceSubcats();
            if (!subcats[bucket].some(function (c) { return c.toLowerCase() === category.toLowerCase(); })) {
                subcats[bucket].push(category);
                saveFinanceSubcats(subcats);
                if (typeof renderFinanceSubcats === 'function') renderFinanceSubcats();
            }

            const recordAdvance = function () {
                financeData.push({
                    id: Date.now(),
                    type: 'expense',
                    category: category,
                    comment: '',
                    amount: amount,
                    date: new Date().toISOString(),
                    bucket: bucket,
                    objectId: typeof finCurObjectId === 'function' ? finCurObjectId() : null,
                    source: 'voice',
                    estimateId: null
                });
                localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));
                if (typeof renderFinance === 'function') renderFinance();
                if (typeof updateStats === 'function') updateStats();
                statusDiv.innerText = '✅ Записано: ' + category + ' — ' +
                    amount.toLocaleString('ru-RU') + ' ' + currencySymbol();
                speak('Записано');
            };

            if (typeof switchView === 'function' && currentMicMode !== 'finance') {
                switchView('finance');
            }

            window.__voiceAsk = {
                finDialog: true,
                resolver: function (text) {
                    const t = String(text || '').toLowerCase().trim();
                    if (/^(да|запиши|записать|сохрани|сохранить|подтверждаю|верно)$/.test(t)) {
                        recordAdvance();
                        return true;
                    }
                    if (/^(нет|не надо|отмена|стоп)$/.test(t)) {
                        statusDiv.innerText = 'Отменено.';
                        speak('Отменено');
                        return true;
                    }
                    statusDiv.innerText = 'Записать аванс? Да или Нет.';
                    speak('Да или нет');
                    return false;
                }
            };

            statusDiv.innerText = 'Записать ' + category + ' ' + amount.toLocaleString('ru-RU') +
                ' ' + currencySymbol() + '? Да или Нет.';
            speak('Записать аванс?');
            return true;
        }
    }

    function finSubName(text) {
        let s = String(text).toLowerCase().replace(/ё/g, 'е');
        s = s.replace(/^.*?(под)?категори[юяи]?\s*/, '');
        s = s.replace(/\s+в\s+(работах|работы|работу|материалах|материалы)\s*$/, '');
        return s.trim();
    }

    function finSubBucket(text, fallback) {
        const s = String(text).toLowerCase();
        if (/материал/.test(s)) return 'materials';
        if (/работ|смет/.test(s)) return 'work';
        return fallback;
    }

    function finAddSub(name, bucket) {
        const clean = String(name || '').trim();
        if (!clean) {
            statusDiv.innerText = 'Название категории?';
            speak('Название категории?');
            return;
        }

        const nice = clean.charAt(0).toUpperCase() + clean.slice(1);
        const data = loadFinanceSubcats();

        if (data[bucket].some(function (c) { return c.toLowerCase() === nice.toLowerCase(); })) {
            statusDiv.innerText = 'Такая категория уже есть';
            speak('Уже есть');
            return { name: nice, created: false };
        }

        data[bucket].push(nice);
        saveFinanceSubcats(data);

        if (bucketEl) bucketEl.value = bucket;
        renderFinanceSubcats();

        const cEl = document.getElementById('fin-category');
        if (cEl) cEl.value = nice;

        statusDiv.innerText = '✅ Категория добавлена: ' + nice;
        speak('Добавлено');
        return { name: nice, created: true };
    }

    if (/сколько/.test(finRaw) && /(потрат|истрат|расход|доход|приход|заработ|получ)/.test(finRaw)) {
        const now = new Date();
        let start = null;
        let end = null;
        let label = 'за всё время';

        if (/сегодня/.test(finRaw)) {
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            label = 'за сегодня';
        } else if (/вчера/.test(finRaw)) {
            start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
            end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            label = 'за вчера';
        } else if (/недел/.test(finRaw)) {
            start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            label = 'за неделю';
        } else if (/месяц/.test(finRaw)) {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
            label = 'за месяц';
        } else if (/год/.test(finRaw)) {
            start = new Date(now.getFullYear(), 0, 1);
            label = 'за год';
        }

        const wantIncome = /(доход|приход|заработ|получ)/.test(finRaw) &&
            !/(потрат|истрат|расход)/.test(finRaw);

        function plural(n, one, few, many) {
            const a = Math.abs(n) % 100;
            const b = a % 10;
            if (a > 10 && a < 20) return many;
            if (b > 1 && b < 5) return few;
            if (b === 1) return one;
            return many;
        }

        function calc(type) {
            let sum = 0;
            let count = 0;
            financeData.forEach(function (r) {
                if (!r || r.voided) return;
                if ((r.type || 'expense') !== type) return;
                const d = new Date(r.date || r.ts || 0);
                if (isNaN(d.getTime())) return;
                if (start && d < start) return;
                if (end && d >= end) return;
                sum += Number(r.amount || 0);
                count++;
            });
            return { sum: sum, count: count };
        }

        const exp = calc('expense');
        const inc = calc('income');
        const main = wantIncome ? inc : exp;
        const other = wantIncome ? exp : inc;

        const mainPhrase = (wantIncome ? 'Получено ' : 'Потрачено ') + label + ': ' +
            main.sum.toLocaleString('ru-RU') + ' ' + currencySymbol() +
            ' (' + main.count + ' ' + plural(main.count, 'запись', 'записи', 'записей') + ')';

        const otherPhrase = (wantIncome ? 'Расходы: ' : 'Доходы: ') +
            other.sum.toLocaleString('ru-RU') + ' ' + currencySymbol() +
            ' (' + other.count + ' ' + plural(other.count, 'запись', 'записи', 'записей') + ')';

        statusDiv.innerText = (wantIncome ? '💰 ' : '💸 ') + mainPhrase + ' · ' + otherPhrase;
        speak(mainPhrase + '. ' + otherPhrase);
        return true;
    }

    if (/(комментари|коммент)/.test(finRaw) &&
        /(напиши|добавь|вставь|запиши|укажи|поставь)/.test(finRaw)) {
        const mm = finRaw.match(/(?:комментари[йя]?|коммент)\s*(.*)$/);
        let text = mm ? mm[1].replace(/^(это|что|такой|такое)\s+/, '').trim() : '';
        const el = document.getElementById('fin-comment');
        if (el) el.value = text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
        statusDiv.innerText = text ? '📝 Комментарий добавлен' : 'Что написать в комментарии?';
        speak(text ? 'Комментарий добавлен' : 'Что написать в комментарии');
        return true;
    }

    if (/(покажи|открой|выбери|выбрать|перейди)/.test(finRaw) && /категор/.test(finRaw)) {
        function catLike(a, b) {
            const x = String(a || '').toLowerCase().replace(/ё/g, 'е').trim();
            const y = String(b || '').toLowerCase().replace(/ё/g, 'е').trim();
            if (!x || !y) return false;
            if (x === y) return true;
            if (x.indexOf(y) === 0 || y.indexOf(x) === 0) return true;

            const xs = x.replace(/\s+/g, '');
            const ys = y.replace(/\s+/g, '');
            if (xs === ys) return true;
            if (xs.indexOf(ys) === 0 || ys.indexOf(xs) === 0) return true;

            const n = Math.min(xs.length, ys.length);
            if (n >= 4 && xs.slice(0, n - 1) === ys.slice(0, n - 1)) return true;
            return false;
        }

        const asked = finSubName(finRaw);
        const data = loadFinanceSubcats();

        if (asked) {
            const w = data.work.find(function (c) { return catLike(c, asked); });
            const m = data.materials.find(function (c) { return catLike(c, asked); });

            if (w && m) {
                window.__voiceAsk = {
                    finDialog: true,
                    resolver: function (text) {
                        const t = String(text || '').toLowerCase();
                        const finVb = financeVoiceCfg();
                        if (finVb.workRe.test(t)) {
                            openFinanceCategory(w, 'work');
                            startFinanceCategoryEdit(w, 'work');
                            return true;
                        }
                        if (finVb.matRe.test(t)) {
                            openFinanceCategory(m, 'materials');
                            startFinanceCategoryEdit(m, 'materials');
                            return true;
                        }
                        statusDiv.innerText = finVb.question;
                        speak(finVb.question);
                        return false;
                    }
                };
                const finVb2 = financeVoiceCfg();
                statusDiv.innerText = '«' + w + '» есть в обоих разделах. Открыть в «' + finVb2.work + '» или «' + finVb2.mat + '»?';
                speak(finVb2.question);
                return true;
            }

            const found = w || m;

            if (found) {
                const b = w ? 'work' : 'materials';
                openFinanceCategory(found, b);
                startFinanceCategoryEdit(found, b);
                return true;
            }

            statusDiv.innerText = 'Категория «' + asked + '» не найдена.';
            speak('Не найдена');
            return true;
        }

        let tries = 0;

        function findCat(nm) {
            const d = loadFinanceSubcats();
            const w = d.work.find(function (c) { return catLike(c, nm); });
            const m = d.materials.find(function (c) { return catLike(c, nm); });
            if (w) return { name: w, bucket: 'work' };
            if (m) return { name: m, bucket: 'materials' };
            return null;
        }

        function showCat(found) {
            if (typeof switchView === 'function') switchView('finance');
            const bEl = document.getElementById('fin-bucket');
            if (bEl) bEl.value = found.bucket;
            renderFinanceSubcats();
            const cEl = document.getElementById('fin-category');
            if (cEl) cEl.value = found.name;
        }

        window.__voiceAsk = {
            finDialog: true,
            resolver: function (text) {
                const nm = finSubName(text) || String(text).trim();
                const found = nm ? findCat(nm) : null;

                if (found) {
                    showCat(found);
                    startFinanceCategoryEdit(found.name, found.bucket);
                    return true;
                }

                tries++;

                if (tries >= 2) {
                    window.__voiceAsk = null;
                    if (typeof switchView === 'function') switchView('finance');
                    const cEl = document.getElementById('fin-category');
                    if (cEl) {
                        cEl.value = '';
                        try { cEl.focus(); } catch (e) {}
                    }
                    statusDiv.innerText = 'Введи категорию вручную.';
                    speak('Введи вручную');
                    return true;
                }

                statusDiv.innerText = 'Не расслышал. Назови категорию ещё раз.';
                speak('Не расслышал');
                return false;
            }
        };
        statusDiv.innerText = 'Назови категорию.';
        speak('Назови категорию');
        return true;
    }

    if (/категор/.test(finRaw) && /(имен|назв|смен)/.test(finRaw)) {
        const rest = finRaw
            .replace(/[«»"]/g, '')
            .replace(/^.*?(под)?категори[юяи]?\s*/, '')
            .trim();
        const m = rest.match(/^(.+?)\s+(?:в|на)\s+(.+)$/);
        if (m) {
            const oldName = m[1].trim();
            const newName = m[2].trim();
            const curBucket = (bucketEl && bucketEl.value === 'materials') ? 'materials' : 'work';
            const otherBucket = curBucket === 'work' ? 'materials' : 'work';
            const data = loadFinanceSubcats();

            let useBucket = curBucket;
            let idx = data[curBucket].findIndex(function (c) {
                return c.toLowerCase() === oldName.toLowerCase();
            });

            if (idx === -1) {
                idx = data[otherBucket].findIndex(function (c) {
                    return c.toLowerCase() === oldName.toLowerCase();
                });
                if (idx !== -1) useBucket = otherBucket;
            }

            if (idx !== -1) {
                const nice = newName.charAt(0).toUpperCase() + newName.slice(1);
                data[useBucket][idx] = nice;
                saveFinanceSubcats(data);

                financeData.forEach(function (r) {
                    if ((r.bucket || 'work') === useBucket &&
                        String(r.category || '').toLowerCase() === oldName.toLowerCase()) {
                        r.category = nice;
                    }
                });
                localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));

                if (bucketEl) bucketEl.value = useBucket;
                renderFinance();
                renderFinanceSubcats();
                statusDiv.innerText = '✏️ Переименовано: ' + nice;
                speak('Переименовано');
                return true;
            }

            statusDiv.innerText = 'Категория «' + oldName + '» не найдена';
            speak('Не найдено');
            return true;
        }
    }

    if (/категор/.test(finRaw) && /(удали|убери|удалить)/.test(finRaw)) {
        const name = finSubName(finRaw);
        const curBucket = (bucketEl && bucketEl.value === 'materials') ? 'materials' : 'work';
        const otherBucket = curBucket === 'work' ? 'materials' : 'work';
        const data = loadFinanceSubcats();

        let useBucket = curBucket;
        let idx = data[curBucket].findIndex(function (c) {
            return c.toLowerCase() === name.toLowerCase();
        });

        if (idx === -1) {
            idx = data[otherBucket].findIndex(function (c) {
                return c.toLowerCase() === name.toLowerCase();
            });
            if (idx !== -1) useBucket = otherBucket;
        }

        if (idx === -1) {
            statusDiv.innerText = 'Категория «' + name + '» не найдена';
            speak('Не найдено');
            return true;
        }

        data[useBucket].splice(idx, 1);
        saveFinanceSubcats(data);
        if (bucketEl) bucketEl.value = useBucket;
        renderFinanceSubcats();
        statusDiv.innerText = '🗑 Категория удалена из списка';
        speak('Удалено');
        return true;
    }

    if (/категор/.test(finRaw) && /(добавь|создай|сделай|новая|новую)/.test(finRaw)) {
        const name = finSubName(finRaw);
        const curBucket = (bucketEl && bucketEl.value === 'materials') ? 'materials' : 'work';
        const bucket = finSubBucket(finRaw, curBucket);

        if (!name) {
            window.__voiceAsk = {
                finDialog: true,
                resolver: function (text) {
                    const nm = finSubName(text) || String(text).trim();
                    const made = finAddSub(nm, bucket);
                    if (made) {
                        if (made.created) {
                            startFinanceEntryFlow(made.name, bucket, true);
                        } else {
                            openFinanceCategory(made.name, bucket);
                            statusDiv.innerText = 'Такая категория уже существует. Показана в форме.';
                            speak('Такая категория существует');
                        }
                    }
                    return true;
                }
            };
            statusDiv.innerText = 'Название категории?';
            speak('Название категории?');
            return true;
        }

        const made = finAddSub(name, bucket);
        if (made) {
            if (made.created) {
                startFinanceEntryFlow(made.name, bucket, true);
            } else {
                openFinanceCategory(made.name, bucket);
                statusDiv.innerText = 'Такая категория уже существует. Показана в форме.';
                speak('Такая категория существует');
            }
        }
        return true;
    }

    const vbSec = financeVoiceCfg();
    if (/(раздел|куда отнести|отнеси|перенеси|перемести)/.test(finRaw) &&
        (vbSec.workRe.test(finRaw) || vbSec.matRe.test(finRaw))) {
        const b = (vbSec.matRe.test(finRaw) && !vbSec.workRe.test(finRaw)) ? 'materials' : 'work';
        if (bucketEl) bucketEl.value = b;
        renderFinanceSubcats();
        statusDiv.innerText = 'Раздел: ' + (b === 'materials' ? vbSec.mat : vbSec.work);
        speak(b === 'materials' ? vbSec.mat : vbSec.work);
        return true;
    }

    return false;
}

function parseFinanceVoice(lower) {
    const txt = String(lower || '').toLowerCase().replace(/ё/g, 'е');
    const tokens = txt.replace(/[^а-я0-9\s.,]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);

    const catEl = document.getElementById('fin-category');
    const amtEl = document.getElementById('fin-amount');
    const typeEl = document.getElementById('fin-type');
    const bucketEl = document.getElementById('fin-bucket');

    function isNumTok(t) {
        return /^\d+([.,]\d+)?$/.test(t) ||
            (typeof NUMBERS_MAP !== 'undefined' && NUMBERS_MAP[t] !== undefined) ||
            t === 'полтора' || t === 'полторы' || t === 'половина';
    }

    function groupValue(g) {
        if (g.length === 1) {
            const t = g[0];
            if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
            if (t === 'полтора' || t === 'полторы') return 1.5;
            if (t === 'половина') return 0.5;
        }
        return getNumber(g.join(' '));
    }

    const groups = [];
    const numIdx = {};
    for (let i = 0; i < tokens.length;) {
        if (!isNumTok(tokens[i])) { i++; continue; }
        const start = i;
        const g = [];
        while (i < tokens.length && isNumTok(tokens[i])) { g.push(tokens[i]); numIdx[i] = true; i++; }
        groups.push({ start: start, end: i - 1, value: groupValue(g) });
    }

    const hasNumber = groups.length > 0;
    const SAVE_WORDS = ['сохрани', 'сохранить', 'запиши', 'записать', 'готово', 'добавь'];
    const isSaveOnly = tokens.length <= 2 && !hasNumber &&
        tokens.some(function (t) { return SAVE_WORDS.indexOf(t) !== -1; });

    if (isSaveOnly) {
        const a = parseFloat(String(amtEl.value).replace(',', '.'));
        if (catEl.value.trim() && !isNaN(a) && a > 0) {
            addFinanceManual();
            statusDiv.innerText = '✅ Сохранено!';
            speak('Сохранено');
        } else {
            statusDiv.innerText = '⚠️ Сначала назовите сумму и на что.';
            speak('Не хватает данных');
        }
        return;
    }

    if (/^(потом|позже|не сейчас|отмена|отмени|стоп)$/.test(txt.replace(/[.!?]+$/, '').trim())) {
        window.__voiceAsk = null;
        statusDiv.innerText = 'Хорошо.';
        speak('Хорошо');
        return;
    }

    if (/(очист|сброс|сотри|стереть)/.test(txt)) {
        catEl.value = '';
        amtEl.value = '';
        statusDiv.innerText = '🧹 Поля очищены.';
        speak('Очищено');
        return;
    }

    if (tokens.indexOf('удали') !== -1 || tokens.indexOf('удалить') !== -1) {
        const skip = ['удали', 'удалить', 'запись', 'записи', 'операцию', 'операция',
            'эту', 'это', 'последнюю', 'последний', 'последняя',
            'финансы', 'финанс', 'мне', 'пожалуйста',
            'на', 'за', 'по', 'в', 'из', 'с', 'со', 'и',
            'приход', 'расход', 'доход'];

        const nameWords = [];
        tokens.forEach(function (t, idx) {
            if (numIdx[idx]) return;
            if (skip.indexOf(t) !== -1) return;
            nameWords.push(t);
        });

        const searchName = nameWords.join(' ').trim();
        const amount = groups.length ? groups[0].value : 0;
        const wantLast = tokens.indexOf('последнюю') !== -1 ||
            tokens.indexOf('последний') !== -1 ||
            tokens.indexOf('последняя') !== -1;

        let matches = financeData.filter(function (i) {
            if (i.voided) return false;
            const cat = String(i.category || '').toLowerCase();
            const nameOk = !searchName || cat.indexOf(searchName) !== -1;
            const amountOk = amount <= 0 || Number(i.amount) === amount;
            return nameOk && amountOk;
        });

        if (wantLast && matches.length > 1) {
            matches = [matches[matches.length - 1]];
        }

        if (matches.length === 0) {
            statusDiv.innerText = '⚠️ Запись не найдена.';
            speak('Не найдено');
            return;
        }

        if (matches.length > 1) {
            statusDiv.innerText = '⚠️ Найдено несколько записей. Уточните сумму.';
            speak('Найдено несколько записей');
            return;
        }

        const target = matches[0];

        if (isWarehouseLinkedFinance(target)) {
            statusDiv.innerText = '⚠️ Эта запись связана со складом. Отмените операцию в истории материала (🕘).';
            speak('Это складская операция');
            return;
        }

        awaitingConfirm = true;
        pendingDeleteAction = 'finance_item';
        pendingItemId = target.id;

        statusDiv.innerText = '⚠️ Удалить «' + (target.category || 'запись') + '» на ' +
            Number(target.amount || 0).toLocaleString('ru-RU') + ' ' +
            currencySymbol() + '? Да или Нет.';

        speak('Удалить запись?');
        return;
    }

    let type = 'income';
    if (/(заказчик|клиент).{0,25}(оплатил|заплатил|перевел)/.test(txt)) {
        type = 'income';
    } else if (/(расход|потрат|истрат|купил|закуп|оплатил|отдал|выплат|перевел)/.test(txt)) {
        type = 'expense';
    }

    let bucket = null;
    if (/материал/.test(txt)) bucket = 'materials';
    else if (/(работ|смет|зарплат)/.test(txt)) bucket = 'work';

    const STOP = ['на', 'за', 'по', 'в', 'во', 'из', 'с', 'со', 'и', 'мне', 'пожалуйста',
        'рублей', 'рубль', 'рубля', 'руб', 'деньги', 'операция', 'операции',
        'запись', 'эту', 'это', 'куда', 'отнести', 'тип',
        'приход', 'расход', 'доход', 'потратил', 'потратила', 'истратил', 'истратила',
        'купил', 'купила', 'закупил', 'оплатил', 'оплатила', 'отдал', 'отдала',
        'выплатил', 'получил', 'получила', 'поступило', 'заработал', 'заработала',
        'перевел', 'перевела', 'добавь', 'добавить', 'внеси', 'запиши', 'сохрани'];

    const catWords = [];
    tokens.forEach(function (t, idx) {
        if (numIdx[idx]) return;
        if (STOP.indexOf(t) !== -1) return;
        catWords.push(t);
    });

    const amount = groups.length
        ? Math.max.apply(null, groups.map(function (g) { return g.value; }))
        : 0;

    if (amount <= 0) {
        statusDiv.innerText = "⚠️ Не понял сумму. Скажите, например: «Расход 3000 бензин».";
        speak('Не понял сумму');
        return;
    }

    let finalName = catWords.join(' ').trim();
    let finalComment = '';

    const subcats = loadFinanceSubcats();

    function longestMatch(list, name) {
        let best = null;
        (list || []).forEach(function (c) {
            const lc = String(c).toLowerCase();
            const ln = String(name).toLowerCase();
            if (lc && (ln === lc || ln.indexOf(lc + ' ') === 0)) {
                if (!best || lc.length > best.toLowerCase().length) best = c;
            }
        });
        return best;
    }

    function restAfter(name, sub) {
        return String(name).split(' ').slice(String(sub).split(' ').length).join(' ').trim();
    }

    function finishFinance(finalBucket) {
        window.__voiceAsk = null;

        typeEl.value = type;
        catEl.value = finalName;
        amtEl.value = amount;

        const commentEl = document.getElementById('fin-comment');
        if (commentEl) commentEl.value = finalComment;

        if (finalBucket && bucketEl) bucketEl.value = finalBucket;
        if (typeof renderFinanceSubcats === 'function') renderFinanceSubcats();

        if (settings.autosave && amount > 0) {
            addFinanceManual();
            statusDiv.innerText = '✅ Автосохранено в Финансы!';
            speak('Сохранено');
        } else {
            statusDiv.innerText = '📝 В поля. Скажите «Сохрани».';
            speak('Данные вставлены');
        }
    }

    function askBucket(prefix) {
        window.__voiceAsk = {
            resolver: function (text) {
                const t = String(text || '').toLowerCase();
                const vb = financeVoiceCfg();
                if (vb.workRe.test(t)) { finishFinance('work'); return false; }
                if (vb.matRe.test(t)) { finishFinance('materials'); return false; }
                statusDiv.innerText = vb.question;
                speak(vb.question);
                return false;
            }
        };
        const vbAsk = financeVoiceCfg();
        statusDiv.innerText = 'Куда отнести: ' + vbAsk.work + ' или ' + vbAsk.mat + '?';
        speak((prefix ? prefix + '. ' : '') + vbAsk.question);
    }

    const workMatch = longestMatch(subcats.work, finalName);
    const matMatch = longestMatch(subcats.materials, finalName);

    if (workMatch && matMatch) {
        const chosen = workMatch.length >= matMatch.length ? workMatch : matMatch;
        finalComment = restAfter(finalName, chosen);
        finalName = chosen;
        askBucket(finalName);
        return;
    }

    if (workMatch || matMatch) {
        const chosen = workMatch || matMatch;
        finalComment = restAfter(finalName, chosen);
        finalName = chosen;
        bucket = workMatch ? 'work' : 'materials';
        finishFinance(bucket);
        return;
    }

    finalName = finalName
        ? finalName.charAt(0).toUpperCase() + finalName.slice(1)
        : (type === 'income' ? 'Поступление' : 'Расход');

    if (!bucket) {
        askBucket('');
        return;
    }

    finishFinance(bucket);
}

function parseDiaryVoice(lower) {
    const inputEl = document.getElementById('diary-input');
    if (!inputEl) return;

    const raw = String(lower || '').trim();
    if (!raw) return;

    const tokens = raw.replace(/[^а-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const SAVE_WORDS = ['сохрани', 'сохранить', 'запиши', 'записать', 'готово', 'добавь', 'внеси'];
    const isSaveOnly = tokens.length > 0 && tokens.every(function (t) {
        return SAVE_WORDS.indexOf(t) !== -1 || t === 'в' || t === 'дневник' || t === 'дневнике' ||
            t === 'запись' || t === 'это';
    });

    function saveEntry(text) {
        const val = String(text || '').trim();
        if (!val) {
            statusDiv.innerText = '⚠️ Сначала продиктуйте текст записи.';
            speak('Пусто');
            return;
        }
        const now = new Date();
        diaryData.push({
            id: Date.now(),
            text: val,
            date: now.toLocaleDateString('ru-RU'),
            time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        });
        localStorage.setItem(getStorageKey('diary'), JSON.stringify(diaryData));
        inputEl.value = '';
        renderDiary();
        statusDiv.innerText = '✅ Запись сохранена!';
        speak('Сохранено');
    }

    function formatDiaryText(s) {
        let t = ' ' + String(s) + ' ';
        t = t.replace(/\s+точка\s+/gi, '. ')
            .replace(/\s+запятая\s+/gi, ', ')
            .replace(/\s+двоеточие\s+/gi, ': ')
            .replace(/\s+вопросительный знак\s+/gi, '? ')
            .replace(/\s+восклицательный знак\s+/gi, '! ')
            .replace(/\s+тире\s+/gi, ' — ')
            .replace(/\s+(новая строка|с новой строки|новый абзац|абзац)\s+/gi, '\n');
        t = t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
        t = t.replace(/(^|[.!?]\s+|\n)([а-яё])/g, function (m, p, c) {
            return p + c.toUpperCase();
        });
        return t;
    }

    if (isSaveOnly) {
        saveEntry(inputEl.value);
        return;
    }

    let text = raw
        .replace(/^(запиши|записать|добавь|добавить|внеси|сохрани)\s+(в\s+)?(дневник[ае]?|запись)?\s*/i, '')
        .replace(/\bв дневник[е]?\b/gi, ' ')
        .trim();

    text = formatDiaryText(text);

    if (!text) {
        statusDiv.innerText = '⚠️ Не понял текст записи.';
        speak('Не понял');
        return;
    }

    if (settings.autosave === true) {
        saveEntry(text);
        return;
    }

    const prev = inputEl.value.trim();
    if (!prev) {
        inputEl.value = text;
    } else {
        const sep = /[.!?…]$/.test(prev) ? ' ' : '. ';
        inputEl.value = prev + sep + text;
    }
    statusDiv.innerText = '📝 Добавил в поле. Скажите «Сохрани», чтобы записать.';
}

function parseReminderVoice(lower) {
    const now = new Date();
    const targetDate = new Date(now.getTime());
    let foundTime = false;
    let hour = -1, minute = -1;

    const relMatch = lower.match(/через\s+([а-яё0-9]+)\s*(минут|минуту|минуты|час|часа|часов)?/);
    if (relMatch) {
        const valStr = relMatch[1];
        const val = parseInt(valStr) || NUMBERS_MAP[valStr] || 0;
        const unit = relMatch[2] || 'минут';
        if (unit.startsWith('минут'))     targetDate.setMinutes(now.getMinutes() + val);
        else if (unit.startsWith('час'))  targetDate.setHours(now.getHours() + val);
        foundTime = true;
    }

    if (!foundTime) {
        let timeMatch = lower.match(/в\s+(\d{1,2})[\s:]?(\d{2})/);
        if (timeMatch) {
            hour = parseInt(timeMatch[1]);
            minute = parseInt(timeMatch[2]);
            foundTime = true;
        } else {
            timeMatch = lower.match(/в\s+(\d{1,2})/);
            if (timeMatch) { hour = parseInt(timeMatch[1]); minute = 0; foundTime = true; }
        }
    }

    if (!foundTime) {
        const words = lower.split(/\s+/);
        for (let i = 0; i < words.length; i++) {
            const w = words[i].replace(/[^а-яё]/g, '');
            if (w === 'в' && i + 1 < words.length) {
                const h = NUMBERS_MAP[words[i + 1].replace(/[^а-яё]/g, '')];
                if (h !== undefined && h <= 23) {
                    hour = h;
                    if (i + 2 < words.length) {
                        const m = NUMBERS_MAP[words[i + 2].replace(/[^а-яё]/g, '')];
                        if (m !== undefined && m < 60) minute = m;
                    }
                    foundTime = true;
                    break;
                }
            }
        }
    }

    if (lower.includes('завтра'))      targetDate.setDate(targetDate.getDate() + 1);
    if (lower.includes('послезавтра')) targetDate.setDate(targetDate.getDate() + 2);

    if (foundTime && hour !== -1) {
        if (minute === -1) minute = 0;
        if ((lower.includes('дня') || lower.includes('вечера')) && hour > 0 && hour < 12) hour += 12;
        targetDate.setHours(hour, minute, 0, 0);
    }
    if (targetDate.getTime() < now.getTime() &&
        !lower.includes('завтра') && !lower.includes('послезавтра')) {
        targetDate.setDate(targetDate.getDate() + 1);
    }
    if (!foundTime) {
        statusDiv.innerText = "Не понял время. Скажите: 'Через 5 минут' или 'В 15:30'";
        return;
    }

    let eventText = lower.replace(/напоминание|напомни|послезавтра|завтра|сегодня/g, '').trim() || 'Напоминание';
    const timestamp = targetDate.getTime();

    if (window.AndroidApp && window.AndroidApp.setAlarm) {
        window.AndroidApp.setAlarm(timestamp, eventText);
        remindersData.push({ id: Date.now(), text: eventText, time: timestamp, dateStr: targetDate.toLocaleString('ru-RU') });
        localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
        renderReminders();
        statusDiv.innerText = `⏰ Установлено: ${eventText}`;
        speak('Установлено');
    } else {
        statusDiv.innerText = 'Ошибка: Нет доступа к будильнику';
    }
}

/* ============================================================
   Часть 4: склад — категории и менеджер
   ============================================================ */

const SYSTEM_CATEGORY = 'Без категории';
const DEFAULT_CATEGORIES = ['Расходники', 'Инструмент', 'Материалы', 'Электрика', 'Сантехника'];

function normalizeCategoryName(str) {
    let s = String(str).toLowerCase().replace(/ё/g, 'е');
    s = s.replace(/[^а-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/[-\u2013\u2014]/g, '');
    const endings = ['ами','ями','ов','ев','ах','ях','ой','ей','ый','ий','ая','яя','ые','ие','у','ю','а','я','ы','и','е','ь'];
    const parts = s.split(' ');
    const last = parts.pop();
    if (last && last.length > 3) {
        for (const e of endings) {
            if (last.length - e.length >= 3 && last.endsWith(e)) {
                parts.push(last.slice(0, last.length - e.length));
                break;
            }
        }
        if (parts.length === 0) parts.push(last);
    } else if (last) {
        parts.push(last);
    }
    return parts.join(' ');
}

function loadUserCategories() {
    if (!localStorage.getItem(getStorageKey('wh_categories_seeded'))) {
        localStorage.setItem(getStorageKey('wh_categories'), JSON.stringify(DEFAULT_CATEGORIES));
        localStorage.setItem(getStorageKey('wh_categories_seeded'), '1');
        return DEFAULT_CATEGORIES.slice();
    }
    try {
        const arr = JSON.parse(localStorage.getItem(getStorageKey('wh_categories'))) || [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
}

function saveUserCategories(cats) {
    localStorage.setItem(getStorageKey('wh_categories'), JSON.stringify(cats));
}

function loadAllWarehouseCategories() {
    const cats = loadUserCategories().slice();
    const known = new Set([SYSTEM_CATEGORY].concat(cats));
    try {
        const data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        if (Array.isArray(data)) {
            data.forEach(function (item) {
                const c = (item.category || '').trim();
                if (c && !known.has(c)) { known.add(c); cats.push(c); }
            });
        }
    } catch (e) {}
    return cats;
}

function findVoiceCategory(fragment) {
    if (!fragment) return null;
    const fragNorm = normalizeCategoryName(fragment);
    if (!fragNorm) return null;

    let candidates = loadUserCategories().slice();
    if (!candidates.includes(SYSTEM_CATEGORY)) candidates.push(SYSTEM_CATEGORY);
    try {
        const data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        if (Array.isArray(data)) {
            data.forEach(item => {
                const c = (item.category || '').trim();
                if (c && !candidates.includes(c)) candidates.push(c);
            });
        }
    } catch (e) {}

    let bestMatch = null, bestLen = 0;
    for (const cat of candidates) {
        const catNorm = normalizeCategoryName(cat);
        if (!catNorm) continue;
        if (fragNorm.indexOf(catNorm) === 0 && catNorm.length > bestLen) {
            bestMatch = cat;
            bestLen = catNorm.length;
        }
    }
    return bestMatch;
}

function addUserCategoryVoice(name) {
    name = name.replace(/[^а-яё0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!name) {
        statusDiv.innerText = '⚠️ Название категории не распознано.';
        speak('Не распознала название');
        return;
    }
    name = name.charAt(0).toUpperCase() + name.slice(1);
    const cats = loadUserCategories();
    const nameNorm = normalizeCategoryName(name);
    if (loadAllWarehouseCategories().some(c => normalizeCategoryName(c) === nameNorm)) {
        logStatus('Такая категория уже есть'); speak('Уже есть');
        return;
    }
    cats.push(name);
    saveUserCategories(cats);
    renderWarehouse();
    logStatus('✅ Категория добавлена: ' + name);
    speak('Категория ' + name + ' создана');
}

function updateCategorySelect(data) {
    const categoryEl = document.getElementById('wh-category');
    if (!categoryEl) return;
    ensureCategorySelectListener();

    const currentValue = categoryEl.value;
    const userCats = loadUserCategories();
    const known = new Set([SYSTEM_CATEGORY].concat(userCats));
    const extraCats = new Set();
    (data || []).forEach(item => {
        const c = (item.category || '').trim();
        if (c && !known.has(c)) extraCats.add(c);
    });

    const sorted = [SYSTEM_CATEGORY]
        .concat(userCats.slice().sort((a, b) => a.localeCompare(b, 'ru')))
        .concat([...extraCats].sort((a, b) => a.localeCompare(b, 'ru')));

    const newHtml = sorted.map(c => '<option value="' + c.replace(/"/g, '&quot;') + '">' + c + '</option>').join('')
        + '<option value="__add_new__">+ Новая категория…</option>';

    if (categoryEl.innerHTML !== newHtml) {
        categoryEl.innerHTML = newHtml;
        categoryEl.value = sorted.includes(currentValue) ? currentValue : sorted[0];
    }
}

function ensureCategorySelectListener() {
    const categoryEl = document.getElementById('wh-category');
    if (!categoryEl || categoryEl.dataset.catListener === '1') return;
    categoryEl.dataset.catListener = '1';

    categoryEl.addEventListener('change', async function () {
        if (this.value !== '__add_new__') return;
        const name = ((await window.alvPrompt('Название новой категории:', '', { title: 'Новая категория' })) || '').trim();
        if (!name) { this.value = SYSTEM_CATEGORY; return; }
        const cats = loadUserCategories();
        if (name.toLowerCase() === SYSTEM_CATEGORY.toLowerCase() ||
            loadAllWarehouseCategories().some(c => c.toLowerCase() === name.toLowerCase())) {
            logStatus('Такая категория уже есть'); speak('Уже есть');
            this.value = SYSTEM_CATEGORY;
            return;
        }
        cats.push(name);
        saveUserCategories(cats);
        renderWarehouse();
        const el = document.getElementById('wh-category');
        if (el) el.value = name;
        logStatus('✅ Категория добавлена: ' + name);
        speak('Категория добавлена');
    });
}

window.openCategoryManager = function () {
    const modal = document.getElementById('category-modal');
    if (!modal) return;
    renderCategoryManagerList();
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    logStatus('Управление категориями');
};

window.closeCategoryManager = function () {
    const modal = document.getElementById('category-modal');
    if (!modal) return;
    modal.style.display = 'none';
    modal.classList.add('hidden');
    const input = document.getElementById('new-cat-input');
    if (input) input.value = '';
};

function renderCategoryManagerList() {
    const list = document.getElementById('category-manager-list');
    if (!list) return;

    const userCats = loadAllWarehouseCategories();
    let html = '';

    html += '<div style="display:flex;justify-content:space-between;align-items:center;background:#151515;border:1px solid #333;border-radius:8px;padding:10px 12px;margin-bottom:8px;">';
    html += '<span style="color:#fff;font-size:14px;">' + SYSTEM_CATEGORY + '</span>';
    html += '<span style="color:#555;font-size:12px;white-space:nowrap;">системная</span>';
    html += '</div>';

    userCats.forEach(cat => {
        html += '<div style="display:flex;justify-content:space-between;align-items:center;background:#151515;border:1px solid #333;border-radius:8px;padding:10px 12px;margin-bottom:8px;">';
        html += '<span style="color:#fff;font-size:14px;">' + cat + '</span>';
        html += '<button onclick="deleteUserCategory(\'' + cat.replace(/'/g, "\\'") + '\')" style="background:#ff4444;border:none;color:#fff;border-radius:6px;padding:5px 10px;cursor:pointer;font-size:12px;white-space:nowrap;">Удалить</button>';
        html += '</div>';
    });

    if (userCats.length === 0) {
        html += '<p style="color:#666;font-size:13px;text-align:center;margin:10px 0;">Все категории удалены. Добавьте нужные выше.</p>';
    }
    list.innerHTML = html;
}

window.addUserCategory = function () {
    const input = document.getElementById('new-cat-input');
    if (!input) return;
    const name = input.value.trim();

    if (!name) { logStatus('Ошибка: введите название категории'); return; }
    if (name.toLowerCase() === SYSTEM_CATEGORY.toLowerCase()) {
        logStatus('Ошибка: "' + SYSTEM_CATEGORY + '" — системная категория, она уже есть');
        return;
    }
    const userCats = loadUserCategories();
    if (loadAllWarehouseCategories().some(c => c.toLowerCase() === name.toLowerCase())) {
        logStatus('Такая категория уже есть'); speak('Уже есть');
        return;
    }
    userCats.push(name);
    saveUserCategories(userCats);
    input.value = '';
    renderCategoryManagerList();
    renderWarehouse();
    logStatus('✅ Категория добавлена: ' + name);
    speak('Категория добавлена');
};

window.deleteUserCategory = async function (cat) {
    if (cat === SYSTEM_CATEGORY) {
        logStatus('"' + SYSTEM_CATEGORY + '" удалить нельзя — системная категория');
        return;
    }
    if (!(await window.alvConfirm('Удалить категорию "' + cat + '"?\nВсе её материалы будут переведены в "' + SYSTEM_CATEGORY + '".', { title: 'Удаление категории', ok: 'Удалить' }))) return;

    let userCats = loadUserCategories();
    userCats = userCats.filter(c => c !== cat);
    saveUserCategories(userCats);

    let data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    let moved = 0;
    data.forEach(item => {
        if ((item.category || '').trim() === cat) { item.category = SYSTEM_CATEGORY; moved++; }
    });
    localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(data));
    openAccordions.warehouse.delete(cat);

    renderCategoryManagerList();
    renderWarehouse();
    logStatus('Категория удалена. Материалов перемещено: ' + moved);
    speak('Категория удалена');
};

function refreshWhUnitOptions(baseUnit, conversions) {
    const sel = document.getElementById('wh-unit');
    if (!sel) return;

    sel.onchange = updateFactorField;

    if (baseUnit === undefined) {
        const bu = document.getElementById('wh-base-unit');
        baseUnit = bu ? bu.value.trim() : '';
        conversions = [];
        const cl = document.getElementById('conversions-list');
        if (cl) cl.querySelectorAll('.conv-name').forEach(n => {
            const q = n.parentElement.querySelector('.conv-qty');
            if (q && n.value.trim() && parseFloat(q.value) > 0) {
                conversions.push({ unit: n.value.trim(), qty: parseFloat(q.value) });
            }
        });
    }
    const defaults = ['шт.', 'кг', 'г', 'т', 'м.', 'м2', 'м3', 'пг.м', 'меш.', 'рул.', 'л.', 'уп.', 'компл.', 'ведро', 'банка', 'лист'];
    const labels = {
        'т': 'тонна', 'м2': 'м²', 'м3': 'м³', 'пг.м': 'пог. м',
        'меш.': 'мешок', 'рул.': 'рулон', 'л.': 'литр', 'уп.': 'упаковка'
    };
    const opts = [];
    if (baseUnit) opts.push(baseUnit);
    (conversions || []).forEach(c => { if (c.unit && !opts.includes(c.unit)) opts.push(c.unit); });
    defaults.forEach(u => { if (!opts.includes(u)) opts.push(u); });
    const current = sel.value;
    sel.innerHTML = opts.map(u => '<option value="' + u + '">' + (labels[u] || u) + '</option>').join('');
    if (opts.includes(current)) sel.value = current;
}

/* ---------- Рендер склада ---------- */
function warehouseSuppliers() {
    try {
        const raw = JSON.parse(localStorage.getItem(getStorageKey('suppliers')));
        return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
}

function ensureWarehouseSupplierField() {
    const btn = document.getElementById('add-wh-btn');
    if (!btn) return;

    let payWrap = document.getElementById('wh-pay-wrap');
    if (!payWrap) {
        payWrap = document.createElement('div');
        payWrap.className = 'input-wrapper';
        payWrap.id = 'wh-pay-wrap';
        payWrap.style.marginTop = '10px';
        payWrap.innerHTML = '<select id="wh-pay">' +
            '<option value="cash">Наличными</option>' +
            '<option value="card">Картой</option>' +
            '<option value="debt">В долг у поставщика</option>' +
            '</select><label>Оплата поставщику</label>';
        const actions = btn.parentNode;
        const supWrap = document.getElementById('wh-supplier-wrap');
        actions.parentNode.insertBefore(payWrap, supWrap || actions);
    }
    payWrap.style.display = (typeof editingWarehouseId !== 'undefined' && editingWarehouseId !== null) ? 'none' : '';

    let sel = document.getElementById('wh-supplier');
    if (!sel) {
        const wrap = document.createElement('div');
        wrap.className = 'input-wrapper';
        wrap.id = 'wh-supplier-wrap';
        wrap.style.marginTop = '10px';
        wrap.innerHTML = '<select id="wh-supplier"></select><label>Поставщик</label>';
        const actions = btn.parentNode;
        actions.parentNode.insertBefore(wrap, actions);
        sel = document.getElementById('wh-supplier');
        sel.addEventListener('change', async function () {
            if (sel.value !== '__new__') return;
            const name = await window.alvPrompt('Название поставщика', '', { title: 'Новый поставщик' });
            if (!name || !String(name).trim()) { sel.value = ''; return; }
            const list = warehouseSuppliers();
            const clean = String(name).trim();
            let sup = list.find(function (x) { return String(x.name || '').toLowerCase() === clean.toLowerCase(); });
            if (!sup) {
                sup = { id: 'sup_' + Date.now(), name: clean, phone: '' };
                list.push(sup);
                try { localStorage.setItem(getStorageKey('suppliers'), JSON.stringify(list)); } catch (e) {}
            }
            ensureWarehouseSupplierField();
            sel.value = sup.id;
        });
    }

    const prev = sel.value;
    const list = warehouseSuppliers().slice().sort(function (a, b) {
        return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
    });
    sel.innerHTML = '<option value="">— не выбран —</option>' +
        list.map(function (x) {
            return '<option value="' + String(x.id).replace(/"/g, '&quot;') + '">' +
                String(x.name || '').replace(/</g, '&lt;') + '</option>';
        }).join('') +
        '<option value="__new__">＋ Новый поставщик</option>';
    if (prev && prev !== '__new__') sel.value = prev;
}

function relabelMaterialsUI() {
    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}
    const word = mode === 'foreman' ? 'материалов' : 'товаров';
    const link = Array.prototype.slice.call(document.querySelectorAll('button'))
        .find(function (b) { return b.getAttribute('onclick') === 'openMaterialsRef()'; });
    if (link) link.textContent = '📚 Справочник ' + word;
    const whTitle = document.getElementById('warehouse-title');
    if (whTitle) whTitle.textContent = 'Склад ' + word;
    const h = document.querySelector('#materials-modal h3');
    if (h) h.textContent = 'Справочник ' + word;
}

function renderWarehouse() {
    relabelMaterialsUI();
    try { ensureWarehouseSupplierField(); } catch (e) {}
    syncWarehouseLinkToggle();
    if (window.WhCore) WhCore.migrate();

    const box = document.getElementById('warehouse-list');
    if (!box) return;

    const activeBtn = document.querySelector(`.filter-btn[data-filter="${warehouseFilterMode || 'all'}"]`);
    if (activeBtn) {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        activeBtn.classList.add('active');
    }

    let data = [];
    try { data = JSON.parse(localStorage.getItem(getStorageKey('warehouse')) || '[]'); }
    catch (e) { data = []; }
    if (!Array.isArray(data)) data = [];
    data = data.filter(i => !i.archived);

    updateCategorySelect(data);

    const searchInput = document.getElementById('wh-search');
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

    if (!warehouseFilterMode) warehouseFilterMode = 'all';

    const filtered = data.filter(item => {
        const name = (item.name || '').toLowerCase();
        const cat  = (item.category || '').toLowerCase();
        const matchQuery = !query || name.indexOf(query) !== -1 || cat.indexOf(query) !== -1;
        if (!matchQuery) return false;
        const qty = Number(item.qty) || 0;
        if (warehouseFilterMode === 'low') return qty > 0 && qty <= 5;
        if (warehouseFilterMode === 'out') return qty <= 0;
        return true;
    });

    updateWarehouseWarnings(data);

    if (filtered.length === 0) {
        box.innerHTML = '<div class="empty-state" style="text-align:center;color:#ff9800;padding:20px;font-weight:bold;">' +
            (data.length === 0 ? 'Склад пуст. Добавьте материал.'
                               : 'Ничего не найдено по текущему фильтру или поиску.') +
            '</div>';
        const totalRow = document.getElementById('wh-total-row');
        if (totalRow) totalRow.style.display = 'none';
        updateWarehouseEconomyUI();
        return;
    }

    const groups = {};
    filtered.forEach(item => {
        const cat = item.category && item.category.trim() ? item.category.trim() : SYSTEM_CATEGORY;
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(item);
    });

    const categories = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'ru'));

    let html = '';
    categories.forEach(cat => {
        const isOpen = openAccordions.warehouse.has(cat);
        const items = groups[cat].slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));

        html += '<div class="wh-category-block" data-category="' + cat + '" style="margin-bottom:15px;background:#1a1a1a;border-radius:10px;overflow:hidden;border:1px solid #333;">';
        html += '<div class="wh-category-header" style="display:flex;justify-content:space-between;align-items:center;padding:12px 15px;background:#222;font-weight:bold;color:#fff;">';
        html += '<div onclick="toggleWarehouseCategory(\'' + cat.replace(/'/g, "\\'") + '\')" style="display:flex;align-items:center;cursor:pointer;flex:1;">';
        html += '<span class="wh-category-arrow">' + (isOpen ? '▾' : '▸') + '</span>';
        html += '<span class="wh-category-name" style="margin-left:10px;">' + cat + '</span>';
        html += '</div>';
        if (cat !== SYSTEM_CATEGORY) {
            html += '<button onclick="deleteUserCategory(\'' + cat.replace(/'/g, "\\'") + '\')" style="background:none;border:none;color:#ff4444;cursor:pointer;font-size:16px;margin-right:8px;" title="Удалить категорию">✕</button>';
        }
        html += '<span class="wh-category-count" style="background:#333;color:#00c2ff;padding:2px 8px;border-radius:10px;font-size:12px;">' + items.length + '</span>';
        html += '</div>';

        if (isOpen) {
            html += '<div class="wh-category-body" style="padding:10px;">';
            items.forEach(item => {
                const qty = Number(item.qty) || 0;
                const buyPrice = Number(item.buyPrice) || 0;
                const posCost = qty * buyPrice;
                const qtyColor = qty <= 0 ? 'color:#ff4444;font-weight:bold;'
                               : qty <= 5 ? 'color:#ff9800;font-weight:bold;'
                               : 'color:#aaa;';
                html += '<div class="wh-card" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;background:#151515;border:1px solid #222;border-radius:8px;padding:10px;margin-bottom:8px;">';
                html += '<div class="wh-card-main" style="min-width:0;flex:1;">';
                html += '<div class="wh-card-title" style="font-weight:bold;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;">' + (item.name || '') + '</div>';
                html += '<div class="wh-card-qty" style="font-size:13px;' + qtyColor + '">' + qty + ' ' + (item.unit || '') + '</div>';
                if (item.baseUnit || (item.conversions && item.conversions.length)) {
                    const parts = [];
                    if (item.baseUnit) parts.push('Базовая ед.: ' + item.baseUnit);
                    if (item.conversions && item.conversions.length) {
                        parts.push(item.conversions.map(c => '1 ' + (c.unit || '') + ' = ' + c.qty + ' ' + (item.baseUnit || '')).join('; '));
                    }
                    html += '<div style="font-size:11px;color:#7fa8b8;margin-top:2px;">' + parts.join(' • ') + '</div>';
                }
                if (item.baseUnit && item.qtyBase !== undefined && Number(item.qtyBase) !== qty) {
                    html += '<div style="font-size:11px;color:#00c2ff;margin-top:2px;">Итого в базовых: ' + item.qtyBase + ' ' + item.baseUnit + '</div>';
                }

                if (buyPrice > 0) {
                    html += '<div class="wh-card-buy" style="font-size:12px;color:#00c2ff;margin-top:2px;">' +
                        qty + ' ' + (item.unit || '') + ' × ' + buyPrice.toLocaleString('ru-RU') + ' ' + currencySymbol() +
                        ' = <b>' + posCost.toLocaleString('ru-RU') + ' ' + currencySymbol() + '</b></div>';
                } else {
                    html += '<div class="wh-card-buy" style="font-size:12px;color:#666;margin-top:2px;">Цена закупки не указана</div>';
                }
                if (item.price) {
                    html += '<div class="wh-card-price" style="font-size:12px;color:#666;">Продажа: ' + item.price + ' ' + currencySymbol() + '</div>';
                }
                html += '</div>';
                html += '<div class="wh-card-actions" style="display:flex;gap:3px;margin-left:auto;">';
                const isTracked = item.trackQty !== false;
                const bellColor = isTracked ? '#00c2ff' : '#555';
                html += '<button class="wh-btn" onclick="toggleWarehouseTracking(' + item.id + ')" style="background:#222;border:1px solid #444;color:' + bellColor + ';border-radius:6px;padding:5px 7px;cursor:pointer;" title="Отслеживать остаток">🔔</button>';
                html += '<button class="wh-btn" onclick="changeWarehouseQty(' + item.id + ', 1)" style="background:#222;border:1px solid #444;color:#00ff88;border-radius:6px;padding:5px 8px;cursor:pointer;">+</button>';
                html += '<button class="wh-btn" onclick="changeWarehouseQty(' + item.id + ', -1)" style="background:#222;border:1px solid #444;color:#ff9800;border-radius:6px;padding:5px 8px;cursor:pointer;">-</button>';
                html += '<button class="wh-btn" onclick="startEditWarehouse(' + item.id + ')" style="background:#222;border:1px solid #444;color:#00c2ff;border-radius:6px;padding:5px 8px;cursor:pointer;">✏️</button>';
                html += '<button class="wh-btn" onclick="WhCore.openHistory(' + item.id + ')" style="background:#222;border:1px solid #444;color:#9aa;border-radius:6px;padding:5px 8px;cursor:pointer;" title="История операций">🕘</button>';
                html += '<button class="wh-btn" onclick="deleteWarehouseItem(' + item.id + ')" style="background:#222;border:1px solid #444;color:#ff4444;border-radius:6px;padding:5px 8px;cursor:pointer;">✕</button>';
                html += '</div>';
                html += '</div>';
            });
            html += '</div>';
        }
        html += '</div>';
    });

    box.innerHTML = html;

    const totalRow = document.getElementById('wh-total-row');
    const totalSumEl = document.getElementById('wh-total-sum');
    if (totalRow && totalSumEl) {
        const totalCost = data.reduce((sum, item) => {
            return sum + (Number(item.qty) || 0) * (Number(item.buyPrice) || 0);
        }, 0);
        if (totalCost > 0) {
            totalRow.style.display = 'flex';
            totalSumEl.innerText = totalCost.toLocaleString('ru-RU') + ' ' + currencySymbol();
        } else {
            totalRow.style.display = 'none';
        }
        updateWarehouseEconomyUI();
    }
}

/* ============================================================
   Часть 5: склад — операции, голос, PDF, журнал, экономика
   ============================================================ */

/* ---------- Раскрытие/сворачивание категории ---------- */
function toggleWarehouseCategory(cat) {
    if (openAccordions.warehouse.has(cat)) openAccordions.warehouse.delete(cat);
    else openAccordions.warehouse.add(cat);
    renderWarehouse();
}

/* ---------- Движение количества ---------- */
async function changeWarehouseQty(id, delta) {
    if (typeof window.alvRequireShift === 'function' && !(await window.alvRequireShift())) return;
    WhCore.openDialog(id, delta > 0 ? 'in' : 'out');
}

/* ---------- Удаление материала ---------- */
async function deleteWarehouseItem(id) {
    if (typeof window.alvOwnerCheck === 'function' && !(await window.alvOwnerCheck())) return;
    const item = WhCore.getItem(id);
    if (!item) return;

    const qty = Number(item.qty) || 0;
    const unit = item.unit || '';
    const msg = qty > 0
        ? 'Списать остаток ' + qty + ' ' + unit + ' и убрать «' + item.name + '» в архив?\nИстория операций и финансы сохранятся.'
        : 'Убрать «' + item.name + '» в архив?';

    if (!(await window.alvConfirm(msg, { title: 'Склад', ok: 'Убрать' }))) return;

    WhCore.archiveItem(id);
    logStatus(qty > 0
        ? 'Материал списан и перемещён в архив'
        : 'Материал перемещён в архив');
}

/* ---------- Отслеживание остатка ---------- */
function toggleWarehouseTracking(id) {
    let data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    const item = data.find(i => i.id === id);
    if (!item) return;
    item.trackQty = (item.trackQty === false) ? true : false;
    item.remindTime = null;
    localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(data));
    logStatus(item.trackQty
        ? '🔔 Предупреждения включены: ' + item.name
        : '🔕 Предупреждения отключены: ' + item.name);
    renderWarehouse();
}

/* ---------- Редактирование ---------- */
async function startEditWarehouse(id) {
    if (typeof window.alvRequireShift === 'function' && !(await window.alvRequireShift())) return;
    const item = WhCore.getItem(id);
    if (!item) return;

    const setVal = (elId, v) => { const e = document.getElementById(elId); if (e) e.value = v; };

    setVal('wh-name', item.name || '');
    setVal('wh-qty', item.qty != null ? item.qty : '');
    setVal('wh-buy-price', item.avgCost != null ? item.avgCost : (item.buyPrice || ''));

    const editAgeEl = document.getElementById('wh-age18');
    if (editAgeEl) { editAgeEl.checked = !!item.age18; delete editAgeEl.dataset.whAgeTouched; }
    setVal('wh-price', item.price != null ? item.price : '');

    const catEl = document.getElementById('wh-category');
    if (catEl && item.category) catEl.value = item.category;

    const unitEl = document.getElementById('wh-unit');
    if (unitEl && item.unit) unitEl.value = item.unit;

    editingWarehouseId = id;

    const cancelBtn = document.getElementById('cancel-edit-wh-btn');
    if (cancelBtn) cancelBtn.classList.remove('hidden');

    const addBtn = document.getElementById('add-wh-btn');
    if (addBtn) addBtn.innerText = 'Сохранить изменения';

    const card = document.getElementById('wh-form-card');
    if (card) card.scrollIntoView({ behavior: 'smooth' });

    logStatus('✏️ Режим редактирования');
}

function cancelEditWarehouse() {
    editingWarehouseId = null;

    const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    const cancelAgeEl = document.getElementById('wh-age18');
    if (cancelAgeEl) { cancelAgeEl.checked = false; delete cancelAgeEl.dataset.whAgeTouched; }
    setVal('wh-name', '');
    setVal('wh-qty', '');
    setVal('wh-price', '');
    setVal('wh-buy-price', '');

    const bu = document.getElementById('wh-base-unit'); if (bu) bu.value = '';
    const cl = document.getElementById('conversions-list'); if (cl) cl.innerHTML = '';
    const il = document.getElementById('ingredients-list'); if (il) il.innerHTML = '';

    if (typeof refreshWhUnitOptions === 'function') refreshWhUnitOptions('', []);

    const unitSel = document.getElementById('wh-unit'); if (unitSel) unitSel.value = 'шт.';
    const factorEl = document.getElementById('wh-factor'); if (factorEl) factorEl.value = 1;

    const cancelBtn = document.getElementById('cancel-edit-wh-btn');
    if (cancelBtn) cancelBtn.classList.add('hidden');

    const addBtn = document.getElementById('add-wh-btn');
    if (addBtn) addBtn.innerText = 'Добавить (Приход)';

    logStatus('Редактирование отменено');
}

/* ---------- Плашки предупреждений ---------- */
function updateWarehouseWarnings(data) {
    const block   = document.getElementById('wh-warning-block');
    const list    = document.getElementById('wh-warning-list');
    const outBlock = document.getElementById('wh-out-block');
    const outList  = document.getElementById('wh-out-list');
    if (!block || !list) return;

    const qtyOf = item => Number(item.qty) || 0;
    const trackable = data.filter(item => item.trackQty !== false);
    const lowItems = trackable.filter(item => qtyOf(item) > 0 && qtyOf(item) <= 5);
    const outItems = trackable.filter(item => qtyOf(item) <= 0);

    if (lowItems.length === 0) {
        block.style.display = 'none';
        list.innerHTML = '';
    } else {
        list.innerHTML = lowItems.map(item =>
            '• ' + item.name + ' (осталось ' + item.qty + ' ' + (item.unit || '') + ')<br>'
        ).join('');
        block.style.display = (warehouseFilterMode === 'low') ? 'block' : 'none';
    }

    if (outBlock && outList) {
        if (outItems.length === 0) {
            outBlock.style.display = 'none';
            outList.innerHTML = '';
        } else {
            outList.innerHTML = outItems.map(item =>
                '• ' + item.name + ' (0 ' + (item.unit || '') + ')<br>'
            ).join('');
            outBlock.style.display = (warehouseFilterMode === 'out') ? 'block' : 'none';
        }
    }
}

function setWarehouseFilter(mode) {
    warehouseFilterMode = mode;
    renderWarehouse();
}

/* ---------- Добавление материала (ручное) ---------- */
async function addWarehouseManual() {
    if (typeof window.alvRequireShift === 'function' && !(await window.alvRequireShift())) return;
    const el = id => document.getElementById(id);

    const name = (el('wh-name') ? el('wh-name').value : '').trim();
    const qtyEl = el('wh-qty');
    const qty = qtyEl ? (parseFloat(String(qtyEl.value).replace(',', '.')) || 0) : 0;
    const unitSel = el('wh-unit');
    const unit = (unitSel && unitSel.value) ? unitSel.value : 'шт.';
    const priceEl = el('wh-buy-price');
    const buyPrice = priceEl ? (parseFloat(String(priceEl.value).replace(',', '.')) || 0) : 0;
    const saleEl = el('wh-price');
    const salePrice = saleEl ? (parseFloat(String(saleEl.value).replace(',', '.')) || 0) : 0;
    const catEl = el('wh-category');
    const category = catEl ? catEl.value : 'Без категории';
    const ageEl = el('wh-age18');
    const age18 = !!(ageEl && ageEl.checked);
    const cashier = (typeof window.alvCurrentCashier === 'function') ? window.alvCurrentCashier() : '';
    const stamp = cashier ? ' · смена: ' + cashier : '';

    if (!name) { logStatus('Ошибка: введите название материала'); return; }

    const supSel = el('wh-supplier');
    const supId = supSel ? supSel.value : '';
    const paySel = el('wh-pay');
    const payMethod = paySel ? paySel.value : 'cash';
    if (editingWarehouseId === null && !supId) {
        await window.alvAlert('Выберите поставщика. Без него приход не сохраняется.', { title: 'Поставщик', danger: true });
        return;
    }
    if (editingWarehouseId === null && payMethod === 'debt' && !supId) {
        await window.alvAlert('Для закупки в долг выберите поставщика.', { title: 'Долг поставщику', danger: true });
        return;
    }

    try {
        if (editingWarehouseId !== null) {
            const current = WhCore.getItem(editingWarehouseId);

            WhCore.updateItemMeta(editingWarehouseId, { name, unit, category, price: salePrice, age18: age18 });

            if (current && Math.abs(qty - Number(current.qty)) > 1e-9) {
                WhCore.post({
                    itemId: editingWarehouseId,
                    type: 'adjust',
                    counted: qty,
                    note: 'Правка карточки',
                    source: 'manual'
                });
            }

            editingWarehouseId = null;
            const cancelBtn = el('cancel-edit-wh-btn');
            if (cancelBtn) cancelBtn.classList.add('hidden');
            const addBtn = el('add-wh-btn');
            if (addBtn) addBtn.innerText = 'Добавить (Приход)';

        } else {
            if (qty <= 0) {
                showWhWarn('Количество должно быть больше нуля. Введите положительное число.');
                return;
            }

            let item = WhCore.findByName(name, unit);
            if (!item) item = WhCore.createItem({ name, unit, category, price: salePrice, age18: age18 });
            else {
                const upd = { age18: age18 };
                if (salePrice > 0) upd.price = salePrice;
                WhCore.updateItemMeta(item.id, upd);
            }

            const recvOp = WhCore.post({
                itemId: item.id,
                type: 'in',
                qty: qty,
                unitCost: buyPrice,
                paid: payMethod !== 'debt',
                note: 'Приход · ' + (payMethod === 'debt' ? 'в долг' : payMethod === 'card' ? 'карта' : 'наличные') + stamp,
                source: 'manual'
            });

            if (recvOp && recvOp.financeId) {
                try {
                    const fin = JSON.parse(localStorage.getItem(getStorageKey('finance'))) || [];
                    const rec = fin.find(function (f) { return String(f.id) === String(recvOp.financeId); });
                    if (rec) {
                        rec.account = payMethod === 'card' ? 'card' : 'cash';
                        if (cashier && String(rec.comment || '').indexOf(cashier) === -1) {
                            rec.comment = (rec.comment ? rec.comment + ' · ' : '') + cashier;
                        }
                        localStorage.setItem(getStorageKey('finance'), JSON.stringify(fin));
                        if (typeof financeData !== 'undefined') financeData = fin;
                    }
                } catch (e) {}
                if (payMethod !== 'debt' && typeof window.alvRecordShiftMovement === 'function') {
                    window.alvRecordShiftMovement('expense', payMethod, qty * buyPrice);
                }
            }

            if (payMethod === 'debt' && supId && qty * buyPrice > 0 &&
                    typeof window.alvAddSupplierDebt === 'function') {
                window.alvAddSupplierDebt(supId, qty * buyPrice, 'Закупка: ' + name);
            }

            if (typeof window.alvRefreshOperations === 'function') {
                window.alvRefreshOperations();
            }

            if (supId) {
                try {
                    const items = WhCore.getItems();
                    const it = items.find(function (x) { return String(x.id) === String(item.id); });
                    if (it) {
                        it.supplierId = supId;
                        localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(items));
                    }
                } catch (e) {}
            }
        }

        const setVal = (id, v) => { const e = el(id); if (e) e.value = v; };
        setVal('wh-name', '');
        setVal('wh-qty', '');
        setVal('wh-buy-price', '');
        setVal('wh-price', '');
        setVal('wh-pay', 'cash');
        if (salePrice > 0 && typeof window.savePriceMaterialFromWarehouse === 'function') {
            try { window.savePriceMaterialFromWarehouse(name, buyPrice, unit, salePrice, age18); } catch (e) {}
        }
        if (catEl) catEl.selectedIndex = 0;
        if (ageEl) { ageEl.checked = false; delete ageEl.dataset.whAgeTouched; }

        logStatus('Проведено');
        speak('Сохранено');

    } catch (e) {
        showWhWarn(e.message);
    }
}

/* ---------- Предупреждение ---------- */
function showWhWarn(text) {
    let overlay = document.getElementById('whWarnOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'whWarnOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:99999;';
        overlay.innerHTML =
            '<div style="background:#1e1e2e;color:#fff;padding:24px 28px;border-radius:14px;max-width:340px;text-align:center;box-shadow:0 8px 40px rgba(0,0,0,0.5);font-family:inherit;">' +
            '<div style="font-size:40px;margin-bottom:10px;">⚠️</div>' +
            '<div id="whWarnText" style="font-size:15px;line-height:1.5;margin-bottom:20px;"></div>' +
            '<button id="whWarnOk" style="background:#2ea8ff;color:#fff;border:none;padding:10px 32px;border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;">Понятно</button>' +
            '</div>';
        document.body.appendChild(overlay);
        overlay.querySelector('#whWarnOk').addEventListener('click', () => overlay.remove());
        overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    }
    overlay.querySelector('#whWarnText').textContent = text;
}

/* ---------- Строка фасовки ---------- */
function addConversionRow() {
    const list = document.getElementById('conversions-list');
    if (!list) return;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;align-items:center;';
    row.innerHTML =
        '<input type="text" class="conv-name" placeholder="Единица (мешок)" style="flex:2;padding:6px;background:#151515;color:#fff;border:1px solid #333;border-radius:6px;font-size:12px;">' +
        '<input type="number" class="conv-qty" placeholder="= ? базовых" step="0.001" style="flex:1;padding:6px;background:#151515;color:#fff;border:1px solid #333;border-radius:6px;font-size:12px;">' +
        '<button type="button" onclick="this.parentElement.remove()" style="background:#ff4444;border:none;color:#fff;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px;">✕</button>';
    list.appendChild(row);
    const convList = document.getElementById('conversions-list');
    if (convList) {
        const lastRow = convList.lastElementChild;
        if (lastRow) {
            const nameInput = lastRow.querySelector('.conv-name');
            const qtyInput  = lastRow.querySelector('.conv-qty');
            if (nameInput) nameInput.addEventListener('input', function () {
                refreshWhUnitOptions();
                updateFactorField();
            });
            if (qtyInput) qtyInput.addEventListener('input', function () {
                updateFactorField();
            });
        }
    }
}

/* ---------- Голосовой парсер склада ---------- */
function parseWarehouseVoice(lower) {
    statusDiv.innerText = '🔍 Услышано: ' + lower;

    /* --- Ожидание категории --- */
    if (awaitingWhCategory) {
        const pending = awaitingWhCategory;
        awaitingWhCategory = null;
        if (lower.includes('отмена') || lower.includes('нет')) {
            statusDiv.innerText = '❌ Отменено.'; speak('Отменено'); return;
        }
        const stripped = lower.replace(/^\s*(в|во|из)\s+/, '');
        const cat = findVoiceCategory(stripped);
        const chosen = cat || SYSTEM_CATEGORY;

        try {
            const item = WhCore.findByName(pending.name, pending.unit)
                || WhCore.createItem({ name: pending.name, unit: pending.unit, category: chosen });

            WhCore.post({
                itemId: item.id,
                type: 'in',
                qty: pending.qty,
                unitCost: pending.buyPrice || 0,
                source: 'voice',
                note: 'Голос'
            });

            openAccordions.warehouse.add(chosen);
            logStatus(`✅ Добавлено: ${pending.name} — ${pending.qty} ${pending.unit}, категория: ${chosen}`);
            speak(cat ? `Категория ${cat}` : 'Без категории');
        } catch (e) {
            statusDiv.innerText = '⚠️ ' + e.message;
            speak('Не получилось');
        }
        return;
    }

    /* --- Фильтры --- */
    if (lower.includes('покажи все') || lower.includes('все материалы')) {
        setWarehouseFilter('all'); statusDiv.innerText = 'Показаны все материалы'; speak('Показаны все материалы'); return;
    }
    if (lower.includes('покажи заканчивающиеся') || lower.includes('что заканчивается') || lower.includes('мало осталось')) {
        setWarehouseFilter('low'); statusDiv.innerText = 'Показаны заканчивающиеся материалы'; speak('Показаны заканчивающиеся материалы'); return;
    }
    if (lower.includes('покажи отсутствующие') || lower.includes('нет в наличии') || lower.includes('что кончилось')) {
        setWarehouseFilter('out'); statusDiv.innerText = 'Показаны отсутствующие материалы'; speak('Показаны отсутствующие материалы'); return;
    }

    let text = lower.replace(/[^а-яё0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    let words = text.split(' ').filter(w => w.length > 0);

    const isIncome  = /(добавь|приход|купил|закупи)/.test(lower);
    const isExpense = /(расход|спиши|спеши|потратил|израсходовал)/.test(lower);
    if (!isIncome && !isExpense) {
        statusDiv.innerText = "⚠️ Не понял команду. Скажите 'Добавь 5 мешков цемента по 200' или 'Расход 2 кг гвоздей'.";
        return;
    }

    /* --- Цена закупки: "... по 250" --- */
    let buyPrice = 0;
    const poIdx = words.indexOf('по');
    if (poIdx !== -1 && poIdx + 1 < words.length) {
        buyPrice = getNumber(words.slice(poIdx + 1).join(' '));
        if (buyPrice > 0) {
            text = words.slice(0, poIdx).join(' ');
            words = text.split(' ').filter(w => w.length > 0);
        } else {
            buyPrice = 0;
        }
    }

    /* --- Категория "в Электрику" --- */
    let recognizedCategory = null;
    const catMatch = text.match(/(?:^|\s)(в|во|из)\s+([а-яё0-9\s\-]+)$/);
    if (catMatch) {
        recognizedCategory = findVoiceCategory(catMatch[2].trim());
        if (recognizedCategory) {
            text = text.slice(0, catMatch.index).trim();
            words = text.split(' ').filter(w => w.length > 0);
        }
    }

    /* --- Разбор количества, единицы и названия --- */
    const nameWords = [];
    let qty = 0;
    let unit = 'шт.';
    const skipWords = ['добавь','приход','купил','закупи','расход','спиши','потратил','израсходовал','материал','на','со','склада','склад','и','в','во','из'];

    for (const word of words) {
        const w = word.replace(/[^а-яё0-9]/g, '');
        if (!w) continue;
        if (skipWords.includes(w)) continue;
        if (w.match(/^\d+$/) || NUMBERS_MAP[w] !== undefined) { qty += getNumber(w); continue; }
        if (['мешок','мешка','мешков','меш'].includes(w))       { unit = 'меш.'; continue; }
        if (['кг','килограмм','килограмма','килограммов'].includes(w)) { unit = 'кг'; continue; }
        if (['метр','метра','метров'].includes(w))              { unit = 'м.'; continue; }
        if (['штука','штуки','штук'].includes(w))               { unit = 'шт.'; continue; }
        if (['литр','литра','литров'].includes(w))              { unit = 'л.'; continue; }
        nameWords.push(word);
    }

    let finalName = nameWords.join(' ').trim();
    if (finalName.length > 0) finalName = finalName.charAt(0).toUpperCase() + finalName.slice(1);
    else { statusDiv.innerText = '⚠️ Не понял название материала.'; speak('Не понял название'); return; }
    if (qty <= 0) { statusDiv.innerText = "⚠️ Не понял количество. Скажите, например: 'Добавь 5 цемента'."; speak('Не понял количество'); return; }

    /* --- Применение --- */
    let data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    const item = data.find(i => i.name.toLowerCase().includes(finalName.toLowerCase()));

    if (isIncome) {
        if (item) {
            const oldQty = Number(item.qty) || 0;
            const oldBuy = Number(item.buyPrice) || 0;
            if (buyPrice > 0 && (oldQty + qty) > 0) {
                item.buyPrice = Math.round(((oldQty * oldBuy) + (qty * buyPrice)) / (oldQty + qty) * 100) / 100;
            }
            item.qty = oldQty + qty;
            logMovement('in', item, qty);
            if (buyPrice > 0) addWhFinanceRecord(item.name, qty, buyPrice);
            logStatus(`Приход: ${item.name} +${qty} ${unit}. Теперь ${item.qty}`);
            speak(`Принято ${qty} ${unit} ${item.name}`);
        } else if (recognizedCategory) {
            const newItem = { id: Date.now(), name: finalName, category: recognizedCategory, qty, unit, price: 0, buyPrice };
            data.push(newItem);
            logMovement('in', newItem, qty);
            if (buyPrice > 0) addWhFinanceRecord(finalName, qty, buyPrice);
            openAccordions.warehouse.add(recognizedCategory);
            logStatus(`Добавлен новый материал: ${finalName} (${recognizedCategory}) — ${qty} ${unit}`);
            speak(`Добавлен новый материал ${finalName}`);
        } else {
            awaitingWhCategory = { name: finalName, qty, unit, buyPrice };
            statusDiv.innerText = '📦 В какую категорию добавить? Скажите название категории.';
            speak('В какую категорию?');
            return;
        }
    } else if (isExpense) {
        if (!item) { statusDiv.innerText = `⚠️ Материал "${finalName}" не найден.`; speak('Материал не найден'); return; }
        if (item.qty < qty) {
            statusDiv.innerText = `⚠️ На складе только ${item.qty} ${item.unit}. Нельзя списать ${qty}.`;
            speak(`На складе только ${item.qty}`);
            return;
        }
        item.qty = (Number(item.qty) || 0) - qty;
        logMovement('out', item, qty);
        logStatus(`Расход: ${item.name} −${qty} ${unit}. Остаток ${item.qty}`);
        speak(`Списано ${qty} ${unit} ${item.name}. Остаток ${item.qty}`);
    }

    localStorage.setItem(getStorageKey('warehouse'), JSON.stringify(data));
    renderWarehouse();
    if (typeof updateStats === 'function') updateStats();
}

/* ---------- Утилиты денег ---------- */
function parseMoney(val) {
    if (typeof val === 'number') return isFinite(val) ? val : 0;
    if (typeof val !== 'string') return 0;
    const cleaned = val.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
    const n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
}

function getWarehouseTotal(data) {
    return (data || []).reduce((sum, item) =>
        sum + parseMoney(item.qty) * parseMoney(item.avgCost || item.buyPrice), 0);
}

/* ---------- PDF склада ---------- */
function createWarehousePdfHtml() {
    const dateStr = new Date().toLocaleDateString('ru-RU');
    let data = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    data = data.filter(i => !i.archived);
    const groups = {};
    data.forEach(function (item) {
        const cat = (item.category || '').trim() || 'Без категории';
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(item);
    });

    const categories = Object.keys(groups).sort(function (a, b) {
        return a.localeCompare(b, 'ru');
    });

    let rowsHtml = '';
    let rowNo = 0;

    categories.forEach(function (cat) {
        const items = groups[cat].slice().sort(function (a, b) {
            return (a.name || '').localeCompare(b.name || '', 'ru');
        });

        let catTotal = 0;

        rowsHtml += '<tr><td colspan="6" style="border:1px solid #000;padding:8px;background:#e6e6e6;font-weight:bold;text-align:left;">' +
            escapeHtml(cat) + '</td></tr>';

        items.forEach(function (item) {
            rowNo++;

            const qty = parseMoney(item.qty);
            const price = parseMoney(item.avgCost || item.buyPrice);
            const sum = qty * price;
            catTotal += sum;

            rowsHtml += `<tr>
                <td style="border:1px solid #000;padding:8px;text-align:center;">${rowNo}</td>
                <td style="border:1px solid #000;padding:8px;">${escapeHtml(item.name || '')}</td>
                <td style="border:1px solid #000;padding:8px;text-align:center;">${item.unit || ''}</td>
                <td style="border:1px solid #000;padding:8px;text-align:right;">${qty}</td>
                <td style="border:1px solid #000;padding:8px;text-align:right;">${price.toLocaleString('ru-RU')} ${currencySymbol()}</td>
                <td style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">${sum.toLocaleString('ru-RU')} ${currencySymbol()}</td>
            </tr>`;
        });

        rowsHtml += '<tr>' +
            '<td colspan="5" style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">Итого по разделу «' +
                escapeHtml(cat) + '»:</td>' +
            '<td style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">' +
                catTotal.toLocaleString('ru-RU') + ' ' + currencySymbol() + '</td>' +
            '</tr>';
    });

    const total = getWarehouseTotal(data);
    const savedLogo = localStorage.getItem('my_logo');
    const logoHtml = savedLogo ? `<img src="${savedLogo}" style="max-height:60px;max-width:120px;object-fit:contain;margin-bottom:5px;">` : '';
    const companyStr = settings.company ? `<b>${settings.company}</b><br>` : '';
    const phoneStr   = settings.phone   ? `<br>Тел: ${settings.phone}` : '';

    return `<div style="font-family:'Times New Roman',Times,serif;color:#000;background:#fff;padding:30px;width:800px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;">
            <div>
                <h1 style="margin:0;font-size:26px;text-transform:uppercase;">${reportModeWords().warehouse}</h1>
                <p style="margin:6px 0 0 0;font-size:15px;color:#555;">Дата: ${dateStr}<br>${reportModeWords().obj}: ${currentObject}</p>
            </div>
            <div style="text-align:right;">${logoHtml}<p style="margin:0;font-size:15px;">${companyStr}${reportModeWords().performer}${phoneStr}</p></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
            <thead><tr style="background:#eee;">
                <th style="border:1px solid #000;padding:8px;">№</th>
                <th style="border:1px solid #000;padding:8px;text-align:left;">Наименование материала</th>
                <th style="border:1px solid #000;padding:8px;">Ед. изм.</th>
                <th style="border:1px solid #000;padding:8px;">Кол-во</th>
                <th style="border:1px solid #000;padding:8px;">Цена закупки</th>
                <th style="border:1px solid #000;padding:8px;">Сумма</th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
        </table>
        <div style="margin-top:10px;margin-bottom:30px;text-align:right;">
            <div style="display:inline-block;border:2px solid #000;padding:10px 24px;font-size:18px;font-weight:bold;">ИТОГО: ${total.toLocaleString('ru-RU')} ${currencySymbol()}</div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:30px;font-size:14px;">
            <div style="width:45%;"><p style="margin:0 0 20px 0;"><b>${reportModeWords().leftRole}:</b></p><div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px;"></div><p style="margin:0;font-size:12px;text-align:center;color:#555;">(подпись)</p></div>
            <div style="width:45%;"><p style="margin:0 0 20px 0;"><b>${reportModeWords().rightRole}:</b></p><div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px;"></div><p style="margin:0;font-size:12px;text-align:center;color:#555;">(подпись)</p></div>
        </div>
    </div>`;
}

async function buildWarehousePdfBase64() {
    if (!window.jspdf || !window.html2canvas) {
        throw new Error('Библиотеки для PDF не загружены.');
    }

    let pdfData = [];
    try {
        pdfData = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
    } catch (e) {
        pdfData = [];
    }
    if (!Array.isArray(pdfData)) pdfData = [];
    pdfData = pdfData.filter(function (i) { return !i.archived; });

    const pdfTotal = getWarehouseTotal(pdfData);

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const usableWidth = pageWidth - margin * 2;

    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    tempDiv.style.top = '0px';
    tempDiv.style.width = '800px';
    tempDiv.style.backgroundColor = '#ffffff';
    tempDiv.innerHTML = createWarehousePdfHtml();
    document.body.appendChild(tempDiv);

    try {
        const canvas = await html2canvas(tempDiv, { scale: 2, backgroundColor: '#ffffff' });
        const safeBreaks = getPdfRowBreaks(tempDiv, canvas);

        const pxPerMm = canvas.width / usableWidth;
        const pageContentHeightPx = (pageHeight - margin * 2) * pxPerMm;
        let renderedHeight = 0, pageIndex = 0;

        while (renderedHeight < canvas.height) {
            let sliceHeight = Math.min(pageContentHeightPx, canvas.height - renderedHeight);

            if (renderedHeight + sliceHeight < canvas.height) {
                let bestBreak = -1;
                for (let i = 0; i < safeBreaks.length; i++) {
                    const b = safeBreaks[i];
                    if (b > renderedHeight + 1 && b <= renderedHeight + sliceHeight) bestBreak = b;
                }
                if (bestBreak > renderedHeight + 1) sliceHeight = bestBreak - renderedHeight;
            }

            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = sliceHeight;
            const ctx = sliceCanvas.getContext('2d');
            ctx.drawImage(canvas, 0, renderedHeight, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
            const imgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
            const sliceHeightMm = sliceHeight / pxPerMm;
            if (pageIndex > 0) doc.addPage();
            doc.addImage(imgData, 'JPEG', margin, margin, usableWidth, sliceHeightMm);
            renderedHeight += sliceHeight;
            pageIndex++;
        }

        return {
            base64: doc.output('datauristring'),
            total: pdfTotal,
            count: pdfData.length
        };
    } finally {
        if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);
    }
}

async function exportWarehousePDF() {
    try {
        const pdf = await buildWarehousePdfBase64();

        if (window.AndroidApp && window.AndroidApp.savePdfAndOpen) {
            window.AndroidApp.savePdfAndOpen(pdf.base64);
        } else if (window.AndroidApp && window.AndroidApp.savePdf) {
            const b64 = String(pdf.base64).indexOf(',') >= 0 ? String(pdf.base64).split(',')[1] : String(pdf.base64);
            window.AndroidApp.savePdf(b64);
        } else {
            const link = document.createElement('a');
            link.href = pdf.base64;
            link.download = 'Склад_' + Date.now() + '.pdf';
            link.click();
        }

        logStatus('PDF сохранен! Итог: ' + pdf.total.toLocaleString('ru-RU') + ' ' + currencySymbol());
    } catch (error) {
        logStatus('Ошибка PDF: ' + error.message);
        window.alvAlert('Ошибка при создании PDF: ' + error.message);
    }
}

async function shareWarehousePDF() {
    try {
        const pdf = await buildWarehousePdfBase64();

        if (window.AndroidApp && window.AndroidApp.sharePdf) {
            window.AndroidApp.sharePdf(pdf.base64);
            logStatus('PDF склада отправлен');
        } else {
            window.alvAlert('Отправка PDF недоступна на этом устройстве');
        }
    } catch (error) {
        logStatus('Ошибка PDF: ' + error.message);
        window.alvAlert('Ошибка при создании PDF: ' + error.message);
    }
}

/* ---------- Журнал движений (совместимость) ---------- */
function getMovements() {
    try { return JSON.parse(localStorage.getItem(getStorageKey('movements'))) || []; }
    catch (e) { return []; }
}

function migrateMovements() {
    if (window.WhCore) WhCore.migrate();
}

function logMovement(type, item, qty) {
    const list = getMovements();
    list.push({
        id: Date.now(),
        type: type,
        name: item.name,
        itemId: item.id || null,
        unit: item.unit || 'шт',
        qty: Number(qty) || 0,
        buyPrice: Number(item.buyPrice) || 0,
        sellPrice: Number(item.price) || 0,
        objectId: finCurObjectId(),
        date: new Date().toLocaleDateString('ru-RU')
    });
    localStorage.setItem(getStorageKey('movements'), JSON.stringify(list));
}

function calculateWarehouseEconomy() {
    return WhCore.economyLegacy();
}

function updateWarehouseSupplierDebtUI() {
    const eco = document.getElementById('warehouse-economy');
    if (!eco) return;

    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}

    let box = document.getElementById('wh-supplier-debt');
    if (mode !== 'foreman' || typeof window.alvSupplierDebtTotal !== 'function') {
        if (box) box.remove();
        return;
    }

    if (!box) {
        box = document.createElement('div');
        box.id = 'wh-supplier-debt';
        box.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid #2a4a5a;border-radius:12px;padding:12px;margin-bottom:16px;background:#0d1b24;cursor:pointer;';
        box.innerHTML = '<div><div style="font-size:11px;color:#7fa8b8;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Поставщики</div>' +
            '<div id="wh-supplier-debt-val" style="font-weight:bold;font-size:16px;">0</div></div>' +
            '<div style="font-size:12px;color:#7fa8b8;text-align:right;">долг поставщикам<br>нажмите, чтобы оплатить</div>';
        eco.parentNode.insertBefore(box, eco.nextSibling);
        box.onclick = function () {
            if (typeof window.alvOpenSupplierDebts === 'function') window.alvOpenSupplierDebts();
        };
    }

    const total = Number(window.alvSupplierDebtTotal()) || 0;
    const val = document.getElementById('wh-supplier-debt-val');
    if (val) {
        val.textContent = (typeof money === 'function')
            ? money(total)
            : (Math.round(total * 100) / 100).toLocaleString('ru-RU') + ' ' + (typeof currencySymbol === 'function' ? currencySymbol() : '');
        val.style.color = total > 0 ? '#ff6b6b' : '#00ff88';
    }
}

function updateWarehouseEconomyUI() {
    const el = id => document.getElementById(id);
    if (!el('eco-stock-cost')) return;

    const s = WhCore.summary();
    const fmt = n => Number(n || 0).toLocaleString('ru-RU');
    const cur = currencySymbol();

    el('eco-stock-cost').textContent = fmt(s.stockCost) + ' ' + cur;
    el('eco-sales').textContent = fmt(s.salesRevenue) + ' ' + cur;
    el('eco-plan').textContent = fmt(s.planTotal) + ' ' + cur;

    try { updateWarehouseSupplierDebtUI(); } catch (e) {}
}

async function clearMovementsTmp() {
    if (typeof window.alvOwnerCheck === 'function' && !(await window.alvOwnerCheck())) return;
    if (!(await window.alvConfirm('Удалить ВСЕ операции склада, остатки и финансы этого объекта?', { title: 'Очистка склада', ok: 'Удалить' }))) return;
    WhCore.purgeObject();
    logStatus('Объект очищен');
}

function toggleItemType() { /* тип позиции удалён — всё считается материалом */ }

/* ============================================================
   Часть 6: смета и финансы
   ============================================================ */

/* ---------- СМЕТА ---------- */
function toggleAccordion(id, iconId) {
    const c = document.getElementById(id);
    const i = document.getElementById(iconId);
    if (!c) return;

    let screen = null;
    if (id.startsWith('smeta-'))        screen = 'smeta';
    else if (id.startsWith('finance-')) screen = 'finance';
    else if (id.startsWith('diary-'))   screen = 'diary';

    const isHidden = c.classList.contains('hidden');
    if (isHidden) {
        c.classList.remove('hidden');
        if (i) i.innerText = '▲';
        if (screen) openAccordions[screen].add(id);
    } else {
        c.classList.add('hidden');
        if (i) i.innerText = '▼';
        if (screen) openAccordions[screen].delete(id);
    }
}

/* ---------- Смета: разделы работ ---------- */
const ESTIMATE_EXAMPLE_SECTIONS = ['Демонтаж', 'Монтаж', 'Электрика', 'Черновые', 'Отделочные'];

function loadEstimateSections() {
    try {
        const raw = JSON.parse(localStorage.getItem(getStorageKey('estimate_sections'))) || [];
        if (!Array.isArray(raw)) return [];
        return raw.filter(function (s) { return typeof s === 'string' && s.trim(); });
    } catch (e) {
        return [];
    }
}

function saveEstimateSections(list) {
    localStorage.setItem(getStorageKey('estimate_sections'), JSON.stringify(list));
}

function renderEstimateSections() {
    const input = document.getElementById('work-section');
    const dl = document.getElementById('work-sections');
    const box = document.getElementById('work-sections-list');
    if (!input) return;

    const list = loadEstimateSections();

    const seedBtn = document.getElementById('seed-sections-btn');
    if (seedBtn) {
        const allExamples = ESTIMATE_EXAMPLE_SECTIONS.every(function (d) {
            return list.some(function (x) { return x.toLowerCase() === d.toLowerCase(); });
        });
        seedBtn.innerText = allExamples ? '− Убрать пример' : '＋ Взять пример';
    }

    if (dl) {
        dl.innerHTML = list.map(function (c) {
            return '<option value="' + String(c).replace(/"/g, '&quot;') + '"></option>';
        }).join('');
    }

    if (box) {
        if (!list.length) {
            box.innerHTML = '<span style="color:#666;font-size:12px;">Разделов пока нет — впишите название или нажмите «Взять пример».</span>';
        } else {
            const current = String(input.value || '').trim().toLowerCase();
            box.innerHTML = list.map(function (c) {
                const safe = String(c)
                    .replace(/&/g, '&amp;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
                const active = String(c).toLowerCase() === current;
                return '<button type="button" data-sec="' + safe + '" style="padding:6px 12px;border-radius:16px;font-size:12px;cursor:pointer;' +
                    'border:1px solid ' + (active ? '#00c2ff' : '#444') + ';' +
                    'background:' + (active ? '#0d2a33' : '#151515') + ';' +
                    'color:' + (active ? '#00c2ff' : '#aaa') + ';">' + safe + '</button>';
            }).join('');
        }

        if (box.dataset.bound !== '1') {
            box.dataset.bound = '1';
            let pressTimer = null;
            let longPressed = false;
            let startX = 0;
            let startY = 0;

            const startPress = function (e) {
                const btn = e.target.closest('button[data-sec]');
                if (!btn) return;

                longPressed = false;
                startX = e.clientX;
                startY = e.clientY;
                if (pressTimer) clearTimeout(pressTimer);

                pressTimer = setTimeout(function () {
                    longPressed = true;
                    try { if (navigator.vibrate) navigator.vibrate(30); } catch (err) {}
                    deleteEstimateSection(btn.getAttribute('data-sec'));
                }, 650);
            };

            const cancelPress = function () {
                if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
            };

            box.addEventListener('pointerdown', startPress);
            box.addEventListener('pointerup', cancelPress);
            box.addEventListener('pointercancel', cancelPress);
            box.addEventListener('pointermove', function (e) {
                if (!pressTimer) return;
                if (Math.abs(e.clientX - startX) > 12 || Math.abs(e.clientY - startY) > 12) {
                    cancelPress();
                }
            });
            box.addEventListener('contextmenu', function (e) { e.preventDefault(); });

            box.addEventListener('click', function (e) {
                if (longPressed) { longPressed = false; return; }

                const btn = e.target.closest('button[data-sec]');
                if (!btn) return;
                input.value = btn.getAttribute('data-sec');
                renderEstimateSections();
            });
        }
    }

    scheduleVoiceGrammar();
}

async function deleteEstimateSection(name) {
    const list = loadEstimateSections();
    const found = list.find(function (s) { return s.toLowerCase() === String(name || '').toLowerCase(); });
    if (!found) return;

    const affected = (currentEstimate || []).filter(function (it) {
        return String(it.section || '').toLowerCase() === found.toLowerCase();
    }).length;

    if (!(await window.alvConfirm('Убрать раздел «' + found + '»?\nРаботы (' + affected + ') перейдут в «Без раздела».', { title: 'Раздел сметы', ok: 'Убрать' }))) return;

    const next = list.filter(function (s) { return s.toLowerCase() !== found.toLowerCase(); });
    saveEstimateSections(next);

    (currentEstimate || []).forEach(function (it) {
        if (String(it.section || '').toLowerCase() === found.toLowerCase()) it.section = '';
    });
    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));

    renderEstimateSections();
    renderEstimate();
    statusDiv.innerText = '🗑 Раздел убран: ' + found;
    speak('Раздел убран');
}

async function seedEstimateSections() {
    const defaults = ESTIMATE_EXAMPLE_SECTIONS;
    const list = loadEstimateSections();

    const allPresent = defaults.every(function (d) {
        return list.some(function (x) { return x.toLowerCase() === d.toLowerCase(); });
    });

    if (allPresent) {
        const affected = (currentEstimate || []).filter(function (it) {
            return defaults.some(function (d) {
                return String(it.section || '').toLowerCase() === d.toLowerCase();
            });
        }).length;

        if (!(await window.alvConfirm('Убрать примерные разделы?\nРаботы (' + affected + ') перейдут в «Без раздела».', { title: 'Разделы сметы', ok: 'Убрать' }))) return;

        const next = list.filter(function (s) {
            return !defaults.some(function (d) { return s.toLowerCase() === d.toLowerCase(); });
        });
        saveEstimateSections(next);

        (currentEstimate || []).forEach(function (it) {
            if (defaults.some(function (d) {
                return String(it.section || '').toLowerCase() === d.toLowerCase();
            })) {
                it.section = '';
            }
        });
        localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));

        renderEstimateSections();
        renderEstimate();
        statusDiv.innerText = 'Примерные разделы убраны.';
        speak('Разделы убраны');
        return;
    }

    defaults.forEach(function (d) {
        if (!list.some(function (x) { return x.toLowerCase() === d.toLowerCase(); })) list.push(d);
    });

    saveEstimateSections(list);
    renderEstimateSections();
    statusDiv.innerText = 'Примерные разделы добавлены.';
    speak('Разделы добавлены');
}

function renderEstimate() {
    const listDiv = document.getElementById('estimate-list');
    const totalRow = document.getElementById('total-row');
    const totalSumSpan = document.getElementById('total-sum');
    const exportButtons = document.getElementById('export-buttons');
    if (!listDiv) return;

    if (currentEstimate.length === 0) {
        listDiv.innerHTML = '<p style="color:#666;font-size:14px;text-align:center;">Смета пока пуста</p>';
        if (totalRow) totalRow.style.display = 'none';
        if (exportButtons) exportButtons.style.display = 'none';
        return;
    }

    const state = openAccordions.smeta;
    let grandTotal = 0;
    const groups = {};

    currentEstimate.forEach(function (item) {
        const sec = String(item.section || '').trim() || 'Без раздела';
        if (!groups[sec]) groups[sec] = [];
        groups[sec].push(item);
        grandTotal += Number(item.total || 0);
    });

    const stored = loadEstimateSections();
    const order = [];

    stored.forEach(function (s) {
        if (groups[s]) order.push(s);
    });

    Object.keys(groups).forEach(function (s) {
        if (s !== 'Без раздела' && order.indexOf(s) === -1) order.push(s);
    });

    if (groups['Без раздела']) order.push('Без раздела');

    let fullHtml = '';

    order.forEach(function (sec, idx) {
        const items = groups[sec];
        if (!items || !items.length) return;

        const secTotal = items.reduce(function (a, i) { return a + Number(i.total || 0); }, 0);
        const cid = 'smeta-sec-' + idx;
        const iid = 'smeta-sec-icon-' + idx;
        const open = state.has(cid);

        fullHtml += '<div class="year-group" style="margin-bottom:15px;">' +
            '<div class="year-header" onclick="toggleAccordion(\'' + cid + '\',\'' + iid + '\')" ' +
                'style="background:linear-gradient(135deg,#1a2a33,#0d1a20);padding:14px 16px;border-radius:10px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:16px;font-weight:bold;color:#00c2ff;border:1px solid #00c2ff;">' +
                '<span>📂 ' + escapeHtml(sec) + '</span>' +
                '<span style="display:flex;gap:12px;align-items:center;">' +
                    '<span style="color:#00ff88;font-size:14px;">' + secTotal.toLocaleString('ru-RU') + ' ' + currencySymbol() + '</span>' +
                    '<span id="' + iid + '">' + (open ? '▲' : '▼') + '</span>' +
                '</span>' +
            '</div>' +
            '<div id="' + cid + '" class="' + (open ? '' : 'hidden') + '" style="margin-top:8px;padding-left:12px;border-left:2px solid #00c2ff;">';

        items.slice().sort(function (a, b) {
            return Number(b.id || 0) - Number(a.id || 0);
        }).forEach(function (item) {
            const matHtml = (item.materials && item.materials.length)
                ? item.materials.map(function (m) {
                    return '<div style="font-size:12px;color:#888;padding-left:12px;">+ ' + escapeHtml(m.name) +
                        ': ' + m.qty + ' шт × ' + m.price + ' ' + currencySymbol() + ' = ' + m.total + ' ' + currencySymbol() + '</div>';
                }).join('')
                : '';

            fullHtml += '<div class="estimate-item">' +
                '<div class="item-info">' +
                    '<div class="item-name">' + escapeHtml(item.name) + '</div>' +
                    '<div class="item-details">' + item.qty + ' ' + unitLabel(item.unit, item.qty) + ' × ' + item.price + ' ' + currencySymbol() +
                        (item.date ? ' · ' + item.date : '') + matHtml + '</div>' +
                '</div>' +
                '<div style="display:flex;align-items:center;">' +
                    '<div class="item-total">' + Number(item.total || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() + '</div>' +
                    '<button class="delete-item-btn" onclick="startEditEstimateById(\'' + item.id + '\')" title="Редактировать">✏️</button>' +
                    '<button class="delete-item-btn" onclick="deleteEstimateItem(\'' + item.id + '\')">×</button>' +
                '</div>' +
            '</div>';
        });

        fullHtml += '</div></div>';
    });

    listDiv.innerHTML = fullHtml;
    if (totalRow) totalRow.style.display = 'flex';
    if (totalSumSpan) totalSumSpan.innerText = grandTotal.toLocaleString('ru-RU') + ' ' + currencySymbol();
    if (exportButtons) exportButtons.style.display = 'flex';

    logStatus('Смета обновлена. Разделов: ' + order.length);
    scheduleVoiceGrammar();
}


function addToEstimate() {
    const name  = document.getElementById('work-name').value;
    const qty   = parseFloat(document.getElementById('work-qty').value);
    const unit  = document.getElementById('work-unit').value;
    const price = parseFloat(document.getElementById('work-price').value);

    const sectionEl = document.getElementById('work-section');
    const section = sectionEl ? String(sectionEl.value || '').trim() : '';

    if (!section) {
        statusDiv.innerText = '⚠️ Укажите раздел работы.';
        speak('Укажите раздел');
        if (sectionEl) {
            try { sectionEl.focus(); } catch (e) {}
        }
        return;
    }

    if (!name || isNaN(qty) || isNaN(price)) { window.alvAlert('Ошибка: заполните все поля!'); return; }

    const sections = loadEstimateSections();
    if (!sections.some(function (s) { return s.toLowerCase() === section.toLowerCase(); })) {
        sections.push(section);
        saveEstimateSections(sections);
        renderEstimateSections();
    }

    const savedPrices = JSON.parse(localStorage.getItem(getStorageKey('prices'))) || {};
    savedPrices[name.trim().toLowerCase()] = price;
    localStorage.setItem(getStorageKey('prices'), JSON.stringify(savedPrices));

    // Работа из сметы автоматически попадает в справочник работ.
    try {
        if (typeof priceWorks !== 'undefined' && Array.isArray(priceWorks)) {
            const workName = String(name).trim();
            const workKey = workName.toLowerCase();
            const existingWork = priceWorks.find(function (w) {
                return String(w.name || '').trim().toLowerCase() === workKey;
            });

            if (existingWork) {
                existingWork.price = price;
                existingWork.unit = unit;
                existingWork.section = section;
            } else {
                priceWorks.push({
                    id: 'pw_' + Date.now(),
                    name: workName,
                    price: price,
                    unit: unit,
                    section: section
                });
            }

            if (typeof persistPriceWorks === 'function') persistPriceWorks();
            if (typeof renderPriceWorks === 'function') renderPriceWorks();
        }
    } catch (e) {}

    currentEstimate.push({
        id: Date.now(),
        name: name,
        section: section,
        qty: qty,
        unit: unit,
        price: price,
        total: qty * price,
        date: new Date().toLocaleDateString('ru-RU')
    });

    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
    updateStats();

    document.getElementById('work-name').value  = '';
    document.getElementById('work-qty').value   = '';
    document.getElementById('work-price').value = '';

    const secEl = document.getElementById('work-section');
    if (secEl) secEl.value = '';

    renderEstimate();
}


window.startEditEstimateById = function (id) {
    const item = (currentEstimate || []).find(function (i) {
        return String(i.id) === String(id);
    });
    if (!item) return;
    startEstimateEdit(item);
};

window.deleteEstimateItem = (id) => {
    currentEstimate = currentEstimate.filter(i => String(i.id) !== String(id));
    localStorage.setItem(getStorageKey('estimate'), JSON.stringify(currentEstimate));
    updateStats();
    renderEstimate();
};

/* ---------- Финансы: окна ---------- */
function computeFinanceWindows(objectId) {
    const rows = financeData.filter(r => (r.objectId || null) === (objectId || null));
    let estSum = 0, workIn = 0, matBudget = 0, purchases = 0;

    (currentEstimate || []).forEach(e => {
        const t = Number(e.total) || ((Number(e.qty) || 0) * (Number(e.price) || 0));
        if (t > 0) estSum += t;
    });

    rows.forEach(r => {
        if (r.voided) return;
        if (r.type === 'income'  && r.bucket === 'work')      workIn    += Number(r.amount) || 0;
        if (r.type === 'income'  && r.bucket === 'materials') matBudget += Number(r.amount) || 0;
        if (r.type === 'expense' && r.bucket === 'materials') purchases += Number(r.amount) || 0;
    });

        let used = 0;
        if (window.WhCore) {
            WhCore.getOps()
                .filter(o => o.status !== 'voided' &&
                    (o.type === 'out' || (o.type === 'adjust' && Number(o.qty) < 0)))
                .forEach(o => {
                    used += Math.abs(Number(o.qty) || 0) * (Number(o.unitCost) || 0);
                });
        }

    return {
        estSum,
        workIn,
        workLeft: estSum - workIn,
        matBudget,
        purchases,
        budgetLeft: matBudget - purchases,
        used
    };
}

function fmtMoney(n) {
    return (Number(n) || 0).toLocaleString('ru-RU') + ' ' + currencySymbol();
}

/* ---------- Автозапись закупки со склада в финансы ---------- */
function addWhFinanceRecord() {
    /* проводку создаёт WhCore.post(); отдельная запись не нужна */
}

/* ---------- Финансы: рендер ---------- */
let financeViewMonth = null;
let financeFilterMode = 'all';

function financeMonthShift(dir) {
    let base = financeViewMonth;
    if (!base) {
        const n = new Date();
        base = { year: String(n.getFullYear()), month: String(n.getMonth() + 1).padStart(2, '0') };
    }
    let y = parseInt(base.year), m = parseInt(base.month) + dir;
    if (m < 1)  { m = 12; y--; }
    if (m > 12) { m = 1;  y++; }
    financeViewMonth = { year: String(y), month: String(m).padStart(2, '0') };
    renderFinance();
}

function getFinanceIcon(cat) {
    const s = (cat || '').toLowerCase();
    const map = [
        ['склад','📦'], ['материал','🧱'], ['цемент','🧱'], ['смесь','🧱'], ['штукатур','🧱'],
        ['пиво','🍺'], ['кофе','☕'], ['еда','🍽'], ['обед','🍽'], ['продукт','🛒'],
        ['бензин','⛽'], ['гсм','⛽'], ['такси','🚗'], ['транспорт','🚗'], ['доставка','🚚'],
        ['зарплат','💼'], ['аванс','💼'], ['выплат','💼'], ['заказчик','💼'],
        ['инструмент','🔨'], ['электр','⚡'], ['сантех','🚿'], ['оплата','💳'],
        ['аренда','🏠'], ['налог','🧾']
    ];
    for (const [key, icon] of map) if (s.includes(key)) return icon;
    return '📌';
}

function findFinanceAddBtn() {
    return Array.from(document.querySelectorAll('button'))
        .find(b => (b.getAttribute('onclick') || '').includes('addFinanceManual'));
}

/* ---------- Финансы: прокрутка к форме и заполнение полей ---------- */
function scrollToFinanceForm() {
    const cat = document.getElementById('fin-category');
    if (!cat) return;
    const card = cat.closest('.form-card') || cat;
    try {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
        try { card.scrollIntoView(); } catch (e2) {}
    }
}

function fillFinanceFields(rec) {
    if (!rec) return;

    const typeEl = document.getElementById('fin-type');
    if (typeEl) typeEl.value = rec.type === 'income' ? 'income' : 'expense';

    const bEl = document.getElementById('fin-bucket');
    if (bEl) bEl.value = rec.bucket === 'materials' ? 'materials' : 'work';
    if (typeof renderFinanceSubcats === 'function') renderFinanceSubcats();

    const catEl = document.getElementById('fin-category');
    if (catEl) catEl.value = rec.category || '';

    const amtEl = document.getElementById('fin-amount');
    if (amtEl) amtEl.value = rec.amount || '';

    const comEl = document.getElementById('fin-comment');
    if (comEl) comEl.value = rec.comment || '';

    scrollToFinanceForm();
}

window.startEditFinance = async function (id) {
    const item = financeData.find(i => i.id === id);
    if (!item) return;

    if (typeof window.alvOwnerCheck === 'function') {
        if (!(await window.alvOwnerCheck())) return;
    }

    const linkedToReceipt = /Чек\s+retail_/.test(String(item.comment || '')) || item.category === 'Розница';
    if (isWarehouseLinkedFinance(item) || linkedToReceipt || item.capital) {
        window.alvAlert('Эта запись создана автоматически: чек, склад или внесение владельца.\n' +
            'Исправляйте её через возврат чека или отмену операции на складе — тогда суммы пересчитаются вместе.',
            { title: 'Нельзя изменить', danger: true });
        return;
    }

    if (item.source === 'customer_payment') {
        openCustomerPaymentModal(item);
        return;
    }

    if (!document.getElementById('fin-type')) {
        window.alvAlert('Форма редактирования этой записи недоступна. Удалите запись и создайте заново.', { title: 'Финансы', danger: true });
        return;
    }

    editingFinanceId = id;
    document.getElementById('fin-type').value = item.type;
    document.getElementById('fin-category').value = item.category;
    document.getElementById('fin-amount').value = item.amount;

    const commentEl = document.getElementById('fin-comment');
    if (commentEl) commentEl.value = item.comment || '';

    const bucketEl = document.getElementById('fin-bucket');
    if (bucketEl) {
        bucketEl.value = item.bucket === 'materials' ? 'materials' : 'work';
        if (typeof renderFinanceSubcats === 'function') renderFinanceSubcats();
    }

    const btn = findFinanceAddBtn();
    if (btn) btn.innerText = 'Сохранить изменения';

    let cancelBtn = document.getElementById('cancel-edit-fin-btn');
    if (!cancelBtn && btn) {
        cancelBtn = document.createElement('button');
        cancelBtn.id = 'cancel-edit-fin-btn';
        cancelBtn.innerText = 'Отмена';
        cancelBtn.style.cssText = 'margin-left:8px;background:#333;border:1px solid #555;color:#aaa;border-radius:8px;padding:10px 14px;cursor:pointer;';
        cancelBtn.onclick = () => cancelEditFinance();
        btn.parentNode.insertBefore(cancelBtn, btn.nextSibling);
    }
    if (cancelBtn) cancelBtn.style.display = 'inline-block';

    scrollToFinanceForm();
    logStatus('✏️ Режим редактирования финансовой записи');
};

function cancelEditFinance() {
    editingFinanceId = null;
    document.getElementById('fin-category').value = '';
    document.getElementById('fin-amount').value = '';

    const commentEl = document.getElementById('fin-comment');
    if (commentEl) commentEl.value = '';

    const btn = findFinanceAddBtn();
    if (btn) btn.innerText = 'Добавить';

    const cancelBtn = document.getElementById('cancel-edit-fin-btn');
    if (cancelBtn) cancelBtn.style.display = 'none';

    logStatus('Редактирование отменено');
}

window.setFinanceFilter = function (mode) {
    financeFilterMode = mode;
    renderFinance();
};

window.addFinanceManual = async function () {
    if (!document.getElementById('fin-type')) return;
    if (typeof window.alvOwnerCheck === 'function') {
        if (!(await window.alvOwnerCheck())) return;
    }
    const type = document.getElementById('fin-type').value;
    const categoryEl = document.getElementById('fin-category');
    const category = categoryEl.value.trim();

    const commentEl = document.getElementById('fin-comment');
    let comment = commentEl ? commentEl.value.trim() : '';
    const cashier = (typeof window.alvCurrentCashier === 'function') ? window.alvCurrentCashier() : '';
    if (cashier && comment.indexOf('смена: ' + cashier) === -1) {
        comment = (comment ? comment + ' · ' : '') + 'смена: ' + cashier;
    }

    const amountRaw = document.getElementById('fin-amount').value;
    const amount = parseFloat(String(amountRaw).replace(',', '.'));

    if (!category || isNaN(amount) || amount <= 0) {
        window.alvAlert('Заполните название и сумму!');
        return;
    }

    const bucket = (document.getElementById('fin-bucket') || {}).value || 'work';
    const catFixed = normalizeFinanceCategory(category, bucket);

    if (editingFinanceId !== null) {
        const idx = financeData.findIndex(i => i.id === editingFinanceId);
        if (idx !== -1) {
            financeData[idx] = {
                ...financeData[idx],
                type,
                category: catFixed,
                comment,
                amount,
                bucket,
                objectId: finCurObjectId()
            };
        }
        editingFinanceId = null;
    } else {
        financeData.push({
            id: Date.now(),
            type,
            category: catFixed,
            comment,
            amount,
            date: new Date().toISOString(),
            bucket,
            objectId: finCurObjectId(),
            source: 'manual',
            estimateId: null
        });
    }

    localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));

    categoryEl.value = '';
    if (commentEl) commentEl.value = '';
    document.getElementById('fin-amount').value = '';

    const btn = findFinanceAddBtn();
    if (btn) btn.innerText = 'Добавить';

    const cancelBtn = document.getElementById('cancel-edit-fin-btn');
    if (cancelBtn) cancelBtn.style.display = 'none';

    renderFinance();
    renderFinanceWindows();
    statusDiv.innerText = '✅ Готово!';
    statusDiv.style.color = '#00ff88';
    setTimeout(() => { statusDiv.innerText = ''; }, 2000);
};

window.deleteFinance = async (id) => {
    const record = financeData.find(i => i.id === id);

    if (record && isWarehouseLinkedFinance(record)) {
        window.alvAlert(
            'Эта запись связана со складской операцией.\n' +
            'Отмените операцию в истории материала (🕘) — тогда склад и финансы пересчитаются вместе.'
        );
        return;
    }

    if (typeof window.alvOwnerCheck === 'function') {
        if (!(await window.alvOwnerCheck())) return;
    }

    financeData = financeData.filter(i => i.id !== id);
    localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData));

    // Если это была оплата поставщику — возвращаем долг
    try {
        const key = getStorageKey('supplier_ops');
        const ops = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(ops)) {
            const next = ops.filter(o => String(o.financeId || '') !== String(id));
            if (next.length !== ops.length) localStorage.setItem(key, JSON.stringify(next));
        }
    } catch (e) {}

    renderFinance();
    if (typeof window.renderOperations === 'function') {
        try { window.renderOperations(); } catch (e) {}
    }
};

/* ---------- Движения склада как записи журнала (отключено) ---------- */
function movementDisplayRecords() {
    return [];
}

function financeNorm(value) {
    return String(value == null ? '' : value)
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[«»"'`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function financeSourceTag(item) {
    const low = financeNorm(item.category);
    const system = /^(склад|продажа|возврат)(\s*:|$)/.test(low);

    if (item.source === 'warehouse' || item.opId) {
        return system ? '' : ' (склад)';
    }

    if (item.source === 'estimate' || item.estimateId) {
        return low.indexOf('смета:') === 0 ? '' : ' (смета)';
    }

    return '';
}

function financeCommentTag(item) {
    const cat = financeNorm(item.category);
    const comment = String(item.comment || '').trim();

    if (!comment) return '';
    const com = financeNorm(comment);
    if (!com) return '';
    if (com === cat || cat.indexOf(com) !== -1) return '';

    return ' <span style="color:#8a8a8a;font-weight:400;">«' + escapeHtml(comment) + '»</span>';
}

/* Финансы: разделы и стартовые категории зависят от режима */
function financeModeConfig() {
    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}
    const map = {
        foreman: {
            labels: { work: 'Работы', materials: 'Материалы' },
            cats: {
                work: ['Работы', 'Зарплата', 'Техника', 'Транспорт', 'Прочее'],
                materials: ['Материалы', 'Аванс на материалы']
            }
        },
        retail: {
            labels: { work: 'Расходы', materials: 'Товар' },
            cats: {
                work: ['Зарплата', 'Аренда', 'Доставка', 'Налоги', 'Упаковка', 'Прочее'],
                materials: ['Закупка товара']
            }
        },
        bar: {
            labels: { work: 'Расходы', materials: 'Товар' },
            cats: {
                work: ['Зарплата', 'Аренда', 'Коммуналка', 'Эквайринг', 'Ремонт', 'Прочее'],
                materials: ['Закупка бара', 'Продукты']
            }
        }
    };
    return { mode: mode, cfg: map[mode] || map.foreman };
}

function reportModeWords() {
    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}
    if (mode === 'foreman') {
        return { obj: 'Объект', objGen: 'объекту', performer: 'Исполнитель',
            warehouse: 'Отчет по складу', leftRole: 'Сдал (Кладовщик)', rightRole: 'Принял (Прораб)' };
    }
    return { obj: 'Точка', objGen: 'точке', performer: 'Продавец',
        warehouse: 'Отчет по товарам', leftRole: 'Отпустил', rightRole: 'Получил' };
}

function financeVoiceCfg() {
    const info = financeModeConfig();
    const labels = info.cfg.labels;
    let workRe, matRe, question;
    if (info.mode === 'retail') {
        workRe = /(расход)/;
        matRe = /(товар|закуп)/;
        question = 'Товар или расходы?';
    } else if (info.mode === 'bar') {
        workRe = /(расход)/;
        matRe = /(товар|закуп|продукт|кухн)/;
        question = 'Товар или расходы?';
    } else {
        workRe = /(работ|смет)/;
        matRe = /(материал|закуп)/;
        question = 'Работы или материалы?';
    }
    return { mode: info.mode, work: labels.work, mat: labels.materials, workRe: workRe, matRe: matRe, question: question };
}

function financeBucketLabel(bucket) {
    const labels = financeModeConfig().cfg.labels;
    return bucket === 'materials' ? labels.materials : labels.work;
}

function applyFinanceMode() {
    const info = financeModeConfig();
    const cfg = info.cfg;

    const sel = document.getElementById('fin-bucket');
    if (sel) {
        Array.from(sel.options).forEach(function (o) {
            if (cfg.labels[o.value]) o.textContent = cfg.labels[o.value];
        });
    }

    if (info.mode !== 'foreman') {
        const data = loadFinanceSubcats();
        if (!data.work.some(function (c) { return String(c).toLowerCase() === 'инкассация'; })) {
            data.work.push('Инкассация');
            saveFinanceSubcats(data);
            const types = loadFinanceCatTypes();
            types[financeCatTypeKey('work', 'Инкассация')] = 'expense';
            saveFinanceCatTypes(types);
        }
    }

    const seedKey = 'finance_seeded_v1_' + info.mode;
    let seeded = false;
    try { seeded = localStorage.getItem(seedKey) === '1'; } catch (e) {}
    if (seeded) return;

    const data = loadFinanceSubcats();
    if (!data.work.length && !data.materials.length) {
        data.work = cfg.cats.work.slice();
        data.materials = cfg.cats.materials.slice();
        saveFinanceSubcats(data);

        const types = loadFinanceCatTypes();
        ['work', 'materials'].forEach(function (b) {
            data[b].forEach(function (c) {
                if (!types[financeCatTypeKey(b, c)]) types[financeCatTypeKey(b, c)] = 'expense';
            });
        });
        saveFinanceCatTypes(types);
        try { renderFinanceSubcats(); } catch (e) {}
    }
    try { localStorage.setItem(seedKey, '1'); } catch (e) {}
}

/* ---------- Оплата заказчика (режим прораб) ---------- */
function ensureCustomerPaymentBlock() {
    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}

    const view = document.getElementById('view-finance');
    if (!view) return;

    let box = document.getElementById('cust-pay-block');
    if (mode !== 'foreman') {
        if (box) box.style.display = 'none';
        return;
    }
    if (!box) {
        box = document.createElement('div');
        box.id = 'cust-pay-block';
        box.style.cssText = 'margin:10px 0;';
        box.innerHTML = '<button type="button" id="cust-pay-btn" class="btn-add" style="width:100%;">💵 Получил от заказчика</button>';
        const windows = document.getElementById('finance-windows');
        const container = windows ? windows.parentNode : view;
        container.insertBefore(box, windows || null);
        box.querySelector('#cust-pay-btn').onclick = function () { openCustomerPaymentModal(null); };
    }
    box.style.display = '';
}

function openCustomerPaymentModal(editRec) {
    const edit = !!editRec;
    const rec = editRec || {};
    const d0 = rec.date ? new Date(rec.date) : new Date();
    const dIso = isNaN(d0) ? new Date().toISOString().slice(0, 10)
        : new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.78);z-index:200000;display:flex;align-items:flex-end;justify-content:center;padding:0;';
    overlay.innerHTML =
        '<div style="width:100%;max-width:560px;box-sizing:border-box;background:#101820;color:#fff;border-radius:18px 18px 0 0;padding:18px;max-height:92vh;overflow-y:auto;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">' +
                '<h3 style="margin:0;color:#00c2ff;font-size:18px;">' + (edit ? 'Оплата заказчика' : 'Получил от заказчика') + '</h3>' +
                '<button type="button" id="cp-close" style="width:42px;height:42px;border:none;border-radius:10px;background:#1b1b21;color:#ff6b6b;font-size:22px;">✕</button>' +
            '</div>' +
            '<div style="color:#8aa;font-size:12px;margin-bottom:6px;">Сумма</div>' +
            '<input id="cp-amount" type="number" inputmode="decimal" step="any" value="' + (edit ? (Number(rec.amount) || '') : '') + '" style="width:100%;box-sizing:border-box;padding:14px;border-radius:12px;border:2px solid #333;background:transparent;color:#fff;font-size:18px;margin-bottom:12px;">' +
            '<div style="color:#8aa;font-size:12px;margin-bottom:6px;">За что оплата</div>' +
            '<select id="cp-scope" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:2px solid #333;background:#141414;color:#fff;font-size:15px;margin-bottom:12px;">' +
                '<option value="work"' + (rec.bucket === 'materials' ? '' : ' selected') + '>По смете (работы)</option>' +
                '<option value="materials"' + (rec.bucket === 'materials' ? ' selected' : '') + '>За материалы</option>' +
            '</select>' +
            '<div style="color:#8aa;font-size:12px;margin-bottom:6px;">Способ оплаты</div>' +
            '<select id="cp-method" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:2px solid #333;background:#141414;color:#fff;font-size:15px;margin-bottom:12px;">' +
                '<option value="cash"' + (rec.account === 'card' || rec.account === 'safe' ? '' : ' selected') + '>Наличными</option>' +
                '<option value="card"' + (rec.account === 'card' ? ' selected' : '') + '>Картой</option>' +
                '<option value="safe"' + (rec.account === 'safe' ? ' selected' : '') + '>В сейф</option>' +
            '</select>' +
            '<div style="color:#8aa;font-size:12px;margin-bottom:6px;">Дата</div>' +
            '<input id="cp-date" type="date" value="' + dIso + '" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:2px solid #333;background:transparent;color:#fff;font-size:15px;margin-bottom:12px;">' +
            '<div style="color:#8aa;font-size:12px;margin-bottom:6px;">Комментарий</div>' +
            '<input id="cp-comment" type="text" placeholder="Необязательно" value="' + String(rec.comment || '').replace(/</g, '&lt;').replace(/"/g, '&quot;') + '" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:2px solid #333;background:transparent;color:#fff;font-size:15px;margin-bottom:16px;">' +
            '<button type="button" id="cp-save" class="btn-add" style="width:100%;">' + (edit ? 'Сохранить изменения' : 'Записать') + '</button>' +
        '</div>';

    document.body.appendChild(overlay);

    const close = function () { overlay.remove(); };
    overlay.querySelector('#cp-close').onclick = close;
    overlay.onclick = function (e) { if (e.target === overlay) close(); };

    overlay.querySelector('#cp-save').onclick = function () {
        const amountEl = overlay.querySelector('#cp-amount');
        const amount = parseFloat(String(amountEl.value || '').replace(',', '.')) || 0;
        if (!(amount > 0)) {
            amountEl.style.borderColor = '#ff6b6b';
            amountEl.focus();
            return;
        }
        const scope = overlay.querySelector('#cp-scope').value === 'materials' ? 'materials' : 'work';
        const method = overlay.querySelector('#cp-method').value || 'cash';
        const dateStr = overlay.querySelector('#cp-date').value;
        let date = new Date();
        if (dateStr) {
            const pr = dateStr.split('-');
            const d = new Date(Number(pr[0]), Number(pr[1]) - 1, Number(pr[2]), 12, 0, 0);
            if (!isNaN(d)) date = d;
        }
        const comment = String(overlay.querySelector('#cp-comment').value || '').trim();
        const category = scope === 'work' ? 'Оплата заказчика' : 'Оплата за материалы';

        if (edit) {
            rec.type = 'income';
            rec.category = category;
            rec.comment = comment;
            rec.amount = amount;
            rec.bucket = scope;
            rec.account = method;
            rec.date = date.toISOString();
        } else {
            financeData.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                type: 'income',
                category: category,
                comment: comment,
                amount: amount,
                date: date.toISOString(),
                bucket: scope,
                account: method,
                capital: false,
                objectId: finCurObjectId(),
                source: 'customer_payment',
                estimateId: null
            });
        }

        try { localStorage.setItem(getStorageKey('finance'), JSON.stringify(financeData)); } catch (e) {}
        close();
        renderFinance();
        try { if (typeof updateStats === 'function') updateStats(); } catch (e) {}
        try {
            statusDiv.innerText = '✅ Получено: ' + amount.toLocaleString('ru-RU') + ' ' + currencySymbol() +
                (scope === 'work' ? ' · по смете' : ' · за материалы');
        } catch (e) {}
    };

    setTimeout(function () {
        try { overlay.querySelector('#cp-amount').focus(); } catch (e) {}
    }, 120);
}

function renderFinance() {
    const listDiv = document.getElementById('finance-list');
    if (!listDiv) return;
    applyFinanceMode();
    renderFinanceWindows();
    try { ensureCustomerPaymentBlock(); } catch (e) {}

    let financeMode = 'foreman';
    try { financeMode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}
    const showJournal = financeMode === 'foreman';

    const moneyOf = i => i.isMovement ? 0 : (i.type === 'expense' ? -i.amount : i.amount);
    const matchesFilter = i => {
        if (financeFilterMode === 'all') return true;
        if (financeFilterMode === 'income') return i.type === 'income' || i.type === 'whin';
        return i.type === 'expense' || i.type === 'whout';
    };

    const tree = {};
    financeData.forEach(item => {
        if (item.voided) return;
        const d = new Date(item.date);
        if (isNaN(d)) return;
        const year = String(d.getFullYear());
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        if (!tree[year]) tree[year] = {};
        if (!tree[year][month]) tree[year][month] = {};
        if (!tree[year][month][day]) tree[year][month][day] = [];
        tree[year][month][day].push(item);
    });

    movementDisplayRecords().forEach(item => {
        if (!tree[item.year]) tree[item.year] = {};
        if (!tree[item.year][item.month]) tree[item.year][item.month] = {};
        if (!tree[item.year][item.month][item.day]) tree[item.year][item.month][item.day] = [];
        tree[item.year][item.month][item.day].push(item);
    });

    const state = openAccordions.finance;
    const sortedYears = Object.keys(tree).sort((a, b) => parseInt(b) - parseInt(a));

    const chipStyle = active => 'padding:7px 14px;border-radius:18px;font-size:13px;cursor:pointer;border:1px solid ' + (active ? '#00c2ff' : '#444') + ';background:' + (active ? '#0d2a33' : '#151515') + ';color:' + (active ? '#00c2ff' : '#888') + ';';
    const chipsHtml = '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
        '<button onclick="setFinanceFilter(\'all\')" style="' + chipStyle(financeFilterMode === 'all') + '">Все</button>' +
        '<button onclick="setFinanceFilter(\'income\')" style="' + chipStyle(financeFilterMode === 'income') + '">↑ Приход</button>' +
        '<button onclick="setFinanceFilter(\'expense\')" style="' + chipStyle(financeFilterMode === 'expense') + '">↓ Расход</button>' +
        '</div>';

    const now = new Date();
    const sel = financeViewMonth || { year: String(now.getFullYear()), month: String(now.getMonth() + 1).padStart(2, '0') };
    const monthItems = (tree[sel.year] && tree[sel.year][sel.month]) ? Object.values(tree[sel.year][sel.month]).flat() : [];

    const fmtRub = n => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('ru-RU') + ' ' + currencySymbol();
    let monthIncome = 0, monthExpense = 0, monthRevenue = 0, monthCost = 0;
    let cashIn = 0, cashOut = 0, cardIn = 0, cardOut = 0;
    const catSums = {};
    monthItems.forEach(item => {
        if (item.isMovement) return;
        const acc = item.account || 'cash';
        const amount = Number(item.amount) || 0;
        if (item.type === 'expense') {
            monthExpense += amount;
            catSums[item.category] = (catSums[item.category] || 0) + amount;
            if (acc === 'card') cardOut += amount;
            else if (acc === 'cash') cashOut += amount;
        } else if (item.type === 'sale') {
            monthRevenue += amount;
            monthCost += item.cost || 0;
        } else {
            monthIncome += amount;
            if (acc === 'card') cardIn += amount;
            else if (acc === 'cash') cashIn += amount;
        }
    });

    const monthNet = monthIncome + monthRevenue - monthExpense;
    const monthProfit = monthRevenue - monthCost;
    const margin = monthRevenue > 0 ? Math.round(monthProfit / monthRevenue * 100) : null;
    const monthPct = monthIncome > 0 ? Math.min(100, Math.round(monthExpense / monthIncome * 100)) : (monthExpense > 0 ? 100 : 0);
    const barColor = monthPct >= 100 ? '#ff4444' : (monthPct >= 80 ? '#ff9800' : '#00ff88');

    const topCats = Object.entries(catSums).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const maxCat = topCats.length ? topCats[0][1] : 0;

    const cashNet = cashIn - cashOut;
    const cardNet = cardIn - cardOut;
    const moneyNet = cashNet + cardNet;

    const accRow = (label, inn, outt, net, color) => `
        <div style="background:#0f171b;border:1px solid #1d2a31;border-radius:12px;padding:11px 12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:${color};font-size:12px;font-weight:700;">${label}</span>
                <b style="color:${net < 0 ? '#ff6b6b' : color};font-size:15px;">${net >= 0 ? '+' : ''}${fmtRub(net)}</b>
            </div>
            <div style="display:flex;gap:12px;margin-top:6px;font-size:11px;color:#8a949c;">
                <span>приход <b style="color:#00ff88;">+${fmtRub(inn)}</b></span>
                <span>расход <b style="color:#ff6b6b;">−${fmtRub(outt)}</b></span>
            </div>
        </div>`;

    const summaryHtml = `
    <div style="background:linear-gradient(135deg,#1a2a33,#0d1a20);border:1px solid #00c2ff;border-radius:16px;padding:16px;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <button onclick="financeMonthShift(-1)" style="background:#111;border:1px solid #00c2ff;color:#00c2ff;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:14px;">‹</button>
            <div style="color:#888;font-size:12px;letter-spacing:0.5px;">${MONTH_NAMES[sel.month].toUpperCase()} ${sel.year}</div>
            <button onclick="financeMonthShift(1)" style="background:#111;border:1px solid #00c2ff;color:#00c2ff;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:14px;">›</button>
        </div>

        <div style="display:grid;gap:8px;">
            ${accRow('НАЛИЧНЫЕ', cashIn, cashOut, cashNet, '#ffd54a')}
            ${accRow('КАРТА', cardIn, cardOut, cardNet, '#9fe8ff')}
        </div>

        <div style="background:rgba(0,194,255,0.1);border:1px solid rgba(0,194,255,0.3);border-radius:12px;padding:12px;display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
            <div>
                <div style="color:#888;font-size:11px;">ИЗМЕНЕНИЕ ЗА МЕСЯЦ</div>
                <div style="color:${moneyNet >= 0 ? '#00ff88' : '#ff4444'};font-size:20px;font-weight:bold;margin-top:2px;">${moneyNet >= 0 ? '+' : ''}${fmtRub(moneyNet)}</div>
            </div>
            <div style="text-align:right;font-size:11px;color:#8a949c;">
                приход <b style="color:#00ff88;">+${fmtRub(monthIncome)}</b><br>
                расход <b style="color:#ff6b6b;">−${fmtRub(monthExpense)}</b>
            </div>
        </div>

        ${topCats.length ? `
        <div style="margin-top:12px;">
            ${topCats.map(([cat, sum]) => `
                <div style="margin-bottom:6px;">
                    <div style="display:flex;justify-content:space-between;font-size:12px;color:#aaa;">
                        <span>${getFinanceIcon(cat)} ${cat}</span><span style="color:#ff4444;">−${sum.toLocaleString('ru-RU')} ${currencySymbol()}</span>
                    </div>
                    <div style="background:#222;border-radius:4px;height:5px;overflow:hidden;">
                        <div style="width:${maxCat ? Math.round(sum / maxCat * 100) : 0}%;height:100%;background:#ff4444;opacity:0.7;"></div>
                    </div>
                </div>`).join('')}
        </div>` : ''}
    </div>`;

    const totalColor = t => t >= 0 ? '#00ff88' : '#ff4444';

    if (sortedYears.length === 0) {
        listDiv.innerHTML = summaryHtml + (showJournal
            ? chipsHtml + '<p style="color:#666;font-size:14px;text-align:center;padding:20px 0;">Записей пока нет</p>'
            : '');
        const balanceEl = document.getElementById('finance-balance-sum');
        if (balanceEl) balanceEl.innerText = '0 ' + currencySymbol();
        return;
    }

    let fullHtml = (function () {
        const last = financeData
            .filter(function (i) { return !i.voided; })
            .sort(function (a, b) {
                const timeOf = function (x) {
                    if (x.ts) {
                        const n = Number(x.ts);
                        if (!isNaN(n)) return n;
                    }
                    if (x.date) {
                        const d = new Date(x.date).getTime();
                        if (!isNaN(d)) return d;
                    }
                    return Number(x.id) || 0;
                };
                return timeOf(b) - timeOf(a);
            })
            .slice(0, 5);

        if (!last.length) return '';

        let h = '<div style="background:#111;border:1px solid #333;border-radius:12px;padding:12px;margin-bottom:14px;">';
        h += '<div style="color:#00c2ff;font-size:12px;font-weight:bold;letter-spacing:0.5px;margin-bottom:6px;">ПОСЛЕДНИЕ ОПЕРАЦИИ</div>';

        last.forEach(function (item) {
            const exp = item.type === 'expense';
            const title = escapeHtml(String(item.category || '')) +
                financeCommentTag(item) + financeSourceTag(item);

            h += '<div onclick="startEditFinance(' + item.id + ')" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #1a1a1a;cursor:pointer;">' +
                '<div style="min-width:0;">' +
                    '<div style="color:#fff;font-size:13px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + title + '</div>' +
                    '<div style="color:#666;font-size:11px;">' + (exp ? 'Расход' : 'Приход') + ' · ' +
                        financeBucketLabel(item.bucket) + '</div>' +
                '</div>' +
                '<div style="color:' + (exp ? '#ff4444' : '#00ff88') + ';font-size:13px;font-weight:bold;white-space:nowrap;">' +
                    (exp ? '−' : '+') + Number(item.amount || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() +
                '</div>' +
            '</div>';
        });

        return h + '</div>';
    })();

    sortedYears.forEach(year => {
        let yearTotal = 0;
        Object.values(tree[year]).forEach(m => Object.values(m).forEach(d => d.forEach(i => yearTotal += moneyOf(i))));

        const yearContentId = `finance-year-content-${year}`;
        const yearIconId = `finance-year-icon-${year}`;
        const yearOpen = state.has(yearContentId);

        fullHtml += `<div class="year-group" style="margin-bottom:15px;">
            <div class="year-header" onclick="toggleAccordion('${yearContentId}','${yearIconId}')" style="background:linear-gradient(135deg,#1a2a33,#0d1a20);padding:15px 18px;border-radius:10px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:17px;font-weight:bold;color:#00c2ff;border:1px solid #00c2ff;">
                <span>📅 ${year} год</span>
                <span style="display:flex;gap:12px;align-items:center;">
                    <span style="color:${totalColor(yearTotal)};font-size:15px;">${yearTotal.toLocaleString('ru-RU')} ${currencySymbol()}</span>
                    <span id="${yearIconId}">${yearOpen ? '▲' : '▼'}</span>
                </span>
            </div>
            <div id="${yearContentId}" class="${yearOpen ? '' : 'hidden'}" style="margin-top:10px;padding-left:12px;border-left:2px solid #00c2ff;">`;

        let monthKeys = Object.keys(tree[year]).sort((a, b) => parseInt(b) - parseInt(a));
        if (financeFilterMode !== 'all') {
            monthKeys = monthKeys.filter(month => Object.values(tree[year][month]).some(d =>
                d.some(i => matchesFilter(i))));
        }

        monthKeys.forEach(month => {
            const key = year + '-' + month;
            let monthTotal = 0;
            Object.values(tree[year][month]).forEach(d => d.forEach(i => monthTotal += moneyOf(i)));

            const monthContentId = `finance-month-content-${key}`;
            const monthIconId = `finance-month-icon-${key}`;
            const monthOpen = state.has(monthContentId);

            fullHtml += `<div class="month-group" style="margin-bottom:12px;">
                <div class="month-header" onclick="toggleAccordion('${monthContentId}','${monthIconId}')" style="background:#222;padding:12px 16px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-weight:bold;color:#fff;border:1px solid #444;">
                    <span>📆 ${MONTH_NAMES[month]} ${year}</span>
                    <span style="display:flex;gap:12px;align-items:center;">
                        <span style="color:${totalColor(monthTotal)};font-size:14px;">${monthTotal.toLocaleString('ru-RU')} ${currencySymbol()}</span>
                        <span id="${monthIconId}">${monthOpen ? '▲' : '▼'}</span>
                    </span>
                </div>
                <div id="${monthContentId}" class="${monthOpen ? '' : 'hidden'}" style="margin-top:8px;padding-left:12px;border-left:2px solid #444;">`;

            Object.keys(tree[year][month]).sort((a, b) => parseInt(b) - parseInt(a)).forEach(day => {
                const items = tree[year][month][day];
                let dayTotal = 0;
                items.forEach(i => dayTotal += moneyOf(i));
                const safeId = `${year}_${month}_${day}`;
                const dayContentId = `finance-day-content-${safeId}`;
                const dayIconId = `finance-day-icon-${safeId}`;
                const dayOpen = state.has(dayContentId);

                fullHtml += `<div class="day-group" style="margin-bottom:8px;">
                    <div class="day-header" onclick="toggleAccordion('${dayContentId}','${dayIconId}')" style="background:#1f1f1f;padding:10px 14px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-weight:bold;color:#ccc;border-radius:6px;border:1px solid #333;">
                        <span>📅 ${day}.${month}.${year}</span>
                        <span style="display:flex;gap:12px;align-items:center;">
                            <span style="color:${totalColor(dayTotal)};font-size:13px;">${dayTotal.toLocaleString('ru-RU')} ${currencySymbol()}</span>
                            <span id="${dayIconId}">${dayOpen ? '▲' : '▼'}</span>
                        </span>
                    </div>
                    <div id="${dayContentId}" class="${dayOpen ? '' : 'hidden'}" style="background:#111;padding:0 12px;border-radius:0 0 6px 6px;">`;

                [...items].sort((a, b) => (b.ts || b.id) - (a.ts || a.id)).forEach(item => {
                    if (!matchesFilter(item)) return;

                    if (item.isMovement) {
                        const isOut = item.type === 'whout';
                        const color = isOut ? '#ff9800' : '#4caf50';
                        fullHtml += `<div class="finance-item" style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid #1a1a1a;">
                            <div style="width:30px;height:30px;border-radius:50%;background:#152030;display:flex;align-items:center;justify-content:center;font-size:14px;flex-shrink:0;">📦</div>
                            <div style="flex:1;min-width:0;">
                                <div style="color:#fff;font-size:14px;font-weight:bold;">${item.category} 📦</div>
                                <div style="color:#666;font-size:11px;">Склад: ${isOut ? 'списание' : 'приход'} ${item.qty} ${item.unit} × ${item.unitPrice.toLocaleString('ru-RU')} ${currencySymbol()}</div>
                            </div>
                            <div style="color:${color};font-size:13px;font-weight:bold;flex-shrink:0;">${item.amount.toLocaleString('ru-RU')} ${currencySymbol()}</div>
                        </div>`;
                        return;
                    }

                    const isExpense = item.type === 'expense';
                    fullHtml += `<div class="finance-item" style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid #1a1a1a;">
                        <div style="width:4px;align-self:stretch;border-radius:2px;background:${isExpense ? '#ff4444' : '#00ff88'};flex-shrink:0;"></div>
                        <div style="flex:1;min-width:0;">
                            <div style="color:#fff;font-size:14px;font-weight:bold;">${escapeHtml(String(item.category || ''))}${financeCommentTag(item)}${financeSourceTag(item)}</div>
                            <div style="color:#666;font-size:11px;">${isExpense ? 'Расход' : 'Приход'} · ${financeBucketLabel(item.bucket)}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                            <div style="color:${isExpense ? '#ff4444' : '#00ff88'};font-size:14px;font-weight:bold;">${isExpense ? '−' : '+'}${item.amount.toLocaleString('ru-RU')} ${currencySymbol()}</div>
                            <button class="delete-item-btn" onclick="startEditFinance(${item.id})" title="Редактировать">✏️</button>
                            <button class="delete-item-btn" onclick="deleteFinance(${item.id})">✕</button>
                        </div>
                    </div>`;
                });
                fullHtml += `</div></div>`;
            });
            fullHtml += `</div></div>`;
        });
        fullHtml += `</div></div>`;
    });

    listDiv.innerHTML = summaryHtml + (showJournal ? chipsHtml + fullHtml : '');

    const balanceEl = document.getElementById('finance-balance-sum');
    if (balanceEl) {
        let incomeTotal = 0, expenseTotal = 0;
        financeData.forEach(item => {
            if (item.voided) return;
            if (item.type === 'income')  incomeTotal  += item.amount;
            if (item.type === 'expense') expenseTotal += item.amount;
        });
        const balance = incomeTotal - expenseTotal;
        balanceEl.innerText = balance.toLocaleString('ru-RU') + ' ' + currencySymbol();
        balanceEl.style.color = balance >= 0 ? '#00ff88' : '#ff4444';
    }

    logStatus(`Финансы обновлены. Открыто блоков: ${openAccordions.finance.size}`);
    scheduleVoiceGrammar();
}

/* ---------- Тумблер «Закупки → финансы» на экране склада ---------- */
function syncWarehouseLinkToggle() {
    const cb = document.getElementById('wh-link-finance');
    if (!cb) return;

    cb.checked = settings.linkWarehouseToFinance !== false;

    if (cb.dataset.bound === '1') return;
    cb.dataset.bound = '1';

    cb.addEventListener('change', function () {
        settings.linkWarehouseToFinance = this.checked;
        localStorage.setItem('my_settings', JSON.stringify(settings));

        statusDiv.innerText = this.checked
            ? '✅ Закупки со склада пойдут в финансы'
            : '❌ Закупки останутся только на складе';
        statusDiv.style.color = this.checked ? '#00ff88' : '#ff4444';
        setTimeout(function () { statusDiv.innerText = ''; }, 2200);
    });
}

/* ---------- PDF: безопасные границы строк ---------- */
function getPdfRowBreaks(container, canvas) {
    try {
        const scale = canvas.width / container.offsetWidth;
        const base = container.getBoundingClientRect().top;
        const breaks = [];

        container.querySelectorAll('tr').forEach(function (row) {
            const top = (row.getBoundingClientRect().top - base) * scale;
            if (top > 0) breaks.push(top);
        });

        return breaks.sort(function (a, b) { return a - b; });
    } catch (e) {
        return [];
    }
}

/* ---------- PDF сметы ---------- */
function createPdfHtml() {
    const dateStr = new Date().toLocaleDateString('ru-RU');
    const docNumber = Math.floor(Date.now() / 1000).toString().slice(-4);

    let rowsHtml = '';
    let total = 0;
    let counter = 0;

    const groups = {};
    currentEstimate.forEach(function (item) {
        const sec = String(item.section || '').trim() || 'Без раздела';
        if (!groups[sec]) groups[sec] = [];
        groups[sec].push(item);
    });

    const stored = loadEstimateSections();
    const order = [];

    stored.forEach(function (s) {
        if (groups[s]) order.push(s);
    });

    Object.keys(groups).forEach(function (s) {
        if (s !== 'Без раздела' && order.indexOf(s) === -1) order.push(s);
    });

    if (groups['Без раздела']) order.push('Без раздела');

    order.forEach(function (sec) {
        const items = groups[sec];
        const secSum = items.reduce(function (a, i) { return a + Number(i.total || 0); }, 0);

        rowsHtml += '<tr><td colspan="6" style="border:1px solid #000;background:#e9e9e9;padding:8px 10px;font-weight:bold;">' +
            escapeHtml(sec) + '</td></tr>';

        items.forEach(function (item) {
            total += Number(item.total || 0);
            counter++;

            rowsHtml += '<tr>' +
                '<td style="border:1px solid #000;padding:8px;text-align:center;">' + counter + '</td>' +
                '<td style="border:1px solid #000;padding:8px;">' + escapeHtml(item.name) + '</td>' +
                '<td style="border:1px solid #000;padding:8px;text-align:center;">' + escapeHtml(unitLabel(item.unit, item.qty)) + '</td>' +
                '<td style="border:1px solid #000;padding:8px;text-align:right;">' + item.qty + '</td>' +
                '<td style="border:1px solid #000;padding:8px;text-align:right;">' + Number(item.price || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() + '</td>' +
                '<td style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">' + Number(item.total || 0).toLocaleString('ru-RU') + ' ' + currencySymbol() + '</td>' +
            '</tr>';
        });

        rowsHtml += '<tr>' +
            '<td colspan="5" style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">Итого по разделу:</td>' +
            '<td style="border:1px solid #000;padding:8px;text-align:right;font-weight:bold;">' + secSum.toLocaleString('ru-RU') + ' ' + currencySymbol() + '</td>' +
        '</tr>';
    });

    const savedLogo = localStorage.getItem('my_logo');
    const logoHtml = savedLogo ? `<img src="${savedLogo}" style="max-height:80px;max-width:150px;object-fit:contain;margin-bottom:10px;">` : '';
    const companyStr = settings.company ? `<b>${settings.company}</b><br>` : '';
    const phoneStr   = settings.phone   ? `<br>Тел: ${settings.phone}` : '';

    return `<div style="font-family:'Times New Roman',Times,serif;color:#000;background:#fff;padding:40px;width:800px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:30px;">
            <div>
                <h1 style="margin:0;font-size:28px;text-transform:uppercase;">Смета на работы</h1>
                <p style="margin:5px 0 0 0;font-size:14px;color:#555;">№ ${docNumber} от ${dateStr}<br>Объект: ${currentObject}</p>
            </div>
            <div style="text-align:right;">${logoHtml}<p style="margin:0;font-size:14px;">${companyStr}${reportModeWords().performer}${phoneStr}</p></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
            <thead><tr style="background:#eee;">
                <th style="border:1px solid #000;padding:10px;">№</th>
                <th style="border:1px solid #000;padding:10px;text-align:left;">Наименование работ</th>
                <th style="border:1px solid #000;padding:10px;">Ед. изм.</th>
                <th style="border:1px solid #000;padding:10px;">Кол-во</th>
                <th style="border:1px solid #000;padding:10px;">Цена за ед.</th>
                <th style="border:1px solid #000;padding:10px;">Сумма</th>
            </tr></thead>
            <tbody>${rowsHtml}</tbody>
        </table>
        <div style="text-align:right;margin-bottom:50px;">
            <h2 style="margin:0;font-size:20px;color:#000;border-bottom:2px solid #000;display:inline-block;padding-bottom:5px;">ИТОГО: ${total.toLocaleString('ru-RU')} ${currencySymbol()}</h2>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:50px;font-size:14px;">
            <div style="width:45%;"><p style="margin:0 0 20px 0;"><b>Заказчик:</b></p><div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px;"></div><p style="margin:0;font-size:12px;text-align:center;color:#555;">(подпись)</p></div>
            <div style="width:45%;"><p style="margin:0 0 20px 0;"><b>Исполнитель:</b></p><div style="border-bottom:1px solid #000;width:100%;margin-bottom:5px;"></div><p style="margin:0;font-size:12px;text-align:center;color:#555;">(подпись)</p></div>
        </div>
    </div>`;
}


async function generatePdfDoc() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const usableWidth = pageWidth - margin * 2;

    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    tempDiv.innerHTML = createPdfHtml();
    document.body.appendChild(tempDiv);

    const canvas = await html2canvas(tempDiv, { scale: 2, backgroundColor: '#ffffff' });
    const safeBreaks = getPdfRowBreaks(tempDiv, canvas);
    document.body.removeChild(tempDiv);

    const pxPerMm = canvas.width / usableWidth;
    const pageContentHeightPx = (pageHeight - margin * 2) * pxPerMm;
    let renderedHeight = 0, pageIndex = 0;

    while (renderedHeight < canvas.height) {
        let sliceHeight = Math.min(pageContentHeightPx, canvas.height - renderedHeight);

        if (renderedHeight + sliceHeight < canvas.height) {
            let bestBreak = -1;
            for (let i = 0; i < safeBreaks.length; i++) {
                const b = safeBreaks[i];
                if (b > renderedHeight + 1 && b <= renderedHeight + sliceHeight) bestBreak = b;
            }
            if (bestBreak > renderedHeight + 1) sliceHeight = bestBreak - renderedHeight;
        }

        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceHeight;
        const ctx = sliceCanvas.getContext('2d');
        ctx.drawImage(canvas, 0, renderedHeight, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        const imgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
        const sliceHeightMm = sliceHeight / pxPerMm;
        if (pageIndex > 0) doc.addPage();
        doc.addImage(imgData, 'JPEG', margin, margin, usableWidth, sliceHeightMm);
        renderedHeight += sliceHeight;
        pageIndex++;
    }
    return doc;
}

window.downloadPDF = async () => {
    const doc = await generatePdfDoc();
    const pdfBase64 = doc.output('datauristring');
    if (window.AndroidApp && window.AndroidApp.savePdfAndOpen) window.AndroidApp.savePdfAndOpen(pdfBase64);
    else if (window.AndroidApp) window.AndroidApp.savePdf(String(pdfBase64).indexOf(',') >= 0 ? String(pdfBase64).split(',')[1] : pdfBase64);
    else doc.save(`Смета_${new Date().getTime()}.pdf`);
};

window.shareEstimate = async () => {
    const doc = await generatePdfDoc();
    const pdfBase64 = doc.output('datauristring');
    if (window.AndroidApp) window.AndroidApp.sharePdf(pdfBase64);
    else window.alvAlert('Отправка файлов доступна только в приложении.');
};

/* ============================================================
   Часть 7: дневник, напоминания, отчёты, справочники, инициализация
   ============================================================ */

/* ---------- ДНЕВНИК ---------- */
function renderDiary() {
    const listDiv = document.getElementById('diary-list');
    if (!listDiv) return;

    const tree = {};
    diaryData.forEach(item => {
        const parts = item.date.split('.');
        const year = parts[2], month = parts[1];
        if (!tree[year]) tree[year] = {};
        if (!tree[year][month]) tree[year][month] = {};
        if (!tree[year][month][item.date]) tree[year][month][item.date] = [];
        tree[year][month][item.date].push(item);
    });

    const state = openAccordions.diary;
    const sortedYears = Object.keys(tree).sort((a, b) => parseInt(b) - parseInt(a));
    let fullHtml = '';

    sortedYears.forEach(year => {
        const yearContentId = `diary-year-content-${year}`;
        const yearIconId = `diary-year-icon-${year}`;
        const yearOpen = state.has(yearContentId);

        fullHtml += `<div class="year-group" style="margin-bottom:15px;">
            <div class="year-header" onclick="toggleAccordion('${yearContentId}','${yearIconId}')" style="background:linear-gradient(135deg,#1a2a33,#0d1a20);padding:15px 18px;border-radius:10px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-size:17px;font-weight:bold;color:#00c2ff;border:1px solid #00c2ff;">
                <span>📅 ${year} год</span>
                <span id="${yearIconId}">${yearOpen ? '▲' : '▼'}</span>
            </div>
            <div id="${yearContentId}" class="${yearOpen ? '' : 'hidden'}" style="margin-top:10px;padding-left:12px;border-left:2px solid #00c2ff;">`;

        Object.keys(tree[year]).sort((a, b) => parseInt(b) - parseInt(a)).forEach(month => {
            const key = year + '-' + month;
            const monthContentId = `diary-month-content-${key}`;
            const monthIconId = `diary-month-icon-${key}`;
            const monthOpen = state.has(monthContentId);

            fullHtml += `<div class="month-group" style="margin-bottom:12px;">
                <div class="month-header" onclick="toggleAccordion('${monthContentId}','${monthIconId}')" style="background:#222;padding:12px 16px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-weight:bold;color:#fff;border:1px solid #444;">
                    <span>📆 ${MONTH_NAMES[month]} ${year}</span>
                    <span id="${monthIconId}">${monthOpen ? '▲' : '▼'}</span>
                </div>
                <div id="${monthContentId}" class="${monthOpen ? '' : 'hidden'}" style="margin-top:8px;padding-left:12px;border-left:2px solid #444;">`;

            Object.keys(tree[year][month]).sort((a, b) => parseInt(b.split('.')[0]) - parseInt(a.split('.')[0])).forEach(date => {
                const items = tree[year][month][date];
                const safeId = date.replace(/\./g, '_');
                const dayContentId = `diary-day-content-${safeId}`;
                const dayIconId = `diary-day-icon-${safeId}`;
                const dayOpen = state.has(dayContentId);

                fullHtml += `<div class="day-group" style="margin-bottom:8px;">
                    <div class="day-header" onclick="toggleAccordion('${dayContentId}','${dayIconId}')" style="background:#1f1f1f;padding:10px 14px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;font-weight:bold;color:#ccc;border-radius:6px;border:1px solid #333;">
                        <span>📅 ${date}</span>
                        <span id="${dayIconId}">${dayOpen ? '▲' : '▼'}</span>
                    </div>
                    <div id="${dayContentId}" class="${dayOpen ? '' : 'hidden'}" style="background:#111;padding:0 12px;border-radius:0 0 6px 6px;">`;

                [...items].sort((a, b) => b.id - a.id).forEach(item => {
                    fullHtml += `<div class="diary-item">
                        <div class="item-info"><div class="item-name">${item.text || item.name || ''}</div></div>
                        <button class="delete-item-btn" onclick="deleteDiary(${item.id})">✕</button>
                    </div>`;
                });
                fullHtml += `</div></div>`;
            });
            fullHtml += `</div></div>`;
        });
        fullHtml += `</div></div>`;
    });

    listDiv.innerHTML = fullHtml;
    logStatus(`Дневник обновлён. Открыто блоков: ${openAccordions.diary.size}`);
}

window.deleteDiary = (id) => {
    diaryData = diaryData.filter(i => i.id !== id);
    localStorage.setItem(getStorageKey('diary'), JSON.stringify(diaryData));
    renderDiary();
};

window.clearAllDiary = async () => {
    if (!(await window.alvConfirm('Удалить ВСЕ записи дневника?', { title: 'Дневник', ok: 'Удалить' }))) return;
    diaryData = [];
    localStorage.setItem(getStorageKey('diary'), '[]');
    renderDiary();
};

/* ---------- НАПОМИНАНИЯ ---------- */
window.addReminderManual = function () {
    const textInput = document.getElementById('rem-text').value.trim();
    const dateInput = document.getElementById('rem-date').value;
    const timeInput = document.getElementById('rem-time').value;
    if (!textInput || !dateInput || !timeInput) { window.alvAlert('Заполните текст, дату и время!'); return; }
    const targetDate = new Date(dateInput + 'T' + timeInput);
    const timestamp = targetDate.getTime();
    if (timestamp < Date.now()) { window.alvAlert('Нельзя ставить напоминание на прошлое время!'); return; }
    if (window.AndroidApp && window.AndroidApp.setAlarm) window.AndroidApp.setAlarm(timestamp, textInput);
    remindersData.push({ id: Date.now(), text: textInput, time: timestamp, dateStr: targetDate.toLocaleString('ru-RU') });
    localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
    renderReminders();
    document.getElementById('rem-text').value = '';
    document.getElementById('rem-date').value = '';
    document.getElementById('rem-time').value = '';
    statusDiv.innerText = '✅ Напоминание добавлено!';
    statusDiv.style.color = '#00ff88';
    setTimeout(() => { statusDiv.innerText = ''; }, 2000);
};

function showReminder(rem) {
    const msg = '⏰ НАПОМИНАНИЕ: ' + (rem.text || 'Без названия');
    if (window.AndroidApp && window.AndroidApp.showToast) window.AndroidApp.showToast(msg);
    else window.alvAlert(msg);
    logStatus('Сработало: ' + (rem.text || 'напоминание'));
}

function startReminderCheck() {
    if (window._reminderInterval) return;
    window._reminderInterval = setInterval(() => {
        const now = Date.now();
        let triggered = false;
        remindersData.forEach(rem => {
            if (rem.time && now >= rem.time) {
                showReminder(rem);
                rem.time = null;
                triggered = true;
            }
        });
        if (triggered) {
            localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
            renderReminders();
        }
    }, 10000);
}

function renderReminders() {
    const listDiv = document.getElementById('reminders-list');
    if (!listDiv) return;
    const active = remindersData.filter(r => r.time > Date.now()).sort((a, b) => a.time - b.time);
    const past   = remindersData.filter(r => r.time <= Date.now()).sort((a, b) => b.time - a.time);
    if (active.length === 0 && past.length === 0) {
        listDiv.innerHTML = '<p style="color:#666;font-size:14px;text-align:center;">Нет напоминаний</p>';
        return;
    }
    let html = '';
    if (active.length > 0) {
        html += '<h4 style="color:#00c2ff;margin-bottom:10px;">Активные:</h4>';
        active.forEach(r => {
            html += `<div class="reminder-item"><div class="reminder-info"><div class="reminder-text">${r.text}</div><div class="reminder-time">⏰ ${r.dateStr}</div></div><button class="delete-item-btn" onclick="deleteReminder(${r.id})">✕</button></div>`;
        });
    }
    if (past.length > 0) {
        html += '<h4 style="color:#666;margin-top:20px;margin-bottom:10px;">Прошедшие:</h4>';
        past.forEach(r => {
            html += `<div class="reminder-item" style="opacity:0.5;"><div class="reminder-info"><div class="reminder-text">${r.text}</div><div class="reminder-time">⏰ ${r.dateStr}</div></div><button class="delete-item-btn" onclick="deleteReminder(${r.id})">✕</button></div>`;
        });
    }
    listDiv.innerHTML = html;
}

window.deleteReminder = (id) => {
    remindersData = remindersData.filter(r => r.id !== id);
    localStorage.setItem(getStorageKey('reminders'), JSON.stringify(remindersData));
    renderReminders();
};
window.clearAllReminders = async () => {
    if (!(await window.alvConfirm('Удалить все напоминания?', { title: 'Напоминания', ok: 'Удалить' }))) return;
    remindersData = [];
    localStorage.setItem(getStorageKey('reminders'), '[]');
    renderReminders();
};

/* ---------- ФОТООТЧЁТЫ ---------- */
function reportImageBridge() {
    return (window.AndroidApp && typeof window.AndroidApp.saveReportImage === 'function')
        ? window.AndroidApp : null;
}

/* Кеш картинок фотоотчётов: храним только последние N штук (LRU),
   чтобы память не росла весь сеанс. */
function reportCacheTouch(name) {
    var i = reportImageCacheOrder.indexOf(name);
    if (i !== -1) reportImageCacheOrder.splice(i, 1);
    reportImageCacheOrder.push(name);
}

function cacheReportImage(name, data) {
    if (!name || !data) return;
    reportImageCache[name] = data;
    reportCacheTouch(name);
    while (reportImageCacheOrder.length > REPORT_IMAGE_CACHE_LIMIT) {
        var old = reportImageCacheOrder.shift();
        if (old && old !== name) delete reportImageCache[old];
    }
}

function getCachedReportImage(name) {
    if (!name) return '';
    var data = reportImageCache[name];
    if (data) reportCacheTouch(name);
    return data || '';
}

function removeReportImageFromCache(name) {
    delete reportImageCache[name];
    var i = reportImageCacheOrder.indexOf(name);
    if (i !== -1) reportImageCacheOrder.splice(i, 1);
}

/* Картинка фотоотчёта по требованию: из кеша или из файла через мост.
   В объект item больше не кладём data — это лишняя копия в памяти. */
function ensureReportImage(item) {
    if (!item || typeof item !== 'object') return '';
    if (item.file) {
        var cached = getCachedReportImage(item.file);
        if (cached) return cached;
        if (window.AndroidApp && typeof window.AndroidApp.loadReportImage === 'function') {
            var loaded = '';
            try { loaded = String(window.AndroidApp.loadReportImage(item.file) || ''); } catch (e) {}
            if (loaded) {
                cacheReportImage(item.file, loaded);
                return loaded;
            }
        }
    }
    if (typeof item.data === 'string' && item.data.indexOf('data:image/') === 0) {
        return item.data;
    }
    return '';
}

function loadReports() {
    try { reportsData = JSON.parse(localStorage.getItem(getStorageKey('reports'))) || []; }
    catch (e) { reportsData = []; }
    if (!Array.isArray(reportsData)) reportsData = [];

    // Картинки здесь не загружаем: только метаданные.
    // Фото из файлов читаются лениво (ensureReportImage / observeReportImages),
    // старые dataURL из localStorage отдаются как есть, пока идёт миграция.
}

/* Перенос старых фото из localStorage (dataURL) в файлы — порциями,
   чтобы не подвешивать приложение на большом архиве. */
var reportsMigrationRunning = false;

function startReportsMigration() {
    if (reportsMigrationRunning) return;
    if (!reportImageBridge()) return;

    var pending = reportsData.filter(function (item) {
        return item && !item.file && typeof item.data === 'string' &&
            item.data.indexOf('data:image/') === 0;
    });

    if (!pending.length) {
        // Вторую копию отчётов больше не храним — она только занимала место.
        try { localStorage.removeItem('reports_backup'); } catch (e) {}
        return;
    }

    reportsMigrationRunning = true;
    var i = 0;

    function step() {
        if (i >= pending.length) {
            reportsMigrationRunning = false;
            try { persistReports(); } catch (e) {}
            try { localStorage.removeItem('reports_backup'); } catch (e) {}
            return;
        }

        var item = pending[i++];
        var saved = '';
        try { saved = String(window.AndroidApp.saveReportImage(item.data, '') || ''); } catch (e) {}
        if (saved) {
            item.file = saved;
            cacheReportImage(saved, item.data);
            delete item.data;
        }

        // Каждые 4 фото сохраняем прогресс: если приложение закроют,
        // уже перенесённое не потеряется.
        if (i % 4 === 0) {
            try { persistReports(); } catch (e) {}
        }

        setTimeout(step, 30);
    }

    setTimeout(step, 1000);
}

/* Ленивая загрузка миниатюр: картинка читается из файла только когда
   карточка подходит к экрану. */
function observeReportImages(root) {
    if (!root) return;

    var imgs = root.querySelectorAll('img[data-rep-id]:not([data-loaded="1"])');
    if (!imgs.length) return;

    function load(img) {
        if (img.getAttribute('data-loaded') === '1') return;
        img.setAttribute('data-loaded', '1');

        var id = Number(img.getAttribute('data-rep-id'));
        var item = reportsData.find(function (it) { return Number(it.id) === id; });
        var src = ensureReportImage(item);
        if (src) img.src = src;
    }

    if (typeof IntersectionObserver === 'undefined') {
        Array.prototype.forEach.call(imgs, load);
        return;
    }

    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (entry.isIntersecting) {
                io.unobserve(entry.target);
                load(entry.target);
            }
        });
    }, { root: null, rootMargin: '300px 0px' });

    Array.prototype.forEach.call(imgs, function (img) { io.observe(img); });
}

function persistReports() {
    var bridge = reportImageBridge();
    var light = [];
    reportsData.forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        if (typeof item.data === 'string' && item.data.indexOf('data:image/') === 0) {
            if (bridge && item.file) {
                cacheReportImage(item.file, item.data);
            } else if (bridge && !item.file) {
                var saved = '';
                try { saved = String(window.AndroidApp.saveReportImage(item.data, '') || ''); } catch (e) {}
                if (saved) {
                    item.file = saved;
                    cacheReportImage(saved, item.data);
                }
            }
        }
        var copy = {};
        for (var k in item) {
            if (Object.prototype.hasOwnProperty.call(item, k) && k !== 'data') copy[k] = item[k];
        }
        // Если файл сохранить не удалось (или приложение открыто в браузере),
        // оставляем картинку в localStorage, чтобы не потерять фото.
        if (!copy.file && item.data) copy.data = item.data;
        light.push(copy);
        // Фото уже в файле — копию data в памяти не держим.
        if (copy.file && item.file && item.data) delete item.data;
    });
    localStorage.setItem(getStorageKey('reports'), JSON.stringify(light));
}

function deleteReportFile(item) {
    if (!item || !item.file) return;
    var name = String(item.file);
    removeReportImageFromCache(name);
    if (window.AndroidApp && typeof window.AndroidApp.deleteReportImage === 'function') {
        try { window.AndroidApp.deleteReportImage(name); } catch (e) {}
    }
}

window.getReportImagesForBackup = function () {
    var map = {};
    if (!(window.AndroidApp && typeof window.AndroidApp.loadReportImage === 'function')) return map;
    try {
        for (var i = 0; i < localStorage.length; i++) {
            var key = localStorage.key(i);
            if (!key || key.slice(-8) !== '_reports') continue;
            var arr = JSON.parse(localStorage.getItem(key) || '[]');
            if (!Array.isArray(arr)) continue;
            arr.forEach(function (item) {
                if (!item || !item.file || map[item.file]) return;
                var data = reportImageCache[item.file];
                if (!data) {
                    try { data = String(window.AndroidApp.loadReportImage(item.file) || ''); } catch (e) {}
                }
                if (data) map[item.file] = data;
            });
        }
    } catch (e) {}
    return map;
};

window.captureMedia = function (type) {
    const input = document.getElementById('rep-file-input');
    if (!input) return;
    if (window.__captureBusy) return;
    window.__captureBusy = true;
    setTimeout(function () { window.__captureBusy = false; }, 8000);
    input.accept = 'image/*';
    input.dataset.mediaType = type;
    if (type === 'camera') input.setAttribute('capture', 'environment');
    else input.removeAttribute('capture');
    if (window.AndroidApp && window.AndroidApp.setCaptureMode) AndroidApp.setCaptureMode(type);
    input.value = '';
    input.click();
};

document.getElementById('rep-file-input')?.addEventListener('change', function (e) {
    window.__captureBusy = false;
    const input = e.target;
    const file = input.files && input.files[0];
    if (!file) return;

    const initialCaption = (document.getElementById('rep-caption').value || '').trim();
    const mediaType = input.dataset.mediaType || 'camera';

    const reader = new FileReader();
    reader.onload = function (ev) {
        const img = new Image();
        img.onload = function () {
            const MAX = 1280;
            let w = img.width, h = img.height;

            if (Math.max(w, h) > MAX) {
                const k = MAX / Math.max(w, h);
                w = Math.round(w * k);
                h = Math.round(h * k);
            }

            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);

            const compressed = canvas.toDataURL('image/jpeg', 0.8);
            showReportPreview(compressed, initialCaption, mediaType);
        };
        img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
});

function showReportPreview(dataUrl, caption, mediaType) {
    const old = document.getElementById('rep-preview-overlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'rep-preview-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.94);z-index:10001;display:flex;align-items:center;justify-content:center;padding:14px;';

    overlay.innerHTML =
        '<div style="width:100%;max-width:440px;background:#151515;border:1px solid #333;border-radius:16px;padding:16px;box-sizing:border-box;">' +
            '<div style="color:#00c2ff;font-size:16px;font-weight:700;margin-bottom:10px;">Предпросмотр фото</div>' +
            '<img src="' + dataUrl + '" style="width:100%;max-height:48vh;object-fit:contain;border-radius:10px;background:#000;display:block;">' +
            '<input id="rep-preview-caption" type="text" value="' + escapeHtml(caption) + '" placeholder="Подпись: что сделано на кадре" style="width:100%;margin-top:12px;padding:11px 12px;background:#0f0f0f;border:1px solid #333;border-radius:10px;color:#fff;font-size:14px;box-sizing:border-box;">' +
            '<div style="display:flex;gap:8px;margin-top:12px;">' +
                '<button id="rep-preview-cancel" style="flex:1;padding:12px;border-radius:10px;border:1px solid #444;background:#222;color:#aaa;font-size:13px;font-weight:700;cursor:pointer;">Отмена</button>' +
                '<button id="rep-preview-retake" style="flex:1;padding:12px;border-radius:10px;border:1px solid #00c2ff;background:#12212a;color:#00c2ff;font-size:13px;font-weight:700;cursor:pointer;">' +
                    (mediaType === 'gallery' ? 'Другое фото' : 'Переснять') +
                '</button>' +
                '<button id="rep-preview-save" style="flex:1;padding:12px;border-radius:10px;border:none;background:linear-gradient(135deg,#00c2ff,#0077ff);color:#001018;font-size:13px;font-weight:700;cursor:pointer;">Сохранить</button>' +
            '</div>' +
        '</div>';

    document.body.appendChild(overlay);

    const inputEl = overlay.querySelector('#rep-preview-caption');
    const fileInput = document.getElementById('rep-file-input');

    const close = function () {
        overlay.remove();
        if (fileInput) fileInput.value = '';
    };

    overlay.querySelector('#rep-preview-cancel').addEventListener('click', function () {
        window.__captureBusy = false;
        close();
    });

    overlay.querySelector('#rep-preview-retake').addEventListener('click', function () {
        overlay.remove();
        if (fileInput) fileInput.value = '';
        window.__captureBusy = false;
        if (typeof captureMedia === 'function') {
            captureMedia(mediaType === 'gallery' ? 'gallery' : 'camera');
        }
    });

    overlay.querySelector('#rep-preview-save').addEventListener('click', function () {
        const text = (inputEl.value || '').trim();
        saveReportItem('photo', dataUrl, text);
        close();
    });

    setTimeout(function () {
        if (inputEl) inputEl.focus();
    }, 50);
}

function saveReportItem(type, dataUrl, caption) {
    const now = new Date();
    const item = {
        id: Date.now(), type, data: dataUrl, caption,
        date: now.toLocaleDateString('ru-RU'),
        time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
        timestamp: now.getTime()
    };
    reportsData.push(item);
    persistReports();
    document.getElementById('rep-caption').value = '';
    renderReports();
    logStatus('✅ Фото добавлено в отчёт');
    speak('Сохранено');
}

let reportsPickerMode = 'send';
let reportsPickerSelected = new Set();

window.openReportsPicker = function (mode) {
    reportsPickerMode = mode === 'save' ? 'save' : 'send';
    reportsPickerSelected = new Set();

    const modal = document.getElementById('rep-picker-modal');
    if (!modal) return;

    renderReportsPicker();
    modal.style.display = 'flex';

    const menu = document.getElementById('reports-menu');
    if (menu) menu.classList.add('hidden');
};

window.closeReportsPicker = function () {
    const modal = document.getElementById('rep-picker-modal');
    if (modal) modal.style.display = 'none';
};

function getPickerPhotos() {
    const mode = window.reportsFilterMode || 'all';
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const current = new Date();

    return reportsData
        .filter(function (i) {
            if (i.type !== 'photo') return false;

            const ts = Number(i.timestamp || 0);
            if (mode === 'today') return ts >= startOfToday.getTime();
            if (mode === 'week') return ts >= weekAgo;
            if (mode === 'month') {
                const d = new Date(ts);
                return d.getFullYear() === current.getFullYear() &&
                       d.getMonth() === current.getMonth();
            }
            return true;
        })
        .slice()
        .sort(function (a, b) { return Number(b.id) - Number(a.id); });
}

function renderReportsPicker() {
    const grid = document.getElementById('rep-picker-grid');
    const count = document.getElementById('rep-picker-count');
    const sendBtn = document.getElementById('rep-picker-send');
    const title = document.getElementById('rep-picker-title');
    if (!grid) return;

    const photos = getPickerPhotos();

    if (title) {
        const labels = { all: 'Все фото', today: 'Сегодня', week: 'Неделя', month: 'Месяц' };
        title.textContent = 'Выберите фото — ' + (labels[window.reportsFilterMode || 'all'] || 'Все фото');
    }

    if (!photos.length) {
        grid.innerHTML = '<div style="grid-column:1/-1;color:#666;text-align:center;padding:24px;font-size:14px;">Фото пока нет.</div>';
    } else {
        grid.innerHTML = photos.map(function (item) {
            const selected = reportsPickerSelected.has(Number(item.id));
            return '<div onclick="togglePickerPhoto(' + item.id + ')" style="position:relative;border-radius:10px;overflow:hidden;aspect-ratio:1;' +
                (selected ? 'outline:3px solid #00c2ff;outline-offset:-3px;' : '') + '">' +
                '<img data-rep-id="' + item.id + '" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="width:100%;height:100%;object-fit:cover;pointer-events:none;display:block;">' +
                '<span style="position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;background:' +
                (selected ? '#00c2ff' : 'rgba(0,0,0,0.55)') + ';border:1px solid #fff;color:#001018;font-size:14px;font-weight:bold;display:flex;align-items:center;justify-content:center;">' +
                (selected ? '✓' : '') + '</span>' +
                '</div>';
        }).join('');
    }

    observeReportImages(grid);

    if (count) count.textContent = 'Выбрано: ' + reportsPickerSelected.size;
    if (sendBtn) {
        const label = reportsPickerMode === 'save' ? 'Сохранить' : 'Отправить';
        sendBtn.textContent = label + ' (' + reportsPickerSelected.size + ')';
        sendBtn.style.opacity = reportsPickerSelected.size ? '1' : '0.5';
    }
}

window.togglePickerPhoto = function (id) {
    const grid = document.getElementById('rep-picker-grid');
    const scrollTop = grid ? grid.scrollTop : 0;

    const key = Number(id);
    if (reportsPickerSelected.has(key)) reportsPickerSelected.delete(key);
    else reportsPickerSelected.add(key);

    renderReportsPicker();
    if (grid) grid.scrollTop = scrollTop;
};

window.togglePickerSelectAll = function () {
    const ids = getPickerPhotos().map(function (i) { return Number(i.id); });

    if (reportsPickerSelected.size >= ids.length && ids.length > 0) {
        reportsPickerSelected = new Set();
    } else {
        reportsPickerSelected = new Set(ids);
    }
    renderReportsPicker();
};

window.sendPickerSelected = function () {
    const ids = Array.from(reportsPickerSelected);

    if (!ids.length) {
        statusDiv.innerText = 'Выберите хотя бы одно фото.';
        speak('Выберите фото');
        return;
    }

    const mode = reportsPickerMode;
    closeReportsPicker();

    if (mode === 'save') exportReportsPDF(ids);
    else sendPhotosReport(ids);
};

window.toggleReportsMenu = function (event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('reports-menu');
    if (menu) menu.classList.toggle('hidden');
    const smeta = document.getElementById('smeta-menu');
    if (smeta) smeta.classList.add('hidden');
    const wh = document.getElementById('wh-menu');
    if (wh) wh.classList.add('hidden');
};

window.openAddPhotoMenu = function () {
    const menu = document.getElementById('rep-add-menu');
    if (menu) menu.style.display = 'flex';
    const repMenu = document.getElementById('reports-menu');
    if (repMenu) repMenu.classList.add('hidden');
};

window.closeAddPhotoMenu = function () {
    const menu = document.getElementById('rep-add-menu');
    if (menu) menu.style.display = 'none';
};

window.toggleReportsSelectAll = function () {
    const ids = reportsData
        .filter(function (i) { return i.type === 'photo'; })
        .map(function (i) { return Number(i.id); });

    if (!reportsSelectMode) {
        reportsSelectMode = true;
        reportsSelected = new Set(ids);
    } else if (reportsSelected.size >= ids.length && ids.length > 0) {
        reportsSelectMode = false;
        reportsSelected = new Set();
    } else {
        reportsSelected = new Set(ids);
    }

    const menu = document.getElementById('reports-menu');
    if (menu) menu.classList.add('hidden');
    renderReports();
};

window.exitReportsSelect = function () {
    reportsSelectMode = false;
    reportsSelected = new Set();
    renderReports();
};

window.toggleReportSelection = function (id) {
    const key = Number(id);
    if (reportsSelected.has(key)) reportsSelected.delete(key);
    else reportsSelected.add(key);
    renderReports();
};

window.deleteSelectedReports = async function () {
    if (!reportsSelected.size) {
        statusDiv.innerText = 'Ничего не выбрано. Нажмите «Выбрать все» или фото.';
        speak('Ничего не выбрано');
        return;
    }

    const deleteCount = reportsSelected.size;
    if (!(await window.alvConfirm('Удалить выбранные фото: ' + deleteCount + '?', { title: 'Фотоотчёты', ok: 'Удалить' }))) return;

    var removedReports = reportsData.filter(function (i) {
        return reportsSelected.has(Number(i.id));
    });
    removedReports.forEach(deleteReportFile);
    reportsData = reportsData.filter(function (i) {
        return !reportsSelected.has(Number(i.id));
    });

    persistReports();
    reportsSelectMode = false;
    reportsSelected = new Set();
    renderReports();
    logStatus('🗑 Удалено фото: ' + deleteCount);
    speak('Удалено');
};

window.clearAllReports = async function () {
    if (!reportsData.length) {
        statusDiv.innerText = 'Отчёт уже пуст.';
        return;
    }

    if (!(await window.alvConfirm('Удалить все фотоотчёты этого объекта?', { title: 'Фотоотчёты', ok: 'Удалить' }))) return;

    reportsData.forEach(deleteReportFile);
    reportsData = [];
    persistReports();
    reportsSelectMode = false;
    reportsSelected = new Set();
    renderReports();
    logStatus('🗑 Фотоотчёт очищен');
    speak('Отчёт очищен');
};

function renderReports() {
    const gallery = document.getElementById('rep-gallery');
    if (!gallery) return;
    loadReports();

    const selectBar = document.getElementById('rep-select-bar');
    if (selectBar) {
        selectBar.classList.toggle('hidden', !reportsSelectMode);
        const cnt = document.getElementById('rep-select-count');
        if (cnt) cnt.textContent = 'Выбрано: ' + reportsSelected.size;
    }

    const hasPhotos = reportsData.length > 0;

    document.querySelectorAll(
        'button[onclick="sendPhotosReport()"], button[onclick="exportReportsPDF()"], ' +
        'button[onclick="sendSelectedReports()"], button[onclick="saveSelectedReports()"]'
    ).forEach(function (btn) {
        btn.disabled = !hasPhotos;
        btn.style.opacity = hasPhotos ? '1' : '0.45';
        btn.style.cursor = hasPhotos ? 'pointer' : 'not-allowed';
    });

    const today = new Date().toLocaleDateString('ru-RU');
    const photos = reportsData.filter(i => i.type === 'photo').length;
    const todayCount = reportsData.filter(i => i.date === today).length;
    const setCnt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setCnt('rep-count-photo', photos);
    setCnt('rep-count-today', todayCount);

    const badge = document.getElementById('badge-reports');
    if (badge) badge.textContent = currentObject || 'Не выбран';

    const mode = window.reportsFilterMode || 'all';

    const filterBox = document.getElementById('rep-date-filter');
    if (filterBox) {
        const chip = (m, label) =>
            '<button onclick="setReportsFilter(\'' + m + '\')" style="padding:7px 14px;border-radius:18px;font-size:13px;cursor:pointer;border:1px solid ' +
            (mode === m ? '#00c2ff' : '#444') + ';background:' +
            (mode === m ? '#0d2a33' : '#151515') + ';color:' +
            (mode === m ? '#00c2ff' : '#888') + ';">' + label + '</button>';

        filterBox.innerHTML =
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                chip('all', 'Все') +
                chip('today', 'Сегодня') +
                chip('week', 'Неделя') +
                chip('month', 'Месяц') +
            '</div>';
    }

    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;

    const filteredReports = reportsData.filter(function (item) {
        if (mode === 'today') return Number(item.timestamp || 0) >= startOfToday.getTime();
        if (mode === 'week') return Number(item.timestamp || 0) >= weekAgo;

        if (mode === 'month') {
            const d = new Date(Number(item.timestamp || 0));
            const n = new Date();
            return d.getFullYear() === n.getFullYear() &&
                   d.getMonth() === n.getMonth();
        }

        return true;
    });

    const tree = {};
    filteredReports.forEach(item => {
        if (!tree[item.date]) tree[item.date] = [];
        tree[item.date].push(item);
    });

    const dates = Object.keys(tree).sort((a, b) => {
        const p = s => s.split('.').reverse().join('-');
        return p(b).localeCompare(p(a));
    });

    if (dates.length === 0) {
        gallery.innerHTML = reportsData.length === 0
            ? '<div style="text-align:center;color:#666;padding:30px;font-size:14px;">Отчётов пока нет.<br>Снимите первое фото 📸</div>'
            : '<div style="text-align:center;color:#666;padding:30px;font-size:14px;">За этот период фото нет.</div>';
        return;
    }

    let html = '';
    dates.forEach(date => {
        const dayItems = tree[date].sort((a, b) => b.id - a.id);
        html += '<div style="margin-bottom:18px;">';
        html += '<div style="color:#00c2ff;font-weight:bold;font-size:14px;margin-bottom:8px;">📅 ' + date + ' <span style="color:#666;font-weight:normal;font-size:12px;">(' + dayItems.length + ')</span></div>';
        html += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">';

        dayItems.forEach(item => {
            const selected = reportsSelected.has(Number(item.id));
            const click = reportsSelectMode
                ? 'toggleReportSelection(' + item.id + ')'
                : 'openReportViewer(' + item.id + ')';

            html += '<div onclick="' + click + '" style="position:relative;border-radius:10px;overflow:hidden;aspect-ratio:1;' +
                (reportsSelectMode && selected ? 'outline:3px solid #00c2ff;outline-offset:-3px;' : '') + '">';
            html += '<img data-rep-id="' + item.id + '" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="width:100%;height:100%;object-fit:cover;pointer-events:none;display:block;' +
                (reportsSelectMode ? 'opacity:0.85;' : '') + '">';

            if (reportsSelectMode) {
                html += '<span style="position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;' +
                    'background:' + (selected ? '#00c2ff' : 'rgba(0,0,0,0.55)') + ';border:1px solid #fff;' +
                    'color:#001018;font-size:14px;font-weight:bold;display:flex;align-items:center;justify-content:center;">' +
                    (selected ? '✓' : '') + '</span>';
            }

            if (item.caption) {
                html += '<span style="position:absolute;bottom:0;left:0;right:0;background:linear-gradient(transparent,rgba(0,0,0,0.85));color:#fff;font-size:10px;padding:12px 5px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + item.caption + '</span>';
            }
            html += '</div>';
        });

        html += '</div></div>';
    });

    gallery.innerHTML = html;
    observeReportImages(gallery);
}

window.setReportsFilter = function (mode) {
    window.reportsFilterMode = mode || 'all';
    if (reportsSelectMode) {
        reportsSelectMode = false;
        reportsSelected = new Set();
    }
    renderReports();
};

window.openReportViewer = function (id) {
    const item = reportsData.find(i => i.id === id);
    if (!item) return;

    let viewer = document.getElementById('rep-viewer');
    if (!viewer) {
        viewer = document.createElement('div');
        viewer.id = 'rep-viewer';
        document.body.appendChild(viewer);
    }

    viewer.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.95);z-index:10000;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:10px;';

    const tiles = Array.prototype.slice.call(
        document.querySelectorAll('#rep-gallery [onclick^="openReportViewer"]')
    );

    const list = tiles.map(function (tile) {
        const m = /openReportViewer\((\d+)\)/.exec(tile.getAttribute('onclick') || '');
        return m ? Number(m[1]) : null;
    }).filter(function (v) { return v !== null; });

    if (list.length && list.indexOf(Number(id)) !== -1) {
        window.__reportViewerList = list;
        window.__reportViewerIndex = list.indexOf(Number(id));
    } else {
        const all = reportsData.slice()
            .sort(function (a, b) { return b.id - a.id; })
            .map(function (i) { return i.id; });

        window.__reportViewerList = all;
        window.__reportViewerIndex = Math.max(0, all.indexOf(Number(id)));
    }

    if (!viewer.dataset.swipeBound) {
        viewer.dataset.swipeBound = '1';

        let startX = 0, startY = 0;

        viewer.addEventListener('touchstart', function (e) {
            const t = e.touches[0];
            startX = t.clientX;
            startY = t.clientY;
        }, { passive: true });

        viewer.addEventListener('touchend', function (e) {
            const t = e.changedTouches[0];
            const dx = t.clientX - startX;
            const dy = t.clientY - startY;

            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                showReportOffset(dx < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    renderReportViewerContent();
};

function renderReportViewerContent() {
    const viewer = document.getElementById('rep-viewer');
    if (!viewer) return;

    const list = window.__reportViewerList || [];
    const index = window.__reportViewerIndex || 0;
    const id = list[index];
    const item = reportsData.find(function (i) { return i.id === id; });

    if (!item) {
        closeReportViewer();
        return;
    }

    const hasPrev = index > 0;
    const hasNext = index < list.length - 1;
    const counter = (index + 1) + ' / ' + list.length;

    viewer.style.display = 'flex';
    viewer.innerHTML =
        '<div style="position:absolute;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<span style="color:#aaa;font-size:12px;">' +
                item.date + ' ' + (item.time || '') + ' · ' + counter +
            '</span>' +
            '<div style="display:flex;gap:6px;">' +
                '<button onclick="editReportCaption(' + item.id + ')" style="background:#222;border:1px solid #444;color:#ffd54a;border-radius:8px;padding:8px 10px;font-size:14px;cursor:pointer;">✏️</button>' +
                '<button onclick="downloadReportMedia(' + item.id + ')" style="background:#222;border:1px solid #444;color:#00c2ff;border-radius:8px;padding:8px 10px;font-size:14px;cursor:pointer;">⬇️</button>' +
                '<button onclick="deleteReportMedia(' + item.id + ')" style="background:#222;border:1px solid #444;color:#ff4444;border-radius:8px;padding:8px 10px;font-size:14px;cursor:pointer;">🗑</button>' +
                '<button onclick="closeReportViewer()" style="background:#222;border:1px solid #444;color:#fff;border-radius:8px;padding:8px 10px;font-size:14px;cursor:pointer;">✕</button>' +
            '</div>' +
        '</div>' +
        (hasPrev
            ? '<button onclick="showReportOffset(-1)" style="position:absolute;left:8px;top:50%;transform:translateY(-50%);width:40px;height:40px;border-radius:50%;background:rgba(0,0,0,.55);border:1px solid #444;color:#fff;font-size:22px;line-height:1;cursor:pointer;z-index:3;">‹</button>'
            : '') +
        (hasNext
            ? '<button onclick="showReportOffset(1)" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);width:40px;height:40px;border-radius:50%;background:rgba(0,0,0,.55);border:1px solid #444;color:#fff;font-size:22px;line-height:1;cursor:pointer;z-index:3;">›</button>'
            : '') +
        '<img src="' + ensureReportImage(item) + '" style="max-width:100%;max-height:80vh;border-radius:10px;object-fit:contain;">' +
        (item.caption
            ? '<div style="color:#ccc;font-size:14px;margin-top:12px;text-align:center;padding:0 15px;">' +
              escapeHtml(item.caption) + '</div>'
            : '');
}

window.showReportOffset = function (dir) {
    const list = window.__reportViewerList || [];
    const index = window.__reportViewerIndex || 0;
    const next = index + dir;

    if (next < 0 || next >= list.length) return;

    window.__reportViewerIndex = next;
    renderReportViewerContent();
};

window.editReportCaption = async function (id) {
    const item = reportsData.find(i => i.id === id);
    if (!item) return;

    const next = await window.alvPrompt('Подпись к фото:', item.caption || '', { title: 'Подпись' });
    if (next === null) return;

    item.caption = next.trim();
    persistReports();
    closeReportViewer();
    openReportViewer(id);
    renderReports();
    logStatus('Подпись обновлена');
};

window.closeReportViewer = function () {
    const viewer = document.getElementById('rep-viewer');
    if (viewer) { viewer.style.display = 'none'; viewer.innerHTML = ''; }
};

window.deleteReportMedia = async function (id) {
    if (!(await window.alvConfirm('Удалить этот файл из отчёта?', { title: 'Фотоотчёт', ok: 'Удалить' }))) return;
    var removedItem = reportsData.find(i => i.id === id);
    if (removedItem) deleteReportFile(removedItem);
    reportsData = reportsData.filter(i => i.id !== id);
    persistReports();
    closeReportViewer();
    renderReports();
    logStatus('🗑 Удалено из отчёта');
};

window.downloadReportMedia = function (id) {
    const item = reportsData.find(i => i.id === id);
    if (!item) return;
    const a = document.createElement('a');
    a.href = ensureReportImage(item);
    a.download = 'ALVENIMA_' + item.type + '_' + item.id + '.jpg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
};


/* ---------- PDF фотоотчётов ---------- */
function createReportsPdfHtml() {
    const dateStr = new Date().toLocaleDateString('ru-RU');
    const photos = reportsData.filter(i => i.type === 'photo');
    const photoData = {};
    photos.forEach(function (p) { photoData[p.id] = ensureReportImage(p); });
    const tree = {};
    photos.forEach(p => { if (!tree[p.date]) tree[p.date] = []; tree[p.date].push(p); });
    const dates = Object.keys(tree).sort((a, b) => {
        const f = s => s.split('.').reverse().join('-');
        return f(b).localeCompare(f(a));
    });

    function card(p, first) {
        return `<div class="pdf-photo-card"${first ? ' data-pdf-first="1"' : ''} style="page-break-inside:avoid;break-inside:avoid;border:1px solid #bbb;border-radius:4px;padding:6px;background:#fff;box-sizing:border-box;">
            <div style="height:170px;display:flex;align-items:center;justify-content:center;background:#f5f5f5;overflow:hidden;">
                <img src="${photoData[p.id] || ''}" style="max-width:100%;max-height:170px;object-fit:contain;">
            </div>
            <div style="font-size:12px;color:#555;margin-top:5px;">🕒 ${p.time || ''}</div>
            <div style="font-size:13px;font-weight:bold;margin-top:3px;">${p.caption || 'Без подписи'}</div>
        </div>`;
    }

    let bodyHtml = '';

    dates.forEach(date => {
        const items = tree[date].slice().sort((a, b) => a.id - b.id);
        let rows = '';

        for (let i = 0; i < items.length; i += 2) {
            const first = i === 0;

            rows += '<tr>';
            rows += `<td style="width:50%;vertical-align:top;padding:0;">${card(items[i], first)}</td>`;
            rows += `<td style="width:50%;vertical-align:top;padding:0;">${items[i + 1] ? card(items[i + 1], first) : ''}</td>`;
            rows += '</tr>';
        }

        bodyHtml += `<div class="pdf-date-section" style="margin-top:18px;">
            <div class="pdf-date-header" style="font-size:16px;font-weight:bold;color:#000;border-bottom:2px solid #000;padding-bottom:4px;margin-bottom:8px;">${date}</div>
            <table class="pdf-photo-table" style="width:100%;border-collapse:separate;border-spacing:6px;table-layout:fixed;">${rows}</table>
        </div>`;
    });

    const savedLogo = localStorage.getItem('my_logo');
    const logoHtml = savedLogo ? `<img src="${savedLogo}" style="max-height:60px;max-width:120px;object-fit:contain;">` : '';
    const companyStr = settings.company ? `<b>${settings.company}</b><br>` : '';
    const phoneStr = settings.phone ? `<br>Тел: ${settings.phone}` : '';

    return `<div style="font-family:'Times New Roman',Times,serif;color:#000;background:#fff;padding:30px;width:800px;box-sizing:border-box;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
            <div>
                <h1 style="margin:0;font-size:24px;text-transform:uppercase;">Фотоотчёт по ${reportModeWords().objGen}</h1>
                <p style="margin:5px 0 0 0;font-size:14px;color:#555;">Дата: ${dateStr}<br>${reportModeWords().obj}: ${currentObject}</p>
            </div>
            <div style="text-align:right;">${logoHtml}<p style="margin:0;font-size:14px;">${companyStr}${reportModeWords().performer}${phoneStr}</p></div>
        </div>
        ${bodyHtml}
    </div>`;
}

async function buildReportsPdf(ids) {
    if (!window.jspdf || !window.html2canvas) {
        window.alvAlert('Библиотеки для PDF не загружены.');
        return null;
    }

    let source = reportsData;
    if (Array.isArray(ids) && ids.length) {
        const selectedIds = new Set(ids.map(Number));
        source = reportsData.filter(function (i) { return selectedIds.has(Number(i.id)); });
    }

    if (source.length === 0) {
        window.alvAlert('Отчёт пуст — сначала добавьте фото.');
        return null;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const usableWidth = doc.internal.pageSize.getWidth() - margin * 2;

    const dateStr = new Date().toLocaleDateString('ru-RU');
    const photos = source.filter(function (i) { return i.type === 'photo'; });
    const photoData = {};
    photos.forEach(function (p) { photoData[p.id] = ensureReportImage(p); });
    const tree = {};

    photos.forEach(function (p) {
        if (!tree[p.date]) tree[p.date] = [];
        tree[p.date].push(p);
    });

    const dates = Object.keys(tree).sort(function (a, b) {
        const f = function (s) { return s.split('.').reverse().join('-'); };
        return f(b).localeCompare(f(a));
    });

    function photoCard(p, first) {
        return `<div class="pdf-photo-card"${first ? ' data-pdf-first="1"' : ''} style="page-break-inside:avoid;break-inside:avoid;border:1px solid #bbb;border-radius:4px;padding:6px;background:#fff;box-sizing:border-box;">
            <div style="height:170px;display:flex;align-items:center;justify-content:center;background:#f5f5f5;overflow:hidden;">
                <img src="${photoData[p.id] || ''}" style="max-width:100%;max-height:170px;object-fit:contain;">
            </div>
            <div style="font-size:12px;color:#555;margin-top:5px;">🕒 ${p.time || ''}</div>
            <div style="font-size:13px;font-weight:bold;margin-top:3px;">${p.caption || 'Без подписи'}</div>
        </div>`;
    }

    let bodyHtml = '';

    dates.forEach(function (date) {
        const items = tree[date].slice().sort(function (a, b) { return a.id - b.id; });
        let rows = '';

        for (let i = 0; i < items.length; i += 2) {
            const first = i === 0;

            rows += '<tr>';
            rows += `<td style="width:50%;vertical-align:top;padding:0;">${photoCard(items[i], first)}</td>`;
            rows += `<td style="width:50%;vertical-align:top;padding:0;">${items[i + 1] ? photoCard(items[i + 1], first) : ''}</td>`;
            rows += '</tr>';
        }

        bodyHtml += `<div class="pdf-date-section" style="margin-top:18px;">
            <div class="pdf-date-header" style="font-size:16px;font-weight:bold;color:#000;border-bottom:2px solid #000;padding-bottom:4px;margin-bottom:8px;">${date}</div>
            <table class="pdf-photo-table" style="width:100%;border-collapse:separate;border-spacing:6px;table-layout:fixed;">${rows}</table>
        </div>`;
    });

    const savedLogo = localStorage.getItem('my_logo');
    const logoHtml = savedLogo
        ? `<img src="${savedLogo}" style="max-height:60px;max-width:120px;object-fit:contain;">`
        : '';
    const companyStr = settings.company ? `<b>${settings.company}</b><br>` : '';
    const phoneStr = settings.phone ? `<br>Тел: ${settings.phone}` : '';

    const html = `<div style="font-family:'Times New Roman',Times,serif;color:#000;background:#fff;padding:30px;width:800px;box-sizing:border-box;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
            <div>
                <h1 style="margin:0;font-size:24px;text-transform:uppercase;">Фотоотчёт по ${reportModeWords().objGen}</h1>
                <p style="margin:5px 0 0 0;font-size:14px;color:#555;">Дата: ${dateStr}<br>${reportModeWords().obj}: ${currentObject}</p>
            </div>
            <div style="text-align:right;">${logoHtml}<p style="margin:0;font-size:14px;">${companyStr}${reportModeWords().performer}${phoneStr}</p></div>
        </div>
        ${bodyHtml}
    </div>`;

    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    tempDiv.style.top = '0px';
    tempDiv.style.width = '800px';
    tempDiv.style.backgroundColor = '#ffffff';
    tempDiv.innerHTML = html;
    document.body.appendChild(tempDiv);

    function waitForImages(root) {
        const imgs = Array.from(root.querySelectorAll('img'));

        return Promise.all(imgs.map(function (img) {
            if (img.complete) return Promise.resolve();

            return new Promise(function (resolve) {
                img.onload = resolve;
                img.onerror = resolve;
            });
        }));
    }

    function findPhotoBlocks(root) {
        const imgs = Array.from(root.querySelectorAll('img'));
        const blocks = [];
        const seen = [];

        imgs.forEach(function (img) {
            const card = img.closest('.pdf-photo-card');
            if (!card || card === root || seen.indexOf(card) !== -1) return;
            seen.push(card);

            let topEl = card;

            if (card.getAttribute('data-pdf-first') === '1') {
                const section = card.closest('.pdf-date-section');
                const header = section && section.querySelector('.pdf-date-header');
                if (header) topEl = header;
            }

            blocks.push({ card: card, topEl: topEl });
        });

        return blocks;
    }

    try {
        logStatus('PDF: формирую фотоотчёт, ждите...');

        await waitForImages(tempDiv);

        const canvas = await html2canvas(tempDiv, {
            scale: 2,
            backgroundColor: '#ffffff'
        });

        const pxPerMm = canvas.width / usableWidth;
        const pageContentHeightPx = (pageHeight - margin * 2) * pxPerMm;

        const scaleX = canvas.width / tempDiv.offsetWidth;
        const rootRect = tempDiv.getBoundingClientRect();

        const blocks = findPhotoBlocks(tempDiv).map(function (item) {
            const cardRect = item.card.getBoundingClientRect();
            const topRect = item.topEl.getBoundingClientRect();

            return {
                top: (topRect.top - rootRect.top) * scaleX,
                cardTop: (cardRect.top - rootRect.top) * scaleX,
                bottom: (cardRect.bottom - rootRect.top) * scaleX
            };
        }).filter(function (block) {
            return block.bottom > 0 && block.top < canvas.height;
        }).sort(function (a, b) {
            return a.top - b.top;
        });

        if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);

        let renderedHeight = 0;
        let pageIndex = 0;

        while (renderedHeight < canvas.height - 1) {
            let sliceHeight = Math.min(pageContentHeightPx, canvas.height - renderedHeight);
            const pageBottom = renderedHeight + sliceHeight;

            const crossing = blocks.find(function (block) {
                return block.top < pageBottom - 1 && block.bottom > pageBottom + 1;
            });

            if (crossing) {
                let safeBottom = crossing.top - 1;

                if (safeBottom <= renderedHeight + 1) {
                    safeBottom = crossing.cardTop - 1;
                }

                if (safeBottom > renderedHeight + 1) {
                    sliceHeight = safeBottom - renderedHeight;
                }
            }

            if (sliceHeight < 1) {
                sliceHeight = Math.min(pageContentHeightPx, canvas.height - renderedHeight);
            }

            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = Math.max(1, Math.round(sliceHeight));

            const ctx = sliceCanvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(
                canvas,
                0,
                Math.round(renderedHeight),
                canvas.width,
                Math.round(sliceHeight),
                0,
                0,
                canvas.width,
                Math.round(sliceHeight)
            );

            const imgData = sliceCanvas.toDataURL('image/jpeg', 0.9);

            if (pageIndex > 0) doc.addPage();

            doc.addImage(
                imgData,
                'JPEG',
                margin,
                margin,
                usableWidth,
                sliceHeight / pxPerMm
            );

            renderedHeight += sliceHeight;
            pageIndex++;
        }

        return { base64: doc.output('datauristring'), doc };
    } catch (error) {
        console.error('PDF error:', error);
        window.alvAlert('Ошибка PDF: ' + (error && error.message ? error.message : error));
        return null;
    } finally {
        if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);
    }
}

window.exportReportsPDF = async function (ids) {
    const chosen = Array.isArray(ids) ? ids : (reportsSelected.size ? Array.from(reportsSelected) : null);
    const result = await buildReportsPdf(chosen);
    if (!result) return;
    if (window.AndroidApp && window.AndroidApp.savePdfAndOpen) window.AndroidApp.savePdfAndOpen(result.base64);
    else if (window.AndroidApp && window.AndroidApp.savePdf) window.AndroidApp.savePdf(String(result.base64).indexOf(',') >= 0 ? String(result.base64).split(',')[1] : result.base64);
    else result.doc.save('Фотоотчёт_' + Date.now() + '.pdf');
    logStatus('✅ Фотоотчёт сохранён в PDF');
    speak('Сохранено');
};

async function sendPhotosReport(ids) {
    if (!(window.AndroidApp && window.AndroidApp.sharePdf)) { window.alvAlert('Отправка фото недоступна'); return; }

    const chosen = Array.isArray(ids) ? ids.map(Number) : Array.from(reportsSelected);

    if (!chosen.length) {
        reportsSelectMode = true;
        renderReports();
        statusDiv.innerText = 'Выберите фото для отправки.';
        speak('Выберите фото');
        return;
    }

    const result = await buildReportsPdf(chosen);
    if (!result) return;
    logStatus('📤 Открываю меню отправки фотоотчёта...');
    window.AndroidApp.sharePdf(result.base64);
}

window.sendSelectedReports = function () {
    if (!reportsSelected.size) {
        reportsSelectMode = true;
        renderReports();
        statusDiv.innerText = 'Выберите фото для отправки.';
        speak('Выберите фото');
        return;
    }
    sendPhotosReport(Array.from(reportsSelected));
};

window.saveSelectedReports = function () {
    if (!reportsSelected.size) {
        reportsSelectMode = true;
        renderReports();
        statusDiv.innerText = 'Выберите фото для PDF.';
        speak('Выберите фото');
        return;
    }
    exportReportsPDF(Array.from(reportsSelected));
};

/* ---------- Справочник работ ---------- */
function loadPriceWorks() {
    const raw = JSON.parse(localStorage.getItem(getStorageKey('price_works'))) || [];
    let est = [];
    try {
        est = JSON.parse(localStorage.getItem(getStorageKey('estimate'))) || [];
        if (!Array.isArray(est)) est = [];
    } catch (e) { est = []; }

    priceWorks = Array.isArray(raw) ? raw.map(function (w) {
        let section = String(w.section || '').trim();
        if (!section) {
            const name = String(w.name || '').trim().toLowerCase();
            const found = est.find(function (i) {
                return String(i.name || '').trim().toLowerCase() === name &&
                    String(i.section || '').trim();
            });
            if (found) section = String(found.section).trim();
        }
        return Object.assign({}, w, { section: section });
    }) : [];
}
function persistPriceWorks() {
    localStorage.setItem(getStorageKey('price_works'), JSON.stringify(priceWorks));
}
window.addPriceWork = function () {
    const name  = document.getElementById('pw-name').value.trim();
    const price = parseFloat(document.getElementById('pw-price').value);
    const unitEl = document.getElementById('pw-unit');
    const unit = unitEl ? unitEl.value : 'шт.';
    if (!name) { logStatus('❌ Введите название работы'); return; }
    if (isNaN(price) || price < 0) { logStatus('❌ Введите корректную цену'); return; }
    const sectionEl = document.getElementById('pw-section');
    const section = sectionEl ? String(sectionEl.value || '').trim() : '';
    const existing = priceWorks.find(w => w.name.toLowerCase() === name.toLowerCase());
    if (existing) {
        existing.price = price;
        existing.unit = unit;
        if (section) existing.section = section;
        logStatus('✅ Цена обновлена');
    } else {
        priceWorks.push({ id: 'pw_' + Date.now(), name, price, unit, section });
        logStatus('✅ Работа добавлена');
    }
    persistPriceWorks();
    renderPriceWorks();
    document.getElementById('pw-name').value = '';
    document.getElementById('pw-price').value = '';
};
window.deletePriceWork = async function (id) {
    if (!(await window.alvConfirm('Удалить эту работу из базы?', { title: 'Справочник работ', ok: 'Удалить' }))) return;
    priceWorks = priceWorks.filter(w => w.id !== id);
    persistPriceWorks();
    renderPriceWorks();
    logStatus('🗑 Работа удалена');
};
window.openWorksRef = function () {
    const modal = document.getElementById('works-modal');
    if (!modal) return;
    worksRefQuery = '';
    const search = document.getElementById('works-ref-search');
    if (search) search.value = '';
    modal.style.display = 'flex';
    renderPriceWorks();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
};

window.closeWorksRef = function () {
    const modal = document.getElementById('works-modal');
    if (modal) modal.style.display = 'none';
};

window.filterWorksRef = function (value) {
    worksRefQuery = String(value || '').trim().toLowerCase();
    renderPriceWorks();
};

function renderPriceWorks() {
    const container = document.getElementById('price-works-list');
    if (!container) return;

    const q = worksRefQuery;
    const list = q
        ? priceWorks.filter(function (w) { return String(w.name || '').toLowerCase().indexOf(q) !== -1; })
        : priceWorks;

    if (list.length === 0) {
        container.innerHTML = '<p style="color:#666;text-align:center;">' +
            (q ? 'Ничего не найдено.' : 'В базе пока нет работ.') + '</p>';
        return;
    }

    function escHtml(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
    function jsArg(v) {
        return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    }

    const groups = [];
    const byName = {};
    list.forEach(function (w) {
        const section = String(w.section || '').trim() || 'Без раздела';
        if (!byName[section]) {
            byName[section] = { name: section, items: [] };
            groups.push(byName[section]);
        }
        byName[section].items.push(w);
    });
    groups.sort(function (a, b) {
        if (a.name === 'Без раздела') return 1;
        if (b.name === 'Без раздела') return -1;
        return a.name.localeCompare(b.name, 'ru');
    });

    container.innerHTML = groups.map(function (g) {
        const title = '<div style="margin:14px 0 8px;padding:8px 10px;background:#151515;border-left:3px solid #00ff88;' +
            'border-radius:6px;color:#00ff88;font-size:13px;font-weight:700;">' + escHtml(g.name) + '</div>';
        const items = g.items.map(function (w) {
            return `<div class="estimate-item" style="margin-bottom:8px;padding:12px;cursor:pointer;" onclick="applyWorkFromBase('${jsArg(w.name)}', ${Number(w.price) || 0}, '${jsArg(w.unit || '')}', '${jsArg(w.section || '')}')">
                <div class="item-info">
                    <div class="item-name" style="font-size:14px;">${escHtml(w.name)}</div>
                    <div class="item-details" style="font-size:12px;">${escHtml(w.price)} ${currencySymbol()}${w.unit ? ' / ' + escHtml(w.unit) : ''}</div>
                </div>
                <button class="delete-item-btn" onclick="event.stopPropagation(); deletePriceWork('${jsArg(w.id)}')">✕</button>
            </div>`;
        }).join('');
        return title + items;
    }).join('');
}

/* ---------- Справочник материалов ---------- */
function loadPriceMaterials() {
    const raw = JSON.parse(localStorage.getItem(getStorageKey('price_materials'))) || [];
    let wh = [];
    try {
        wh = JSON.parse(localStorage.getItem(getStorageKey('warehouse'))) || [];
        if (!Array.isArray(wh)) wh = [];
    } catch (e) { wh = []; }

    priceMaterials = (Array.isArray(raw) ? raw : []).map(function (m) {
        let category = String(m.category || '').trim();
        let salePrice = Number(m.salePrice) || 0;

        if (!category || !salePrice) {
            const name = String(m.name || '').trim().toLowerCase();
            const found = wh.find(function (i) {
                return String(i.name || '').trim().toLowerCase() === name;
            });
            if (found) {
                if (!category) category = String(found.category || '').trim();
                if (!salePrice) salePrice = Number(found.price) || 0;
            }
        }

        return Object.assign({}, m, { category: category, salePrice: salePrice });
    });
}
function persistPriceMaterials() {
    localStorage.setItem(getStorageKey('price_materials'), JSON.stringify(priceMaterials));
}

window.savePriceMaterialFromWarehouse = function (name, price, unit, salePrice, age18) {
    const cleanName = String(name || '').trim();
    const value = Number(price);
    const sale = Number(salePrice);

    if (!cleanName || !(value > 0)) return;
    loadPriceMaterials();
    if (typeof priceMaterials === 'undefined' || !Array.isArray(priceMaterials)) return;

    const key = cleanName.toLowerCase();
    const existing = priceMaterials.find(function (m) {
        return String(m.name || '').trim().toLowerCase() === key;
    });

    if (existing) {
        existing.price = value;
        if (unit) existing.unit = unit;
        if (sale > 0) existing.salePrice = sale;
        if (age18 != null) existing.age18 = !!age18;
    } else {
        priceMaterials.push({
            id: 'pm_' + Date.now(),
            name: cleanName,
            price: value,
            unit: unit || 'шт.',
            salePrice: sale > 0 ? sale : 0,
            age18: !!age18
        });
    }

    persistPriceMaterials();
    if (typeof renderPriceMaterials === 'function') renderPriceMaterials();
};
window.addPriceMaterial = async function () {
    if (typeof window.alvOwnerCheck === 'function' && !(await window.alvOwnerCheck())) return;
    loadPriceMaterials();
    const name  = document.getElementById('pm-name').value.trim();
    const price = parseFloat(document.getElementById('pm-price').value);
    const unit  = document.getElementById('pm-unit').value;
    const saleEl = document.getElementById('pm-sale-price');
    const sale  = saleEl ? (parseFloat(saleEl.value) || 0) : 0;
    const catEl = document.getElementById('pm-category');
    const category = catEl ? catEl.value.trim() : '';
    if (!name) { logStatus('❌ Введите название материала'); return; }
    if (isNaN(price) || price < 0) { logStatus('❌ Введите корректную цену'); return; }
    const existing = priceMaterials.find(m => m.name.toLowerCase() === name.toLowerCase());
    if (existing) {
        existing.price = price; existing.unit = unit;
        if (category) existing.category = category;
        if (sale > 0) existing.salePrice = sale;
        logStatus('✅ Цена обновлена');
    } else {
        priceMaterials.push({ id: 'pm_' + Date.now(), name, price, unit, salePrice: sale, category: category });
        logStatus('✅ Материал добавлен');
    }
    persistPriceMaterials();
    renderPriceMaterials();
    document.getElementById('pm-name').value = '';
    document.getElementById('pm-price').value = '';
    if (saleEl) saleEl.value = '';
    if (catEl) catEl.value = '';
};
window.deletePriceMaterial = async function (id) {
    if (typeof window.alvOwnerCheck === 'function' && !(await window.alvOwnerCheck())) return;
    if (!(await window.alvConfirm('Удалить этот материал из базы?', { title: 'Справочник материалов', ok: 'Удалить' }))) return;
    loadPriceMaterials();
    priceMaterials = priceMaterials.filter(m => m.id !== id);
    persistPriceMaterials();
    renderPriceMaterials();
    logStatus('🗑 Материал удален');
};
/* В модалке справочника было одно поле «Цена». Добавляем второе —
   продажную цену, чтобы было видно, какая цена закупочная, а какая продажная. */
function ensurePriceSaleField() {
    const price = document.getElementById('pm-price');
    if (!price) return;

    const wrap = price.closest('.input-wrapper');
    if (wrap) {
        const lb = wrap.querySelector('label');
        if (lb && !lb.dataset.alvPriceLabel) {
            lb.textContent = 'Закупочная цена';
            lb.dataset.alvPriceLabel = '1';
        }
    }

    const nameInput = document.getElementById('pm-name');
    const nameWrap = nameInput ? nameInput.closest('.input-wrapper') : null;
    let catInput = document.getElementById('pm-category');

    if (nameWrap && !catInput) {
        const catBox = document.createElement('div');
        catBox.className = 'input-wrapper';
        catBox.style.marginTop = '10px';
        catBox.style.position = 'relative';
        catBox.innerHTML =
            '<input type="text" id="pm-category" placeholder=" " autocomplete="off" style="padding-right:50px;">' +
            '<label>Категория</label>' +
            '<button type="button" id="pm-category-btn" aria-label="Показать категории" ' +
            'style="position:absolute;right:2px;top:50%;transform:translateY(-50%);width:44px;height:44px;' +
            'border:none;background:transparent;color:#b8c3cb;font-size:20px;cursor:pointer;">▾</button>' +
            '<div id="pm-category-menu" style="display:none;position:absolute;left:0;right:0;top:100%;' +
            'margin-top:4px;background:#151515;border:1px solid #2e4a5a;border-radius:10px;' +
            'max-height:180px;overflow:auto;z-index:20;"></div>';
        nameWrap.parentNode.insertBefore(catBox, nameWrap.nextSibling);
        catInput = document.getElementById('pm-category');
    }

    const oldDatalist = document.getElementById('pm-category-list');
    if (oldDatalist) oldDatalist.remove();

    function openCategoryMenu() {
        const menu = document.getElementById('pm-category-menu');
        const input = document.getElementById('pm-category');
        if (!menu || !input) return;

        if (menu.style.display === 'block') { menu.style.display = 'none'; return; }

        const cats = {};
        (Array.isArray(priceMaterials) ? priceMaterials : []).forEach(function (m) {
            const c = String(m.category || '').trim();
            if (c) cats[c] = 1;
        });
        try {
            JSON.parse(localStorage.getItem(getStorageKey('warehouse')) || '[]').forEach(function (i) {
                const c = String((i && i.category) || '').trim();
                if (c) cats[c] = 1;
            });
        } catch (e) {}

        const list = Object.keys(cats).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
        if (list.length) {
            menu.innerHTML = list.map(function (c) {
                const safe = String(c).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
                return '<div data-cat="' + safe + '" style="padding:11px 12px;font-size:13px;color:#dfe8ee;' +
                    'cursor:pointer;border-bottom:1px solid #1e262c;">' + safe + '</div>';
            }).join('');
        } else {
            menu.innerHTML = '<div style="padding:11px 12px;font-size:12px;color:#7d8a94;">' +
                'Пока нет категорий — введите свою</div>';
        }
        menu.style.display = 'block';
        menu.querySelectorAll('[data-cat]').forEach(function (el) {
            el.onclick = function () {
                input.value = el.getAttribute('data-cat');
                menu.style.display = 'none';
            };
        });
    }

    const catBtn = document.getElementById('pm-category-btn');
    if (catBtn && !catBtn.dataset.bound) {
        catBtn.dataset.bound = '1';
        catBtn.onclick = function (e) {
            e.preventDefault();
            e.stopPropagation();
            openCategoryMenu();
        };
    }

    if (!window.__alvCatOutsideBound) {
        window.__alvCatOutsideBound = true;
        document.addEventListener('click', function (e) {
            const menu = document.getElementById('pm-category-menu');
            if (!menu) return;
            const box = menu.parentNode;
            if (box && box.contains(e.target)) return;
            menu.style.display = 'none';
        });
    }

    if (document.getElementById('pm-sale-price')) return;

    const card = document.querySelector('#materials-modal .form-card');
    if (!card || !wrap) return;

    const box = document.createElement('div');
    box.className = 'input-wrapper';
    box.style.marginTop = '10px';
    box.innerHTML = '<input type="number" id="pm-sale-price" placeholder=" " inputmode="decimal" step="any">' +
        '<label>Продажная цена</label>';

    const row = wrap.parentNode;
    if (row && row.parentNode === card) card.insertBefore(box, row.nextSibling);
    else card.appendChild(box);
}

window.openMaterialsRef = function () {
    relabelMaterialsUI();
    const modal = document.getElementById('materials-modal');
    if (!modal) return;
    materialsRefQuery = '';
    const search = document.getElementById('materials-ref-search');
    if (search) search.value = '';
    loadPriceMaterials();
    ensurePriceSaleField();
    modal.style.display = 'flex';
    renderPriceMaterials();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
};

window.closeMaterialsRef = function () {
    const modal = document.getElementById('materials-modal');
    if (modal) modal.style.display = 'none';
};

window.filterMaterialsRef = function (value) {
    materialsRefQuery = String(value || '').trim().toLowerCase();
    renderPriceMaterials();
};

function renderPriceMaterials() {
    const container = document.getElementById('price-materials-list');
    if (!container) return;

    const q = materialsRefQuery;
    const list = q
        ? priceMaterials.filter(function (m) { return String(m.name || '').toLowerCase().indexOf(q) !== -1; })
        : priceMaterials;

    if (list.length === 0) {
        container.innerHTML = '<p style="color:#666;text-align:center;">' +
            (q ? 'Ничего не найдено.' : 'В базе пока нет материалов.') + '</p>';
        return;
    }

    function escHtml(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
    function jsArg(v) {
        return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    }

    const groups = [];
    const byName = {};
    list.forEach(function (m) {
        const category = String(m.category || '').trim() || 'Без категории';
        if (!byName[category]) {
            byName[category] = { name: category, items: [] };
            groups.push(byName[category]);
        }
        byName[category].items.push(m);
    });
    groups.sort(function (a, b) {
        if (a.name === 'Без категории') return 1;
        if (b.name === 'Без категории') return -1;
        return a.name.localeCompare(b.name, 'ru');
    });

    container.innerHTML = groups.map(function (g) {
        const title = '<div style="margin:14px 0 8px;padding:8px 10px;background:#151515;border-left:3px solid #00ff88;' +
            'border-radius:6px;color:#00ff88;font-size:13px;font-weight:700;">' + escHtml(g.name) + '</div>';
        const items = g.items.map(function (m) {
            const sale = Number(m.salePrice) || 0;
            const saleText = (sale > 0 ? ' · продажа ' + sale + ' ' + currencySymbol() : '') + (m.age18 ? ' · 18+' : '');
            return `<div class="estimate-item" style="margin-bottom:8px;padding:12px;cursor:pointer;" onclick="applyMaterialFromBase('${jsArg(m.name)}', ${Number(m.price) || 0}, '${jsArg(m.unit)}', ${sale}, '${jsArg(m.category || '')}')">
                <div class="item-info">
                    <div class="item-name" style="font-size:14px;">${escHtml(m.name)}</div>
                    <div class="item-details" style="font-size:12px;">${escHtml(m.price)} ${currencySymbol()} / ${escHtml(m.unit)}${saleText}</div>
                </div>
                <button class="delete-item-btn" onclick="event.stopPropagation(); deletePriceMaterial('${jsArg(m.id)}')">✕</button>
            </div>`;
        }).join('');
        return title + items;
    }).join('');
}

window.applyMaterialFromBase = function (name, price, unit, salePrice, category) {
    const nameEl = document.getElementById('wh-name');
    if (nameEl) nameEl.value = name;

    const priceEl = document.getElementById('wh-buy-price');
    if (priceEl) priceEl.value = price;

    const saleEl = document.getElementById('wh-price');
    if (saleEl) saleEl.value = Number(salePrice) > 0 ? salePrice : '';

    try {
        const ageRow = (typeof priceMaterials !== 'undefined' ? priceMaterials : []).find(function (m) {
            return String(m.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase();
        });
        const ageBox = document.getElementById('wh-age18');
        if (ageBox) { ageBox.checked = !!(ageRow && ageRow.age18); delete ageBox.dataset.whAgeTouched; }
    } catch (e) {}

    if (category) {
        const catEl = document.getElementById('wh-category');
        if (catEl) {
            const value = String(category);
            if (!Array.prototype.some.call(catEl.options, function (o) { return o.value === value; })) {
                const opt = document.createElement('option');
                opt.value = value;
                opt.textContent = value;
                catEl.appendChild(opt);
            }
            catEl.value = value;
        }
    }

    const unitSel = document.getElementById('wh-unit');
    if (unitSel) {
        const value = String(unit || '');
        if (value && !Array.prototype.some.call(unitSel.options, function (o) { return o.value === value; })) {
            const opt = document.createElement('option');
            opt.value = value;
            opt.textContent = value;
            unitSel.appendChild(opt);
        }
        if (value) unitSel.value = value;
    }

    closeMaterialsRef();
    const qty = document.getElementById('wh-qty');
    if (qty) qty.focus();
    logStatus('Выбрано из базы: ' + name + ' (' + price + ' ' + currencySymbol() + '/' + unit + ')');
};

/* ---------- Автоподстановка из базы (смета) ---------- */
window.onWorkNameInput = function () {
    const val = document.getElementById('work-name').value.trim().toLowerCase();
    const dd  = document.getElementById('work-name-suggestions');
    if (!dd) return;
    if (val.length < 2) { dd.classList.add('hidden'); return; }
    const matches = priceWorks.filter(w => w.name.toLowerCase().includes(val)).slice(0, 5);
    if (matches.length === 0) { dd.classList.add('hidden'); return; }
    dd.innerHTML = matches.map(w =>
        `<div onclick="applyWorkFromBase('${w.name.replace(/'/g, "\\'")}', ${w.price}, '${w.unit || ''}', '${(w.section || '').replace(/'/g, "\\'")}')"
              style="padding:10px 15px;border-bottom:1px solid #222;cursor:pointer;color:#fff;font-size:14px;">
            ${w.name} <span style="color:#888;font-size:12px;">— ${w.section ? w.section + ' · ' : ''}${w.price} ${currencySymbol()}${w.unit ? '/' + w.unit : ''}</span>
        </div>`
    ).join('');
    dd.classList.remove('hidden');
};

window.applyWorkFromBase = function (name, price, unit, section) {
    document.getElementById('work-name').value = name;
    document.getElementById('work-price').value = price;

    if (!section && typeof priceWorks !== 'undefined' && Array.isArray(priceWorks)) {
        const found = priceWorks.find(function (w) {
            return String(w.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase();
        });
        if (found && found.section) section = found.section;
    }
    if (section) {
        const secEl = document.getElementById('work-section');
        if (secEl) secEl.value = section;
    }

    if (unit) {
        const unitSelect = document.getElementById('work-unit');
        setEstimateUnit(unitSelect, unit);
    }

    const dd = document.getElementById('work-name-suggestions');
    if (dd) dd.classList.add('hidden');
    closeWorksRef();
    document.getElementById('work-qty').focus();
    logStatus(`Выбрано из базы: ${name} (${price} ${currencySymbol()}${unit ? '/' + unit : ''})`);
};

/* ---------- Шпаргалка по голосовым командам ---------- */
const VOICE_HELP_SCREENS = {
    home: 'Главная',
    objects: 'Объекты',
    warehouse: 'Склад',
    smeta: 'Смета',
    finance: 'Финансы',
    diary: 'Дневник',
    reminders: 'Напоминания',
    reports: 'Фотоотчёт',
    settings: 'Настройки'
};

const VOICE_HELP = {
    common: [
        ['Открой склад', 'перейти на склад'],
        ['Открой смету', 'перейти в смету'],
        ['Открой финансы', 'перейти в финансы'],
        ['Назад', 'на главную'],
        ['Помощь', 'открыть эту шпаргалку']
    ],
    warehouse: [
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
    ],
    smeta: [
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
    ],
    finance: [
        ['Аванс Ивану 5000', 'записать аванс (только на экране финансов)'],
        ['Добавь расход 5000 на материалы', 'записать расход'],
        ['Добавь приход 10000 от заказчика', 'записать доход'],
        ['Покажи расходы', 'фильтр расходов'],
        ['Покажи доходы', 'фильтр доходов'],
        ['Сколько я потратил за сегодня', 'озвучит расход и приход за период'],
        ['Сколько я заработал за месяц', 'озвучит приход и расход за период'],
        ['Удали последнюю', 'удалить последнюю запись, спросит']
    ],
    diary: [
        ['Запиши в дневник залили стяжку', 'добавить запись'],
        ['Покажи дневник', 'открыть записи'],
        ['Удали последнюю', 'удалить последнюю запись, спросит']
    ],
    reminders: [
        ['Напомни завтра в 10 позвонить заказчику', 'создать напоминание'],
        ['Покажи напоминания', 'открыть список'],
        ['Удали последнее напоминание', 'удалить последнее добавленное, спросит']
    ],
    reports: [
        ['Сними фото', 'открыть камеру'],
        ['Добавь из галереи', 'выбрать фото из памяти'],
        ['Покажи за сегодня', 'фильтр за сегодня'],
        ['Покажи последнее фото', 'открыть последний снимок'],
        ['Следующее / Предыдущее', 'листать фото в просмотре'],
        ['Сколько фото', 'количество фото'],
        ['Отправь новые фото', 'отправить появившиеся после прошлой отправки'],
        ['Отправь фотоотчёт', 'поделиться PDF, спросит'],
        ['Сохрани фотоотчёт', 'сохранить PDF']
    ],
    settings: [
        ['Открой настройки', 'перейти в настройки'],
        ['Разблокируй карманный режим', 'выключить блокировку экрана'],
        ['Помощь', 'показать команды']
    ],
    objects: [
        ['Создай объект Дача', 'новый объект, спросит подтверждение'],
        ['Открой объект Дача', 'переключить объект'],
        ['Покажи объекты', 'список объектов'],
        ['Личный режим', 'открыть личный блок']
    ],
    home: [
        ['Открой склад', 'перейти на склад'],
        ['Открой смету', 'перейти в смету'],
        ['Открой финансы', 'перейти в финансы'],
        ['Открой дневник', 'перейти в дневник'],
        ['Открой фотоотчёт', 'перейти к фото']
    ]
};

function voiceHelpSection(title, items) {
    if (!items || !items.length) return '';

    let html = '<div style="margin-bottom:16px;">';
    html += '<div style="color:#00c2ff;font-size:11px;font-weight:bold;letter-spacing:0.8px;margin-bottom:6px;">' +
        escapeHtml(String(title).toUpperCase()) + '</div>';

    items.forEach(function (item) {
        html += '<div style="padding:8px 0;border-bottom:1px solid #1e1e1e;">';
        html += '<div style="color:#e8e8e8;font-size:14px;">' + escapeHtml(item[0]) + '</div>';
        if (item[1]) {
            html += '<div style="color:#8a8a8a;font-size:12px;margin-top:2px;">' + escapeHtml(item[1]) + '</div>';
        }
        html += '</div>';
    });

    return html + '</div>';
}

function openVoiceHelp() {
    const modal = document.getElementById('voice-help-modal');
    const title = document.getElementById('voice-help-title');
    const list = document.getElementById('voice-help-list');
    if (!modal || !list) return;

    const view = (typeof currentView !== 'undefined' && currentView) ? currentView : 'home';
    const screen = VOICE_HELP_SCREENS[view] || 'Экран';

    if (title) title.textContent = 'Команды: ' + screen;

    let html = '';
    html += voiceHelpSection('Как пользоваться', [
        ['Скажи «Помощь»', 'открыть эту шпаргалку'],
        ['Перед удалением', 'приложение спросит «Да» или «Нет»']
    ]);
    html += voiceHelpSection(screen, VOICE_HELP[view] || VOICE_HELP.home);
    html += voiceHelpSection('Общие', VOICE_HELP.common);
    list.innerHTML = html;

    modal.style.display = 'flex';
}

function closeVoiceHelp() {
    const modal = document.getElementById('voice-help-modal');
    if (modal) modal.style.display = 'none';
}

window.openVoiceHelp = openVoiceHelp;
window.closeVoiceHelp = closeVoiceHelp;

window.toggleSmetaMenu = function (event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('smeta-menu');
    if (menu) menu.classList.toggle('hidden');
    const whMenu = document.getElementById('wh-menu');
    if (whMenu) whMenu.classList.add('hidden');
    const repMenu = document.getElementById('reports-menu');
    if (repMenu) repMenu.classList.add('hidden');
};

window.toggleWhMenu = function (event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('wh-menu');
    if (menu) menu.classList.toggle('hidden');
    const smetaMenu = document.getElementById('smeta-menu');
    if (smetaMenu) smetaMenu.classList.add('hidden');
    const repMenu = document.getElementById('reports-menu');
    if (repMenu) repMenu.classList.add('hidden');
};

document.addEventListener('click', function () {
    const menu = document.getElementById('smeta-menu');
    if (menu && !menu.classList.contains('hidden')) menu.classList.add('hidden');
    const whMenu = document.getElementById('wh-menu');
    if (whMenu && !whMenu.classList.contains('hidden')) whMenu.classList.add('hidden');
    const repMenu = document.getElementById('reports-menu');
    if (repMenu && !repMenu.classList.contains('hidden')) repMenu.classList.add('hidden');
});

window.clearWorkForm = function () {
    ['work-name', 'work-qty', 'work-price'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const unit = document.getElementById('work-unit');
    if (unit) unit.selectedIndex = 0;

    const dd = document.getElementById('work-name-suggestions');
    if (dd) dd.classList.add('hidden');

    const menu = document.getElementById('smeta-menu');
    if (menu) menu.classList.add('hidden');
};

window.clearEstimateObject = async function () {
    if (!(await window.alvConfirm('Удалить все позиции и разделы сметы этого объекта?', { title: 'Смета', ok: 'Удалить' }))) return;

    currentEstimate = [];
    localStorage.setItem(getStorageKey('estimate'), '[]');

    if (typeof saveEstimateSections === 'function') saveEstimateSections([]);
    if (typeof renderEstimateSections === 'function') renderEstimateSections();
    if (typeof renderEstimate === 'function') renderEstimate();
    if (typeof updateStats === 'function') updateStats();

    const menu = document.getElementById('smeta-menu');
    if (menu) menu.classList.add('hidden');

    statusDiv.innerText = 'Смета очищена';
    speak('Смета очищена');
};

window.clearWarehouseForm = function () {
    if (typeof cancelEditWarehouse === 'function') cancelEditWarehouse();

    const cat = document.getElementById('wh-category');
    if (cat) cat.value = 'Без категории';

    const menu = document.getElementById('wh-menu');
    if (menu) menu.classList.add('hidden');

    statusDiv.innerText = 'Поля склада очищены';
    setTimeout(function () { statusDiv.innerText = ''; }, 1500);
};

/* ---------- Статистика на главной ---------- */
function updateStats() {
    const b = getMainBalances();
    const formatMoney = n => n.toLocaleString('ru-RU') + ' ' + currencySymbol();

    const set = (id, val, color) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = val;
        if (color) el.style.color = color;
    };

    set('stat-plan',        formatMoney(b.work),       b.work < 0 ? '#ff5252' : '#00ff88');
    set('stat-work-out',    formatMoney(b.outPlan),    b.outPlan < 0 ? '#ff5252' : '#2ea8ff');
    set('stat-work-profit', formatMoney(b.profitPlan), b.profitPlan < 0 ? '#ff5252' : '#ffd54a');
    set('stat-mat-in',      formatMoney(b.matIn),      b.matIn < 0 ? '#ff5252' : '#00ff88');
    set('stat-mat-out',     formatMoney(b.matOut),     b.matOut < 0 ? '#ff5252' : '#2ea8ff');
    set('stat-mat-profit',  formatMoney(b.matProfit),  b.matProfit < 0 ? '#ff5252' : '#ffd54a');
}

/* ---------- Свайпы ---------- */
const swipeViews = ['home', 'smeta', 'finance', 'diary', 'reminders', 'warehouse'];
let touchStartX = 0, touchStartY = 0, touchEndX = 0, touchEndY = 0;

document.addEventListener('touchstart', e => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, { passive: true });

document.addEventListener('touchend', e => {
    touchEndX = e.changedTouches[0].screenX;
    touchEndY = e.changedTouches[0].screenY;
    handleSwipeGesture();
}, { passive: true });

function handleSwipeGesture() {
    if (dragLock) return;
    if (currentMicMode === 'splash' || currentMicMode === 'objects') return;
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 50) {
        const currentIndex = swipeViews.indexOf(currentMicMode);
        if (currentIndex === -1) return;
        let targetViewId = null, animationClass = '';
        if (diffX > 0) {
            if (currentIndex > 0) { targetViewId = swipeViews[currentIndex - 1]; animationClass = 'slide-in-left'; }
            else                  { targetViewId = 'objects';                    animationClass = 'slide-in-left'; }
        } else {
            if (currentIndex < swipeViews.length - 1) { targetViewId = swipeViews[currentIndex + 1]; animationClass = 'slide-in-right'; }
        }
        if (targetViewId) {
            switchView(targetViewId);
            const newViewElement = document.getElementById('view-' + targetViewId);
            if (newViewElement) {
                newViewElement.classList.add(animationClass);
                setTimeout(() => newViewElement.classList.remove(animationClass), 300);
            }
        }
    }
}

/* ---------- Инициализация ---------- */
document.addEventListener('DOMContentLoaded', () => {
    loadSettingsUI();
    updateCurrencySymbols();
    startReminderCheck();
    updateLogoPreview();

    const currencySel = document.getElementById('set-currency');
    if (currencySel) currencySel.addEventListener('change', () => {
        settings.currency = currencySel.value;
        localStorage.setItem('my_settings', JSON.stringify(settings));
        updateCurrencySymbols();
    });

    setTimeout(() => {
        const autosaveCb = document.getElementById('setting-autosave');
        if (autosaveCb) {
            autosaveCb.addEventListener('change', function () {
                settings.autosave = this.checked;
                localStorage.setItem('my_settings', JSON.stringify(settings));
                statusDiv.innerText = this.checked ? '✅ Автосохранение ВКЛ' : '❌ Автосохранение ВЫКЛ';
                statusDiv.style.color = this.checked ? '#00ff88' : '#ff4444';
                setTimeout(() => { statusDiv.innerText = ''; }, 2000);
            });
        }
    }, 1000);

    const addBtn = document.getElementById('add-btn');
    if (addBtn) addBtn.addEventListener('click', addToEstimate);

    const addDiaryBtn = document.getElementById('add-diary-btn');
    if (addDiaryBtn) addDiaryBtn.addEventListener('click', () => {
        const val = document.getElementById('diary-input').value.trim();
        if (!val) return;
        const now = new Date();
        diaryData.push({
            id: Date.now(), text: val,
            date: now.toLocaleDateString('ru-RU'),
            time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        });
        localStorage.setItem(getStorageKey('diary'), JSON.stringify(diaryData));
        document.getElementById('diary-input').value = '';
        renderDiary();
    });

    renderSplash();
    setTimeout(() => {
        const splash = document.getElementById('view-splash');
        if (splash) {
            splash.classList.add('fade-out');
            setTimeout(() => {
                splash.style.display = 'none';
                switchView('objects');
            }, 600);
        }
    }, 2500);

    clearAccordionState('smeta');
    clearAccordionState('finance');
    clearAccordionState('diary');
    renderEstimate();
    renderFinance();
    renderDiary();
    renderReminders();
    renderWarehouse();
    renderReports();

    // Старые фото из localStorage переносим в файлы в фоне, порциями,
    // чтобы не тормозить запуск.
    setTimeout(function () { startReportsMigration(); }, 4000);
});

/* ---------- Логотип ---------- */
window.handleLogoUpload = function (event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        localStorage.setItem('my_logo', e.target.result);
        updateLogoPreview();
        statusDiv.innerText = 'Логотип сохранен!';
        statusDiv.style.color = 'lightgreen';
    };
    reader.readAsDataURL(file);
};

function updateLogoPreview() {
    const savedLogo = localStorage.getItem('my_logo');
    const previewDiv = document.getElementById('logo-preview');
    if (!previewDiv) return;
    if (savedLogo) {
        previewDiv.innerHTML = `<img src="${savedLogo}" style="max-height:50px;max-width:100px;border-radius:5px;border:1px solid #444;background:white;padding:2px;"><button onclick="removeLogo()" style="background:none;border:none;color:#ff4444;font-size:12px;cursor:pointer;text-decoration:underline;">Удалить</button>`;
    } else {
        previewDiv.innerHTML = '<span style="color:#666;font-size:12px;">Логотип не выбран</span>';
    }
}

window.removeLogo = function () {
    localStorage.removeItem('my_logo');
    updateLogoPreview();
};

/* ---------- Ярлык (Android) ---------- */
function createAppShortcut() {
    if (window.AndroidApp && window.AndroidApp.createShortcut) window.AndroidApp.createShortcut();
    else window.alvAlert('Создание ярлыка доступно только в приложении.');
}

/* ---------- Финансы: базовые балансы ---------- */
function getMainBalances() {
    const s = WhCore.summary();
    const fin = (typeof financeData !== 'undefined' && Array.isArray(financeData)) ? financeData : [];

    const isWork = r => r.bucket === 'work' || r.category === 'Работы (смета)';
    let workIn = 0, workOut = 0;

    fin.forEach(r => {
        if (r.voided) return;
        const amount = Number(r.amount) || 0;
        if (!isWork(r)) return;
        if (r.type === 'income') workIn += amount;
        else if (r.type === 'expense') workOut += amount;
    });

    return {
        work: workIn,
        outPlan: workOut,
        profitPlan: workIn - workOut,
        matIn: s.inCost,
        matOut: s.outCost,
        matProfit: s.stockCost,
        material: s.inCost,
        total: (workIn - workOut) + s.stockCost
    };
}

/* ---------- Финансы: окна ---------- */
function renderFinanceWindows() {
    const box = document.getElementById('finance-windows');
    if (!box) return;

    const w = computeFinanceWindows(finCurObjectId());
    const b = getMainBalances();

    let mode = 'foreman';
    try { mode = localStorage.getItem('app_mode') || 'foreman'; } catch (e) {}

    if (mode !== 'foreman') {
        let revenue = 0, opex = 0, purchases = 0, cogs = 0;
        (financeData || []).forEach(function (r) {
            if (!r || r.voided || r.capital) return;
            const a = Number(r.amount) || 0;
            const cat = String(r.category || '');
            if (r.type === 'income') { revenue += a; return; }
            if (r.type !== 'expense') return;
            if (cat === 'Возврат') { revenue -= a; return; }
            const isPurchase = r.bucket === 'materials' || cat === 'Склад' ||
                cat === 'Закупка товара' || cat === 'Закупка бара' || cat === 'Продукты';
            if (isPurchase) purchases += a;
            else opex += a;
        });

        try {
            if (window.WhCore) {
                WhCore.getOps().forEach(function (o) {
                    if (!o || o.status === 'voided' || o.type !== 'sale') return;
                    cogs += Math.abs(Number(o.qty) || 0) * (Number(o.unitCost) || 0);
                });
            }
        } catch (e) {}

        const stock = Number(b.matProfit) || 0;
        const profit = revenue - cogs - opex;
        const purchaseLabel = mode === 'bar' ? 'ЗАКУПКА БАРА' : 'ЗАКУПКА ТОВАРА';

        const card = function (label, value, color) {
            return '<div style="flex:1;min-width:150px;background:#062033;border:1px solid ' + color +
                ';border-radius:12px;padding:12px">' +
                '<div style="color:' + color + ';font-size:12px;opacity:.8">' + label + '</div>' +
                '<div style="font-size:18px;font-weight:700;color:' + color + '">' + fmtMoney(value) + '</div></div>';
        };

        box.innerHTML =
            '<div style="background:#063a24;border:1px solid #00ff88;border-radius:12px;padding:12px;margin:10px 0">' +
                '<div style="color:#00ff88;font-size:12px;opacity:.8">ВЫРУЧКА</div>' +
                '<div style="font-size:22px;font-weight:800;color:#c8f7dd">' + fmtMoney(revenue) + '</div>' +
            '</div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
                card(purchaseLabel, purchases, '#2ea8ff') +
                card('РАСХОДЫ', opex, '#ff8a8a') +
            '</div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">' +
                card('ОСТАТОК СКЛАДА', stock, '#2ea8ff') +
                card('ПРИБЫЛЬ', profit, profit < 0 ? '#ff5a5a' : '#00ff88') +
            '</div>';
        return;
    }

    // Осталось > 0 — работа ещё не оплачена, это долг: красный.
    // Оплачено больше сметы (осталось < 0) — аванс/переплата: зелёный.
    const smetaColor = w.workLeft > 0 ? '#ff5a5a' : '#00ff88';
    const smetaBg = w.workLeft > 0 ? '#3a0d0d' : '#063a24';
    const smetaSoft = w.workLeft > 0 ? '#ffd6d6' : '#c8f7dd';

    box.innerHTML = `
        <div style="background:${smetaBg};border:1px solid ${smetaColor};border-radius:12px;padding:12px;margin:10px 0">
            <div style="color:${smetaColor};font-size:12px;opacity:.8">СМЕТА</div>
            <div style="font-size:13px;color:${smetaSoft}">Смета ${fmtMoney(w.estSum)} · Оплачено ${fmtMoney(w.workIn)}</div>
            <div style="font-size:18px;font-weight:700;color:${smetaColor}">осталось: ${fmtMoney(w.workLeft)}</div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
            <div style="flex:1;min-width:150px;background:#062033;border:1px solid #2ea8ff;border-radius:12px;padding:12px">
                <div style="color:#2ea8ff;font-size:12px;opacity:.8">ДЕНЬГИ НА МАТЕРИАЛЫ</div>
                <div style="font-size:13px;color:#bcd9f5">получено ${fmtMoney(w.matBudget)} · закуплено ${fmtMoney(w.purchases)}</div>
                <div style="font-size:18px;font-weight:700;color:${w.budgetLeft < 0 ? '#ff5a5a' : '#2ea8ff'}">осталось: ${fmtMoney(w.budgetLeft)}</div>
            </div>
            <div style="flex:1;min-width:150px;background:#062033;border:1px solid #2ea8ff;border-radius:12px;padding:12px">
                <div style="color:#2ea8ff;font-size:12px;opacity:.8">ИЗРАСХОДОВАНО НА ОБЪЕКТ</div>
                <div style="font-size:18px;font-weight:700;color:#2ea8ff">${fmtMoney(w.used)}</div>
            </div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">
            <div style="flex:1;min-width:150px;background:#062033;border:1px solid #2ea8ff;border-radius:12px;padding:12px">
                <div style="color:#2ea8ff;font-size:12px;opacity:.8">РАБОТЫ</div>
                <div style="font-size:18px;font-weight:700;color:${b.profitPlan < 0 ? '#ff5a5a' : '#2ea8ff'}">${fmtMoney(b.profitPlan)}</div>
            </div>
            <div style="flex:1;min-width:150px;background:#062033;border:1px solid #2ea8ff;border-radius:12px;padding:12px">
                <div style="color:#2ea8ff;font-size:12px;opacity:.8">ОСТАТОК СКЛАДА</div>
                <div style="font-size:18px;font-weight:700;color:${b.matProfit < 0 ? '#ff5a5a' : '#2ea8ff'}">${fmtMoney(b.matProfit)}</div>
            </div>
            <div style="flex:1;min-width:150px;background:#062033;border:1px solid #2ea8ff;border-radius:12px;padding:12px">
                <div style="color:#2ea8ff;font-size:12px;opacity:.8">РАБОТЫ + СКЛАД</div>
                <div style="font-size:18px;font-weight:700;color:${b.total < 0 ? '#ff5a5a' : '#2ea8ff'}">${fmtMoney(b.total)}</div>
            </div>
        </div>`;
}

/* ---------- Перетаскивание кнопок меню (длинное нажатие) ---------- */
const MENU_KEY = 'radial_menu_order';
let dragTile = null, dragStarted = false, dragLock = false;

function applyMenuOrder() {
    const menu = document.querySelector('.radial-menu');
    if (!menu) return;
    let order = [];
    try { order = JSON.parse(localStorage.getItem(MENU_KEY)) || []; } catch (e) { order = []; }
    if (!Array.isArray(order)) order = [];
    const ids = ['settings', 'smeta', 'finance', 'reminders', 'diary', 'warehouse', 'reports', 'operations'];
    const full = order.filter(id => ids.includes(id)).concat(ids.filter(id => !order.includes(id)));
    full.forEach(id => {
        const btn = menu.querySelector('[data-id="' + id + '"]');
        if (btn) menu.appendChild(btn);
    });
}

function saveMenuOrder() {
    const order = [];
    document.querySelectorAll('.radial-menu .radial-btn').forEach(b => {
        if (b.dataset.id) order.push(b.dataset.id);
    });
    localStorage.setItem(MENU_KEY, JSON.stringify(order));
}

function tileUnderFinger(x, y) {
    const el = document.elementFromPoint(x, y);
    return el ? el.closest('.radial-btn') : null;
}

function onMenuTouchStart(e) {
    const btn = e.currentTarget;
    dragTile = btn; dragStarted = false;
    const t = e.touches[0];
    const sx = t.clientX, sy = t.clientY;
    btn._holdTimer = setTimeout(() => {
        dragStarted = true;
        const r = btn.getBoundingClientRect();
        btn._grabX = sx - r.left;
        btn._grabY = sy - r.top;
        btn.classList.add('menu-dragging');
        if (navigator.vibrate) navigator.vibrate(30);
    }, 500);
}

function onMenuTouchMove(e) {
    if (!dragStarted || !dragTile) return;
    e.preventDefault();
    const t = e.touches[0];
    const btn = dragTile;

    const target = tileUnderFinger(t.clientX, t.clientY);
    if (target && target !== btn && target.dataset.id) {
        const r = target.getBoundingClientRect();
        const before = (t.clientY < r.top + r.height / 2) || (t.clientX < r.left + r.width / 2);
        target.parentNode.insertBefore(btn, before ? target : target.nextSibling);
    }

    btn.style.transition = 'none';
    btn.style.transform = 'none';
    const r = btn.getBoundingClientRect();
    btn.style.transform = 'translate(' + (t.clientX - btn._grabX - r.left) + 'px, '
                                      + (t.clientY - btn._grabY - r.top) + 'px) scale(1.08)';
    requestAnimationFrame(() => { btn.style.transition = ''; });
}

function onMenuTouchEnd() {
    if (!dragTile) return;
    clearTimeout(dragTile._holdTimer);
    if (dragStarted) {
        saveMenuOrder();
        dragLock = true;
        setTimeout(() => dragLock = false, 350);
    }
    dragTile.style.transition = '';
    dragTile.style.transform = '';
    dragTile.classList.remove('menu-dragging');
    dragTile = null; dragStarted = false;
}

function initMenuDrag() {
    applyMenuOrder();
    const menu = document.querySelector('.radial-menu');
    if (!menu) return;
    menu.addEventListener('touchmove', onMenuTouchMove, { passive: false });
    menu.addEventListener('touchend', onMenuTouchEnd);
    menu.addEventListener('touchcancel', onMenuTouchEnd);
    menu.querySelectorAll('.radial-btn').forEach(b => {
        b.addEventListener('touchstart', onMenuTouchStart, { passive: true });
        b.addEventListener('dragstart', e => e.preventDefault());
        b.addEventListener('contextmenu', e => e.preventDefault());
        b.addEventListener('click', e => {
            if (dragLock) { e.preventDefault(); e.stopPropagation(); }
        }, true);
    });
}
document.addEventListener('DOMContentLoaded', initMenuDrag);

function updateFactorField() {
    const sel = document.getElementById('wh-unit');
    const factorEl = document.getElementById('wh-factor');
    if (!sel || !factorEl) return;
    const unit = (sel.value || '').trim().toLowerCase();
    const buEl = document.getElementById('wh-base-unit');
    const baseUnit = buEl ? buEl.value.trim().toLowerCase() : '';
    let factor = 1;
    if (baseUnit && unit && unit !== baseUnit) {
        document.querySelectorAll('#conversions-list .conv-name').forEach(n => {
            const q = n.parentElement.querySelector('.conv-qty');
            if (q && n.value.trim().toLowerCase() === unit && parseFloat(q.value) > 0) {
                factor = parseFloat(q.value);
            }
        });
    }
    factorEl.value = factor;
}

/* ---------- Автопоказ окна модели после заставки ---------- */
document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () {
        try {
            if (!window.AndroidApp || !window.AndroidApp.getComponents) return;

            const arr = JSON.parse(window.AndroidApp.getComponents() || '[]');
            const vosk = arr.find(function (x) { return x.id === 'vosk-ru'; });
            const state = vosk ? vosk.state : 'not_installed';

            if (state === 'not_installed' && typeof window.__showModelPrompt === 'function') {
                window.__showModelPrompt();
            }
        } catch (e) {}
    }, 3500);
});


/* ============================================================
   ОБНОВЛЕНИЕ ПРИЛОЖЕНИЯ (окно с прогрессом и установкой)
   ============================================================ */
(function () {
    'use strict';
    let updateState = 'idle';
    let updateDownloadedReady = false;
    let lastUpdateInfo = null;
    let updModal = null;

    function updEl(id) { return document.getElementById(id); }
    function updStatus(text) { const s = updEl('app-update-status'); if (s) s.textContent = text || ''; }
    function updButtonEnabled(on) { const b = updEl('app-update-btn'); if (b) b.disabled = !on; }
    function updBar(pct) {
        const bar = updEl('app-update-bar');
        if (bar) bar.style.width = Math.max(0, Math.min(100, Number(pct) || 0)) + '%';
    }
    function updMb(bytes) {
        const n = Number(bytes) || 0;
        return (n / 1048576).toFixed(1).replace('.', ',') + ' МБ';
    }
    function updShowProgress(show) {
        const wrap = updEl('app-update-progress');
        const pct = updEl('app-update-percent');
        if (wrap) wrap.style.display = show ? 'block' : 'none';
        if (pct) pct.style.display = show ? 'block' : 'none';
    }

    /* ---------- Окно обновления ---------- */
    function ensureUpdateModal() {
        if (updModal && document.body.contains(updModal)) return updModal;
        updModal = document.createElement('div');
        updModal.id = 'alv-update-modal';
        updModal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.82);z-index:250000;display:none;align-items:center;justify-content:center;padding:20px;';
        updModal.innerHTML =
            '<div style="width:100%;max-width:420px;box-sizing:border-box;background:#101820;border:1px solid #2e4a5a;border-radius:18px;padding:20px;color:#fff;">' +
                '<div id="upd-m-title" style="color:#00c2ff;font-size:19px;font-weight:800;margin-bottom:10px;text-align:center;"></div>' +
                '<div id="upd-m-text" style="color:#9fb3bf;font-size:14px;line-height:1.5;text-align:center;margin-bottom:16px;white-space:pre-line;"></div>' +
                '<div id="upd-m-progress" style="display:none;height:10px;border-radius:99px;background:#1b2a33;overflow:hidden;margin-bottom:8px;">' +
                    '<div id="upd-m-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#00c2ff,#00ff88);transition:width .2s;"></div>' +
                '</div>' +
                '<div id="upd-m-pct" style="display:none;color:#8aa;font-size:12px;text-align:center;margin-bottom:14px;"></div>' +
                '<div id="upd-m-actions" style="display:flex;gap:10px;"></div>' +
            '</div>';
        document.body.appendChild(updModal);
        return updModal;
    }

    function hideUpdateModal() {
        if (updModal) updModal.style.display = 'none';
    }

    function makeUpdButton(label, primary, onClick) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = 'flex:1;min-height:48px;padding:12px 14px;border-radius:12px;font-size:15px;font-weight:700;cursor:pointer;' +
            (primary
                ? 'background:#00c2ff;border:none;color:#03131a;'
                : 'background:#16232c;border:1px solid #2e4a5a;color:#9fb3bf;');
        b.onclick = onClick;
        return b;
    }

    function updModalSetProgress(percent, text) {
        if (!updModal) return;
        const bar = updModal.querySelector('#upd-m-bar');
        const pctEl = updModal.querySelector('#upd-m-pct');
        if (bar) bar.style.width = Math.max(0, Math.min(100, Number(percent) || 0)) + '%';
        if (pctEl && text != null) pctEl.textContent = text;
    }

    function updModalProgress(percent, text) {
        if (!updModal || updModal.style.display === 'none') return;
        updModalSetProgress(percent, text);
    }

    function showUpdateModal(opts) {
        const m = ensureUpdateModal();
        m.style.display = 'flex';
        const titleEl = m.querySelector('#upd-m-title');
        const textEl = m.querySelector('#upd-m-text');
        const pr = m.querySelector('#upd-m-progress');
        const pctEl = m.querySelector('#upd-m-pct');
        const actions = m.querySelector('#upd-m-actions');

        if (titleEl) titleEl.textContent = opts.title || '';
        if (textEl) textEl.textContent = opts.text || '';
        if (pr) pr.style.display = opts.progress ? 'block' : 'none';
        if (pctEl) pctEl.style.display = opts.progress ? 'block' : 'none';
        if (opts.progress) updModalSetProgress(opts.percent == null ? 0 : opts.percent, opts.percentText || '0%');

        actions.innerHTML = '';
        (opts.buttons || []).forEach(function (b) {
            actions.appendChild(makeUpdButton(b.label, b.primary, b.onClick));
        });
        actions.style.display = (opts.buttons && opts.buttons.length) ? 'flex' : 'none';
    }

    function installDownloadedUpdate() {
        updStatus('Открываем установщик…');
        showUpdateModal({
            title: 'Установка обновления',
            text: 'Открываем установщик…\nПосле установки вернись и нажми «Закрыть».',
            buttons: [
                { label: 'Закрыть', primary: true, onClick: hideUpdateModal }
            ]
        });
        try {
            window.AndroidApp.installAppUpdate();
        } catch (e) {
            updStatus('Не удалось запустить установку: ' + e.message);
            showUpdateModal({
                title: 'Ошибка установки',
                text: String(e.message || 'Не удалось запустить установщик'),
                buttons: [
                    { label: 'Закрыть', primary: true, onClick: hideUpdateModal }
                ]
            });
        }
    }

    function startUpdateDownload(info) {
        if (!window.AndroidApp || typeof window.AndroidApp.downloadAppUpdate !== 'function') {
            updStatus('Обновление доступно только в приложении.');
            updButtonEnabled(true);
            return;
        }
        lastUpdateInfo = info;
        updateState = 'downloading';
        updButtonEnabled(false);
        updShowProgress(true);
        updBar(0);
        const pct = updEl('app-update-percent');
        if (pct) pct.textContent = '0%';
        updStatus('Загрузка обновления…');

        showUpdateModal({
            title: 'Обновление',
            text: 'Загрузка обновления…\nНе закрывай приложение до завершения.',
            progress: true,
            percent: 0,
            percentText: '0%',
            buttons: []
        });

        try {
            window.AndroidApp.downloadAppUpdate(info.url);
        } catch (e) {
            updateState = 'idle';
            updButtonEnabled(true);
            updShowProgress(false);
            updStatus('Не удалось начать загрузку: ' + e.message);
            showUpdateModal({
                title: 'Ошибка загрузки',
                text: String(e.message || 'Не удалось начать загрузку'),
                buttons: [
                    { label: 'Закрыть', primary: true, onClick: hideUpdateModal }
                ]
            });
        }
    }

    window.checkAppUpdate = function () {
        if (!window.AndroidApp || typeof window.AndroidApp.checkForAppUpdate !== 'function') {
            updStatus('Обновление доступно только в приложении.');
            return;
        }
        if (updateState === 'checking' || updateState === 'downloading') return;
        if (updateDownloadedReady) {
            installDownloadedUpdate();
            return;
        }
        updateState = 'checking';
        updButtonEnabled(false);
        updShowProgress(false);
        updStatus('Проверяем обновление…');
        try {
            window.AndroidApp.checkForAppUpdate();
        } catch (e) {
            updateState = 'idle';
            updButtonEnabled(true);
            updStatus('Не удалось проверить обновление: ' + e.message);
        }
    };

    window.onUpdateCheckResult = function (data) {
        updateState = 'idle';
        updButtonEnabled(true);
        if (!data || !data.ok) {
            updStatus('Не удалось проверить обновление: ' + (data && data.error ? data.error : 'нет связи с сервером.'));
            return;
        }
        const cur = data.current || '';
        if (!data.available) {
            updShowProgress(false);
            updStatus('У вас последняя версия' + (cur ? ' (' + cur + ')' : '') + '.');
            return;
        }
        updStatus('Доступна версия ' + data.latest + ' (у вас ' + cur + ').');
        showUpdateModal({
            title: 'Обновите приложение',
            text: 'Вышла новая версия ' + data.latest + ' (у вас ' + cur + ').\nСкачать и установить обновление?',
            buttons: [
                { label: 'Позже', onClick: function () { hideUpdateModal(); updStatus('Можно скачать обновление позже.'); } },
                { label: 'Скачать', primary: true, onClick: function () { startUpdateDownload(data); } }
            ]
        });
    };

    window.onUpdateProgress = function (percent, downloaded, total) {
        updateState = 'downloading';
        const bytes = Number(downloaded) || 0;
        const sizeMb = updMb(bytes);
        let text = '';
        if (typeof percent === 'number' && percent >= 0) {
            updBar(percent);
            text = Math.min(100, Math.round(percent)) + '% · ' + sizeMb;
            if (Number(total) > 0) text += ' из ' + updMb(total);
            const el = updEl('app-update-percent');
            if (el) el.textContent = text;
            updModalProgress(percent, text);
        } else {
            updBar(0);
            text = 'Загружено: ' + sizeMb;
            const el = updEl('app-update-percent');
            if (el) el.textContent = text;
            updModalProgress(0, text);
        }
    };

    window.onUpdateDownloaded = function (ok, message) {
        updButtonEnabled(true);
        if (!ok) {
            updateState = 'idle';
            updShowProgress(false);
            updStatus('Ошибка загрузки: ' + (message || 'неизвестная ошибка'));
            showUpdateModal({
                title: 'Ошибка загрузки',
                text: String(message || 'Неизвестная ошибка'),
                buttons: [
                    { label: 'Закрыть', onClick: hideUpdateModal },
                    { label: 'Повторить', primary: true, onClick: function () { if (lastUpdateInfo) startUpdateDownload(lastUpdateInfo); } }
                ]
            });
            return;
        }
        updateState = 'downloaded';
        updateDownloadedReady = true;
        updBar(100);
        const pct = updEl('app-update-percent');
        if (pct) pct.textContent = '100%';
        updStatus('Загрузка завершена.');
        showUpdateModal({
            title: 'Загрузка завершена',
            text: 'Обновление скачано. Установить сейчас?',
            buttons: [
                { label: 'Позже', onClick: function () {
                    hideUpdateModal();
                    updStatus('Обновление скачано. Нажмите «Установить обновление», когда будет удобно.');
                    const btn = updEl('app-update-btn');
                    if (btn) btn.textContent = 'Установить обновление';
                } },
                { label: 'Установить', primary: true, onClick: installDownloadedUpdate }
            ]
        });
    };

    // Автопроверка обновления при запуске приложения
    function scheduleStartupUpdateCheck() {
        if (window.__alvUpdateAutoChecked) return;
        window.__alvUpdateAutoChecked = true;
        if (!window.AndroidApp || typeof window.AndroidApp.checkForAppUpdate !== 'function') return;
        // не мешаем экрану активации лицензии
        if (document.body && document.body.classList.contains('alv-gate-open')) return;
        if (navigator.onLine === false) return;
        window.checkAppUpdate();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            setTimeout(scheduleStartupUpdateCheck, 4000);
        }, { once: true });
    } else {
        setTimeout(scheduleStartupUpdateCheck, 4000);
    }
})();
/* ---------- 18+: подстановка пометки по названию товара ---------- */
document.addEventListener('DOMContentLoaded', function () {
    const nameInput = document.getElementById('wh-name');
    const ageBox = document.getElementById('wh-age18');
    if (!nameInput || !ageBox) return;

    ageBox.addEventListener('change', function () { ageBox.dataset.whAgeTouched = '1'; });

    nameInput.addEventListener('input', function () {
        if (ageBox.dataset.whAgeTouched === '1') return;
        const key = String(nameInput.value || '').trim().toLowerCase();
        if (!key) { ageBox.checked = false; return; }

        let found = null;
        try {
            const items = (window.WhCore && WhCore.getItems) ? WhCore.getItems() : [];
            found = items.find(function (i) {
                return !i.archived && String(i.name || '').trim().toLowerCase() === key;
            }) || null;
        } catch (e) {}
        if (!found) {
            try {
                found = (typeof priceMaterials !== 'undefined' ? priceMaterials : []).find(function (m) {
                    return String(m.name || '').trim().toLowerCase() === key;
                }) || null;
            } catch (e) {}
        }
        ageBox.checked = !!(found && found.age18);
    });
});
